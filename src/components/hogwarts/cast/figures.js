// The castle’s people as figures on the site’s shared skeleton (the
// design’s §4.10): loaded through the runtime’s asset cache, walked and sat
// and made to cheer on the library’s clips (lib/three/animator.js,
// clipLibrary.js), the house’s ink line round each above low. Lane B makes
// the cast (public/models/hogwarts/cast/<name>.glb, listed in cast.json);
// until a name is in that list it is stood in by one of Middle-earth’s cast,
// one line a name below, so the swap is a line deleted, never a figure
// drawn in code.
//
//   STAND_IN: { name: middle-earth figure }    HEIGHTS: { name: metres }
//   manifest(rt) → Promise<{ name: entry }>  (Lane B’s cast.json’s figures: height, cuts, clips, hipsY; or {})
//   cutOf(entry, tier) → the file of Lane B’s cut for the tier (hq on high, the plain on mid, lo on low)
//   heightOf(name) → metres
//   loadFigure(name, rt) → Promise<template | null>
//   figure(name, { rt, height, seed, ink, material }) → { group, ready, set({ base, speed }),
//     play(clip, opts), look(target), bone(name), tick(dt), dispose() }
//     base: a looping state in place of locomotion ('sit.idle', 'lantern', 'cast.idle'…) or null;
//     speed: metres a second over the ground; material(m) → a material in place of each of its own (the ghosts)
//   forgetFigures(): the templates let go, as the world goes

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createAnimator } from '../../../lib/three/animator';
import { faceAhead, forFigure, heading } from '../../../lib/three/clipLibrary';
import { inkHull } from '../../../lib/three/inkNodes';
import { creased, facing } from './normals';
import { even } from './skin';
import { createDress, dressOf, fitOf } from './dress';
import { ghostMaterial } from './ghostly';

// (Lane B’s folder, which has nothing in it until its first figures land: built
// here from its parts so the pack check doesn’t ask the install for a folder
// with no files; the lane that adds them adds the folder to pack.js)
const OWN = ['', 'models', 'hogwarts', 'cast'].join('/');
const ME = '/models/middleearth/cast';
const LOCO = ['idle', 'walk', 'run'];
const INK = 0.012;

// (the stand-ins for the Hogwarts cast: each line goes once Lane B’s figure of that name is in cast.json)
export const STAND_IN = {
  harry: 'frodo',
  ron: 'pippin',
  hermione: 'rosie',
  neville: 'sam',
  malfoy: 'merry',
  student: 'hobbit',
  student2: 'sam',
  student3: 'merry',
  student4: 'rosie',
  firstyear: 'frodo',
  dumbledore: 'gandalfwhite',
  mcgonagall: 'galadriel',
  snape: 'aragorn',
  hagrid: 'gimli',
  flitwick: 'bilbo',
  sprout: 'rosie',
  hooch: 'eowyn',
  pince: 'arwen',
  filch: 'butterbur',
  nick: 'theoden',
  friar: 'butterbur',
  greylady: 'galadriel',
  baron: 'boromir',
  peeves: 'pippin',
  elf: 'goblin',
  // (the rest of the staff: a body under the robes, hats and things dress.js builds for each)
  lupin: 'faramir',
  sinistra: 'arwen',
  trelawney: 'galadriel',
  binns: 'bilbo',
  babbling: 'rosie',
  vector: 'eowyn',
  burbage: 'arwen',
  pomfrey: 'rosie',
};

// how tall each stands (the films’ as the site reads them; the students at an eleven-year-old’s)
export const HEIGHTS = { hagrid: 2.6, flitwick: 0.95, elf: 0.9, firstyear: 1.38, student: 1.5, harry: 1.42, ron: 1.5, hermione: 1.4, neville: 1.42, malfoy: 1.45, peeves: 1.2, dumbledore: 1.88, snape: 1.86, mcgonagall: 1.74, lupin: 1.82, sinistra: 1.8, trelawney: 1.64, binns: 1.6, babbling: 1.55, vector: 1.77, burbage: 1.68, pomfrey: 1.62 };
export const heightOf = (name) => HEIGHTS[name] ?? (/^student/.test(name) ? 1.5 : 1.78);

// the bodies a crowd of students is made of (Lane B’s house students, once made)
export const CROWD = ['student', 'student2', 'student3', 'student4'];

