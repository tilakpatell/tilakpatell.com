// The school as a crowd (the design’s §4.10 and §4.14): the Great Hall’s
// four tables full, the station’s platform streaming with students. A few
// hundred skinned figures, each with its own mixer, would cost a frame; so
// each body is cut down once (meshoptimizer’s edge collapse, from three’s
// libraries: the skin’s weights and the uvs ride along, so a figure
// across a hall keeps its face with a fifth of its triangles), posed through
// a clip of the library, a handful of moments of it baked into still meshes
// (the skin applied on the CPU), and the crowd drawn instanced: one mesh a body
// and a clip, its moments morph targets, every place reading its own moment
// of the clip from the instance morph texture (blended between the two
// nearest, at its own pace and offset), so a table breathes and shifts and
// nobody moves in unison, and nothing is swapped a frame. A table cheers by
// moving its places onto the cheer’s mesh. Each place is drawn from one of
// three cuts by how far it is from the eye: near (its picture), far, and
// distant (half the far one’s triangles), the finer two baked when first wanted.
//
//   decimate(geometry, cell) → geometry   (pure geometry: the clusters of a
//     cell, each a vertex at their mean, a seam’s two sides kept apart by
//     their uv, the triangles that collapse dropped)
//   bakePose(root) → geometry: every skinned mesh under root as posed now, merged, in root’s frame
//   createCrowd({ rt, spots, bodies, clips, tier }) → { group, ready, cheer(match, seconds), move(spots), set({ visible }), step(dt), info(), dispose() }
//     move(spots): the places moved where `spots` (by index) now are: a boat’s crew carried with it
//   prebake(rt, bodies, clips, { tier, sit }): the far bakes begun ahead of the crowd that wants them
//   forgetCrowds(): the shared bakes let go, as the world goes
//     spots: [{ at: [x, y, z], yaw, body?, tag?, house?, sit? }] (y: the seat’s top, or the floor’s;
//     house, else a tag that names one: the place's trim in its house's colour, the hall's tables)
//     clips: { idle, cheer } library names (the seated ones: 'sit.idle', 'sit.cheer')
//     cheer(match, seconds): the places whose tag `match` returns true cheer for a while

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { Fn, dot, float, instanceIndex, int, ivec2, max, min, mix, pow, select, smoothstep, texture, textureLoad, vec3, vec4, vertexColor } from 'three/tsl';
import { forFigure } from '../../../lib/three/clipLibrary';
import { heightOf, loadFigure, studentFor } from './figures';
import { creased } from './normals';
import { colours } from './paint';
import { CRIMSON_LINEAR, GOLD_SHADE, TRIM, trimPairLinear } from './house';

export async function cut(geometry, triangles, { permissive = true } = {}) {
  const index = geometry.index;
  const have = index ? index.count / 3 : geometry.attributes.position.count / 3;
  if (!index || have <= triangles) return geometry;
  await MeshoptSimplifier.ready;
  const pos = geometry.attributes.position;
  const n = pos.count;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) positions.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
  // (the normals and the uvs weigh in, so a collapse that would smear the
  // face or tear the shading costs more; ‘Permissive’ lets it cross a uv
  // seam when it must: Meshy’s atlases are in many islands, and locked
  // seams stopped the cut at twice the triangles asked)
  const nrm = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  const stride = (nrm ? 3 : 0) + (uv ? 2 : 0);
  const attrs = new Float32Array(n * Math.max(1, stride));
  const weights = [...(nrm ? [0.25, 0.25, 0.25] : []), ...(uv ? [0.6, 0.6] : [])];
  for (let i = 0, o = 0; i < n; i++) {
    if (nrm) {
      attrs[o++] = nrm.getX(i);
      attrs[o++] = nrm.getY(i);
      attrs[o++] = nrm.getZ(i);
    }
    if (uv) {
      attrs[o++] = uv.getX(i);
      attrs[o++] = uv.getY(i);
    }
  }
  const target = Math.max(3, Math.floor(triangles) * 3);
  const src = index.array instanceof Uint32Array ? index.array : Uint32Array.from(index.array);
  const flags = permissive ? ['Permissive'] : [];
  const [indices] = stride ? MeshoptSimplifier.simplifyWithAttributes(src, positions, 3, attrs, stride, weights, null, target, 1, flags) : MeshoptSimplifier.simplify(src, positions, 3, target, 1, flags);
  // (only the vertices still used, every attribute carried: the skin’s weights among them)
  const [remap, unique] = MeshoptSimplifier.compactMesh(indices);
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(geometry.attributes)) {
    const a = geometry.getAttribute(name);
    const b = new THREE.BufferAttribute(new a.array.constructor(unique * a.itemSize), a.itemSize, a.normalized);
    for (let i = 0; i < remap.length; i++) {
      const t = remap[i];
      if (t === 0xffffffff) continue;
      for (let k = 0; k < a.itemSize; k++) b.setComponent(t, k, a.getComponent(i, k));
    }
    out.setAttribute(name, b);
  }
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeBoundingSphere();
  return out;
}

