// A copy of a page’s ship (or of a model the overlay flies, crossingTraffic.js)
// for the jump’s overlay to draw in its own WebGL context. The page frees its
// ship as it changes under the overlay, so the copy’s materials, geometries
// and pictures are its own as three sees them: its geometries and pictures
// wrappers round the page’s own data, which they share and never copy. The
// page freeing its ship takes nothing from the copy, and the copy freed takes
// nothing from the page, nor leaves this renderer listening on its things.
//
// Two ways to copy a material:
//   - as it is (`same`, a crossing’s ship, rideShip.js): every page a crossing
//     leaves draws on the classic renderer (runtime/backend.js), so its
//     ship’s materials are classic ones this renderer draws too. Each is
//     cloned with the shader patches the page taught it (the house’s shade,
//     lib/three/house.js; the livery’s paint and rim, universe/livery.js; the
//     ink round the Curve’s cruiser, lib/three/ink.js), and the uniforms
//     those patches bring are kept as the page last set them, in the copy’s
//     own: so it is drawn by the same shader, with the same numbers, as the
//     ship you were flying, and nothing the page does after reaches it.
//     `adjust(name, uniform)` is told of each, to turn a direction the page
//     gave in its world into the overlay’s (rideLook.js).
//   - as its classic twin (the traffic, and a node material wherever one
//     comes): its colours, numbers and pictures on a classic material of
//     its kind, its metal kept to what still takes the light with nothing
//     round it to reflect.
//
// The figures a ship carries (the cruiser's Rick and Morty, skinned) are
// posed by bones of the copy's own: a clone shares the page's skeleton,
// whose bones are where the page flies them, so the copy's figures were
// drawn there, off the overlay's screen, and the ship rode through empty.
//
// copyShip(object, { metal, same, adjust }) → { root, length, width, centre,
//   materials, pictures, dispose() } | null
// ownMaterial(m, pictures, metal) → a classic twin | null

import * as THREE from 'three';
import { bankOf } from '../../lib/three/engineBank'; // (the engines' bank: the ship's own, copied with it; and lightImperial's on a Star Destroyer's hull)
import { taughtNozzles, teachNozzles } from '../../lib/three/nozzleGlow';
import { lightImperial } from '../../lib/three/imperial';
import { rampOn } from '../../lib/three/picture';

// a model’s metal looks black with nothing round it to reflect (no
// environment map): kept to where it still takes the light
export const METAL = 0.45;

// the classic twin of each kind of material a ship is made of (a physical
// one drawn as standard: clear coat and sheen are lost in a tunnel). In the
// one picture every lit one is standard: a Lambert or Phong one as rough as
// it was shiny, a toon one with its direct light stepped by its own gradient
// (lib/three/picture.js's rampOn), so its drawn terminator stays and the
// light round it reaches its shade
const CLASSIC = {
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  MeshPhysicalMaterial: THREE.MeshStandardMaterial,
  MeshLambertMaterial: THREE.MeshStandardMaterial,
  MeshPhongMaterial: THREE.MeshStandardMaterial,
  MeshToonMaterial: THREE.MeshStandardMaterial,
  MeshMatcapMaterial: THREE.MeshMatcapMaterial,
  MeshBasicMaterial: THREE.MeshBasicMaterial,
};
// (what makes a material itself, its program’s and its owner’s, not its look;
// the environment map is the page’s renderer’s, made on its own chip)
const SKIP = new Set(['uuid', 'name', 'type', 'userData', 'version', 'defines', 'uniforms', 'envMap', 'transmission']);

// A node material that moves its points in its shader (the line round a
// part, an inverted hull pushed out: lib/three/inkNodes.js) can’t be drawn
// without it: as a classic one it would sit on its hull, flickering.
const shaped = (m) => Boolean(m.positionNode || m.vertexNode || Object.hasOwn(m, 'setupPosition') || Object.hasOwn(m, 'setupPositionView'));

