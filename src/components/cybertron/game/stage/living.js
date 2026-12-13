// What moves on a stage besides the fighting: a robot set on a roof or a
// rock to watch the place (Soundwave), its head on you while you're in its
// sight and sweeping slowly round what it overlooks when you're not; and a
// big flyer going over (Predaking, as a dragon), its wings beating and then
// gliding, its legs tucked back, its tail swaying behind it, its jaws
// opening now and then. Each on the frame's own time, not a frame's worth.
//
//   watcher(figure, { range, seed }) → (t, dt, sim): a bots.js figure,
//     drawn in a draw a material (collapse, below) and culled by a sphere
//     wide enough for its poses (bots.js's cullWide): Soundwave came in 67
//     skinned meshes, a draw each, drawn with the camera turned away
//   flyer(model, { seed }) → (t) → { lift }: a rigged model's bones turned
//     for its flight (nothing, for a model without them); lift (metres) the
//     rise and fall each beat gives it, for the caller to add
//   collapse(model, { cull }) → { before, after, dispose() }: a rigged model that came
//     in a hundred pieces drawn in a few. Its skinned meshes of one material
//     become one mesh, on a skeleton made of every bone and bind they used;
//     a rigid piece hung on a bone joins them, weighted wholly to it. It
//     moves on its bones exactly as it did (the test holds every vertex to
//     where it was). Its meshes are drawn wherever they are unless `cull`
//     (bots.js's cullWide) gives each a sphere for its poses.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rotateWorld } from '../../../../lib/three/ik';
import { wingBeat } from '../bodies';
import { cullWide } from '../bots';

const EYES = 8.4; // (where to look on Optimus: his head, as tall as he stands)

export function watcher(f, { range = 230, seed = 0 } = {}) {
  const at = new THREE.Vector3();
  if (f && !f.standIn) {
    const joined = collapse(f.group, { cull: cullWide });
    const was = f.dispose;
    f.dispose = () => {
      joined.dispose();
      was?.call(f);
    };
  }
  return (t, dt, sim) => {
    if (!f) return;
    const p = sim?.player;
    const g = f.group.position;
    const near = p && !p.dead && Math.hypot(p.x - g.x, p.z - g.z) < range;
    if (near) at.set(p.x, p.y + (p.mode === 'vehicle' ? 2.6 : EYES), p.z);
    else {
      // looking out over the place, slowly one way and the other
      const a = f.group.rotation.y + Math.sin(t * 0.11 + seed) * 0.8;
      at.set(g.x + Math.sin(a) * 80, g.y - 12, g.z + Math.cos(a) * 80);
    }
    f.look?.(at);
    f.update(dt);
  };
}

const named = (m) => {
  const bones = [];
  m.traverse((o) => o.isBone && bones.push(o));
  // (a node's name loses its dots as it's loaded: wing.l.001 is wingl001)
  return (re) => bones.filter((b) => re.test(b.name));
};
const bump = (k) => (k > 0 && k < 1 ? Math.sin(Math.PI * k) : 0);

export function flyer(m, { seed = 0 } = {}) {
  const find = named(m);
  const wing = (side) => [find(new RegExp(`^wing\\.?${side}_\\d+$`, 'i')), find(new RegExp(`^wing\\.?${side}\\.?001_\\d+$`, 'i')), find(new RegExp(`^wing\\.?${side}\\.?002_\\d+$`, 'i'))].map((l) => l[0]).filter(Boolean);
  const L = wing('l');
  const R = wing('r');
  const legs = find(/^(front|back)leg\.?[lr]_\d+$/i);
  const tail = find(/^Bone\.?0(0[7-9]|1[0-3])_\d+$/i);
  const neck = find(/^Bone\.?00[1-5]_\d+$/i);
  const jaw = find(/^jaw_\d+$/i)[0] ?? null;
  const all = [...L, ...R, ...legs, ...tail, ...neck, ...(jaw ? [jaw] : [])];
  const rest = all.map((b) => b.quaternion.clone());
  const q = new THREE.Quaternion();
  const F = new THREE.Vector3();
  const U = new THREE.Vector3();
  const S = new THREE.Vector3();
  const AMP = [0.5, 0.22, 0.16]; // root to tip: the tips trailing a little
  return (t) => {
    if (!L.length && !R.length) return { lift: 0 };
    all.forEach((b, i) => b.quaternion.copy(rest[i]));
    m.updateWorldMatrix(true, false);
    m.getWorldQuaternion(q);
    F.set(0, 0, 1).applyQuaternion(q);
    U.set(0, 1, 0).applyQuaternion(q);
    S.set(1, 0, 0).applyQuaternion(q); // (its left)
    const w = wingBeat(t, { seed });
    // each segment a beat behind the one before, so the wing waves; held
    // a little down from how it's modelled through the beat
    for (const [side, chain] of [
      [1, L],
      [-1, R],
    ])
      chain.forEach((b, k) => {
        const f = k ? wingBeat(t - 0.11 * k, { seed }).flap : w.flap;
        rotateWorld(b, F, side * (f * AMP[k] - (k ? 0 : 0.12 * w.env)));
      });
    for (const b of legs) rotateWorld(b, S, 0.55); // (tucked back for flight)
    tail.forEach((b, i) => {
      rotateWorld(b, U, Math.sin(t * 1.15 - i * 0.6 + seed) * 0.055);
      rotateWorld(b, S, -w.lift * 0.025);
    });
    neck.forEach((b) => {
      rotateWorld(b, U, Math.sin(t * 0.43 + seed) * 0.045);
      rotateWorld(b, S, w.lift * 0.02);
    });
    // now and then a roar
    if (jaw) rotateWorld(jaw, S, 0.42 * bump((((t + seed * 3) % 13) + 13) % 13 / 1.7));
    return { lift: w.lift * 1.4 };
  };
}

