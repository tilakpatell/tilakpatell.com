// Hogwarts character templates and individually animated figures. Roles without a dedicated
// mesh share an authored Hogwarts body and its matching locomotion clips.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createAnimator } from '../../../lib/three/animator';
import { faceAhead, forFigure, heading, restOf } from '../../../lib/three/clipLibrary';
import { inkHull } from '../../../lib/three/inkNodes';
import { registerSpeaker } from '../play/speakers';
import { creased, facing } from './normals';
import { even } from './skin';
import { createDress, dressOf, fitOf } from './dress';
import { ghostMaterial } from './ghostly';
import { TRIM, houseOf, recolour } from './house';
import { headOf, lifted } from './cloth';
import { lit } from './eyes';
import CAST from '../../../../public/models/hogwarts/cast/cast.json';

const OWN = '/models/hogwarts/cast';
const LOCO = ['idle', 'walk', 'run'];
const INK = 0.012;

// The school's own students (round ten, made from words: scripts/hogwarts-cast-figures.mjs), the
// bodies the crowd, the other players and you are drawn from, each by a stable seed. The books'
// three leads are only ever themselves (their own named roles), never a face in the crowd.
export const STUDENTS = Object.freeze(['student-a', 'student-b', 'student-c', 'student-d', 'student-e', 'student-f']);
const MADE = STUDENTS.filter((n) => Object.hasOwn(CAST.figures, n));
// the bodies a crowd of students is made of: the six, as many as have shipped
export const CROWD = Object.freeze(MADE.length ? MADE : ['harry', 'ron', 'hermione']);
// a seed's student: a seat's index, a player's id hashed (mixed first, so neighbouring seats differ)
export function studentFor(seed) {
  let h = Math.imul((Number(seed) | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return CROWD[((h ^ (h >>> 16)) >>> 0) % CROWD.length];
}

export const STAND_IN = {
  firstyear: studentFor(0),
  student: studentFor(1),
  student2: studentFor(2),
  student3: studentFor(3),
  student4: studentFor(4),
  // (named in the lines but with no figure of their own: a student of the school's, never a lead's likeness)
  neville: CROWD[0],
  malfoy: CROWD[CROWD.length - 1],
  prefect: CROWD[Math.min(2, CROWD.length - 1)],
  nick: 'filch',
  friar: 'hagrid',
  greylady: 'pince',
  baron: 'snape',
  peeves: 'ron',
  elf: 'flitwick',
  lupin: 'filch',
  sinistra: 'mcgonagall',
  trelawney: 'sprout',
  binns: 'flitwick',
  babbling: 'pince',
  vector: 'hooch',
  burbage: 'rosmerta',
  pomfrey: 'sprout',
};

// how tall each stands (the films’ as the site reads them; the students at an eleven-year-old’s)
export const HEIGHTS = { hagrid: 2.6, flitwick: 0.95, elf: 0.9, firstyear: 1.38, student: 1.5, harry: 1.42, ron: 1.5, hermione: 1.4, neville: 1.42, malfoy: 1.45, peeves: 1.2, dumbledore: 1.88, snape: 1.86, mcgonagall: 1.74, lupin: 1.82, sinistra: 1.8, trelawney: 1.64, binns: 1.6, babbling: 1.55, vector: 1.77, burbage: 1.68, pomfrey: 1.62 };
export const heightOf = (name) => HEIGHTS[name] ?? (STUDENTS.includes(name) ? CAST.figures[name]?.height : null) ?? (/^student/.test(name) ? 1.5 : 1.78);

const templates = new Map();
// (the three cuts: the middle one on high and mid, the low one on low, the
// fine one kept for ultra. On high the fine cut was twice the triangles for a
// figure a few hundred pixels tall, the staff at the high table 115,000 of a
// room’s 800,000, and its seated cloth is the least whole of the three)
export const cutFor = (rt) => ({ ultra: 'hq', high: 'mid', mid: 'mid', low: 'lo' })[rt?.quality?.tier ?? 'high'] ?? 'mid';

// bare: the body alone, none of its own clips (a crowd bakes the library's, fetched once for every body,
// where its own idle, walk and run were three files a body before the veil lifted); cut: a cut other than
// the tier's (a crowd's far and distant places are cut from the small one: crowd.js)
export function loadFigure(name, rt, { bare = false, cut = null } = {}) {
  const body = Object.hasOwn(CAST.figures, name) ? name : STAND_IN[name] ?? CROWD[0];
  const entry = CAST.figures[body];
  const model = (cut && entry?.cuts?.[cut]) || cutOf(entry, rt?.quality?.tier);
  const key = bare ? `${model}|bare` : model;
  if (templates.has(key)) return templates.get(key);
  const files = [model, ...(bare ? [] : LOCO.map((clip) => entry.clips[clip]))];
  const load = async (file) => file ? rt?.assets?.gltf?.(`${OWN}/${file}`) : null;
  const p = Promise.all(files.map((file) => load(file).catch(() => null)))
    .then(([g, ...clips]) => made(body, g, clips, entry, { bare }))
    .then((tpl) => tpl && Object.assign(tpl, { file: model }))
    .catch(() => null);
  templates.set(key, p);
  p.then((tpl) => !tpl && templates.get(key) === p && templates.delete(key));
  return p;
}

// Lane B’s cut for the device’s detail (cutFor’s rule): hq on ultra, the plain one on high and mid, lo on low
export const cutOf = (entry, tier = 'high') => (entry?.cuts ? (entry.cuts[cutFor({ quality: { tier } })] ?? entry.cuts.mid ?? null) : null);

async function made(name, g, files, entry = null, { bare = false } = {}) {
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
  // (its black cloth lifted to a charcoal that shows its folds, once a picture: cloth.js; and its eyes lit: eyes.js)
  // (and its hair, the triangles bound to the head, lifted less and warmer: the rig is what tells hair from robe)
  const pictures = new Map(); // map → the skinned meshes painted with it
  scene.traverse((o) => o.isMesh && o.material?.map && pictures.set(o.material.map, [...(pictures.get(o.material.map) ?? []), o]));
  for (const [map, meshes] of pictures) liftCloth(map, meshes);
  scene.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  // (Lane B gives the hips’ height that stands a clip’s soles on the floor: the bone’s own sinks them a little)
  const hipsY = entry?.hipsY ?? hips.position.y;
  const rest = restOf(scene);
  const own = {};
  LOCO.forEach((c, i) => {
    const a = files[i]?.animations?.[0];
    if (a) own[c] = a;
  });
  // (a figure of the shared rig without its own walk takes the library’s, fitted to its hips)
  // (a bare body takes its library clips as its crowd asks for them, never the three here)
  if (!bare && LOCO.some((clip) => !own[clip])) {
    const key = `hogwarts:${name}`;
    const got = await Promise.all(LOCO.map((c) => own[c] ?? forFigure(c, { hipsY, up, key, rest }).catch(() => null)));
    LOCO.forEach((c, i) => {
      if (!own[c] && got[i]) own[c] = got[i];
    });
  }
  if (!bare && !own.idle && !own.walk) return null;
  if (own.walk) faceAhead(own, up);
  const box = new THREE.Box3().setFromObject(scene);
  const ground = box.isEmpty() ? 0 : box.min.y;
  const crown = scene.getObjectByName('head_end') ?? scene.getObjectByName('Head');
  const top = (crown ? crown.getWorldPosition(new THREE.Vector3()).y : box.max.y) - ground;
  if (!(top > 0.1)) return null;
  // (a bare body faces where Meshy's own walks do, straight ahead: their hips' twist is 0.01 to 0.03, measured;
  // without it the library would fetch a walk of its own only to read its heading)
  return { name, scene, own, up, hipsY, rest, ahead: own.walk ? heading(own.walk, up) : bare ? 0 : null, top, ground, height: entry?.height ?? null };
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

// A figure's own material: the model's, and on mid and up a cloth's sheen over it, the soft
// light wool and serge catch where they turn from you (the sky on a shoulder's edge, a lamp
// along a sleeve), which a plain matte doesn't have. Low keeps the model's own, as cheap as it was.
const SHEEN = { sheen: 1, sheenRoughness: 0.75, sheenColor: new THREE.Color(0.2, 0.22, 0.26) };
function clothed(m, tier) {
  if (tier === 'low' || !m?.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m.clone();
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  p.defines = { STANDARD: '', PHYSICAL: '' }; // (the standard's copy leaves its own)
  p.sheen = SHEEN.sheen;
  p.sheenRoughness = SHEEN.sheenRoughness;
  p.sheenColor.copy(SHEEN.sheenColor);
  return p;
}

// A body’s picture with its black cloth lifted (cloth.js), in place: the template’s own
// texture takes the lifted copy, so every figure, every dye and the crowd’s paint start from it
function hairOf(meshes, width, height) {
  let mask = null;
  for (const o of meshes) {
    const geo = o.geometry;
    const uv = geo?.attributes.uv;
    const sj = geo?.attributes.skinIndex;
    const sw = geo?.attributes.skinWeight;
    const bones = o.skeleton?.bones;
    if (!o.isSkinnedMesh || !uv || !sj || !sw || !bones) continue;
    const head = new Set(bones.map((b, i) => (/head/i.test(b.name) ? i : -1)).filter((i) => i >= 0));
    if (!head.size) continue;
    const flat = new Float32Array(uv.count * 2);
    const joints = new Uint16Array(sj.count * 4);
    const weights = new Float32Array(sw.count * 4);
    for (let i = 0; i < uv.count; i++) {
      flat[i * 2] = uv.getX(i);
      flat[i * 2 + 1] = uv.getY(i);
      for (let k = 0; k < 4; k++) {
        joints[i * 4 + k] = sj.getComponent(i, k);
        weights[i * 4 + k] = sw.getComponent(i, k);
      }
    }
    const m = headOf(width, height, flat, geo.index?.array ?? null, joints, weights, head);
    if (!mask) mask = m;
    else for (let i = 0; i < m.length; i++) mask[i] |= m[i];
  }
  return mask;
}

function liftCloth(map, meshes = []) {
  const img = map?.image;
  if (!img || map.userData.lifted || typeof document === 'undefined') return;
  try {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height);
    const hair = hairOf(meshes, c.width, c.height);
    // (a light in each eye first, while the eyes are still their own black: eyes.js)
    data.data.set(lifted(lit(data.data, c.width), { hair }));
    // (kept for the house dye: the hair is never the trim, whatever its colour)
    if (hair) map.userData.hair = hair;
    g.putImageData(data, 0, 0);
    map.image = c;
    map.userData.lifted = true;
    map.needsUpdate = true;
  } catch {
    // (a picture the canvas can’t read: as painted)
  }
}

// A body’s picture in a house’s trim (house.js), made once a picture and a
// house and shared by every figure that wears it; null where there is
// nothing to change (Gryffindor’s own, a body with no trim, no canvas).
const dyed = new Map(); // `${texture.uuid}|${house}` → Texture
function dyedMap(map, body, house) {
  const h = houseOf(house);
  if (!map?.image || !h || h === 'gryffindor' || !TRIM[body] || typeof document === 'undefined') return null;
  const key = `${map.uuid}|${h}`;
  if (dyed.has(key)) return dyed.get(key);
  let out = null;
  try {
    const img = map.image;
    const w = img.width;
    const hgt = img.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = hgt;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, w, hgt);
    const keep = map.userData.hair?.length === w * hgt ? map.userData.hair : null;
    data.data.set(recolour(data.data, h, { ...TRIM[body], width: w, keep }));
    g.putImageData(data, 0, 0);
    out = new THREE.CanvasTexture(c);
    for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel', 'anisotropy', 'magFilter', 'minFilter', 'generateMipmaps']) out[k] = map[k];
    out.needsUpdate = true;
  } catch {
    out = null;
  }
  dyed.set(key, out);
  return out;
}

export const forgetFigures = () => {
  // (the dyed pictures stay: a figure still standing, yours, wears one, and there are four at most a cut)
  templates.clear();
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

export function figure(name, { rt = null, height = null, seed = 0, ink = (rt?.quality?.tier ?? 'high') !== 'low', material: given = null, house = null, speaker = null } = {}) {
  // (a teacher who is a ghost wears the ghosts’ stuff unless told otherwise: Binns)
  const ghosted = !given && dressOf(name)?.ghost ? [] : null;
  const material = given ?? (ghosted ? () => ghosted[ghosted.push(ghostMaterial([0.82, 0.86, 0.95])) - 1] : null);
  if (ghosted) ink = false;
  const group = new THREE.Group();
  group.name = `hogwarts:${name}`;
  let st = null;
  let want = { base: null, speed: 0, side: 0 };
  let shownBase = null;
  let gone = false;
  let unregister;
  // (a clip played or a look held: someone speaking, kept at full rate on screen by a room’s budget)
  let playing = 0;
  let looking = false;
  const ready = loadFigure(name, rt).then((tpl) => {
    if (!tpl || gone) return false;
    const model = cloneSkinned(tpl.scene);
    const materials = new Set();
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = material ? material(o.material) : clothed(o.material, rt?.quality?.tier ?? 'high');
      // (a student in their own house’s trim: house.js)
      const dye = !material && house ? dyedMap(o.material.map, tpl.name, house) : null;
      if (dye) o.material.map = dye;
      if (!material) {
        if ('roughness' in o.material) o.material.roughness = 0.85;
        if ('metalness' in o.material) o.material.metalness = 0;
      }
      materials.add(o.material);
      o.castShadow = !material;
    });
    // (the height asked for, else Lane B’s for its figure, else the cast’s as this lane reads it)
    const k = (height ?? (name === tpl.name ? tpl.height : null) ?? heightOf(name)) / Math.max(tpl.top, 1e-3);
    model.scale.setScalar(k);
    model.position.y = -tpl.ground * k;
    group.add(model);
    if (ink && !material) {
      materials.add(inkHull(model, INK / k));
      model.traverse((o) => {
        if (o.userData.ink) o.geometry = hullOf(o.geometry);
      });
    }
    const anim = createAnimator(model, { clips: tpl.own, hipsY: tpl.hipsY, up: tpl.up, rest: tpl.rest, key: `hogwarts:${name}:${k.toFixed(2)}`, seed, unit: k });
    const strides = anim.loco?.strides ?? {};
    // (what a teacher with no figure of their own wears over the body that stands in, fitted to it as it
    // stands: dress.js. Measured once a body and a height, posed as the clips stand it)
    let dress = null;
    // (one with a figure of their own, made since, wears what it was made in: the dress is for a stand-in)
    if (dressOf(name) && tpl.name !== name) {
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
    if (speaker) unregister = registerSpeaker(rt, group, speaker, [0, (height ?? heightOf(name)) * 0.75, 0]);
    return true;
  });
  const frame = { forward: new THREE.Vector3(), up: new THREE.Vector3() };
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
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
      if (!st) return Promise.resolve('cut');
      playing++;
      const done = st.anim.play(clip, { layer: 'full', ...opts });
      const over = () => playing--;
      done.then(over, over);
      return done;
    },
    look(target, opts) {
      looking = Boolean(target);
      st?.anim.look(target, opts);
    },
    // how high its hips stand over its feet as it is posed now, in its own frame (null until
    // loaded): a seat that carries it (a broom) is put under them, whatever the clip sits it at
    hipsHeight() {
      const hips = st?.model.getObjectByName('Hips');
      if (!hips) return null;
      hips.updateWorldMatrix(true, false);
      return group.worldToLocal(at.setFromMatrixPosition(hips.matrixWorld)).y;
    },
    // a bone of its rig by name ('RightHand'…), once it has loaded: what it carries hangs from it
    bone(name) {
      return st?.model.getObjectByName(name) ?? null;
    },
    // budget: the room’s (cast/budget.js), turned over once a step: a figure out of view keeps its
    // last pose, one far off is posed every second or fourth frame; with none, every frame
    tick(dt, budget = null) {
      if (!st) return;
      const base = want.base && !LOOPS.has(want.base) ? want.base : null;
      if (base !== shownBase) {
        shownBase = base;
        st.anim.base(base, { fade: 0.4 });
      }
      const speed = base ? 0 : want.speed;
      const side = base ? 0 : want.side;
      const pace = Math.hypot(speed, side);
      const motion = { move: moveFor(pace, st.walkV, st.runV), speed, side, turn: base ? 0 : (want.turn ?? 0), down: 0, air: 0 };
      st.anim.locomote(motion);
      st.anim.update(dt, { lodRate: budget ? budget.rate(group, height ?? heightOf(name), playing > 0 || looking) : 1 });
      group.getWorldQuaternion(q);
      frame.forward.set(0, 0, 1).applyQuaternion(q);
      frame.up.set(0, 1, 0).applyQuaternion(q);
      st.anim.after(dt, motion, frame);
      st.t += dt;
      st.dress?.place(self, base ?? want.base, pace, st.t);
    },
    dispose() {
      gone = true;
      unregister?.();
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
