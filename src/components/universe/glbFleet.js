// The map and the galaxy share the Imperial hulls. The map also flies
// the game’s X-wing in its light cut, Slave I, Y-wing and A-wing in the
// galaxy’s far copies and the owner’s corvette. Each is loaded the
// first time it's wanted, then copied, sharing its geometry and textures,
// for every ship of its kind; until it's come, the kind is built
// (trafficModels.js: the X-wing, the interceptor, the Star Destroyer and the
// corvette all have built stand-ins; Slave I has none and waits). Their
// engines and lights are turned up so they glow like the built ones.
// Traffic, hunters and the director's set pieces share one fleet.
//
// Its shaders are made before anything new is drawn (`prepare`, the
// scene's: compiled off the main thread, so a ship arriving doesn't stall a
// frame): a loaded model only takes over from its stand-in once they're
// ready, and each ship made keeps out of sight until they are (a frame or
// so, after the first of its kind).
//
// The built ones are made in code, which takes a moment: the scene builds
// one of each kind ahead, as it starts (for their shaders), and hands them
// over (`stock`), so the first of a kind to fly doesn't stall a frame being
// built.
//
// A ship taken from that stock tells `taken(kind)`, so the scene makes the
// next one ahead in the page's spare time: a fight's second pack was built in
// its first frames, the stock having gone to the first.
//
// createFleet({ prepare(object) → Promise, build(kind) → model, glb, load, finish(kind, root), dress(kind, holder), taken(kind) }) → { want(kinds), loaded(kind), isModel(kind), has(kind), make(kind) → model, stock(kind, model), stocked(kind) → how many, prepare (settable), dispose() }
// finish: the galaxy’s hunters take their own ship paint before shader preparation
// dress: anything more a loaded model's materials are taught (the capital
// ships' light, capitalLight.js), on its template as it comes, before its
// shaders are made, so every copy of it shares them and none stalls a frame
// A model is { group, size (its box, 1 long in z as buildTraffic's are),
// fit (what to scale it by, times the size it flies at: 1 for a ship, whose
// size is its length, or what makes its biggest side 1 for a station, a ship
// that flies upright or a traveller who isn't a ship: shipFit.js), model
// (true for a copy of a loaded one), update(t), dispose() }, nose along +z.

import * as THREE from 'three';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { findBank } from '../../lib/three/bankHook';
import { drawables, nextFrame } from '../../lib/three/gpuWork';
import { imperialHull, lightImperial } from '../../lib/three/imperial';
import { settle } from '../../lib/three/shipClass';
import { farCut } from '../galaxy/shared/models';
import { reserveHull } from './startAhead';
import { fitScale } from './shipFit';
import { buildTraffic } from './trafficModels';

export const IMPERIAL_KINDS = ['destroyer', 'tie', 'interceptor', 'tieadvanced', 'tiebomber', 'tiestriker', 'tiedefender'];
// how a TIE's file is read by its materials' names: its solar panels as paint (lib/three/shipClass.js)
export const TIE_READING = Object.freeze({ solar: 'paint' });

// which way each one's nose points as it comes (turned to +z), and whether
// there's a built one to fly until it's here
export const GLB = {
  // (the game's T-65 in lane V's light cut, 7,000 triangles and 512 maps,
  // `_source`: catalog/bf2017-vehicles.js's xwing row: a fighter on this map
  // is a few pixels long, as its Y-wing and A-wing below are their far copies;
  // the galaxy flies the plain cut, galaxy/models.js)
  xwing: { url: '/models/galaxy/surface/xwing.lod1.glb', nose: 0, built: true },
  // The Imperial hulls at this device’s cut (lib/three/imperial.js). None is
  // flown built in code while its file is on its way (`built: false`): a
  // kind asked for early is an empty holder until it comes, and only a file
  // that never comes leaves the built one to fly (`lost` below).
  ...Object.fromEntries(IMPERIAL_KINDS.map((kind) => [kind, { ...imperialHull(kind), built: false }])),
  corvette: { url: '/models/universe/cr90.glb', nose: 0, built: true },
  // a Council of Ricks cruiser is Rick's own ship, so it's Rick's own model:
  // the saucer the cruiser you fly is made from (rickmorty's, 389 KB, the
  // page's one parse of it, already here if you fly it), plainly lit as
  // every model on the map but yours is. The built one flies till it's here.
  councilship: { url: '/games/meshy/saucer.glb', nose: 0, built: true },
  // the game's fighters as the galaxy flies them, in its far copies
  // (galaxy/models.js's farCut, lent through galaxy/shared/models.js: each
  // one mesh of about 1,500 triangles, its look baked into vertex colours,
  // 13 to 17 KB, `_source`: public/models/galaxy/lod/), with the turn each
  // was baked with: a fighter on this map is often a few pixels long.
  slave1: { ...farCut('slave1'), built: false },
  ywing: { ...farCut('ywing'), built: true },
  awing: { ...farCut('awing'), built: true },
};