// what a merged piece keeps: enough to be lit, textured and skinned
const KEPT = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];

// A geometry's copy with only what's kept, an index, and its skin as plain
// numbers (a file may hold the weights as normalised bytes), each bone it
// names renamed by `slot(i)`. `bone`: a rigid piece's, every vertex wholly
// on that slot.
function plain(source, slot, bone = -1) {
  const src = source.attributes;
  const n = src.position.count;
  const idx = new Uint16Array(n * 4);
  const wgt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    if (bone >= 0) {
      idx[i * 4] = bone;
      wgt[i * 4] = 1;
      continue;
    }
    for (let k = 0; k < 4; k++) {
      const w = src.skinWeight.getComponent(i, k);
      wgt[i * 4 + k] = w;
      idx[i * 4 + k] = w > 0 ? slot(src.skinIndex.getComponent(i, k)) : 0;
    }
  }
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) if (src[name]) g.setAttribute(name, src[name].clone());
  g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4));
  g.setIndex(source.index ? source.index.clone() : Array.from({ length: n }, (_, i) => i));
  return g;
}

export function collapse(model, { cull = null } = {}) {
  model.updateMatrixWorld(true);
  const skinned = [];
  const rigid = [];
  model.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || Object.keys(o.geometry?.morphAttributes ?? {}).length) return;
    (o.isSkinnedMesh ? skinned : rigid).push(o);
  });
  const before = skinned.length + rigid.length;
  if (!skinned.length) return { before, after: before, dispose() {} };
  // One mesh a material, on a skeleton made for it: every (bone, bind) a
  // piece used is a slot in it. A file's meshes each bind the same bones
  // their own way (and a mesh's own bind matrix is folded in), so the same
  // bone may stand in several slots; a vertex keeps its place and its
  // weights and is only told its bones' new numbers.
  const groups = new Map();
  const groupOf = (o) => {
    const key = `${o.material.uuid}|${KEPT.filter((a) => a.startsWith('skin') || o.geometry.attributes[a]).join()}`;
    if (!groups.has(key)) groups.set(key, { material: o.material, parts: [], from: [], bones: [], inverses: [], at: new Map() });
    return groups.get(key);
  };
  const slotIn = (g, bone, inverse) => {
    const key = `${bone.uuid}|${inverse.elements.map((e) => e.toFixed(5)).join()}`;
    if (!g.at.has(key)) {
      g.at.set(key, g.bones.length);
      g.bones.push(bone);
      g.inverses.push(inverse);
    }
    return g.at.get(key);
  };
  for (const s of skinned) {
    const g = groupOf(s);
    const seen = new Map();
    g.parts.push(
      plain(s.geometry, (i) => {
        if (!seen.has(i)) seen.set(i, slotIn(g, s.skeleton.bones[i], new THREE.Matrix4().multiplyMatrices(s.skeleton.boneInverses[i], s.bindMatrix)));
        return seen.get(i);
      }),
    );
    g.from.push(s);
  }
  // a rigid piece hung on a bone: wholly on that bone, bound where it hangs
  for (const r of rigid) {
    let b = r.parent;
    while (b && !b.isBone) b = b.parent;
    if (!b) continue;
    const g = groupOf(r);
    g.parts.push(plain(r.geometry, null, slotIn(g, b, new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(r.matrixWorld))));
    g.from.push(r);
  }
  const made = [];
  let after = before;
  for (const g of groups.values()) {
    const geometry = g.parts.length > 1 ? mergeGeometries(g.parts) : null;
    g.parts.forEach((p) => p.dispose());
    if (!geometry) continue;
    const mesh = new THREE.SkinnedMesh(geometry, g.material);
    mesh.bind(new THREE.Skeleton(g.bones, g.inverses), new THREE.Matrix4());
    mesh.frustumCulled = false; // (its box is the pose it was bound in)
    mesh.castShadow = g.from[0].castShadow;
    mesh.receiveShadow = g.from[0].receiveShadow;
    model.add(mesh);
    if (cull) {
      mesh.updateMatrixWorld(true);
      cull(mesh);
    }
    made.push(geometry, mesh.skeleton);
    after -= g.parts.length - 1;
    // the pieces it replaces: gone, or (one that carries others) left in
    // the tree and out of every camera's sight
    for (const o of g.from) {
      if (o.children.length) o.layers.disableAll();
      else o.parent?.remove(o);
    }
  }
  model.updateMatrixWorld(true);
  return {
    before,
    after,
    dispose() {
      for (const x of made) x.dispose();
    },
  };
}
