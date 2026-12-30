// rv.js on the node renderer, its first part: the measures of the cab and
// the road, how the drive goes, the loaders and the geometry helpers,
// copied line for line (rvNodes.js is the face; the cab, the coach, the
// land and the wings are its other parts). Nothing here draws with a
// shader of its own, so nothing differs from the original but that it is
// exported for the other parts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { gltfLoader } from '../../../lib/three/gltf';
import { loadTexture } from '../../../lib/three/textures';
import { rng, tubeAlong } from '../kitCore';
import { SKY } from './rvCabHero';

export const TAU = Math.PI * 2;
export const V3 = THREE.Vector3;
export const EYE = [-0.6, 1.22, 0.22];
export const REST = [-0.2, -0.14]; // where you look, at rest: a little right and down
export const REST_SHARE = 1.7; // (rv.js's: flying, more of a look down than at rest, the wheel above the HUD)

// the road: under the cab's floor, its centre line to your left (you keep
// to the right-hand lane), and how its textures repeat (metres)
export const ROAD_Y = -1.06;
export const LANE = -1.8;
export const ROAD_W = 7.4;
export const ROAD_TILE = 4;
export const LINE_TILE = 24;
export const GROUND_TILE = 6;
export const POLE_GAP = 50;
export const POLE_X = LANE + 13;
export const POST_GAP = 5;

// the sun: its bearing right of dead ahead (radians), and its height and
// place in the rendered sky (degrees, and across the panorama, ./rvCabHero.js)
export const SUN_BEARING = 0.62;
export const SUN_EL = 8.17;
export const SKY_U = SKY.u;
// how far the evening has sunk the sun when the dusk's rendered sky is as it was rendered (degrees)
export const DUSK_SINK = 7.2;

// the windshield: its foot on the dash, its top under the header, its outer
// ends a little further back than the middle (a shallow V)
export const WS = { x: 1.12, y0: 0.985, z0: -1.32, y1: 1.84, z1: -1.09, v: 0.05 };
// the wheel: its hub, the column's angle up from level, its radius
export const WHEEL_AT = [-0.6, 0.8, -0.36];
export const WHEEL_TILT = 0.73;
export const WHEEL_R = 0.225;
// the gauges' face: tilted back to face your eyes
export const FACE_AT = [-0.6, 0.915, -0.862];
export const FACE_TILT = 0.25;
export const FACE = { w: 0.56, h: 0.2, px: 1024, py: 366 };

// the drive: how fast at the end of the wind-up (m/s), the top of the
// time-lapse, and how the push builds
export const V0 = 2.5;
export const VMAX = 220;
export const PUSH = 1.8;

// How far you've gone and how fast, `lt` ms into the launch; `k` is how far
// through the drive (0 when it starts, 1 at the peak).
export function driveAt(p, lt) {
  if (lt <= 0) return { d: 0, v: 0, k: 0 };
  const ts = p.spool / 1000;
  if (lt < p.spool) {
    const u = lt / p.spool;
    return { d: V0 * ts * (u ** 3 - u ** 4 / 2), v: V0 * u * u * (3 - 2 * u), k: 0 };
  }
  const tg = (p.peak - p.spool) / 1000;
  const k = Math.min(1.2, (lt - p.spool) / (p.peak - p.spool));
  return { d: V0 * ts * 0.5 + V0 * tg * k + (VMAX * tg * k ** (PUSH + 1)) / (PUSH + 1), v: V0 + VMAX * k ** PUSH, k: Math.min(1, k) };
}

// ── loading ──

// (decoded off the main thread, as sharp at a slant as the device's tier
// allows, and shared with the worlds that use the same scans)
export function loadTex(url, { srgb = true, repeat = true } = {}) {
  return loadTexture(url, { color: srgb, wrap: repeat }).catch(() => null);
}

// a CC0 surface: its colour, and its normal and ARM maps where they're worth it
export function loadSet(dir, { normal = true, arm = false } = {}) {
  return Promise.all([loadTex(`${dir}/color.webp`), normal ? loadTex(`${dir}/normal.webp`, { srgb: false }) : null, arm ? loadTex(`${dir}/arm.webp`, { srgb: false }) : null]).then(([color, nrm, armMap]) => ({ color, normal: nrm, arm: armMap }));
}

