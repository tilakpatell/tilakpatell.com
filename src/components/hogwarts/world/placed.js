// The grounds’ hero props where the films put them (world/heroes.js): Hagrid’s
// hut at the forest’s edge below the castle, its door turned to the castle;
// the Whomping Willow alone on its slope; the three greenhouses in a row by
// the lawn, their doors to the castle; the stone circle on its knoll at the
// wooden bridge’s far end, a ring of standing stones each turned and sized
// its own way; Hogsmeade station on its platform up the lake’s arm. Each is
// loaded through the world’s loader at the cut the tier asks and stood on
// the ground; what the walk goes round is each one’s footprint.
//
//   PLACED: [{ model, at: [x, z], yaw, s?, box?: [w, d] (along the model’s own x and z) | r, y?, solid?, cast?, mirror? }] (pure: where each stands)
//   flatten(scene) → [{ geometry, material }] a model as a mesh a material
//   ringOf(at, n, r, seed) → [{ at, yaw, s, tilt }] a ring of stones (pure)
//   createPlaced({ load, tier, ground, onMesh }) → { group, colliders: [{ kind, at, … }], ready, near(x, z), standing(model), dispose() }
//     standing(model): whether any of that model is drawn now (its LOD at a level with something in it)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { dot, float, fract, max, mix, positionWorld, sin, smoothstep, texture, uv, vec3 } from 'three/tsl';
import { HEROES, fileOf, tierFor } from './heroes';
import { wear } from '../../../lib/three/coreNodes';
import { loadScan } from '../../../lib/three/scansNodes';
import { placeById } from '../rules/places';
import { partById } from './castle/plan';
import { STATION_MODELS } from './grounds/station';
import { towersAt } from './grounds/pitch';

const at = (id) => placeById(id).at;
const E = Math.PI / 2;
// (a one-texel picture: what a worn scan reads until its maps are in)
const blank = (r, g = r, b = r) => {
  const t = new THREE.DataTexture(Uint8Array.from([r, g, b, 255]), 1, 1);
  t.minFilter = t.magFilter = THREE.LinearFilter; // (nearest is unfilterable: no sampler for .grad())
  t.needsUpdate = true;
  return t;
};

// What a placed model's materials are on load: its maps read sharply at a slant (16 taps), and a pane of glass
// (the Express's windows, the boats' lamps) is no metal, seen through, and glossy: the exports left it rough or
// at the metal's full strength, and it drew as a dark plate. Done once a material (a shared one is left as it is).
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
const finish = (material) => {
  if (!material || material.userData.placedFinished) return material;
  material.userData.placedFinished = true;
  for (const k of MAPS) {
    const t = material[k];
    if (t && t.anisotropy !== 16) {
      t.anisotropy = 16;
      t.needsUpdate = true;
    }
  }
  if (/glass/i.test(material.name ?? '')) {
    material.metalness = 0;
    material.transparent = true;
    material.roughness = Math.min(material.roughness ?? 0.1, 0.12);
    material.metalnessMap = null;
    material.roughnessMap = null;
    material.needsUpdate = true;
  }
  return material;
};

// a ring of `n` stones round `at`, `r` metres out, each its own turn, height
// and lean, from a seed (so the circle is the same at every visit)
export function ringOf([cx, cz], n, r, seed = 5) {
  let a = seed >>> 0 || 1;
  const rnd = () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    const rr = r * (0.94 + rnd() * 0.12);
    return { at: [cx + Math.cos(t) * rr, cz + Math.sin(t) * rr], yaw: rnd() * Math.PI * 2, s: 0.75 + rnd() * 0.45, tilt: (rnd() - 0.5) * 0.12 };
  });
}