const _v = new THREE.Vector3();
// how many instances a set of n places is drawn with: two at the least (crowd's matrices says why) (pure)
export const spareTo = (n) => Math.max(2, n);

export function bakePose(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.skeleton?.update();
    const src = o.geometry;
    const n = src.attributes.position.count;
    const out = new Float32Array(n * 3);
    const to = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, _v);
      _v.applyMatrix4(to);
      out[i * 3] = _v.x;
      out[i * 3 + 1] = _v.y;
      out[i * 3 + 2] = _v.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(out, 3));
    if (src.attributes.uv) {
      const uv = src.attributes.uv;
      const u = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        u[i * 2] = uv.getX(i);
        u[i * 2 + 1] = uv.getY(i);
      }
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    }
    // (a far body’s paint, a colour a vertex: paint.js)
    if (src.attributes.color) g.setAttribute('color', src.attributes.color);
    if (src.index) g.setIndex(Array.from(src.index.array));
    parts.push({ g, material: o.material });
  });
  if (!parts.length) return null;
  const g = parts.length === 1 ? parts[0].g : mergeGeometries(parts.map((p) => p.g));
  return { geometry: g, material: parts[0].material };
}

// a seat's body: the school's students by the seat's own seed (figures.js), so the same seat is the same child
// every time and neighbours differ; a crowd given other bodies takes them in turn
const seatBody = (bodies, i) => {
  const s = studentFor(i);
  return bodies.includes(s) ? s : bodies[i % bodies.length];
};

// How a crowd loads a body: bare (the library's clips, fetched once for all the bodies, not three files of
// its own each) and from the small cut, so the arrival's first download carries six bodies at about 90 KB
// each (whole, their cuts and clips, they were 0.6 MB more than the three before them, and the near seats'
// full cuts as much again). A body is made sharp for its near seats on demand (`fine`, `sharpen`): its full
// cut is fetched and its near bakes made again from it.
export const bodyFor = (lod) => (lod === 'fine' ? { bare: true } : { bare: true, cut: 'lo' });

const FRAMES = { low: 4, mid: 6, high: 8, ultra: 10 };
// the triangles a figure in the crowd is cut to, by the tier: across the
// hall (its seams let go), and within NEAR metres of the eye (its seams kept,
// so a face at the next table is a face)
// (the far cut carries its paint at its vertices, paint.js, so it no longer
// needs triangles to hold an atlas together: at 1,500 the hall’s 218 places
// were 327,000 triangles on high, two fifths of the room’s budget)
const CUT = { low: 500, mid: 700, high: 900, ultra: 2600 };
// (the far and distant cuts' crease: the least cosine between two faces that still share a normal, about 105°)
export const SOFT_CREASE = -0.25;
const CUT_NEAR = { low: 0, mid: 3200, high: 3800, ultra: 7000 };
// (within the next table but one: at 7.5 m and 4,500 the hall's crowd alone
// came to 415,000 triangles on high, half the room's budget)
const NEAR = 6; // m
// and past DISTANT metres, the far end of a hall: a figure there is a few dozen pixels high, and is cut to
// half the far cut again (its paint at its vertices as the far cut’s is). Most of the hall’s school is that
// far from wherever you stand in it, so this is where its triangles were going.
const CUT_DISTANT = { low: 0, mid: 0, high: 450, ultra: 1300 };
const DISTANT = 15; // m
// (the near cut asked for from this far: it is baked when first wanted, which takes seconds, and asked
// for only at NEAR it came in after you had walked up to the table: a far body's smear at arm's length)
const ASK_NEAR = 15; // m
// which cut a place at d metres from the eye is drawn at, and whether its near cut is wanted ready by now
export const lodFor = (d, distant = true) => (d < NEAR ? 'near' : d > DISTANT && distant ? 'distant' : 'far');
export const wantsNear = (d) => d < ASK_NEAR;