// a crew member’s clip on its own (the HTTP cache has it from loadCrew),
// noting the hips it was made on (for another figure of theirs to sit on)
export function loadClip(name) {
  const l = gltfLoader();
  return l
    .loadAsync(`/models/cockpit/${name}.glb`)
    .then((g) => {
      const c = g.animations[0] ?? null;
      if (c) c.userData = { ...c.userData, hips: g.scene.getObjectByName('Hips')?.position.y };
      return c;
    })
    .catch(() => null);
}

// A clip played gently back and forth through a calm stretch of it, from
// `a` round to `b` seconds (wrapping past its end), instead of all of it:
// Jesse's sitting clip leans him forward to talk with his hands for most of
// its length, Walt's idle turns him half round. `pose` turns bones after.
export function calmly(crew, clip, a, b, speed, pose) {
  if (!crew) return null;
  const hip = crew.bones.Hips;
  const rest = hip?.position.clone();
  let mixer = null;
  let act = null;
  if (clip) {
    mixer = new THREE.AnimationMixer(crew.model);
    act = mixer.clipAction(clip);
    act.play();
  }
  const dur = clip?.duration ?? 1;
  const len = (b - a + dur) % dur;
  return (t) => {
    if (act) {
      act.time = (a + len * (0.5 - 0.5 * Math.cos(t * speed))) % dur;
      mixer.update(0);
    }
    if (hip) {
      hip.position.x = rest.x;
      hip.position.z = rest.z;
    }
    pose?.(crew.bones, t);
  };
}

export function loadEnv(pmrem) {
  return new HDRLoader()
    .loadAsync('/games/hdri/jasper.hdr')
    .then((hdr) => {
      const env = pmrem.fromEquirectangular(hdr).texture;
      hdr.dispose();
      return env;
    })
    .catch(() => null);
}

// ── geometry helpers ──

// a box from a to b, `w` wide and `d` deep, its width lying along `side`
export function beam(a, b, w, d, side) {
  const len = a.distanceTo(b);
  const g = new THREE.BoxGeometry(w, d, len);
  const m = new THREE.Matrix4();
  const z = new V3().subVectors(b, a).normalize();
  const x = side.clone().sub(z.clone().multiplyScalar(side.dot(z))).normalize();
  const y = new V3().crossVectors(z, x);
  m.makeBasis(x, y, z).setPosition(a.clone().add(b).multiplyScalar(0.5));
  return g.applyMatrix4(m);
}

// a quad through four corners (counter-clockwise from its front), uv 0…1
export function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  return g;
}

// A side profile in (z, y), run across the cab from x0 to x1. Points are
// [z, y], or ['q', cz, cy, z, y] for a curve through a control point.
export function across(points, x0, x1, { bevel = 0, curve = 8 } = {}) {
  const s = new THREE.Shape();
  points.forEach((p, i) => {
    if (p[0] === 'q') s.quadraticCurveTo(-p[1], p[2], -p[3], p[4]);
    else if (i === 0) s.moveTo(-p[0], p[1]);
    else s.lineTo(-p[0], p[1]);
  });
  const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0 - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curve });
  g.rotateY(Math.PI / 2);
  g.translate(x0 + bevel, 0, 0);
  return g;
}

// a cylinder lying along z
export const rod = (r0, r1, len, segs = 12) => new THREE.CylinderGeometry(r1, r0, len, segs).rotateX(Math.PI / 2);