// The greenhouses’ row (their middle at the place’s, a gap of 22 m), each
// turned so its length runs north–south and its door end faces the castle
const [GX, GZ] = at('greenhouses');
const BOATHOUSE = partById('boathouse');
// (y: a height of its own where it isn’t the ground’s; solid: false where what the walk goes round is another file’s;
// reach: metres within which it is fetched, where that is nearer than LOAD_AT: the boathouse is under its cliff,
// out of sight from the lawns)
export const PLACED = [
  // (its door, on the model’s front, to the door’s place: the hut’s middle a little behind it)
  { model: 'hagrid-hut', at: [at('hut')[0] - 6.4, at('hut')[1]], yaw: E, solid: false },
  { model: 'willow', at: at('willow'), yaw: 0.7, solid: false },
  // (the third is walked into: its walls are castle/plan.js’s)
  ...[-22, 0, 22].map((dx) => ({ model: 'greenhouse', at: [GX + dx, GZ - 1], yaw: E, box: [24, 12], solid: dx !== 0, glass: true, cast: false })),
  ...ringOf(at('stone-circle'), 11, 10).map((p) => ({ model: 'standing-stone', ...p, r: 0.9 })),
  // the boathouse at the cliff’s foot, its boat arch to the lake, its slip running back to the stair’s foot
  { model: 'boathouse', at: [BOATHOUSE.at[0], BOATHOUSE.at[1] + 2], y: -0.35, yaw: 0, box: [12, 18], solid: false, mirror: true, reach: 200 },
  // the pitch’s towers, one in each gap between its stands (too far apart and too many to cast: `cast: false`)
  ...towersAt().map((t) => ({ model: 'stand', at: t.at, yaw: t.yaw, r: 4.2, cast: false })),
  // the first-years’ boats, moored along the jetty by the boathouse (castle/plan.js’s), each a little its own way
  ...[
    [-31.4, 66, 0.12],
    [-35.7, 70, 3.2],
    [-31.3, 74.5, -0.1],
    [-35.8, 78, 3.0],
  ].map(([x, z, yaw]) => ({ model: 'boat', at: [x, z], y: -0.12, yaw, solid: false, cast: false, reach: 200 })),
  // the station’s house behind its platform, and the Express at it (grounds/station.js’s frame)
  { model: 'station', at: [STATION_MODELS.house.at[0], STATION_MODELS.house.at[2]], y: STATION_MODELS.house.at[1], yaw: STATION_MODELS.house.yaw, solid: false },
  { model: 'express-engine', at: [STATION_MODELS.engine.at[0], STATION_MODELS.engine.at[2]], y: STATION_MODELS.engine.at[1], yaw: STATION_MODELS.engine.yaw, solid: false },
  ...STATION_MODELS.coaches.map((c) => ({ model: 'express-coach', at: [c.at[0], c.at[2]], y: c.at[1], yaw: c.yaw, solid: false })),
];

// metres from a prop its light cut takes over (three’s LOD switches it as it draws)
export const NEAR = 70;
// metres from a prop past which it is not drawn at all (the haze has it by then)
export const GONE = 320;
// metres from a model’s place within which it is fetched
export const LOAD_AT = 330;
// and within which its middle cut is fetched to stand in front of its light one
export const CLOSE = 150;
// and a set of them (the pitch’s towers, the greenhouses, the carriages, the stones), from its middle
export const GONE_SET = 320;
// (a tenth of a level’s distance either side of it before the level changes back: a model at its distance
// blinked as the walk bobbed the eye over it)
const BAND = 0.1;