// Which bodies are made sharp now (pure): within arm's length (under NEAR) the FINE.first nearest at
// once (the one beside you in the boat on the ride); within ASK_NEAR any, once the crowd has been shown FINE.shown
// seconds (the hall's next tables, a platform walked along). nearest: [[body, metres]], nearest first;
// done: the bodies already made sharp.
// (one at arm's length on the ride: its full cut is some 0.2 MB of the arrival's first download, two would be 0.4)
export const FINE = Object.freeze({ first: 1, shown: 20 });
export function sharpen(nearest, done, shown) {
  const out = [];
  let early = done.size;
  for (const [body, d] of nearest) {
    if (done.has(body)) continue;
    if (d < NEAR && early < FINE.first) {
      out.push(body);
      early++;
    } else if (d < ASK_NEAR && shown >= FINE.shown) out.push(body);
  }
  return out;
}
const RELOD = 0.4; // s between looks at who is near
const cuts = new Map(); // `${body}|${triangles}` → Promise<[geometry]> (each skinned mesh’s, cut)

// The bakes, shared: every crowd that wants a body doing a clip at a cut gets
// the same frames (the boats’ first-years and the hall’s school share their
// sits), kept until the world goes (forgetCrowds). And the work done a few
// milliseconds a frame, one bake after another, so a hall filling up never
// takes the frame rate down with it.
const bakes = new Map(); // key → Promise<{ frames, hips }>
const BUDGET = 5; // ms of baking a frame
let queue = Promise.resolve();
let sliceStart = 0;
// (a timer, not a frame callback: the runtime is the only frame loop, and a
// task boundary lets the browser draw the frame that's due before the next slice)
const nextFrame = () => new Promise((r) => setTimeout(r, 4));
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
async function slice() {
  if (now() - sliceStart < BUDGET) return;
  await nextFrame();
  sliceStart = now();
}
function bakeShared(tpl, clip, opts) {
  const key = `${tpl.file ?? tpl.name}|${clip}|${opts.frames}|${opts.height.toFixed(2)}|${opts.triangles}|${opts.permissive}`;
  if (!bakes.has(key)) {
    const job = queue.then(async () => {
      sliceStart = now();
      return bakeClip(tpl, clip, opts);
    });
    queue = job.catch(() => {});
    bakes.set(key, job);
    job.then((b) => !b?.frames?.length && bakes.get(key) === job && bakes.delete(key)).catch(() => bakes.delete(key));
  }
  return bakes.get(key);
}
// a crowd’s far bakes started before it is made (the hall’s school while the
// boats are still on the lake), so it fills its benches as it’s shown
export async function prebake(rt, bodies, clips = { idle: 'sit.idle', cheer: 'sit.cheer' }, { tier = 'high', height = null } = {}) {
  const frames = FRAMES[tier] ?? FRAMES.high;
  for (const body of bodies) {
    const tpl = await loadFigure(body, rt, bodyFor('far'));
    if (!tpl) continue;
    const h = height ?? heightOf(body);
    for (const name of Object.values(clips)) {
      bakeShared(tpl, name, { frames, height: h, triangles: CUT[tier] ?? CUT.high, permissive: true }).catch(() => {});
    }
  }
}