function classicOf(m) {
  if (!m?.isMaterial) return null;
  if (m.isNodeMaterial && shaped(m)) return null;
  return CLASSIC[m.isNodeMaterial ? m.type.replace(/NodeMaterial$/, 'Material') : m.type] ?? null;
}

// a picture of the page’s, as this renderer’s own (the same image, once; a
// render target’s, the page’s chip’s alone, is none)
function pictureOf(t, pictures) {
  if (!t?.isTexture || t.isRenderTargetTexture) return null;
  if (!pictures.has(t)) pictures.set(t, t.clone());
  return pictures.get(t);
}

// drawn see-through from the start so it can fade without a new shader
// mid-jump (whether a material is see-through is part of its program), and
// still writing depth so the hull hides its own far side (a part of light
// added to it, an engine’s glow, keeps its own)
function fadeable(out) {
  out.fog = false;
  out.transparent = true;
  out.depthTest = true;
  if (out.blending === THREE.NormalBlending) out.depthWrite = true;
  return out;
}

// All of the copy is see-through (above), so it is drawn in the order the
// page drew it in another way: what the page drew solid first, then what it
// drew see-through, each part’s renderOrder this much on (GLASS). The page
// draws its solid parts before any glass; drawn in one sort by how far off,
// the cruiser’s dome, which writes depth, was drawn before Rick and Morty sat
// under it and hid them.
export const GLASS = 0.01;

// `m` as a classic material of the copy’s own: its colours, numbers and pictures
export function ownMaterial(m, pictures = new Map(), metal = METAL) {
  const Kind = classicOf(m);
  if (!Kind) return null;
  const out = new Kind();
  for (const key of Object.keys(out)) {
    if (SKIP.has(key) || key.startsWith('is') || key.startsWith('_')) continue;
    const v = m[key];
    const mine = out[key];
    if (v === undefined || typeof v === 'function') continue;
    if (v?.isTexture) out[key] = pictureOf(v, pictures);
    else if (mine && typeof mine === 'object' && typeof mine.copy === 'function' && v && v.constructor === mine.constructor) mine.copy(v);
    else if (v === null || typeof v !== 'object') out[key] = v;
  }
  out.alphaTest = m.alphaTest ?? 0;
  if (m.isMeshLambertMaterial || m.isMeshToonMaterial) out.roughness = 1;
  // (Blinn-Phong's exponent as a GGX roughness: √(2 / (n + 2)))
  if (m.isMeshPhongMaterial) out.roughness = Math.sqrt(2 / ((m.shininess ?? 30) + 2));
  if (m.isMeshToonMaterial) rampOn(out, m.gradientMap ?? true);
  if ('metalness' in out) out.metalness = Math.min(out.metalness, metal);
  return fadeable(out);
}

const PLAIN_BEFORE = THREE.Material.prototype.onBeforeCompile;
const BANK_UNIFORM = /^uBank/;

// A material the page's engines' bank taught (lib/three/engineBank.js), its copy
// taught the same: the page's glow on the copy's nozzles, by the same shader.
// A clone loses the bank's mark (not enumerable): it is put back, and the copy's
// own bank (copyShip's bank.copy) then gives it uniforms of its own.
// (`twin`: a classic twin, made fresh with no patch of the page's, is taught; a clone as the page draws it keeps
// the page's teaching and is given its mark back)
function keepBank(m, out, twin) {
  const t = taughtNozzles(m);
  if (!t || !out) return out;
  if (twin) teachNozzles(out, t.uniforms, t.count, t.frame, { parts: t.parts });
  else Object.defineProperty(out.userData, 'engineBank', { value: t, enumerable: false, configurable: true });
  return out;
}

// a uniform a page’s patch brings, as the copy’s own: its value as the page
// last set it, one copy for every material that shares it
function keptOf(u, kept) {
  if (!kept.uniforms.has(u)) {
    const v = u?.value;
    const value = v?.isTexture ? pictureOf(v, kept.pictures) : typeof v?.clone === 'function' ? v.clone() : Array.isArray(v) ? v.slice() : v;
    kept.uniforms.set(u, { value });
  }
  return kept.uniforms.get(u);
}