// What flies in an Imperial ship’s place until its file is here: nothing to
// draw, the size of a ship one long, so whoever flies it has its place and
// swaps the model in when it comes, as it would for a built one.
function unseen() {
  const group = new THREE.Group();
  group.add(new THREE.Group());
  return { group, length: 1, size: new THREE.Vector3(0.6, 0.4, 1), waiting: true, update() {}, dispose() {} };
}

// One slice of the reserve in the spare time after a frame. Keep making
// progress on a busy page, as prepFrame does under the cover.
const spare = () => nextFrame().then(() => {
  if (typeof requestIdleCallback === 'function') return new Promise((resolve) => requestIdleCallback(resolve, { timeout: 500 }));
});

// The same precise box as Box3.setFromObject(root, true), including
// nested turns and scales. The Defender alone has 87,000 vertices.
// Walk its meshes in small batches while it is still out of sight.
async function reserveBox(root, pause, alive) {
  const parts = [];
  root.traverse((o) => {
    if (o.geometry) parts.push(o);
  });
  const box = new THREE.Box3();
  // Leave special geometry (e.g. instances) to Three’s own path.
  if (parts.some((o) => !o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position)) return box.setFromObject(root, true);
  root.updateWorldMatrix(false, true);
  const p = new THREE.Vector3();
  let left = 2048;
  for (const mesh of parts) {
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      box.expandByPoint(mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld));
      if (--left === 0) {
        await pause();
        if (!alive()) return null;
        left = 2048;
      }
    }
  }
  return box;
}

// The copies only shared these. The page’s cached parse does too, so
// what else draws them uploads them again.
function release(holder) {
  holder.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) o.dispose();
    o.geometry.dispose();
    for (const value of Object.values(o.material)) if (value?.isTexture) value.dispose();
    o.material.dispose();
  });
}