let listed = null;
export function manifest(rt) {
  if (!listed)
    listed = Promise.resolve(typeof fetch === 'function' ? fetch(`${OWN}/cast.json`) : null)
      .then((r) => (r?.ok ? r.json() : {}))
      .then((j) => {
        // (Lane B writes { about, figures: { name: { height, cuts, clips, hipsY, tint } } };
        // a list of { name, file } is read too)
        const list = Array.isArray(j) ? j : Array.isArray(j?.figures) ? j.figures : null;
        if (list) return Object.fromEntries(list.filter((e) => e?.name).map((e) => [e.name, e]));
        if (j?.figures && typeof j.figures === 'object') return j.figures;
        return j && typeof j === 'object' ? j : {};
      })
      .catch(() => ({}));
  void rt;
  return listed;
}

const templates = new Map();
// (the three cuts: the middle one on high and mid, the low one on low, the
// fine one kept for ultra. On high the fine cut was twice the triangles for a
// figure a few hundred pixels tall, the staff at the high table 115,000 of a
// room’s 800,000, and its seated cloth is the least whole of the three)
export const cutFor = (rt) => ({ ultra: 'hq', high: 'mid', mid: 'mid', low: 'lo' })[rt?.quality?.tier ?? 'high'] ?? 'mid';

export function loadFigure(name, rt) {
  if (templates.has(name)) return templates.get(name);
  const p = manifest(rt)
    .then((list) => {
      const own = list[name];
      if (own) return { model: `${OWN}/${cutOf(own, rt?.quality?.tier) ?? own.file ?? `${name}.glb`}`, clips: LOCO.map((c) => (own.clips?.[c] ? `${OWN}/${own.clips[c]}` : null)), entry: own };
      const me = STAND_IN[name] ?? 'hobbit';
      return { model: `${ME}/${me}.glb`, clips: LOCO.map((c) => `${ME}/${me}-${c}.glb`), entry: null };
    })
    .then(({ model, clips, entry }) => Promise.all([model, ...clips].map((u) => (u ? Promise.resolve(rt?.assets?.gltf?.(u)).catch(() => null) : null))).then((files) => [entry, ...files]))
    .then(([entry, g, ...files]) => made(name, g, files, entry))
    .catch(() => null);
  templates.set(name, p);
  p.then((t) => !t && templates.get(name) === p && templates.delete(name));
  return p;
}

// Lane B’s cut for the device’s detail (cutFor’s rule): hq on ultra, the plain one on high and mid, lo on low
export const cutOf = (entry, tier = 'high') => (entry?.cuts ? (entry.cuts[cutFor({ quality: { tier } })] ?? entry.cuts.mid ?? null) : null);

async function made(name, g, files, entry = null) {
  const scene = g?.scene;
  const hips = scene?.getObjectByName('Hips');
  if (!hips?.parent) return null;
  // (its normals made again, smooth to a crease, once, in the model as loaded: normals.js says why)
  scene.traverse((o) => {
    const g = o.geometry;
    const nrm = g?.attributes.normal;
    if (!g?.index || !nrm || g.userData.creased) return;
    const pos = g.attributes.position;
    const flat = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      flat[i * 3] = pos.getX(i);
      flat[i * 3 + 1] = pos.getY(i);
      flat[i * 3 + 2] = pos.getZ(i);
    }
    const made = creased(flat, g.index.array);
    // (back into the model’s own packed normals: a byte an axis is enough for a toy’s paint)
    for (let i = 0; i < nrm.count; i++) if (made[i * 3] || made[i * 3 + 1] || made[i * 3 + 2]) nrm.setXYZ(i, made[i * 3], made[i * 3 + 1], made[i * 3 + 2]);
    nrm.needsUpdate = true;
    g.userData.creased = true;
    // (and its skin’s cliffs worn down, so a coat sat down in is not pulled into spikes: skin.js)
    const sj = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    if (!o.isSkinnedMesh || !sj || !sw) return;
    const joints = new Uint16Array(sj.count * 4);
    const weights = new Float32Array(sw.count * 4);
    for (let i = 0; i < sj.count; i++)
      for (let k = 0; k < 4; k++) {
        joints[i * 4 + k] = sj.getComponent(i, k);
        weights[i * 4 + k] = sw.getComponent(i, k);
      }
    if (!even(flat, g.index.array, joints, weights, { bones: o.skeleton.bones.length })) return;
    for (let i = 0; i < sj.count; i++) {
      sj.setXYZW(i, joints[i * 4], joints[i * 4 + 1], joints[i * 4 + 2], joints[i * 4 + 3]);
      sw.setXYZW(i, weights[i * 4], weights[i * 4 + 1], weights[i * 4 + 2], weights[i * 4 + 3]);
    }
    sj.needsUpdate = true;
    sw.needsUpdate = true;
  });
  scene.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  // (Lane B gives the hips’ height that stands a clip’s soles on the floor: the bone’s own sinks them a little)
  const hipsY = entry?.hipsY ?? hips.position.y;
  const own = {};
  LOCO.forEach((c, i) => {
    const a = files[i]?.animations?.[0];
    if (a) own[c] = a;
  });
  // (a figure of the shared rig without its own walk takes the library’s, fitted to its hips)
  if (!own.idle || !own.walk) {
    const key = `hogwarts:${name}`;
    const got = await Promise.all(LOCO.map((c) => forFigure(c, { hipsY, up, key }).catch(() => null)));
    LOCO.forEach((c, i) => {
      if (!own[c] && got[i]) own[c] = got[i];
    });
  }
  if (!own.idle && !own.walk) return null;
  if (own.walk) faceAhead(own, up);
  const box = new THREE.Box3().setFromObject(scene);
  const ground = box.isEmpty() ? 0 : box.min.y;
  const crown = scene.getObjectByName('head_end') ?? scene.getObjectByName('Head');
  const top = (crown ? crown.getWorldPosition(new THREE.Vector3()).y : box.max.y) - ground;
  if (!(top > 0.1)) return null;
  return { name, scene, own, up, hipsY, ahead: own.walk ? heading(own.walk, up) : null, top, ground, height: entry?.height ?? null };
}

