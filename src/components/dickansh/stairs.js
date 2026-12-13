// The ways down from the island to its three stations, built: for each of
// ./routes.js's stairs a landing at the island's edge under a painted gate,
// veined marble steps round the outside of the rim (a nosing on each with a
// brass strip let into it, the middle of every tread dulled by feet),
// carried between two stringers with a brass rail on each, and a landing at
// the terrace's door. And on the island's floor a red
// carpet: a ring outside the exhibits, and a runner from it to each gate, so
// the ways are seen from anywhere on it.
//
// build({ kit }) → { group, ready, dispose }: the group is in the island's
//   own metres (the scene's)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, tint, weld } from './craft';
import { ISLAND } from './island';
import { STAIRS, doorsOf } from './routes';
import { WORDS, paintSign } from './signs';
import { marble } from './surfaces';
import { SCANS, scanned } from './scans';
import { edgeRail } from './terrace';

const RISE = 0.2; // a step's height
const THICK = 0.6; // of stone under each tread
const RAIL = 1.0;
const POST_EVERY = 1.5; // metres
const GATE = { h: 3.6, sign: { w: 3.2, h: 0.95 } };
const CARPET = { r0: 21.3, r1: 22.9, lift: 0.02, runner: 1.7 };
const SIGNS = {
  towels: { bg: '#b01222', lines: [{ ...WORDS.towels, y: 150, size: 150, stroke: '#3a0408' }] },
  talkies: { bg: '#8f0f1a', lines: [{ ...WORDS.hall, y: 150, size: 150, stroke: '#3a0408' }] },
  net: { bg: '#143a8f', lines: [{ ...WORDS.net, y: 150, size: 150, stroke: '#061436' }] },
};

const STONE = 0xf1ece4;
const STRINGER = { wide: 0.16, over: 0.14, under: 0.34 }; // a stringer's width, and how far it stands over and hangs under the treads' line
// a tread's top, dulled along the middle where everyone walks
const trodden = (half) => (x, y) => (y > -1e-3 ? 1 - 0.2 * Math.exp(-((x / (half * 0.55)) ** 2)) : 0.86);
// a slab between two radii and two angles, its top at y: a box, turned to
// face the middle (across it is the box's own x, along the stair its z)
const slab = (r0, r1, a, wide, y, thick, along = 0, hex = STONE, worn = true) =>
  tint(box(r1 - r0, thick, wide, 0, -thick / 2, along, worn ? [4, 1, 1] : [1, 1, 1]), hex, worn ? trodden((r1 - r0) / 2) : null)
    .rotateY(-a)
    .translate(Math.cos(a) * ((r0 + r1) / 2), y, Math.sin(a) * ((r0 + r1) / 2));