// UVs projected from whichever axis a face looks along, `size` metres to
// one repeat, so every part of a merged surface shares one texel density
// (`swap` turns the texture a quarter, for grain that runs along x)
function triUV(geo, size, swap = false) {
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new V3();
  const b = new V3();
  const c = new V3();
  const n = new V3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(new V3().subVectors(a, b));
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    [a, b, c].forEach((v, k) => {
      let u;
      let w;
      if (ax >= ay && ax >= az) [u, w] = [v.z, v.y];
      else if (ay >= az) [u, w] = [v.x, v.z];
      else [u, w] = [v.x, v.y];
      if (swap) [u, w] = [w, u];
      uv[(i + k) * 2] = u / size;
      uv[(i + k) * 2 + 1] = w / size;
    });
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// Smooth normals for a triangle soup, except across edges sharper than
// `crease` (radians): at each corner, the normals of the faces that meet
// there within that angle of its own, each counted by its area. So a big
// flat face keeps its own normal right to its rim (and stays flat) while the
// little faces of a rounded edge or a curved profile take each other's and
// read as one curve. Corners meet where they're within a tenth of a
// millimetre (the cab's smallest parts are a couple of millimetres across).
const CREASE = 0.7;
function creased(geo, crease) {
  const pos = geo.attributes.position;
  const faces = pos.count / 3;
  const fn = new Float32Array(faces * 3); // each face's normal, its length the face's area
  const at = new Map();
  const a = new V3();
  const b = new V3();
  const c = new V3();
  const n = new V3();
  const key = (i) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const keys = new Array(pos.count);
  for (let f = 0; f < faces; f++) {
    a.fromBufferAttribute(pos, f * 3);
    b.fromBufferAttribute(pos, f * 3 + 1);
    c.fromBufferAttribute(pos, f * 3 + 2);
    n.subVectors(c, b).cross(a.sub(b));
    fn[f * 3] = n.x;
    fn[f * 3 + 1] = n.y;
    fn[f * 3 + 2] = n.z;
    for (let k = 0; k < 3; k++) {
      const h = (keys[f * 3 + k] = key(f * 3 + k));
      const list = at.get(h);
      if (list) list.push(f);
      else at.set(h, [f]);
    }
  }
  const cos = Math.cos(crease);
  const out = new Float32Array(pos.count * 3);
  for (let f = 0; f < faces; f++) {
    const x = fn[f * 3];
    const y = fn[f * 3 + 1];
    const z = fn[f * 3 + 2];
    const len = Math.hypot(x, y, z);
    for (let k = 0; k < 3; k++) {
      let sx = 0;
      let sy = 0;
      let sz = 0;
      if (len > 0)
        for (const o of at.get(keys[f * 3 + k])) {
          const ox = fn[o * 3];
          const oy = fn[o * 3 + 1];
          const oz = fn[o * 3 + 2];
          const ol = Math.hypot(ox, oy, oz);
          if (ol > 0 && (x * ox + y * oy + z * oz) / (len * ol) > cos) {
            sx += ox;
            sy += oy;
            sz += oz;
          }
        }
      const sl = Math.hypot(sx, sy, sz);
      const i = (f * 3 + k) * 3;
      // (a sliver with no area keeps the normal it came with)
      if (sl > 0) {
        out[i] = sx / sl;
        out[i + 1] = sy / sl;
        out[i + 2] = sz / sl;
      } else {
        out[i] = geo.attributes.normal?.getX(f * 3 + k) ?? 0;
        out[i + 1] = geo.attributes.normal?.getY(f * 3 + k) ?? 1;
        out[i + 2] = geo.attributes.normal?.getZ(f * 3 + k) ?? 0;
      }
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return geo;
}

// Static parts gathered by material and merged at the end, one draw each.
// A material's userData.tri = { size, swap } gives its parts triUV's UVs.
// Each part goes in under the zone it was put in (`zone(name)`, 'cab' to
// begin with, the last zone given back): a zone's parts are merged apart
// and their meshes carry it (`userData.zone`), so the parts a finished
// model stands in for (the cab's, ./rvCabHero.js) can be put away together.
export function partsBin() {
  const bins = new Map();
  let zone = 'cab';
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new V3();
  const s = new V3();
  const put = (mat, geo, as = zone) => {
    const key = `${as}|${mat.uuid}`;
    if (!bins.has(key)) bins.set(key, { mat, zone: as, list: [] });
    bins.get(key).list.push(geo);
    return geo;
  };
  return {
    zone(name) {
      const was = zone;
      zone = name;
      return was;
    },
    add(mat, geo, at = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
      q.setFromEuler(e.set(rot[0], rot[1], rot[2], rot[3] ?? 'XYZ'));
      m4.compose(p.set(at[0], at[1], at[2]), q, typeof scale === 'number' ? s.setScalar(scale) : s.set(scale[0], scale[1], scale[2]));
      return put(mat, geo.applyMatrix4(m4));
    },
    // already placed, or placed by a matrix (a part of a tilted group);
    // `as`, a zone for this part alone
    put(mat, geo, matrix, as) {
      return put(mat, matrix ? geo.applyMatrix4(matrix) : geo, as);
    },
    build(parent, { cast = true, receive = true } = {}) {
      const out = [];
      for (const { mat, zone: part, list } of bins.values()) {
        const geos = list.map((g) => {
          const n = g.index ? g.toNonIndexed() : g;
          if (n !== g) g.dispose();
          for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
          // an extrusion comes with a normal per face, so its rounded corners
          // and curved profiles show every facet: smooth across the gentle
          // edges, keep the sharp ones
          if (g.type === 'ExtrudeGeometry') creased(n, CREASE);
          if (mat.userData.tri) triUV(n, mat.userData.tri.size, mat.userData.tri.swap);
          return n;
        });
        const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
        geos.forEach((g) => g.dispose());
        mesh.castShadow = cast && !mat.transparent;
        mesh.receiveShadow = receive;
        mesh.userData.zone = part;
        parent.add(mesh);
        out.push(mesh);
      }
      bins.clear();
      return out;
    },
  };
}

// The photographed sky's colour just above the horizon, ahead of you (the
// sun's own glow counts for less): the day's haze.
export function horizonColour(img, shift, tint) {
  const fallback = new THREE.Color(0.62, 0.48, 0.38);
  if (!img) return fallback;
  try {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 72;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 256, 72);
    const row = x.getImageData(0, Math.round(((90 - 2) / SKY.span) * 72), 256, 1).data;
    const dec = (v) => {
      const l = (v / 255) ** 2.2;
      return l / Math.max(1 - l, 0.004);
    };
    const sum = [0, 0, 0];
    let n = 0;
    // straight ahead (−z) is atan(−1, 0): a quarter round from the photograph's u = 0.5
    const u0 = 0.25 + shift;
    for (let k = -64; k <= 64; k++) {
      const px = (((Math.floor((u0 + k / 256) * 256) % 256) + 256) % 256) * 4;
      const w = 1 / (1 + dec(row[px]) + dec(row[px + 1]));
      for (let ch = 0; ch < 3; ch++) sum[ch] += dec(row[px + ch]) * w;
      n += w;
    }
    return new THREE.Color((sum[0] / n) * tint[0] * 0.86, (sum[1] / n) * tint[1] * 0.86, (sum[2] / n) * tint[2] * 0.86);
  } catch {
    return fallback;
  }
}

// A model scattered beside the road in a band that recycles as you drive:
// each copy that falls behind comes back at the far end, somewhere new
// (from its index and how many times round it has been).
export function scatter(models, model, o) {
  const inst = models.instanced(model, o.count, { receive: true, shadow: !!o.shadow });
  const n = o.count;
  const span = o.near - o.far;
  const r = rng(o.seed);
  const z0 = Float32Array.from({ length: n }, (_, i) => o.far + ((i + r()) / n) * span);
  const lap = new Int32Array(n).fill(-99999);
  const x = new Float32Array(n);
  const sc = new Float32Array(n);
  const turn = new Float32Array(n);
  const lean = new Float32Array(n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new V3();
  const s = new V3();
  const unit = 1 / Math.max(model.size.y, 0.01);
  const update = (d) => {
    for (let i = 0; i < n; i++) {
      const zz = z0[i] + d - o.far;
      const l = Math.floor(zz / span);
      if (l !== lap[i]) {
        lap[i] = l;
        const rr = rng(o.seed * 7919 + i * 131 + l * 104729);
        const side = rr() < (o.left ?? 0.5) ? -1 : 1;
        x[i] = LANE + side * (o.clear + Math.pow(rr(), o.spread ?? 1.6) * o.width);
        sc[i] = (o.h[0] + rr() * (o.h[1] - o.h[0])) * unit;
        turn[i] = rr() * TAU;
        lean[i] = (rr() - 0.5) * (o.lean ?? 0.12);
      }
      p.set(x[i], ROAD_Y - (o.sink ?? 0.05) * sc[i] * model.size.y, o.far + zz - l * span);
      q.setFromEuler(e.set(lean[i], turn[i], 0));
      inst.setMatrixAt(i, m.compose(p, q, s.setScalar(sc[i])));
    }
    inst.commit();
  };
  update(0);
  return { meshes: inst.meshes, update };
}

// The power line along the right of the road: poles with their crossarms,
// braces and insulators, a transformer now and then, and the wires sagging
// between them. Its pattern repeats every PERIOD poles, so the line can
// slide along by the length of one pattern and nobody sees the join.
export const PERIOD = 4;
export function powerLine({ wood, hardware, wire }) {
  const woods = [];
  const hard = [];
  const wires = [];
  const N = 34;
  const tops = [];
  const up = new V3(0, 0, 1);
  for (let i = 0; i < N; i++) {
    const z = 120 - i * POLE_GAP;
    const lean = [0.022, -0.012, 0.006, -0.026][i % PERIOD];
    const m = new THREE.Matrix4().makeRotationZ(lean).setPosition(POLE_X, ROAD_Y, z);
    woods.push(new THREE.CylinderGeometry(0.12, 0.16, 11.2, 8).translate(0, 5.6, 0).applyMatrix4(m));
    woods.push(new THREE.BoxGeometry(2.6, 0.13, 0.13).translate(0, 10.1, 0).applyMatrix4(m));
    woods.push(beam(new V3(0, 9.25, 0.08), new V3(-0.85, 10.04, 0.08), 0.06, 0.05, up).applyMatrix4(m));
    woods.push(beam(new V3(0, 9.25, 0.08), new V3(0.85, 10.04, 0.08), 0.06, 0.05, up).applyMatrix4(m));
    const pins = [
      [-1.15, 10.17],
      [1.15, 10.17],
      [0, 11.2],
    ];
    for (const [x, y] of pins) hard.push(new THREE.CylinderGeometry(0.045, 0.065, 0.2, 7).translate(x, y + 0.1, 0).applyMatrix4(m));
    tops.push(pins.map(([x, y]) => new V3(x, y + 0.18, 0).applyMatrix4(m)));
    if (i % PERIOD === 1) {
      hard.push(new THREE.CylinderGeometry(0.27, 0.27, 0.95, 12).translate(-0.42, 8.3, 0).applyMatrix4(m));
      hard.push(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 12).translate(-0.42, 8.8, 0).applyMatrix4(m));
    }
  }
  for (let i = 0; i + 1 < N; i++)
    for (let w = 0; w < 3; w++) {
      const a = tops[i][w];
      const b = tops[i + 1][w];
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const p = a.clone().lerp(b, t);
        p.y -= 0.9 * 4 * t * (1 - t);
        pts.push(p.toArray());
      }
      wires.push(tubeAlong(pts, 0.016, { segs: 10, radial: 3 }));
    }
  const group = new THREE.Group();
  const merge = (list, mat) => {
    const mesh = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat);
    list.forEach((g) => g.dispose());
    group.add(mesh);
  };
  merge(woods, wood);
  merge(hard, hardware);
  merge(wires, wire);
  return group;
}

