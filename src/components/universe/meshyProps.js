// The universe map's props as Meshy made them (scripts/meshy-universe.mjs:
// public/models/universe/props/<name>.glb), put in place of the shapes built
// in code that stood for them: the loose cargo, a crash's torn hull, the
// meteors and asteroid fields, the mines, and lane 4a's things in space.
//
// Every tier draws the model (the owner's rule: each level draws Ultra's
// picture, made cheaper, never with something left out). It is fetched once
// (lib/three/gltfCache); from mid up warmed ahead (warmProps) so it's usually
// in before it's wanted, and on the low tier only when a mesh asks for it,
// the built shape standing in until then. It takes the mesh's
// place as soon as it is (at once, when it's in already): its geometry fitted
// to the shape it stands in for (centred, its longest side the built one's,
// turned as PROPS says), and its textured material in place of the built
// one, or (`adopt`) its maps laid on the built one, so a material the code
// still drives (a crash's glowing plates, a node material on WebGPU) keeps
// its own settings.
//
// PROPS → { name: { turn, size, look } }: how each model is stood (`turn`, an
//   Euler, before it's fitted), how big beside the built shape (`size`: its
//   longest side, as a share of the built one's), and what its material
//   wants (`look`: { color, albedo, emissive, roughness, metalness, envMapIntensity, fill }:
//   a colour multiplies its map, and `albedo` that again (a map made too dark); an emissive glows
//   the model's own map, that strong; `fill`, the space light's fill in its shade: stone's), or
//   (`paint`, a species: a creature made as a mesh alone) painted in its species' colours
//   (creatureLook.js). The creatures are stood nose to −z and back to +y (their `turn`), so a
//   herd, a pod and a migration face their way alike
// propUrl(name) → its file
// loadProp(name, { loader }) → Promise<{ geometry, material } | null>: the model's one mesh, its
//   transforms baked in, centred, a unit across its longest side (made once a name)
// fitted(geometry, to, { turn, size }) → a copy of the prop's geometry, as big as `to` along its
//   longest side, centred where `to` is
// upgrade(mesh, name, { tier, adopt, free, swim, loader }) → Promise<boolean>: the mesh given the model
//   (false for a mesh marked userData.propGone since, or a file that failed: it
//   keeps its built shape). The old geometry and material are left to their owner, which disposes
//   them as it always has (or freed here, `free`, where they were the mesh's alone); the new ones
//   are the mesh's own, for its owner to dispose as mesh.geometry and mesh.material. `swim`: a
//   creature's swim on its geometry (creatureLook.js), its two weights the mesh's to set each
//   frame (morphTargetInfluences; an instanced mesh's by setMorphAt, its morph texture made here:
//   morphReady(mesh), for a mesh given a swimming geometry anywhere else)
// upgradePart(part, { tier, swapped, loader }) → Promise<boolean>: the same for one of lane 4a's
//   parts (things/shapes.js: { geometry, material, prop, tint }), whose meshes are made from it
//   as they're needed: its geometry and material replaced, swapped(part) called to hand them to
//   the meshes it has, then the old ones freed. A tinted part's tint goes pale, so the
//   instances' colours vary the model's own a little and don't darken it
// propReady(name) → whether its model is in (or failed: then the built shape is its for good);
//   propNow(name) → what came (loadProp's), once it has
// warmProps({ tier, loader, names, now }) → Promise: from mid up (the low tier fetches on demand), once the map has drawn its first
//   frame (lib/afterFirstFrame; `now` at once, a test's), the models that come with an event
//   (WARM: the creatures, the rocks, the cargo, the debris, a fight's wreck) fetched one after
//   another, so what spawns is whole when it's first seen. The first ask for any prop starts it.
//
// A model already in is put in place in the same call that asks for it (upgrade's promise
// settles after, as before), so a mesh made once its model is in is never drawn as the built
// shape first: no stand-in that turns into the model as you look at it. A painted creature is
// given its skin as it's painted (creatureLook.js), and asked for with `swim`, its swim.

import * as THREE from 'three';
import { afterFirstFrame } from '../../lib/afterFirstFrame';
import { loadGLTF } from '../../lib/three/gltfCache';
import { ROCK_FILL } from '../../lib/three/rock';
import { creatureMaterial, paint, skin, skinMaps, swim } from './creatureLook';