// A model as a mesh a material: its parts baked where they stand and merged by the material they wear, so
// a carriage of ninety parts is the two or three draws its materials are. (An attribute not every part has
// is let go, so the merge never fails on one.)
// A glasshouse’s model paints its glass and its iron in one picture: the glass is the pale of it, the iron
// the dark. Its material again with the pale let through, so the benches and the plants inside are seen
// through the panes and the frame stays solid. (What is inside is drawn before it, being solid.)
const glazedOf = new WeakMap();
// `fine` (mid and up): the iron painted, catching a highlight, rusting at its feet (`base`, the ground's height
// there); the glass a little dirty, more so low down and in the corners where the rain leaves it, and glossy
// where it is clean, so it gives back the sky.
export function glazed(material, { fine = false, base = 0 } = {}) {
  if (!material?.map) return material;
  if (glazedOf.has(material)) return glazedOf.get(material);
  const m = new MeshStandardNodeMaterial();
  for (const k of ['map', 'roughnessMap', 'metalnessMap', 'normalMap']) m[k] = material[k] ?? null;
  m.color.copy(material.color);
  // (the model lights its panes from within at full strength whatever the hour, and across the lake at dusk
  // the glasshouses were the brightest thing on a dark shore: none of that. The glass takes the scene’s light,
  // bright at noon and dark at night, like everything round it)
  m.emissive.setScalar(0);
  m.roughness = material.roughness ?? 1;
  m.metalness = material.metalness ?? 0;
  m.side = THREE.DoubleSide;
  m.transparent = true;
  // (its depth is written: the lake, drawn after it, showed through a glasshouse that wrote none)
  m.depthWrite = true;
  // (the pale of the glass is in the picture the model glowed with: read as its colour instead, so the
  // day’s light makes it pale and the night leaves it dark)
  const paint = texture(material.map, uv()).rgb;
  const tint = material.emissiveMap ? max(paint, texture(material.emissiveMap, uv()).rgb.mul(0.85)) : paint;
  m.colorNode = tint;
  const pale = smoothstep(0.3, 0.55, dot(tint, vec3(0.3, 0.5, 0.2)));
  m.opacityNode = mix(float(1), float(0.34), pale);
  if (fine) {
    const p = positionWorld;
    const up = p.y.sub(base);
    // (grime: heavier toward the sills, in soft patches a pane or two across, and drawn down in runs)
    const patch = sin(p.x.mul(0.9).add(sin(p.z.mul(1.3)).mul(1.7))).mul(sin(p.z.mul(0.7).add(p.y.mul(0.4)))).mul(0.5).add(0.5);
    const runs = fract(sin(p.x.add(p.z).mul(23.1)).mul(437.5)).mul(smoothstep(2.5, 0, up));
    const grime = smoothstep(3, 0.2, up).mul(0.55).add(patch.mul(0.3)).add(runs.mul(0.2)).clamp(0, 1);
    // (the iron: its paint a deeper green with the light on its edges, and rust coming through a hand up from the ground)
    const rust = smoothstep(0.45, 0.05, up).mul(patch.mul(0.6).add(0.4));
    const iron = mix(tint.mul(0.85), vec3(0.24, 0.12, 0.05), rust);
    const glass = mix(tint, tint.mul(vec3(0.78, 0.74, 0.62)), grime.mul(0.6));
    // (the model's doorways are painted pure black, a flat hole in the gable: there, an oak door of boards, its
    // grain run up them; the iron is a green, so only the doors are this dark)
    const doorway = smoothstep(0.05, 0.02, max(tint.r, max(tint.g, tint.b)));
    const board = fract(p.x.add(p.z).mul(5.5));
    const oak = vec3(0.12, 0.07, 0.035).mul(smoothstep(0, 0.08, board).mul(smoothstep(1, 0.92, board)).mul(0.35).add(0.65)).mul(sin(p.y.mul(31).add(p.x.mul(7))).mul(0.06).add(1));
    m.colorNode = mix(mix(iron, oak, doorway), glass, pale);
    m.opacityNode = mix(float(1), float(0.3).add(grime.mul(0.25)), pale);
    m.roughnessNode = mix(mix(float(0.42), float(0.85), rust), mix(float(0.06), float(0.5), grime), pale);
    m.metalnessNode = mix(float(0.25), float(0), pale);
  }
  m.name = `${material.name}:glazed`;
  glazedOf.set(material, m);
  return m;
}