// a beam swept along a stair's side: a rectangle from r0 to r1 across and
// from top(u) down `deep`, at each of n + 1 places from u0 to u1
function sweep({ r0, r1, top, deep, angle, u0, u1, n }) {
  const pos = [];
  const uv = [];
  const corner = (u, r, y) => [Math.cos(angle(u)) * r, y, Math.sin(angle(u)) * r];
  const arc = Math.abs(angle(u1) - angle(u0)) * r1;
  const back = angle(u1) < angle(u0);
  for (let i = 0; i < n; i++) {
    const [ua, ub] = [u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n];
    const [ta, tb] = [top(ua), top(ub)];
    // its four faces between the two places: top, outer, under, inner (each two triangles)
    const ring = (u, t) => [corner(u, r0, t), corner(u, r1, t), corner(u, r1, t - deep), corner(u, r0, t - deep)];
    const [A, B] = [ring(ua, ta), ring(ub, tb)];
    for (let f = 0; f < 4; f++) {
      const [a0, a1, b0, b1] = [A[f], A[(f + 1) % 4], B[f], B[(f + 1) % 4]];
      const [va, vb] = [(i / n) * arc, ((i + 1) / n) * arc];
      const w = f % 2 ? deep : r1 - r0;
      // (wound so each face looks out of the beam, whichever way round the rim the stair runs)
      if (back) {
        pos.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
        uv.push(va, 0, va, w, vb, 0, va, w, vb, w, vb, 0);
      } else {
        pos.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1);
        uv.push(va, 0, vb, 0, va, w, va, w, vb, 0, vb, w);
      }
    }
    // (and its two ends)
    for (const [end, R] of [[i === 0, A], [i === n - 1, B]]) if (end) pos.push(...R[0], ...R[1], ...R[2], ...R[0], ...R[2], ...R[3]) && uv.push(0, 0, 0.2, 0, 0.2, 0.2, 0, 0, 0.2, 0.2, 0, 0.2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
const at = (a, r, y) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

export function build({ kit }) {
  const group = new THREE.Group();
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const stoneG = [];
  const brassG = [];
  const pending = [];

  for (const s of STAIRS) {
    const span = s.a1 - s.a0;
    const angle = (u) => s.a0 + u * span;
    const height = (u) => s.y1 * Math.min(1, Math.max(0, (u - s.head) / (1 - s.head - s.foot)));
    const arc = Math.abs(span) * s.rOut; // metres along the outer side

    // the landings: level with the island at the head, with the terrace at the foot
    const LAND = 8;
    for (let i = 0; i < LAND; i++) {
      const wide = (s.head * arc) / LAND + 0.04;
      stoneG.push(slab(ISLAND - 0.3, s.rOut, angle(((i + 0.5) / LAND) * s.head), wide, 0, THICK));
      stoneG.push(slab(s.rIn, s.rOut, angle(1 - ((i + 0.5) / LAND) * s.foot), wide, s.y1, THICK));
    }
    // the steps between them, each with its nosing proud of the riser below
    // and a brass strip let into it
    const steps = Math.round(-s.y1 / RISE);
    const run = 1 - s.head - s.foot;
    const going = (run * arc) / steps;
    const down = Math.sign(span); // which way along the stair is down
    for (let i = 0; i < steps; i++) {
      const u = s.head + ((i + 0.5) / steps) * run;
      stoneG.push(slab(s.rIn, s.rOut, angle(u), going + 0.03, height(u), THICK));
      stoneG.push(slab(s.rIn, s.rOut, angle(u), 0.09, height(u) + 0.004, 0.05, down * (going / 2 + 0.01), 0xfaf6ee, false));
      brassG.push(slab(s.rIn + 0.24, s.rOut - 0.24, angle(u), 0.03, height(u) + 0.008, 0.012, down * (going / 2 - 0.09), 0xffffff, false));
    }
    // the stringers: a beam down each side that the treads sit between, its
    // top following the stair's line
    const line = (u) => s.y1 * Math.min(1, Math.max(0, (u - s.head) / run));
    for (const [r0, hex] of [[s.rIn - STRINGER.wide + 0.02, 0xb4ab9c], [s.rOut - 0.02, 0xb4ab9c]]) {
      const from = r0 < s.rIn ? s.head * 0.6 : 0;
      stoneG.push(tint(sweep({ r0, r1: r0 + STRINGER.wide, top: (u) => line(u) + STRINGER.over, deep: STRINGER.over + THICK + STRINGER.under, angle, u0: from, u1: 1, n: Math.max(8, Math.round(arc / 0.5)) }), hex));
    }
    // the rails: the outer one all the way to the foot's landing (the terrace
    // is that side of it), the inner from where the head's landing ends
    for (const [r, from, to] of [
      [s.rOut - 0.08, 0, 1 - s.foot],
      [s.rIn + 0.08, s.head, 1],
    ]) {
      const n = Math.max(2, Math.round(((to - from) * arc) / POST_EVERY));
      const tops = [];
      for (let i = 0; i <= n; i++) {
        const u = from + ((to - from) * i) / n;
        const foot = at(angle(u), r, height(u));
        brassG.push(new THREE.CylinderGeometry(0.035, 0.045, RAIL, 8).translate(foot.x, foot.y + RAIL / 2, foot.z), new THREE.SphereGeometry(0.065, 10, 8).translate(foot.x, foot.y + RAIL + 0.03, foot.z));
        tops.push(foot.setY(foot.y + RAIL - 0.08));
      }
      brassG.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tops), n * 6, 0.028, 6));
    }

    // the gate over the head's landing: two posts and the station's name, facing the island
    const mid = angle(s.head / 2);
    const half = (s.head * Math.abs(span) * ISLAND) / 2;
    for (const side of [-1, 1]) {
      const a = mid + (side * half) / ISLAND;
      const p = at(a, ISLAND + 0.15, 0);
      brassG.push(new THREE.CylinderGeometry(0.09, 0.12, GATE.h, 12).translate(p.x, GATE.h / 2, p.z), new THREE.SphereGeometry(0.17, 14, 10).translate(p.x, GATE.h + 0.1, p.z));
    }
    const mat = keep(new THREE.MeshStandardMaterial({ color: 0x8f0f1a, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide }));
    const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(GATE.sign.w, GATE.sign.h)), mat);
    sign.position.copy(at(mid, ISLAND + 0.15, GATE.h - GATE.sign.h / 2 - 0.15));
    sign.rotation.y = -mid - Math.PI / 2; // (its face toward the island's middle)
    group.add(sign);
    pending.push(
      paintSign({ w: 1024, h: 304, edge: '#ffd24a', ...SIGNS[s.name] })
        .then((tex) => {
          keep(tex);
          mat.color.set(0xffffff);
          mat.map = tex;
          mat.emissiveMap = tex;
          mat.emissiveIntensity = 0.45;
          mat.needsUpdate = true;
        })
        .catch(() => {}),
    );
  }

  // the island's own edge: a rail where a walker is turned back, open at each gate
  brassG.push(...edgeRail({ radius: ISLAND - 0.45, doors: doorsOf('island'), posts: 64 }));
  // (the island's own marble with veins in it, and the wear coloured into each tread)
  const veined = marble();
  keep(veined.map);
  const stoneMat = keep(kit.marble.clone());
  stoneMat.map = veined.map;
  stoneMat.vertexColors = true;
  stoneMat.side = THREE.DoubleSide; // (a stringer's ends are seen from either side)
  stoneMat.color.set(0xd6d0c4); // (a step under white: full white bloomed from the stations' walking camera)
  for (const g of stoneG) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / veined.metres, uv.getY(i) / veined.metres);
  }
  const stone = new THREE.Mesh(keep(weld(stoneG)), stoneMat);
  stone.receiveShadow = true;
  const brass = new THREE.Mesh(keep(weld(brassG)), kit.gold);
  group.add(stone, brass);

  // the carpet: a ring, and a runner out to each gate
  const cloth = [new THREE.RingGeometry(CARPET.r0, CARPET.r1, 96, 3).rotateX(-Math.PI / 2)];
  const trim = [];
  for (const r of [CARPET.r0, CARPET.r1]) trim.push(new THREE.RingGeometry(r - 0.06, r + 0.06, 96).rotateX(-Math.PI / 2));
  for (const s of STAIRS) {
    const mid = s.a0 + (s.head / 2) * (s.a1 - s.a0);
    const len = ISLAND - 0.2 - CARPET.r1;
    const strip = (w) => new THREE.PlaneGeometry(len, w).rotateX(-Math.PI / 2).rotateY(-mid).translate(Math.cos(mid) * (CARPET.r1 + len / 2), 0, Math.sin(mid) * (CARPET.r1 + len / 2));
    cloth.push(strip(CARPET.runner));
    for (const side of [-1, 1]) {
      const edge = new THREE.PlaneGeometry(len, 0.1).rotateX(-Math.PI / 2).translate(0, 0, (side * CARPET.runner) / 2);
      trim.push(edge.rotateY(-mid).translate(Math.cos(mid) * (CARPET.r1 + len / 2), 0, Math.sin(mid) * (CARPET.r1 + len / 2)));
    }
  }
  const lay = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  // (its pile and matting the picture hall's scan, ./scans.js, laid in metres,
  // where it was one flat red; a little paler down the middle of the ring and
  // the runners, where the feet go)
  const laid = mergeGeometries(cloth);
  {
    const pos = laid.attributes.position;
    const uv = laid.attributes.uv;
    const col = new Float32Array(pos.count * 3);
    const mid = (CARPET.r0 + CARPET.r1) / 2;
    for (let i = 0; i < pos.count; i++) {
      const [x, z] = [pos.getX(i), pos.getZ(i)];
      uv.setXY(i, x / SCANS.carpet.metres, z / SCANS.carpet.metres);
      const r = Math.hypot(x, z);
      const worn = r > CARPET.r1 + 0.01 ? 0.5 : Math.exp(-(((r - mid) / 0.6) ** 2));
      const k = 0.92 + 0.12 * worn + 0.04 * Math.sin(x * 0.7) * Math.sin(z * 0.9);
      col.set([k, k * (1 + 0.04 * worn), k * (1 + 0.06 * worn)], i * 3);
    }
    laid.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const carpet = new THREE.Mesh(keep(laid), scanned('carpet', { keep, color: 0x8a1018, roughness: 1, normalScale: 0.9, ...lay }));
  carpet.position.y = CARPET.lift;
  carpet.receiveShadow = true;
  const gilt = new THREE.Mesh(keep(mergeGeometries(trim)), keep(new THREE.MeshStandardMaterial({ color: 0xe6b04a, metalness: 0.6, roughness: 0.4, ...lay })));
  gilt.position.y = CARPET.lift + 0.008;
  [...cloth, ...trim].forEach((g) => g.dispose());
  group.add(carpet, gilt);

  return {
    group,
    ready: Promise.all(pending),
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