const ROCK_LOOK = Object.freeze({ albedo: 3, metalness: 0, fill: ROCK_FILL });

export const PROPS = {
  ore: {},
  // (Meshy's ice came opaque, a white lump: tinted the cold blue of ice that light goes into, and glossier)
  ice: { look: { color: '#cfe4f2', roughness: 0.22, envMapIntensity: 0.6, emissive: 0.08 } },
  canister: { look: { emissive: 0.15 } },
  crystal: { look: { emissive: 0.9 } },
  plate: {},
  // (Meshy's rock came near black, its map's mean 0.05 linear against the belt's stone's 0.18: its
  // albedo raised three times, and stone's light, no metal and the fill in its shade: lib/three/rock.js)
  asteroid: { look: ROCK_LOOK },
  // (the same rocks cut light, for a field of a hundred of them or the belt's thousands)
  asteroidlo: { look: ROCK_LOOK },
  icelo: { look: { color: '#cfe4f2', roughness: 0.22, envMapIntensity: 0.6, emissive: 0.08 } },
  // what a crash throws up that is its planet's own (crashFlavour.js's chunks: tinted by the
  // flake's colour, so made pale or in their own colour); energon and the crystal glow their own map.
  // The Stones' jewel is the Infinity Stones' `gem`, below
  note: {},
  doubloon: {},
  energon: { look: { emissive: 0.9 } },
  blueshard: { look: { emissive: 0.2 } },
  concrete: {},
  comet: {},
  mine: {},
  hauler: { turn: [0, Math.PI / 2, 0] }, // (made nose to -x: brought round to +z, as the built hull's)
  derelict: {}, // (made along x, as the built hulk it stands in for)
  // (the drift whale: made nose to +z)
  creature: { turn: [0, Math.PI, 0], look: { emissive: 0.25 } },
  // the creatures (events/species.js; scripts/meshy-creatures.mjs): the purrgil and the grazer
  // made nose to +z, the ray and the skitter lying flat, nose to +y
  purrgil: { turn: [0, Math.PI, 0], paint: 'purrgil' },
  grazer: { turn: [0, Math.PI, 0] },
  ray: { turn: [-Math.PI / 2, 0, 0], paint: 'ray' },
  skitter: { turn: [-Math.PI / 2, 0, 0], paint: 'skitter' },
  // (a bell up and its tentacles down: drawn by the bloom in its own added light, its bell as
  // wide as the dome it stands in for, so its tentacles hang below)
  jelly: { paint: 'jelly', size: 2.1 },
  // the Infinity Stones' cut stone (infinityStones.js; scripts/meshy-creatures.mjs): made with its
  // table facing +z, stood table up as the built one is; the shape alone, lit by the map's glow
  gem: { turn: [-Math.PI / 2, 0, 0] },
  // what a broken world throws (cataclysm/glow.js's rocks, its own shader on their maps; fetched
  // as the attack sight opens, so not warmed here)
  chunk: {},
  shard: {},
  slab: {},
};
// (each creature's swim, creatureLook.js's SWIM: the drift whale's is the whale's)
const SWIMS = { purrgil: 'purrgil', creature: 'whale', grazer: 'grazer', ray: 'ray', skitter: 'skitter', jelly: 'jelly' };
// what's warmed after the first frame, in this order: what an event brings, smallest and most
// often met first (the lane's haulers stand where they are, fade in as they come near, and are
// fetched then; its outposts, relays, beacons and rigs are built from the hull's kit: things/built.js)
export const WARM = ['purrgil', 'ray', 'skitter', 'jelly', 'grazer', 'creature', 'asteroid', 'asteroidlo', 'ice', 'icelo', 'ore', 'canister', 'crystal', 'plate', 'mine', 'comet', 'derelict'];

export const propUrl = (name) => `/models/universe/props/${name}.glb`;

// (a meshopt file's positions and normals come quantized, as whole numbers scaled by their node:
// baked into floats first, so the node's transform isn't clamped to the integers' range)
const floats = (attr) => {
  if (!attr || attr.array instanceof Float32Array) return attr;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
  return new THREE.BufferAttribute(out, attr.itemSize);
};