// A skinned mesh’s reach: a sphere round it as it stands, grown to hold it
// sat, reaching or mid-stride (its bones turn inside the figure; what
// carries it across the ground is its group). Measured once a geometry, as
// first posed, and shared by every figure and hull drawn from it.
const REACH = 1.8;
function reachOf(o) {
  const g = o.geometry;
  if (g.userData.reach) return g.userData.reach;
  if (!o.isSkinnedMesh) {
    if (!g.boundingSphere) g.computeBoundingSphere();
    return g.boundingSphere;
  }
  o.computeBoundingSphere();
  const s = o.boundingSphere;
  if (!s || !(s.radius > 0) || !Number.isFinite(s.radius)) return null;
  const reach = s.clone();
  reach.radius *= REACH;
  g.userData.reach = reach;
  if (g.userData.hull) g.userData.hull.userData.reach = reach;
  return reach;
}

// The geometry a figure’s ink hull draws: the figure’s own vertices, without
// the triangles folded under their neighbours (normals.js’s `facing` says
// why). Made once a geometry and kept on it, so every clone’s hull shares it.
function hullOf(g) {
  if (g.userData.hull) return g.userData.hull;
  const pos = g.attributes.position;
  const ink = g.attributes.inkNormal;
  if (!g.index || !ink) return g;
  const flat = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    flat[i * 3] = pos.getX(i);
    flat[i * 3 + 1] = pos.getY(i);
    flat[i * 3 + 2] = pos.getZ(i);
  }
  const hull = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) hull.setAttribute(name, g.attributes[name]);
  hull.setIndex(new THREE.BufferAttribute(facing(flat, ink.array, g.index.array), 1));
  hull.boundingSphere = g.boundingSphere;
  hull.boundingBox = g.boundingBox;
  if (g.userData.reach) hull.userData.reach = g.userData.reach;
  g.userData.hull = hull;
  return hull;
}

export const forgetFigures = () => {
  templates.clear();
  listed = null;
};

const LOOPS = new Set(['idle', 'walk', 'run']);

// locomotion.js reads `move` as idle under 0.04, the walk all there from 0.3,
// the run coming in from 0.55 and all there at 0.9 (Middle-earth’s castRules
// has the same sums; a world reads another’s only through its face, so here they are)
const ease01 = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
export function moveFor(speed, walk, run) {
  const v = Math.abs(Number.isFinite(speed) ? speed : 0);
  const w = walk > 0 ? walk : 1;
  const r = run > w ? run : w * 1.6;
  if (v < 1e-3) return 0;
  if (v < w * 0.35) return 0.3 * ease01(v / (w * 0.35));
  if (v < w * 1.25) return 0.3 + 0.25 * ((v - w * 0.35) / (w * 0.9));
  const top = Math.max(r * 0.9, w * 1.25 + 1e-3);
  if (v < top) return 0.55 + 0.45 * ease01((v - w * 1.25) / (top - w * 1.25));
  return 1;
}