const floats = (a) => {
  const f = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
  return new THREE.BufferAttribute(f, a.itemSize);
};
export function flatten(scene) {
  scene.updateMatrixWorld(true);
  const by = new Map();
  scene.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh) return;
    const g = m.geometry.clone();
    // (a cut’s positions are packed as integers the part’s own matrix unpacks: as plain floats first, or
    // baking that matrix into them clamps the whole part away)
    for (const k of ['position', 'normal', 'tangent']) {
      const a = g.attributes[k];
      if (a && (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.normalized)) g.setAttribute(k, floats(a));
    }
    g.applyMatrix4(m.matrixWorld);
    if (!by.has(m.material)) by.set(m.material, []);
    by.get(m.material).push(g);
  });
  const out = [];
  for (const [material, list] of by) {
    const shared = Object.keys(list[0].attributes).filter((k) => list.every((g) => g.attributes[k] && g.attributes[k].itemSize === list[0].attributes[k].itemSize));
    const indexed = list.every((g) => g.index);
    const same = list.map((g) => {
      const h = indexed ? g : g.toNonIndexed();
      for (const k of Object.keys(h.attributes)) if (!shared.includes(k)) h.deleteAttribute(k);
      h.morphAttributes = {};
      return h;
    });
    // (parts packed differently, a quantised uv beside a float one: each such attribute as plain floats)
    for (const k of shared) {
      const kinds = new Set(same.map((g) => `${g.attributes[k].array.constructor.name}:${g.attributes[k].normalized}:${g.attributes[k].isInterleavedBufferAttribute ? 1 : 0}`));
      if (kinds.size === 1 && !same[0].attributes[k].isInterleavedBufferAttribute) continue;
      for (const g of same) g.setAttribute(k, floats(g.attributes[k]));
    }
    const geometry = same.length === 1 ? same[0] : mergeGeometries(same, false);
    for (const g of [...list, ...same]) if (g !== geometry) g.dispose();
    if (geometry) out.push({ geometry, material });
  }
  return out;
}