const box = new THREE.Box3();
const size = new THREE.Vector3();
const mid = new THREE.Vector3();

// the model's mesh, in the scene's frame, centred, a unit across its longest side
export function fromScene(scene) {
  scene.updateMatrixWorld(true);
  let mesh = null;
  scene.traverse((o) => {
    if (o.isMesh && !mesh) mesh = o;
  });
  if (!mesh) return null;
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(mesh.geometry.attributes)) g.setAttribute(name, name === 'position' || name === 'normal' ? floats(attr) : attr);
  if (mesh.geometry.index) g.setIndex(mesh.geometry.index);
  g.applyMatrix4(mesh.matrixWorld);
  g.computeBoundingBox();
  g.boundingBox.getCenter(mid);
  g.boundingBox.getSize(size);
  g.translate(-mid.x, -mid.y, -mid.z);
  const k = 1 / Math.max(size.x, size.y, size.z, 1e-6);
  g.scale(k, k, k);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return { geometry: g, material: [mesh.material].flat()[0] };
}

const made = new Map(); // name → Promise<{ geometry, material } | null>
const settled = new Map(); // name → { geometry, material } | null, once its promise has settled
export function loadProp(name, { loader } = {}) {
  if (!made.has(name))
    made.set(
      name,
      loadGLTF(propUrl(name), { loader })
        .then((gltf) => (gltf?.scene ? fromScene(gltf.scene) : null))
        .catch(() => null)
        .then((p) => {
          settled.set(name, p);
          // (a painted creature's skin made with it, not on the frame it's first drawn)
          if (p && PROPS[name]?.paint) skinMaps(PROPS[name].paint);
          return p;
        }),
    );
  return made.get(name);
}
export const propReady = (name) => settled.has(name);
// (what came, once it has: the model, or null for a file that failed; undefined while it's coming)
export const propNow = (name) => settled.get(name);
let warming = null;
let startNow = null; // (a warm waiting for the first frame, started at once when one asks for `now`)
export function warmProps({ tier = 'mid', loader, names = WARM, now = false } = {}) {
  if (tier === 'low') return Promise.resolve();
  if (warming) {
    if (now) startNow?.();
    return warming;
  }
  warming = new Promise((done) => {
    let started = false;
    let cancel = null;
    const go = async () => {
      if (started) return;
      started = true;
      cancel?.();
      startNow = null;
      for (const name of names) if (PROPS[name]) await loadProp(name, { loader });
      done();
    };
    // (no page, or a test's stand-in for one that can't be watched: nothing to warm for)
    const page = typeof document !== 'undefined' && typeof document.querySelector === 'function' && typeof MutationObserver === 'function';
    if (now) go();
    else if (page) {
      startNow = go;
      cancel = afterFirstFrame(go);
    } else done();
  });
  return warming;
}
// (for tests: forget what was made)
export const clearProps = () => {
  made.clear();
  settled.clear();
  warming = null;
  startNow = null;
};

const turned = new THREE.Euler();
export function fitted(geometry, to, { turn, size: share = 1 } = {}) {
  const g = geometry.clone();
  if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(turned.set(...turn)));
  g.computeBoundingBox();
  g.boundingBox.getCenter(mid);
  g.translate(-mid.x, -mid.y, -mid.z);
  g.computeBoundingBox();
  const own = g.boundingBox.getSize(size);
  const longest = Math.max(own.x, own.y, own.z, 1e-6);
  to.boundingBox ?? to.computeBoundingBox();
  box.copy(to.boundingBox);
  const want = Math.max(...box.getSize(size).toArray());
  const k = (want * share) / longest;
  g.scale(k, k, k);
  box.getCenter(mid);
  g.translate(mid.x, mid.y, mid.z);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// the model's maps laid on a material of the map's own, that one changed in place (a crash's
// glowing plates, which its code still drives; a node material on WebGPU)
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'];
function adopted(m, from) {
  for (const k of MAPS) if (from[k] && k in m) m[k] = from[k];
  if (m.normalMap) m.normalScale?.copy(from.normalScale ?? new THREE.Vector2(1, 1));
  m.color?.set('#ffffff');
  m.vertexColors = false;
  m.needsUpdate = true;
  return m;
}