export function figure(name, { rt = null, height = null, seed = 0, ink = (rt?.quality?.tier ?? 'high') !== 'low', material: given = null } = {}) {
  // (a teacher who is a ghost wears the ghosts’ stuff unless told otherwise: Binns)
  const ghosted = !given && dressOf(name)?.ghost ? [] : null;
  const material = given ?? (ghosted ? () => ghosted[ghosted.push(ghostMaterial([0.82, 0.86, 0.95])) - 1] : null);
  if (ghosted) ink = false;
  const group = new THREE.Group();
  group.name = `hogwarts:${name}`;
  let st = null;
  let want = { base: null, speed: 0 };
  let shownBase = null;
  let gone = false;
  const ready = loadFigure(name, rt).then((tpl) => {
    if (!tpl || gone) return false;
    const model = cloneSkinned(tpl.scene);
    const materials = new Set();
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = material ? material(o.material) : o.material.clone();
      if (!material) {
        if ('roughness' in o.material) o.material.roughness = 0.85;
        if ('metalness' in o.material) o.material.metalness = 0;
      }
      materials.add(o.material);
      o.castShadow = !material;
    });
    // (the height asked for, else Lane B’s for its figure, else the cast’s as this lane reads it)
    const k = (height ?? tpl.height ?? heightOf(name)) / Math.max(tpl.top, 1e-3);
    model.scale.setScalar(k);
    model.position.y = -tpl.ground * k;
    group.add(model);
    if (ink && !material) {
      materials.add(inkHull(model, INK / k));
      model.traverse((o) => {
        if (o.userData.ink) o.geometry = hullOf(o.geometry);
      });
    }
    const anim = createAnimator(model, { clips: tpl.own, hipsY: tpl.hipsY, up: tpl.up, key: `hogwarts:${name}:${k.toFixed(2)}`, seed, unit: k });
    const strides = anim.loco?.strides ?? {};
    // (what a teacher with no figure of their own wears over the body that stands in, fitted to it as it
    // stands: dress.js. Measured once a body and a height, posed as the clips stand it)
    let dress = null;
    if (dressOf(name)) {
      anim.update(0);
      const key = `fit:${k.toFixed(3)}`;
      tpl[key] ??= fitOf(group, model);
      dress = createDress(name, { fit: tpl[key], tier: rt?.quality?.tier ?? 'high', seed, material: material ? () => material({}) : null });
    }
    if (dress) group.add(dress.group);
    st = { model, anim, materials, dress, walkV: strides.walk?.speed ?? 0.9 * k, runV: strides.run?.speed ?? 2.6 * k, t: 0 };
    anim.update(0);
    // (out of the frame, out of the draw, in every pass: a skinned mesh’s own bounds don’t
    // follow its pose, so each is given a sphere wide enough for any pose it takes)
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.boundingSphere = reachOf(o);
      o.frustumCulled = Boolean(o.boundingSphere);
    });
    return true;
  });
  const frame = { forward: new THREE.Vector3(), up: new THREE.Vector3() };
  const q = new THREE.Quaternion();
  const self = {
    group,
    ready,
    get loaded() {
      return Boolean(st);
    },
    set(next) {
      want = { ...want, ...next };
    },
    play(clip, opts = {}) {
      return st ? st.anim.play(clip, { layer: 'full', ...opts }) : Promise.resolve('cut');
    },
    look(target, opts) {
      st?.anim.look(target, opts);
    },
    // a bone of its rig by name ('RightHand'…), once it has loaded: what it carries hangs from it
    bone(name) {
      return st?.model.getObjectByName(name) ?? null;
    },
    tick(dt) {
      if (!st) return;
      const base = want.base && !LOOPS.has(want.base) ? want.base : null;
      if (base !== shownBase) {
        shownBase = base;
        st.anim.base(base, { fade: 0.4 });
      }
      const speed = base ? 0 : want.speed;
      const motion = { move: moveFor(speed, st.walkV, st.runV), speed, side: 0, turn: 0, down: 0, air: 0 };
      st.anim.locomote(motion);
      st.anim.update(dt);
      group.getWorldQuaternion(q);
      frame.forward.set(0, 0, 1).applyQuaternion(q);
      frame.up.set(0, 1, 0).applyQuaternion(q);
      st.anim.after(dt, motion, frame);
      st.t += dt;
      st.dress?.place(self, base ?? want.base, speed, st.t);
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      if (!st) return;
      st.anim.dispose();
      st.dress?.dispose();
      for (const m of st.materials) m.dispose?.();
      for (const m of ghosted ?? []) m.dispose();
      // (and each mesh says it has gone: the renderer keeps a record of an object in every pass
      // it was drawn in, and a shadow pass’s is tied to the light’s material and the template’s
      // geometry, neither of which goes with the figure. Its bones’ texture with it.)
      const bones = new Set();
      st.model.traverse((o) => {
        if (!o.isMesh) return;
        if (o.skeleton) bones.add(o.skeleton);
        o.dispatchEvent({ type: 'dispose' });
      });
      for (const b of bones) b.dispose();
      st = null;
    },
  };
  return self;
}