// (the shared frames let go with the world)
export function forgetCrowds() {
  for (const p of bakes.values()) p.then((b) => b?.frames?.forEach((f) => f.geometry.dispose())).catch(() => {});
  bakes.clear();
  cuts.clear();
}
// the paint’s picture made small and read back (once a picture), then each vertex’s colour from it
const PAINT = 128; // texels a side: each the mean of the paint round it
const pictures = new WeakMap(); // image → { data, width, height } | null
function painted(g, map) {
  const image = map?.image;
  const uv = g.attributes.uv;
  if (!image || !uv || typeof document === 'undefined') return g;
  if (!pictures.has(image)) {
    let read = null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = PAINT;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, PAINT, PAINT);
      read = ctx.getImageData(0, 0, PAINT, PAINT);
    } catch {
      read = null; // (a picture the canvas can’t draw: the body keeps its atlas)
    }
    pictures.set(image, read);
  }
  const read = pictures.get(image);
  if (!read) return g;
  const flat = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    flat[i * 2] = uv.getX(i);
    // (a picture loaded turned over reads from its foot)
    flat[i * 2 + 1] = map.flipY ? 1 - uv.getY(i) : uv.getY(i);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours(flat, read.data, read.width, read.height), 3));
  return g;
}

async function cutFigure(tpl, triangles, permissive) {
  const key = `${tpl.file ?? tpl.name}|${triangles}|${permissive}`;
  if (!cuts.has(key)) {
    const meshes = [];
    tpl.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
    const share = triangles / Math.max(1, meshes.length);
    // (a cut that crossed the atlas’s seams carries its paint at its vertices: paint.js)
    cuts.set(key, Promise.all(meshes.map((m) => cut(m.geometry, share, { permissive }).then((g) => (permissive && g !== m.geometry ? painted(g, m.material?.map) : g)))));
  }
  return cuts.get(key);
}

async function bakeClip(tpl, name, { frames, height, triangles, permissive = true }) {
  const model = cloneSkinned(tpl.scene);
  // (the cut skin in place of the whole one: the bones and the weights are the same)
  const cutGeos = await cutFigure(tpl, triangles, permissive);
  let mi = 0;
  model.traverse((o) => {
    if (o.isSkinnedMesh && cutGeos[mi]) o.geometry = cutGeos[mi++];
  });
  const k = height / Math.max(tpl.top, 1e-3);
  // The bake contains a single repeating full-body clip. Wait for its actual
  // load before sampling so a cold cache cannot exhaust simulated frames.
  const clip = tpl.own[name] ?? await forFigure(name, {
    hipsY: tpl.hipsY, up: tpl.up, ahead: tpl.ahead, rest: tpl.rest, key: `hogwarts:${tpl.name}`,
  });
  if (!clip) return null;
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  const span = clip.duration;
  const out = [];
  let seat = null;
  const hips = model.getObjectByName('Hips');
  const root = new THREE.Matrix4();
  for (let f = 0; f < frames; f++) {
    mixer.setTime(f * span / frames);
    await slice();
    model.updateMatrixWorld(true);
    const baked = bakePose(model);
    if (!baked) break;
    const g = baked.geometry.scale(k, k, k).translate(0, -tpl.ground * k, 0);
    // (the same normals a figure has, smooth to a crease: three’s own are by vertex alone, and a cut
    // body’s vertex can sit on a fold. A body cut to a few hundred faces, seen from six metres on, is
    // smoothed across far more: its hair and shoulders meet at sharper angles than a fold, and kept
    // apart they drew as facets, blobs of flat-lit hair on the platform's nearest first-years)
    g.setAttribute('normal', new THREE.BufferAttribute(creased(g.attributes.position.array, g.index.array, { crease: permissive ? SOFT_CREASE : undefined }), 3));
    g.computeBoundingSphere();
    // (where the hips sit in the baked figure: a sat one’s are well behind its feet)
    if (seat == null && hips) {
      root.copy(model.matrixWorld).invert();
      hips.getWorldPosition(_v).applyMatrix4(root);
      seat = [_v.x * k, (_v.y - tpl.ground) * k, _v.z * k];
    }
    out.push({ geometry: g, material: baked.material });
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  // (the cut skin was the template’s to share; the clone’s own bones go with it)
  return { frames: out, hips: seat ?? [0, height * 0.5, 0], span };
}

// a bake’s moments as one geometry: the first its base, the rest morph
// targets relative to it (the same vertices posed again), shared by every
// crowd drawing that bake
const morphs = new WeakMap(); // baked → geometry
function morphOf(baked) {
  if (morphs.has(baked)) return morphs.get(baked);
  const [first, ...rest] = baked.frames.map((f) => f.geometry);
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) if (first.attributes[name]) g.setAttribute(name, first.attributes[name]);
  g.setIndex(first.index);
  const deltas = (name) =>
    rest.map((f) => {
      const a = f.attributes[name].array;
      const b = first.attributes[name].array;
      const d = new Float32Array(a.length);
      for (let i = 0; i < a.length; i++) d[i] = a[i] - b[i];
      return new THREE.Float32BufferAttribute(d, 3);
    });
  g.morphAttributes.position = deltas('position');
  g.morphAttributes.normal = deltas('normal');
  g.morphTargetsRelative = true;
  g.computeBoundingSphere();
  // (the moments move the figure a little off its first pose: room in the bounds for that)
  if (g.boundingSphere) g.boundingSphere.radius *= 1.25;
  morphs.set(baked, g);
  return g;
}