function looked(from, look = {}) {
  const m = from.clone();
  m.vertexColors = false;
  for (const k of ['roughness', 'metalness', 'envMapIntensity']) if (look[k] != null) m[k] = look[k];
  if (look.color) m.color.set(look.color);
  if (look.albedo) m.color.multiplyScalar(look.albedo);
  if (look.fill) m.userData.fill = look.fill;
  if (look.emissive) {
    // (it glows its own colours: the lit band, the crystals' light)
    m.emissive = new THREE.Color(1, 1, 1);
    m.emissiveMap = from.emissiveMap ?? from.map;
    m.emissiveIntensity = look.emissive;
  }
  m.needsUpdate = true;
  return m;
}

// (a painted creature's geometry: its colours, its skin's UVs and, asked for, its swim)
function creature(geometry, spec, name, swims) {
  paint(geometry, spec.paint);
  skin(geometry, spec.paint);
  if (swims && SWIMS[name]) swim(geometry, SWIMS[name]);
  return geometry;
}

// (a swimming mesh's weights, a pair: a plain mesh's its morphTargetInfluences; an instanced
// one's a row each in its morph texture, made now for every instance it holds, since three's
// InstancedMesh makes neither and a renderer reads them as soon as the mesh is drawn)
const still = { morphTargetInfluences: [0, 0] };
export function morphReady(mesh) {
  if (!mesh.isInstancedMesh) {
    mesh.updateMorphTargets();
    return mesh;
  }
  mesh.morphTargetInfluences = [0, 0];
  if (!mesh.morphTexture) {
    const n = mesh.count;
    mesh.count = mesh.instanceMatrix.count;
    for (let i = 0; i < mesh.count; i++) mesh.setMorphAt(i, still);
    mesh.count = n;
  }
  return mesh;
}

function swapMesh(mesh, name, p, { adopt, free, swim: swims }) {
  if (!p || mesh.userData.propGone) return false;
  const spec = PROPS[name];
  const old = mesh.geometry;
  mesh.geometry = fitted(p.geometry, old, spec);
  const was = [mesh.material].flat();
  if (spec.paint) {
    creature(mesh.geometry, spec, name, swims);
    mesh.material = creatureMaterial(spec.paint);
  } else {
    if (swims && SWIMS[name]) swim(mesh.geometry, SWIMS[name]);
    mesh.material = adopt ? adopted(was[0], p.material) : looked(p.material, spec.look);
  }
  if (mesh.geometry.morphAttributes.position) morphReady(mesh);
  // (`free`: the built shape was the mesh's alone, so it goes now)
  if (free) {
    old.dispose();
    if (!adopt) for (const m of was) m.dispose();
  }
  mesh.userData.prop = name;
  return true;
}

export async function upgrade(mesh, name, { tier = 'mid', adopt = false, free = false, swim: swims = false, loader } = {}) {
  if (!PROPS[name]) return false;
  warmProps({ tier, loader });
  // (in already: in place now, before the mesh is next drawn)
  if (settled.has(name)) return swapMesh(mesh, name, settled.get(name), { adopt, free, swim: swims });
  const p = await loadProp(name, { loader });
  return swapMesh(mesh, name, p, { adopt, free, swim: swims });
}

function swapPart(part, p, swapped) {
  if (!p || part.gone) return false;
  const spec = PROPS[part.prop];
  const old = [part.geometry, part.material];
  part.geometry = fitted(p.geometry, old[0], spec);
  if (spec.paint) creature(part.geometry, spec, part.prop, false);
  part.material = spec.paint ? creatureMaterial(spec.paint) : looked(p.material, spec.look);
  if (part.tint) part.tint = '#f2f2f2';
  swapped?.(part);
  for (const o of old) o.dispose();
  return true;
}

export async function upgradePart(part, { tier = 'mid', swapped, loader } = {}) {
  const spec = PROPS[part.prop];
  if (!spec) return false;
  warmProps({ tier, loader });
  if (settled.has(part.prop)) return swapPart(part, settled.get(part.prop), swapped);
  return swapPart(part, await loadProp(part.prop, { loader }), swapped);
}
