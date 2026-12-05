// The ways down from the island to its three stations, built: for each of
// ./routes.js's stairs a landing at the island's edge under a painted gate,
// marble steps round the outside of the rim with a brass rail either side,
// and a landing at the terrace's door. And on the island's floor a red
// carpet: a ring outside the exhibits, and a runner from it to each gate, so
// the ways are seen from anywhere on it.
//
// build({ kit }) → { group, ready, dispose }: the group is in the island's
//   own metres (the scene's)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLAND } from './island';
import { STAIRS, doorsOf } from './routes';
import { WORDS, paintSign } from './signs';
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

// a slab between two radii and two angles, its top at y: a box, turned to face the middle
const slab = (r0, r1, a, wide, y, thick) =>
  new THREE.BoxGeometry(r1 - r0, thick, wide)
    .rotateY(-a)
    .translate(Math.cos(a) * ((r0 + r1) / 2), y - thick / 2, Math.sin(a) * ((r0 + r1) / 2));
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
    // the steps between them
    const steps = Math.round(-s.y1 / RISE);
    const run = 1 - s.head - s.foot;
    for (let i = 0; i < steps; i++) {
      const u = s.head + ((i + 0.5) / steps) * run;
      stoneG.push(slab(s.rIn, s.rOut, angle(u), (run * arc) / steps + 0.03, height(u), THICK));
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
  const stone = new THREE.Mesh(keep(mergeGeometries(stoneG)), kit.marble);
  stone.receiveShadow = true;
  const brass = new THREE.Mesh(keep(mergeGeometries(brassG)), kit.gold);
  [...stoneG, ...brassG].forEach((g) => g.dispose());
  group.add(stone, brass);

  // the carpet: a ring, and a runner out to each gate
  const cloth = [new THREE.RingGeometry(CARPET.r0, CARPET.r1, 96).rotateX(-Math.PI / 2)];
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
  const carpet = new THREE.Mesh(keep(mergeGeometries(cloth)), keep(new THREE.MeshStandardMaterial({ color: 0x8a1018, roughness: 0.95, ...lay })));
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