// (`build` makes a built one: the universe's own, unless another fleet's
// builder is given, as the galaxy gives its own, galaxy/fleet.js; `glb` is
// which are models, GLB's unless another fleet has more, as the galaxy's
// hunters are, galaxy/models.js; and `load` is the page's one parse of a
// file, gltfCache.js, unless a test hands in its own)
export function createFleet({ prepare = null, build = buildTraffic, glb = GLB, load = loadGLTF, finish = null, dress = null, taken = null, pause = spare } = {}) {
  const templates = {};
  const stocked = {}; // kind → built ones made ahead, handed out first
  const loading = new Set();
  const lost = new Set(); // Imperial kinds whose file never came: the built one flies
  const waits = (kind) => IMPERIAL_KINDS.includes(kind) && Boolean(glb[kind]) && !glb[kind].built && !templates[kind] && !lost.has(kind);
  let dead = false;
  let reserve = Promise.resolve();
  // (every model handed out says how it's fitted to its size, so whatever flies
  // it scales a ship by its length and the rest by their biggest side)
  const fitted = (kind, m) => {
    m.fit ??= fitScale(kind, m.size ?? { x: 1, y: 1, z: 1 });
    return m;
  };
  return {
    // start loading these (the ones that are models), if they aren't yet
    want(list) {
      if (dead) return;
      for (const kind of list) {
        const def = glb[kind];
        if (!def || loading.has(kind)) continue;
        loading.add(kind);
        // (the parse is the page's, shared with the galaxy's own models and the planets'
        // models; the roughness clamp and the rest are done on this fleet's copy of it)
        // Files can travel together. Only one reserve ship at a time gets
        // the page and the chip, even if both files came in the same frame.
        const sliced = glb === GLB && prepare && reserveHull(kind);
        const file = load(def.url);
        const pending = sliced ? Promise.all([reserve, file]).then(([, gltf]) => gltf) : file;
        const done = pending
          .then(async (gltf) => {
            if (!gltf) lost.add(kind);
            if (dead || !gltf) return;
            if (sliced) await pause();
            if (dead) return;
            const root = cloneScene(gltf);
            // Paint and project in the original frame, before centring the hull.
            const custom = finish && !IMPERIAL_KINDS.includes(kind);
            if (custom) {
              await finish(kind, root);
              if (dead) return;
            }
            // A TIE's materials read as what they are (lib/three/shipClass.js), on this fleet's copy: its `solar`
            // wings are cells under glass, paint, where their metal map (half of it between paint and metal)
            // mirrored a black sky; its `trim`, black paint at an albedo of 0, a hole no light showed the shape of.
            if (kind !== 'destroyer' && IMPERIAL_KINDS.includes(kind)) root.traverse((o) => [o.material].flat().forEach((m) => settle(m, { as: TIE_READING })));
            // centred, nose to +z, 1 long nose to tail (or 1 at its biggest
            // side, for the kinds shipFit.js fits that way)
            const turn = new THREE.Group();
            turn.rotation.y = def.nose;
            turn.add(root);
            if (sliced) await pause();
            if (dead) return release(turn);
            const box = sliced ? await reserveBox(turn, pause, () => !dead) : new THREE.Box3().setFromObject(turn, true);
            if (dead) return release(turn);
            // The light belongs to the nozzles in the file’s own frame.
            // Measure the metal alone so exhaust cannot shift the ship.
            const ownExhaust = Boolean(lightImperial(kind, root, { fill: false })); // (the map's fleet shares the one picture with the ship you fly: no fill)
            root.position.sub(box.getCenter(new THREE.Vector3()).applyAxisAngle(new THREE.Vector3(0, 1, 0), -def.nose));
            const holder = new THREE.Group();
            holder.add(turn);
            const size = box.getSize(new THREE.Vector3());
            const k = fitScale(kind, size);
            holder.scale.setScalar(k);
            // The exported hulls already carry calibrated emissive
            // strengths. Keep the old material adjustment for older files.
            if (!ownExhaust && !custom) root.traverse((o) => {
              if (!o.isMesh || !o.material || o.userData.imperialExhaust) return;
              const m = o.material;
              if ('roughness' in m) m.roughness = Math.min(m.roughness ?? 1, 0.7);
              // engines and lights: hot enough to bloom
              if (/glow|light|engine/i.test(m.name) && m.emissive) {
                if (m.emissive.getHex() === 0) m.emissive.copy(m.color);
                m.emissiveIntensity = 3.2;
              } else if (m.emissiveMap) m.emissiveIntensity = 2.4;
            });
            dress?.(kind, holder);
            findBank(holder)?.teach(); // (whatever the dress copied is taught the engines' light too)
            if (sliced) {
              // prepare sends the pictures and links the shaders. Give
              // each material a turn of its own and wait for the link.
              for (const mesh of drawables([holder])) {
                await pause();
                if (dead) return release(holder);
                await prepare(mesh);
              }
            } else if (prepare) await prepare(holder);
            if (dead) return release(holder);
            templates[kind] = { holder, ownExhaust, size: size.multiplyScalar(k) };
            // (the model's here: built stand-ins made ahead won't be wanted)
            for (const m of stocked[kind]?.splice(0) ?? []) m.dispose();
          })
          .catch(() => lost.add(kind));
        if (sliced) reserve = done;
      }
    },
    // its model is here
    loaded: (kind) => Boolean(templates[kind]),
    // it's one of the models (here or not): a kind that's only ever built is never loaded
    isModel: (kind) => Boolean(glb[kind]),
    // it can fly now (it's here, or it has a built stand-in, or it was never a model)
    has: (kind) => !glb[kind] || Boolean(templates[kind]) || glb[kind].built || lost.has(kind),
    // a built one of it may fly (never an Imperial ship whose file is still coming)
    builds: (kind) => !waits(kind),
    make(kind) {
      const t = templates[kind];
      let made;
      if (t) {
        const group = new THREE.Group();
        group.add(t.holder.clone());
        if (t.ownExhaust) group.userData.ownExhaust = true;
        // (a banked hull's engines, lib/three/engineBank.js: each copy its own materials, so each has its own thrust)
        const bank = findBank(t.holder)?.copy(group);
        // The hull and textures are shared. Cloning the Destroyer’s
        // instanced detailing gives each copy its own matrix buffers.
        made = {
          group, size: t.size.clone(), model: true, update() {},
          dispose() {
            group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
            bank?.dispose();
          },
        };
      } else if (waits(kind)) {
        return fitted(kind, unseen());
      } else if (stocked[kind]?.length) {
        const ahead = fitted(kind, stocked[kind].pop()); // (made ahead, its shaders with it)
        taken?.(kind);
        return ahead;
      }
      else made = build(kind);
      // out of sight until its shaders are made (not a copy of a model that's
      // here: it shares its template's materials, made as it came, and hidden
      // it was a frame or more of nothing where a hunter's stand-in had been)
      const inner = made.group.children[0];
      if (prepare && inner && !t) {
        inner.visible = false;
        inner.userData.preparing = true; // (hidden for now, not for good: hitHulls.js measures it as it will be drawn)
        prepare(made.group).then(() => {
          inner.visible = true;
          delete inner.userData.preparing;
        });
      }
      return fitted(kind, made);
    },
    // a built one made ahead, its shaders made too: the next make(kind) has it
    stock(kind, model) {
      if (dead || templates[kind] || waits(kind)) model.dispose();
      else (stocked[kind] ??= []).push(model);
    },
    stocked: (kind) => stocked[kind]?.length ?? 0,
    // what makes a model's shaders (it can be set after the fleet is, before
    // any model is made)
    set prepare(fn) {
      prepare = fn;
    },
    dispose() {
      dead = true;
      for (const list of Object.values(stocked)) for (const m of list.splice(0)) m.dispose();
      for (const t of Object.values(templates)) release(t.holder);
    },
  };
}