// `m` as the page draws it, a clone of its own (above); null for a node material
function sameMaterial(m, kept) {
  if (!m?.isMaterial || m.isNodeMaterial) return null;
  let out;
  try {
    out = m.clone();
  } catch {
    return null; // (a clone copies its userData through JSON: one that won’t go is copied as its twin)
  }
  for (const key of Object.keys(out)) if (m[key]?.isTexture) out[key] = pictureOf(m[key], kept.pictures);
  if (m.isShaderMaterial) {
    for (const [name, u] of Object.entries(m.uniforms ?? {})) if (u?.value?.isTexture) out.uniforms[name].value = pictureOf(u.value, kept.pictures);
  }
  if (m.onBeforeCompile !== PLAIN_BEFORE) {
    const before = m.onBeforeCompile;
    out.onBeforeCompile = function (shader, renderer) {
      const had = new Set(Object.keys(shader.uniforms));
      before.call(this, shader, renderer);
      for (const name of Object.keys(shader.uniforms)) {
        // (the engines' bank's are the copy's own bank's, live: set by its own material, engineBank.js's copy)
        if (had.has(name) || BANK_UNIFORM.test(name)) continue;
        const fresh = !kept.uniforms.has(shader.uniforms[name]);
        const own = keptOf(shader.uniforms[name], kept);
        shader.uniforms[name] = own;
        if (fresh) kept.adjust?.(name, own);
      }
    };
    // (its programs told apart as the page’s are: the key asked of the page’s own)
    const key = m.customProgramCacheKey;
    out.customProgramCacheKey = () => `${key.call(m)}|ride`;
  }
  return fadeable(out);
}

// a geometry of the copy’s own round the page’s data (its attributes, shared)
function shellOf(g) {
  const out = g.isInstancedBufferGeometry ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
  if (g.isInstancedBufferGeometry) out.instanceCount = g.instanceCount;
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  for (const [name, list] of Object.entries(g.morphAttributes)) out.morphAttributes[name] = list;
  out.morphTargetsRelative = g.morphTargetsRelative;
  out.setIndex(g.index);
  for (const { start, count, materialIndex } of g.groups) out.addGroup(start, count, materialIndex);
  out.setDrawRange(g.drawRange.start, g.drawRange.count);
  out.boundingBox = g.boundingBox?.clone() ?? null;
  out.boundingSphere = g.boundingSphere?.clone() ?? null;
  return out;
}

// Each skinned part of the copy bound to the copy's own bones (`root` a
// clone of `source`, its tree in the same order), as they stood when it was
// copied; a part whose bones aren't in the ship is dropped. → its skeletons
export function ownBones(source, root) {
  const twin = new Map();
  const walk = (a, b) => {
    twin.set(a, b);
    a.children.forEach((c, i) => b.children[i] && walk(c, b.children[i]));
  };
  walk(source, root);
  const skeletons = [];
  const lost = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.skeleton) return;
    const bones = o.skeleton.bones.map((b) => twin.get(b));
    if (!bones.length || bones.some((b) => !b?.isObject3D)) {
      lost.push(o);
      return;
    }
    const skeleton = new THREE.Skeleton(bones, o.skeleton.boneInverses.map((m) => m.clone()));
    o.bind(skeleton, o.bindMatrix);
    skeletons.push(skeleton);
  });
  for (const o of lost) o.removeFromParent();
  return skeletons;
}

