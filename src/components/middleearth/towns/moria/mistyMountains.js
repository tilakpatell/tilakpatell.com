// The Misty Mountains over the West-gate: a great wall of jagged slate rising
// behind and either side of the Doors' cliff, buttresses and fissures running
// up it, stepped strata ledges, broken serrated peaks lost in the mist, snow on
// the high ledges; its ends curving round to frame the lake. A dense apron of
// scree below. Geometry is welded and smoothly lit (never flat-shaded); the
// rock's fine fracture, strata and soot come from nodes/fx/jaggedRockNode.js.
//
//   mistyMountains({ gateHeight }) → { group }

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { fbm, makeNoise } from '../../../../lib/paint';
import { applyJaggedRock, displaceJagged, rockHeight, valueNoise3 } from '../../nodes/fx/jaggedRockNode';
import { addCrags } from '../doom/crags';
import { GATE } from './layout';

const X0 = 120;
// cool silver-grey limestone-slate, paler than the night's blue lights would leave it
const GREY = { dark: [0.04, 0.045, 0.055], mid: [0.15, 0.16, 0.18], light: [0.4, 0.42, 0.45] };
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// the crest height above the shore at x: peaks of 70..140 m, saw-toothed
const crest = (x, n) => {
  const big = 78 + (fbm(n, x * 0.012 + 4, 1.7, { octaves: 4 }) - 0.5) * 90;
  const teeth = Math.pow(1 - Math.abs(valueNoise3(x * 0.09, 0, 0, 5)), 2.2) * 30 + Math.pow(1 - Math.abs(valueNoise3(x * 0.31, 3, 0, 9)), 3) * 9;
  return Math.max(48, big + teeth);
};

export function mistyMountains({ gateHeight }) {
  const g = new THREE.Group();
  g.name = 'mistyMountains';
  const n = makeNoise(77);
  const NX = 220;
  const NY = 96;
  const plane = new THREE.PlaneGeometry(2 * X0, 1, NX, NY);
  const wall = displaceJagged(plane, (v) => {
    const x = v.x;
    const u = v.y + 0.5; // 0 foot .. 1 crest
    const top = crest(x, n);
    const yy = u * top;
    // buttresses of rock running up the face, split by fissures, ledges at the beds, a rough skin
    const but = rockHeight(x, yy * 0.05, 0, { scale: 7, seed: 21, octaves: 5, sharp: 2.4 });
    const fin = Math.pow(1 - Math.abs(valueNoise3(x * 0.2, yy * 0.012, 0, 31)), 3.5);
    const fine = rockHeight(x, yy, 3, { scale: 3.2, seed: 5, octaves: 3, sharp: 1.3 });
    const bed = yy * 0.06 + valueNoise3(x * 0.03, yy * 0.02, 0, 3) * 2.2;
    const ledge = sm(0.7, 0.97, bed - Math.floor(bed)) * 3.2 + Math.floor(bed) * 1.4;
    const wrap = 0.0075 * Math.pow(Math.max(0, Math.abs(x) - 26), 2);
    // leans back as it climbs (a cliff, then a steep mountain), a great bulge each side
    // (it only ever recedes from the Doors' cliff: never in front of it)
    const z = Math.min(GATE.cliff - 2.6, GATE.cliff - 3.4 - yy * 0.22 - but * 22 - fin * 9 - fine * 5 - ledge * 0.7) + wrap;
    v.set(x, yy + gateHeight(Math.max(-26, Math.min(22, x)), GATE.cliff) * (1 - u), z);
  });
  const mat = new MeshStandardNodeMaterial({ color: 0x1a2028, roughness: 0.9, metalness: 0 });
  applyJaggedRock(mat, { palette: GREY, scale: 5, strata: 0.22, relief: 1.4, slopeLo: -1, slopeHi: 0.01, snowLine: 62, snowSoft: 16, soot: 0.7, seed: 3 });
  const mesh = new THREE.Mesh(wall, mat);
  mesh.name = 'mistyWall';
  g.add(mesh);

  // scree and fallen blocks along the whole foot, clear of the doors' apron
  const slate = new MeshStandardNodeMaterial({ color: 0x1b2128, roughness: 0.92 });
  applyJaggedRock(slate, { palette: GREY, scale: 1.0, strata: 1.2, relief: 1.2, slopeLo: -1, slopeHi: 0.01, soot: 0.8, seed: 9 });
  addCrags(g, {
    groundHeight: (x, z) => gateHeight(Math.max(-26, Math.min(22, x)), Math.max(GATE.cliff - 6, z)),
    region: { x0: -75, x1: 75, z0: GATE.cliff - 9, z1: GATE.cliff + 1 },
    keepOut: (x, z) => Math.abs(x) < 5 && z > GATE.cliff - 4,
    material: slate,
    big: 4.5,
    clusters: 150,
    seed: 17,
  });
  return { group: g };
}