// A place's trim colours (linear, { first, second }, their fourth value 1 to dye), in its set's texture at its instance
function trimAt(set, n, trim) {
  if (!set.trims) return;
  const d = set.trims.image.data;
  const w = set.trims.image.width;
  // (the first colour in the first row, the second in the second)
  d.set(trim ? [...trim.first, 1] : [0, 0, 0, 0], n * 4);
  d.set(trim ? [...trim.second, 1] : [0, 0, 0, 0], (w + n) * 4);
}

// How much of a seat's warm skin and hair is drawn back toward its grey (in the picture's own values: hue in degrees,
// from red toward yellow, eased in and out; saturation, eased in): orange skin and ginger hair a little less orange
export const TEMPER = { from: [4, 12], to: [38, 50], sat: [0.35, 0.7], k: 0.28 };

// A crowd's material: the body's picture (near) or its vertices' colours (far), and where a
// place has a house, the crimson of its trim laid over in that house's first colour and the gold
// in its second (house.js's seatDye, as a shader; the gold was left painted, and a Slytherin table
// read green and gold), read from the set's texture at the instance: one draw a set still
function crowdMaterial(src, flat, trims, look = {}) {
  const map = flat ? null : (src?.map ?? null);
  const m = new MeshStandardNodeMaterial({ map, vertexColors: flat && !trims, color: src?.color ?? new THREE.Color(0xffffff), roughness: 0.85, metalness: 0 });
  if (!trims) return m;
  // (the body's gold, as house.js's seatDye tells it: TRIM's floors where its hair or skin is as warm)
  const g0 = { gold: true, goldFrom: 16, goldV: 0.35, goldS: 0.62, ...look };
  m.colorNode = Fn(() => {
    const base = flat ? vertexColor() : map ? texture(map) : vec4(1);
    const trim = textureLoad(trims, ivec2(int(instanceIndex), int(0)));
    const trim2 = textureLoad(trims, ivec2(int(instanceIndex), int(1)));
    const r = base.r;
    const crimson = r.greaterThan(CRIMSON_LINEAR.least).and(base.g.lessThan(r.mul(CRIMSON_LINEAR.green))).and(base.b.lessThan(r.mul(CRIMSON_LINEAR.blue))).and(base.b.greaterThan(base.g.mul(CRIMSON_LINEAR.cool))).and(trim.a.greaterThan(0.5));
    const dyed = trim.rgb.mul(r.div(CRIMSON_LINEAR.red).min(float(2.2)));
    // the gold, told in the picture's own values
    const s = pow(max(base.rgb, vec3(0)), vec3(1 / 2.2));
    const mx = max(s.r, max(s.g, s.b));
    const d = mx.sub(min(s.r, min(s.g, s.b)));
    const h = s.g.sub(s.b).div(max(d, float(1e-5))).mul(60);
    const gold = s.r.greaterThanEqual(s.g).and(s.r.greaterThanEqual(s.b)).and(d.greaterThan(0)).and(h.greaterThanEqual(g0.goldFrom)).and(h.lessThanEqual(52)).and(d.div(max(mx, float(1e-5))).greaterThanEqual(g0.goldS)).and(mx.greaterThanEqual(g0.goldV)).and(mx.lessThanEqual(0.92)).and(trim2.a.greaterThan(0.5));
    const dyed2 = trim2.rgb.mul(pow(min(mx.div(GOLD_SHADE), float(2.2)), float(2.2)));
    // (skin and hair tempered: their warm, saturated paint under the hall's candles and the platform's lamps
    // read orange at the tables; a share of their colour drawn back toward its own grey, by how warm and full it is)
    const warmHue = smoothstep(float(TEMPER.from[0]), float(TEMPER.from[1]), h).mul(float(1).sub(smoothstep(float(TEMPER.to[0]), float(TEMPER.to[1]), h)));
    const full = smoothstep(float(TEMPER.sat[0]), float(TEMPER.sat[1]), d.div(max(mx, float(1e-5))));
    const warm = s.r.greaterThanEqual(s.g).and(s.g.greaterThanEqual(s.b)).and(d.greaterThan(0));
    const k = select(warm, warmHue.mul(full).mul(TEMPER.k), float(0));
    const grey = vec3(dot(base.rgb, vec3(0.2126, 0.7152, 0.0722)));
    const tempered = mix(base.rgb, grey, k);
    const golden = g0.gold ? select(gold, dyed2, tempered) : tempered;
    return vec4(select(crimson, dyed, golden), base.a);
  })();
  return m;
}