// The copy: `object`’s tree with what it shows alone (no hidden parts, no
// lights or points or lines of its own; the line round a part only where it
// is drawn as the page draws it), at rest (no bank, no place), its materials,
// geometries and pictures its own. `length` is how long it is along its nose,
// in its own units; `materials` its own, each with the opacity it was made
// with. Null for nothing to show.
export function copyShip(object, { metal = METAL, same = false, adjust = null, kind = null } = {}) {
  if (!object?.isObject3D) return null;
  const root = object.clone(true);
  const skeletons = ownBones(object, root);
  const drop = [];
  root.traverse((o) => {
    if (o === root) return;
    if (o.visible === false || o.isLight || o.isCamera || o.isPoints || o.isLine || o.isSprite || (o.userData?.ink && !same)) drop.push(o);
  });
  for (const o of drop) o.removeFromParent();

  const made = new Map(); // (a material the page shares between parts, copied once)
  const pictures = new Map();
  const kept = { uniforms: new Map(), pictures, adjust };
  const geometries = [];
  const gone = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const own = (m) => {
      if (!made.has(m)) {
        const asDrawn = same ? sameMaterial(m, kept) : null;
        made.set(m, keepBank(m, asDrawn ?? (same && m?.userData?.ink ? null : ownMaterial(m, pictures, metal)), !asDrawn));
      }
      return made.get(m);
    };
    const mats = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
    if (Array.isArray(mats) ? mats.some((m) => !m) : !mats) {
      gone.push(o);
      return;
    }
    const seeThrough = [].concat(o.material).some((m) => m?.transparent);
    o.material = mats;
    o.renderOrder = seeThrough ? GLASS : 0;
    o.geometry = shellOf(o.geometry);
    geometries.push(o.geometry);
    // (the page’s may be shadowed, culled or ordered for its own scene)
    o.castShadow = false;
    o.receiveShadow = false;
    o.frustumCulled = false;
  });
  for (const o of gone) o.removeFromParent();
  // The ship's engines: the page's own bank, copied onto the copy with a thrust
  // of its own (the ride sets it). Its materials are then the bank's copies.
  const source = kind ? null : bankOf(object);
  const bank = source && [...made.values()].some((m) => taughtNozzles(m)) ? source.copy(root) : null;
  if (bank) {
    const drawn = new Set();
    root.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => drawn.add(m)));
    for (const [m, c] of made) if (c && !drawn.has(c)) {
      c.dispose();
      made.delete(m);
    }
    for (const c of drawn) if (c && ![...made.values()].includes(c)) made.set(c, c);
  }
  const materials = [...made.values()].filter(Boolean).map((m) => [m, m.opacity]);
  if (!geometries.length) {
    for (const [m] of materials) m.dispose();
    for (const t of pictures.values()) t.dispose();
    for (const k of skeletons) k.dispose();
    return null;
  }

  root.position.set(0, 0, 0);
  root.quaternion.identity();
  root.scale.set(1, 1, 1);
  root.visible = true;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  // An exhaust mesh must fade and be freed with its ship but never
  // contribute to the box which sets the length of a pass.
  const exhaust = kind && lightImperial(kind, root, { fill: false }); // (the ship you fly, as the map draws it: no fill on its hull, lib/three/imperial.js)
  if (exhaust) {
    exhaust.renderOrder = GLASS;
    materials.push([fadeable(exhaust.material), exhaust.material.opacity]);
    geometries.push(exhaust.geometry);
    if (exhaust.material.map) pictures.set(exhaust.material.map, exhaust.material.map);
  }
  const size = box.getSize(new THREE.Vector3());
  const length = size.z > 1e-6 ? size.z : Math.max(size.x, size.y, 1e-6);
  return {
    root,
    length,
    exhaust,
    bank,
    width: size.x,
    centre: box.getCenter(new THREE.Vector3()),
    materials,
    // (a picture a patch brings is added as its shader is made: asked again, it’s there)
    get pictures() {
      return [...pictures.values()];
    },
    dispose() {
      root.removeFromParent();
      bank?.dispose(); // (its copies are among the materials)
      for (const [m] of materials) m.dispose();
      root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      for (const g of geometries) g.dispose();
      for (const t of pictures.values()) t.dispose();
      for (const k of skeletons) k.dispose(); // (their bone pictures, this renderer's own)
    },
  };
}