export function createPlaced({ load, tier = 'high', ground, onMesh = () => {} }) {
  const group = new THREE.Group();
  group.name = 'hogwarts:placed';
  const shadows = tier !== 'low';
  let gone = false;
  // (the fine cuts on ultra only: on high a prop is drawn by the view, the shadows’ cascades and the
  // lake’s mirror, and its middle cut near and its light one far keep the frame inside its 1.4
  // million triangles; on low the light one always)
  const nearCut = (name) => tierFor(name, tier === 'ultra' ? 'ultra' : tier === 'low' ? 'low' : 'mid');
  const farCut = (name) => tierFor(name, 'low');
  // (on low the pitch’s towers are left out, a hundred and sixty thousand triangles of them; so are the
  // greenhouses and the boathouse, which low’s castle, the far cut, already draws in the kit’s own light shapes;
  // and everything else is fetched and drawn from nearer by)
  const low = tier === 'low';
  const LEFT_OUT = new Set(['stand', 'greenhouse', 'boathouse']);
  const here = low ? PLACED.filter((p) => !LEFT_OUT.has(p.model)) : PLACED;
  const models = [...new Set(here.map((p) => p.model))];
  const frame = (p) => {
    const [x, z] = p.at;
    const o = new THREE.Object3D();
    o.position.set(x, p.y ?? ground(x, z) - 0.05, z);
    o.rotation.set(p.tilt ?? 0, p.yaw ?? 0, 0, 'YXZ');
    o.scale.setScalar(p.s ?? 1);
    o.updateMatrix();
    return o.matrix;
  };
  const made = [];
  // A bare model (its shape only, world/heroes.js’s `bare`) painted as its note says: the ground’s scan
  // of its `paint` role worn over it by world position, so each of a ring of stones is its own rock and
  // no tile shows. It wore its one flat colour and nothing else, and a ring of stones close to read as
  // dark cut-outs on the grass. The scans are the ones the ground and the Willow’s bark already hold
  // (one cache, lib/three/coreNodes): no byte more. On low its flat colour, as before.
  const painted = new Map(); // model → its material
  const paintOf = (name, material) => {
    const spec = HEROES[name];
    if (low || !spec?.bare || !spec.paint) return material;
    if (painted.has(name)) return painted.get(name);
    const [r, g, b] = spec.bare;
    const STAND = { map: blank(146), normalMap: blank(128, 128, 255) };
    const m = wear(new MeshStandardNodeMaterial({ color: new THREE.Color(r, g, b), roughness: 0.95, metalness: 0 }), STAND, { metres: spec.paint.metres, strength: 0.95, normal: 1, mean: 0.78 });
    loadScan(spec.paint.role).then((got) => {
      const u = m.userData.core;
      if (!got || !u || gone) return;
      u.uCoreMap.value = got.map;
      if (got.normalMap) u.uCoreNormal.value = got.normalMap;
    });
    painted.set(name, m);
    return m;
  };
  const dress = (m, { cast = true, mirror = true } = {}) => {
    m.castShadow = shadows && cast;
    m.receiveShadow = shadows;
    if (mirror) onMesh(m);
    return m;
  };
  // A model is fetched when you first come within LOAD_AT metres of where one of it stands, not when the
  // world opens: the station and the Express, the hut and the stones are no part of the first download.
  const fetchModel = (name) => {
    const mine = here.filter((q) => q.model === name);
    const many = mine.length > 2;
    // (the light cut alone to begin with: the middle cut is fetched when you come close, fetchNear below)
    const cuts = [farCut(name)];
    return Promise.all(cuts.map((c) => Promise.resolve(load(fileOf(name, c))).catch(() => null)))
      .then((got) => {
        if (gone || !got[0]?.scene) return;
        const flat = got.map((g) => (g?.scene ? flatten(g.scene) : null));
        for (const f of flat) for (const part of f ?? []) part.material = finish(paintOf(name, part.material));
        // (a glasshouse’s panes are seen through)
        if (mine[0].glass) for (const f of flat) for (const part of f ?? []) part.material = glazed(part.material, { fine: tier !== 'low', base: ground(mine[0].at[0], mine[0].at[1]) });
        for (const f of flat) for (const part of f ?? []) made.push(part.geometry);
        // (a model stood many times, the stones: its light cut, a mesh a material instanced, a draw however many)
        if (many) {
          // (the set under one LOD at its middle, so past GONE_SET metres from it none of it is drawn)
          const mid = mine.reduce((a, p) => [a[0] + p.at[0] / mine.length, a[1] + p.at[1] / mine.length], [0, 0]);
          const set = new THREE.LOD();
          set.position.set(mid[0], ground(mid[0], mid[1]), mid[1]);
          const back = new THREE.Matrix4().makeTranslation(-set.position.x, -set.position.y, -set.position.z);
          const near = new THREE.Group();
          for (const { geometry, material } of flat[0]) {
            const inst = new THREE.InstancedMesh(geometry, material, mine.length);
            mine.forEach((p, i) => inst.setMatrixAt(i, back.clone().multiply(frame(p))));
            inst.instanceMatrix.needsUpdate = true;
            inst.computeBoundingSphere();
            near.add(dress(inst, { cast: mine.length < 8 && mine[0].cast !== false, mirror: false }));
          }
          set.addLevel(near, 0);
          set.addLevel(new THREE.Object3D(), low ? GONE_SET * 0.45 : GONE_SET, BAND);
          group.add(set);
          drawnBy(name).push(set);
          return;
        }
        for (const p of mine) {
          const lod = new THREE.LOD();
          lod.applyMatrix4(frame(p));
          flat.forEach((f, i) => {
            if (!f) return;
            const o = new THREE.Group();
            // (only the near cut casts: the cascades reach sixty metres, and the light cut would be drawn
            // into each of them for a shadow no one is near enough to see; only the light cut is mirrored)
            for (const { geometry, material } of f) o.add(dress(new THREE.Mesh(geometry, material), { cast: i === 0, mirror: Boolean(p.mirror) && i === flat.length - 1 }));
            lod.addLevel(o, 0);
          });
          // (and past GONE metres nothing: the station is not drawn from the castle, nor the hut from the pitch)
          lod.addLevel(new THREE.Object3D(), low ? GONE * 0.5 : GONE, BAND);
          group.add(lod);
          stood.push({ name, p, lod });
          drawnBy(name).push(lod);
        }
        if (nearCut(name) !== farCut(name)) closer.add(name);
      })
      .catch(() => null);
  };
  // the middle cut of a model you have come close to: fetched then, and put in front of its light cut
  // (which draws from NEAR metres out, as before). From the lawn the boathouse’s and the Willow’s were
  // two megabytes of the first download for cuts no one was within a furlong of.
  const stood = [];
  const closer = new Set();
  // every LOD of a model, by its name: what standing() reads
  const drawn = new Map();
  const drawnBy = (name) => drawn.get(name) ?? (drawn.set(name, []), drawn.get(name));
  const fetchNear = (name) =>
    Promise.resolve(load(fileOf(name, nearCut(name))))
      .then((gltf) => {
        if (gone || !gltf?.scene) return;
        const flat = flatten(gltf.scene);
        for (const part of flat) {
          made.push(part.geometry);
          part.material = finish(paintOf(name, part.material));
        }
        for (const { p, lod } of stood.filter((q) => q.name === name)) {
          const o = new THREE.Group();
          for (const { geometry, material } of flat) o.add(dress(new THREE.Mesh(geometry, p.glass ? glazed(material, { fine: tier !== 'low', base: ground(p.at[0], p.at[1]) }) : material), { cast: true, mirror: false }));
          lod.levels[0].distance = NEAR;
          lod.levels[0].hysteresis = BAND;
          lod.addLevel(o, 0);
          // (the light cut casts nothing once the near one is there to)
          lod.levels[1].object.traverse((m) => m.isMesh && (m.castShadow = false));
        }
      })
      .catch(() => null);
  const waiting = new Set(models);
  const loading = [];
  const near = (x, z, within) => {
    for (const name of [...waiting]) {
      if (!here.some((p) => p.model === name && Math.hypot(p.at[0] - x, p.at[1] - z) < Math.min(within, p.reach ?? Infinity))) continue;
      waiting.delete(name);
      loading.push(fetchModel(name));
    }
    for (const name of [...closer]) {
      if (!here.some((p) => p.model === name && Math.hypot(p.at[0] - x, p.at[1] - z) < CLOSE)) continue;
      closer.delete(name);
      loading.push(fetchNear(name));
    }
  };
  // what the walk goes round: a box turned with each, or a circle
  // (what is left out on low still stands in the far cut, all but the towers: its footprint stays)
  const colliders = (low ? PLACED.filter((p) => p.model !== 'stand') : PLACED).filter((p) => p.solid !== false).map((p, i) => (p.box ? { id: `placed-${i}`, kind: 'box', at: p.at, w: p.box[0] * (p.s ?? 1), d: p.box[1] * (p.s ?? 1), turn: p.yaw ?? 0 } : { id: `placed-${i}`, kind: 'circle', at: p.at, r: (p.r ?? 1) * (p.s ?? 1) }));
  return {
    group,
    colliders,
    // (what has been fetched so far)
    get ready() {
      return Promise.all(loading);
    },
    // each frame’s where-you-are (grounds.js): what has come into reach is fetched
    near: (x, z) => near(x, z, low ? LOAD_AT * 0.5 : LOAD_AT),
    // (the level an LOD shows is chosen as it is drawn, so this is the last frame’s: a frame of both, never a gap)
    standing: (model) => (drawn.get(model) ?? []).some((lod) => lod.getCurrentLevel() < lod.levels.length - 1),
    dispose() {
      gone = true;
      // (the merged geometry is this file’s; the models’ materials are the loader’s, shared)
      for (const g of made) g.dispose();
      for (const m of painted.values()) m.dispose();
      group.removeFromParent();
    },
  };
}