export function createCrowd({ rt = null, spots = [], bodies = ['student'], clips = { idle: 'sit.idle', cheer: 'sit.cheer' }, tier = 'high', height = null, sit = true }) {
  const group = new THREE.Group();
  group.name = 'hogwarts:crowd';
  const frames = FRAMES[tier] ?? FRAMES.high;
  const lods = [{ lod: 'far', triangles: CUT[tier] ?? CUT.high, permissive: true }, ...((CUT_NEAR[tier] ?? 0) ? [{ lod: 'near', triangles: CUT_NEAR[tier], permissive: false }, { lod: 'fine', triangles: CUT_NEAR[tier], permissive: false }] : []), ...((CUT_DISTANT[tier] ?? 0) ? [{ lod: 'distant', triangles: CUT_DISTANT[tier], permissive: true }] : [])];
  // each place: its body, where it is in its clip and how fast it goes
  // through it (no two breathe together), what it is doing, how near the eye
  const places = spots.map((s, i) => {
    const h = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
    return { ...s, body: s.body ?? seatBody(bodies, i), trim: trimPairLinear(s.house ?? s.tag), offset: h, pace: 0.88 + ((h * 7) % 1) * 0.24, doing: 'idle', until: 0, lod: 'far' };
  });
  const sets = new Map(); // `${body}|${doing}|${lod}` → { mesh, hips, span, n, len, morph, slots: [place] }
  const materials = new Set();
  let gone = false;
  let t = 0;

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const matrices = (set, clip, body, lod) => {
    const mesh = set.mesh;
    let n = 0;
    set.slots.length = 0;
    for (const p of places) {
      // (a place drawn near or distant, if that set has come; else far)
      // (a near place from its body's full cut once that is baked, else the small cut's, else far)
      const at = p.lod === 'near' && sets.has(`${p.body}|${clip}|fine`) ? 'fine' : p.lod !== 'far' && sets.has(`${p.body}|${clip}|${p.lod}`) ? p.lod : 'far';
      if (p.body !== body || p.doing !== clip || at !== lod) continue;
      q.setFromAxisAngle(up, p.yaw ?? 0);
      // (sat: the baked hips put on the seat, turned as the place faces)
      if (sit) {
        const [hx, hy, hz] = set.hips;
        const c = Math.cos(p.yaw ?? 0);
        const sn = Math.sin(p.yaw ?? 0);
        _v.set(p.at[0] - (hx * c + hz * sn), p.at[1] - hy + 0.17, p.at[2] - (-hx * sn + hz * c));
      } else _v.set(p.at[0], p.at[1], p.at[2]);
      m4.compose(_v, q, one);
      mesh.setMatrixAt(n, m4);
      trimAt(set, n, p.trim);
      set.slots.push(p);
      n++;
    }
    // (never a lone instance, nor none: the node renderer reads each instance’s moment only when there are
    // two or more, and a set built with one or none (a warm-up compiles the hidden ones too) read the
    // influences this mesh has none of, and failed: a page error at the station and the boats. So a lone
    // place has a spare and an empty set two, unseen, at no size)
    for (let i = n; i < spareTo(n); i++) mesh.setMatrixAt(i, m4.makeScale(0, 0, 0));
    if (n === 1) set.slots.push(set.slots[0]);
    if (set.trims) set.trims.needsUpdate = true;
    mesh.count = Math.max(n, spareTo(n));
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };

  // each instance its own moment of the clip, blended between the two nearest
  // (the base is the first moment; a target each of the rest, relative to it)
  const pose = (set) => {
    const { len, n, span, morph } = set;
    morph.fill(0, 0, set.mesh.count * len);
    set.slots.forEach((p, i) => {
      const u = (((((t * p.pace) / span + p.offset) % 1) + 1) % 1) * n;
      const f = Math.floor(u) % n;
      const g = (f + 1) % n;
      const a = u - Math.floor(u);
      const o = i * len;
      morph[o] = 1;
      if (f > 0) morph[o + f] += 1 - a;
      if (g > 0) morph[o + g] += a;
    });
    set.mesh.morphTexture.needsUpdate = true;
  };

  const templates = new Map(); // body → its small cut's template
  const fine = new Map(); // body → its full cut's template, once made sharp
  // a body doing its clips at a cut, baked (or taken from the shared bakes) and drawn
  const want = async (body, lod) => {
    const tpl = lod === 'fine' ? fine.get(body) : templates.get(body) ?? (await loadFigure(body, rt, bodyFor(lod)));
    if (!tpl || gone) return;
    if (lod !== 'fine') templates.set(body, tpl);
    const spec = lods.find((l) => l.lod === lod);
    if (!spec) return;
    const h = height ?? heightOf(body);
    for (const [doing, name] of Object.entries(clips)) {
      const key = `${body}|${doing}|${lod}`;
      if (sets.has(key)) continue;
      const baked = await bakeShared(tpl, name, { frames, height: h, triangles: spec.triangles, permissive: spec.permissive }).catch(() => null);
      if (!baked?.frames?.length || gone || sets.has(key)) continue;
      // (a far body draws its vertices’ colours, a near one its picture; and each place its trim in its house's)
      const flat = Boolean(baked.frames[0].geometry.attributes.color);
      const cap = Math.max(2, places.filter((p) => p.body === body).length + 1);
      const trims = places.some((p) => p.body === body && p.trim) ? new THREE.DataTexture(new Float32Array(cap * 8), cap, 2, THREE.RGBAFormat, THREE.FloatType) : null;
      const material = crowdMaterial(baked.frames[0].material, flat, trims, TRIM[body] ?? { gold: false });
      materials.add(material);
      const mesh = new THREE.InstancedMesh(morphOf(baked), material, cap);
      // (no influences of its own: the instances’ come from the texture, and the
      // targets are relative, so the base needs none either. An array here
      // the node renderer makes a uniform array of that the texture’s path
      // never sets up, and its update then fails every frame on a null buffer)
      mesh.morphTargetInfluences = null;
      const n = baked.frames.length;
      // (the base’s column, then one for each moment after the first)
      const len = n;
      const morph = new Float32Array(len * cap);
      mesh.morphTexture = new THREE.DataTexture(morph, len, cap, THREE.RedFormat, THREE.FloatType);
      for (let i = 0; i < 2; i++) mesh.setMatrixAt(i, m4.makeScale(0, 0, 0));
      mesh.count = 2; // (two, unseen, until it is laid out: see matrices)
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      sets.set(key, { mesh, hips: baked.hips, span: baked.span ?? 2, n, len, morph, trims, slots: [] });
      relayout();
    }
  };
  const asked = new Set(); // `${body}|${lod}`: the near and distant cuts, baked when a place first wants one
  const ask = (body, lod) => {
    if (asked.has(`${body}|${lod}`) || !lods.some((l) => l.lod === lod)) return;
    asked.add(`${body}|${lod}`);
    want(body, lod).catch(() => {});
  };
  // a body made sharp: its full cut fetched and its near places baked again from it, drawn in place of the small cut's once ready
  const sharp = new Set();
  const upgrade = (body) => {
    sharp.add(body);
    loadFigure(body, rt, bodyFor('fine'))
      .then((tpl) => {
        if (!tpl || gone) return;
        fine.set(body, tpl);
        ask(body, 'fine');
      })
      .catch(() => {});
  };
  let shown = 0;
  const ready = (async () => {
    for (const body of [...new Set(places.map((p) => p.body))]) await want(body, 'far');
    return !gone;
  })();

  function relayout() {
    for (const [key, set] of sets) {
      const [body, doing, lod] = key.split('|');
      matrices(set, doing, body, lod);
    }
  }
  const eye = new THREE.Vector3();
  let sinceLod = RELOD;

  return {
    group,
    ready,
    places,
    cheer(match, seconds = 6) {
      let changed = false;
      for (const p of places) {
        if (!match(p) || !sets.has(`${p.body}|cheer|far`)) continue;
        p.doing = 'cheer';
        p.until = t + seconds * (0.8 + p.offset * 0.4);
        changed = true;
      }
      if (changed) relayout();
    },
    move(next) {
      next.forEach((s, i) => {
        const p = places[i];
        if (!p || !s) return;
        p.at = s.at;
        if (s.yaw != null) p.yaw = s.yaw;
      });
      relayout();
    },
    set({ visible } = {}) {
      if (visible != null) group.visible = Boolean(visible);
    },
    // ctx.camera: the eye, so the places near it are drawn from the finer cut
    step(dt, ctx = {}) {
      t += dt;
      let back = false;
      for (const p of places)
        if (p.doing !== 'idle' && t > p.until) {
          p.doing = 'idle';
          back = true;
        }
      if (ctx.camera && lods.length > 1 && (sinceLod += dt) >= RELOD) {
        sinceLod = 0;
        group.updateWorldMatrix(true, false);
        group.worldToLocal(eye.copy(ctx.camera.position));
        const nearest = new Map(); // body → its nearest place's distance
        for (const p of places) {
          const d = Math.hypot(p.at[0] - eye.x, p.at[2] - eye.z);
          const lod = lodFor(d, lods.some((l) => l.lod === 'distant'));
          if (lod === 'distant') ask(p.body, lod);
          if (wantsNear(d)) ask(p.body, 'near');
          if (d < (nearest.get(p.body) ?? Infinity)) nearest.set(p.body, d);
          if (lod !== p.lod) {
            p.lod = lod;
            back = true;
          }
        }
        if (lods.some((l) => l.lod === 'near')) for (const body of sharpen([...nearest].sort((a, b) => a[1] - b[1]), sharp, shown)) upgrade(body);
      }
      if (back) relayout();
      if (!group.visible) return;
      shown += dt;
      for (const set of sets.values()) if (set.mesh.count) pose(set);
    },
    info() {
      let draws = 0;
      let triangles = 0;
      for (const set of sets.values())
        if (set.mesh.visible) {
          draws++;
          triangles += (set.mesh.geometry.index.count / 3) * set.mesh.count;
        }
      return { draws, triangles, places: places.length };
    },
    dispose() {
      gone = true;
      // (the geometry is the shared bakes’: forgetCrowds lets it go with the world)
      for (const set of sets.values()) {
        set.mesh.morphTexture?.dispose();
        set.mesh.morphTexture = null;
        set.trims?.dispose();
        set.mesh.dispose?.();
      }
      for (const m of materials) m.dispose();
      group.removeFromParent();
    },
  };
}