// A ranch fence each side: weathered posts every few metres (a pattern of
// ten, so it slides like the power line) and three strands of wire.
export const FENCE_PERIOD = 10;
export function fences(postMat, wireMat) {
  const posts = [];
  const strands = [];
  const r = rng(41);
  const looks = Array.from({ length: FENCE_PERIOD }, () => [1.12 + r() * 0.16, (r() - 0.5) * 0.08, (r() - 0.5) * 0.06]);
  for (const side of [-1, 1]) {
    const x = LANE + side * 9.6;
    for (let i = 0; i < 75; i++) {
      const [h, lx, lz] = looks[i % FENCE_PERIOD];
      const thick = i % FENCE_PERIOD === 0 ? 0.14 : 0.085;
      const g = new THREE.BoxGeometry(thick, h, thick).translate(0, h / 2, 0);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lz, 0, lx)).setPosition(x, ROAD_Y - 0.05, 30 - i * POST_GAP));
      posts.push(g);
    }
    for (const y of [0.42, 0.74, 1.04]) strands.push(new THREE.BoxGeometry(0.008, 0.008, 380).translate(x, ROAD_Y + y, 30 - 190));
  }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mergeGeometries(posts.map((g) => g.toNonIndexed())), postMat));
  group.add(new THREE.Mesh(mergeGeometries(strands.map((g) => g.toNonIndexed())), wireMat));
  posts.forEach((g) => g.dispose());
  strands.forEach((g) => g.dispose());
  return group;
}
