// Granby Ct outside the gate: a cul-de-sac, the site owner’s own design and
// nowhere real. The drive from the gate out through the hedge to the
// turning circle, an island in the middle of it with a neem tree and
// marigolds; the street away to the north between kerbs painted black and
// yellow, pavements, lamps along them; the neighbours’ houses on their lots
// behind compound walls, a kolam at every gate, their windows lit, a car in
// each yard, fairy lights down the fronts of the two joining in; cars parked
// at the kerb; and outside the gate, the baraat’s car, white and covered in
// flowers. Laid out by ./granbyplan.js, which it’s walked by.
//
// buildCourt(kit, scene, { detail }) → { update(dt, t), ready } (`ready`:
// the street’s sign, painted when its fonts are in)

import * as THREE from 'three';
import { glowMap } from '../../lib/three/glowMaps';
import { COURT, lotOf } from './granbyplan';
import { heartGeometry, paint } from './herokit';
import { asphaltTexture, hipRoof, kolamMaterial, pavingTexture, tileTexture, toran } from './housekit';
import { catenary, paintSign } from './signs';
import { rng } from './textures';

const TIER = { low: 0, mid: 1, high: 2, ultra: 3 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FAR = 320; // (where the street’s drawn to, well into the fog)
const KERB = 0.12; // the pavements’ height over the road
const STOREY = 3.3;
const SILL = 0.6; // a house’s plinth

// The road’s edge, as a line round the drive, the circle and the street,
// `off` metres out from the asphalt’s: [x, z] from the gate up the east side,
// round the circle and out along the street, and back down the west
export function roadEdge(off = 0, step = 1) {
  const { circle: c, drive, road } = COURT;
  const r = c.r + off;
  const dh = drive[1] + off;
  const rh = road[1] + off;
  const z0 = drive[2];
  const meet = (h) => Math.sqrt(r * r - h * h);
  const arc = (a0, a1) => {
    const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / step));
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / n;
      return [c.x + Math.cos(a) * r, c.z + Math.sin(a) * r];
    });
  };
  const aDrive = Math.atan2(-meet(dh), dh);
  const aRoad = Math.atan2(meet(rh), rh);
  const east = [[dh, z0], ...arc(aDrive, aRoad), [rh, FAR]];
  const west = [[-rh, FAR], ...arc(Math.PI - aRoad, Math.PI - aDrive), [-dh, z0]];
  return { east, west };
}

// a flat shape in plan from [x, z] points (and holes), facing up, its uvs in metres
function plan(points, holes = []) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  return new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2);
}
const scaleUv = (g, k) => {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  return g;
};

// a band standing up along a line of [x, z] points, from y0 to y1 (a kerb’s face)
function ribbon(points, y0, y1) {
  const pos = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [[ax, az], [bx, bz]] = [points[i], points[i + 1]];
    pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.computeVertexNormals();
  return g;
}
// a line of points cut into pieces about `len` long, every other one for each of two colours
function stripes(points, len) {
  const out = [[], []];
  let k = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [[ax, az], [bx, bz]] = [points[i], points[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / len));
    for (let j = 0; j < n; j++, k++)
      out[k % 2].push([
        [ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n],
        [ax + ((bx - ax) * (j + 1)) / n, az + ((bz - az) * (j + 1)) / n],
      ]);
  }
  return out;
}

// a soft round of light, or of shade, for the ground
// (the house's soft round glow, for the light under the lamps: made once)
let roundGlow = null;

function blobTexture(rgb) {
  return paint(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, `rgba(${rgb}, 1)`);
    r.addColorStop(0.5, `rgba(${rgb}, 0.45)`);
    r.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });
}

export function buildCourt(kit, scene, { detail = 'high' } = {}) {
  const tier = TIER[detail] ?? 2;
  const low = tier === 0;
  const lawn = kit.mat('lawn', { color: 0x1e3a1c, roughness: 1 });
  const stone = kit.mat('stone', { color: 0xc9bca4, roughness: 0.85 });
  const frame = kit.mat('frame', { color: 0x1d1714, roughness: 0.5 });
  const teak = kit.mat('teak', { color: 0x5a3216, roughness: 0.55 });
  const steel = kit.mat('steel', { color: 0xd4d8dc, metalness: 1, roughness: 0.28 });
  const night = kit.mat('nightGlass', { color: 0x0b1424, roughness: 0.08, metalness: 0.6, emissive: 0x060a18 });
  const windowLit = kit.glow('windowLit', 0xffc27a, 1.6);
  const windowBright = kit.glow('windowBright', 0xffd9a0, 2.4);
  const asphaltMap = kit.keep(asphaltTexture());
  const asphalt = kit.mat('asphalt', { map: asphaltMap, roughness: 0.92, emissive: 0x050506 });
  const pavingMap = kit.keep(pavingTexture());
  const paving = kit.mat('courtPaving', { map: pavingMap, color: 0xa29e96, roughness: 0.9, emissive: 0x0a0908 });
  const kerbYellow = kit.mat('kerbYellow', { color: 0xe8c22a, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x1a1404 });
  const kerbBlack = kit.mat('kerbBlack', { color: 0x1a1a1c, roughness: 0.7, side: THREE.DoubleSide });
  const linePaint = kit.mat('roadLine', { color: 0xeeeeea, roughness: 0.6, emissive: 0x202020 });
  const iron = kit.mat('iron', { color: 0x16181c, metalness: 0.7, roughness: 0.45 });
  const pole = kit.mat('lampPole', { color: 0x5a5f66, metalness: 0.6, roughness: 0.5 });
  const streetGlow = kit.glow('streetGlow', 0xffd49a, 2.6);
  const globe = kit.glow('gateGlobe', 0xfff0d8, 2);
  const bark = kit.mat('treeBark', { color: 0x4a3a2a, roughness: 0.95 });
  const neem = kit.mat('neem', { color: 0x2c5a26, roughness: 0.85, emissive: 0x050c04 });
  const soil = kit.mat('soil', { color: 0x2a1c12, roughness: 1 });
  const kolam = kolamMaterial(kit);
  const tiles = kit.mat('roofTile', { map: kit.keep(tileTexture()), color: 0xffffff, roughness: 0.8 });
  const darkTiles = kit.mat('roofTileDark', { map: tiles.map, color: 0xb08878, roughness: 0.8 });
  const terrace = kit.mat('terrace', { color: 0x8a8680, roughness: 0.95 });
  const glass = kit.mat('carGlass', { color: 0x0c1016, roughness: 0.06, metalness: 0.5, emissive: 0x04060a });
  const tyre = kit.mat('tyre', { color: 0x121214, roughness: 0.85 });
  const tail = kit.glow('tailLight', 0xd01020, 0.9);
  const head = kit.glow('headLight', 0xfff4dc, 3);
  // a lamp's light on the road: a faint warm round under it, bright in the
  // middle with a long soft tail (the house's glow), no wider than its reach
  const pool = kit.mat(
    'lightPool',
    new THREE.MeshBasicMaterial({
      map: (roundGlow ??= glowMap()),
      color: 0x705534,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    }),
  );
  const shade = kit.mat(
    'carShade',
    new THREE.MeshBasicMaterial({ map: kit.keep(blobTexture('0, 0, 0')), transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
  );
  const walls = new Map();
  const wallOf = (hex) => {
    if (!walls.has(hex)) walls.set(hex, kit.mat(`houseWall${hex.toString(16)}`, { color: hex, roughness: 0.8, emissive: 0x141210 }));
    return walls.get(hex);
  };
  const paints = new Map();
  const paintOf = (hex) => {
    if (!paints.has(hex)) paints.set(hex, kit.mat(`carPaint${hex.toString(16)}`, { color: hex, metalness: 0.55, roughness: 0.3 }));
    return paints.get(hex);
  };
  const box = (m, [x0, x1, z0, z1], y0, y1) => kit.add('box', m, { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0] });
  const strings = { flowers: [], small: [], twinkleA: [], twinkleB: [] };
  const SIZE = { flowers: [0.07, 0], small: [0.035, 0], twinkleA: [0.045, 3], twinkleB: [0.045, 3] };
  const put = (k, p, hex) => strings[k].push([p, hex]);
  const swag = (a, b, sag, hexes, k = 'flowers', step = 0.14) => catenary(a, b, sag, Math.max(4, Math.round(a.distanceTo(b) / step))).forEach((p, i) => put(k, p, hexes[i % hexes.length]));
  const MARIGOLD = [0xff8a00, 0xffc21a, 0xff8a00, 0xf2ede2];
  const ROSES = [0xc8102e, 0xe8336a, 0xc8102e, 0xf6f0e4];

  // the ground beyond the lawn, the lawn’s own grass (so the edge of it never shows)
  kit.addGeo(new THREE.RingGeometry(66, FAR, 64, 1).rotateX(-Math.PI / 2), lawn, { p: [0, -0.01, 0] });

  // the road and its pavements, the kerbs between them painted black and yellow
  const road = roadEdge(0);
  const pave = roadEdge(COURT.circle.pave);
  const ring = (e) => [...e.east, ...e.west];
  kit.addGeo(scaleUv(plan(ring(road)), 1 / 3), asphalt, { p: [0, 0.02, 0] });
  // (each side’s pavement a band: its outer edge out, its kerb back)
  for (const side of ['east', 'west']) kit.addGeo(scaleUv(plan([...pave[side], ...[...road[side]].reverse()]), 1 / 1.2), paving, { p: [0, KERB, 0] });
  for (const side of ['east', 'west']) {
    const [a, b] = stripes(road[side], low ? 3 : 1);
    for (const [m, pieces] of [
      [kerbYellow, a],
      [kerbBlack, b],
    ])
      for (const seg of pieces) kit.addGeo(ribbon(seg, 0.02, KERB + 0.005), m, {});
    kit.addGeo(ribbon(pave[side], -0.01, KERB), kit.mat('kerbStone', { color: 0x8c877e, roughness: 0.9, side: THREE.DoubleSide }), {});
  }
  // (the pavements’ ends at the gate)
  for (const s of [-1, 1])
    box(stone, s < 0 ? [-COURT.drive[1] - 3, -COURT.drive[1], COURT.drive[2] - 0.05, COURT.drive[2]] : [COURT.drive[1], COURT.drive[1] + 3, COURT.drive[2] - 0.05, COURT.drive[2]], 0, KERB);
  // a dashed line up the middle of the street
  for (let z = COURT.road[2] + 4; z < FAR; z += 6) box(linePaint, [-0.07, 0.07, z, z + 3], 0.02, 0.026);

  // the island: a kerb in black and yellow, earth, marigolds, a neem tree, little lights round it
  const c = COURT.circle;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    kit.add('box', i % 2 ? kerbBlack : kerbYellow, {
      p: [c.x + Math.cos(a) * (c.island - 0.15), 0.22, c.z + Math.sin(a) * (c.island - 0.15)],
      r: [0, -a, 0],
      s: [0.3, 0.45, ((Math.PI * 2 * c.island) / 28) * 1.02],
    });
  }
  kit.add('cyl', soil, { p: [c.x, 0.2, c.z], s: [(c.island - 0.25) * 2, 0.4, (c.island - 0.25) * 2] });
  const tree = (x, z, s = 1, k = 1) => {
    kit.add('cyl', bark, { p: [x, 1.6 * s, z], s: [0.5 * s, 3.2 * s, 0.5 * s] });
    const r = rng(k);
    for (let i = 0; i < (low ? 3 : 6); i++) {
      const a = r() * Math.PI * 2;
      const d = (0.6 + r() * 1.2) * s;
      kit.add('sphere', neem, { p: [x + Math.cos(a) * d, (3.6 + r() * 1.4) * s, z + Math.sin(a) * d], s: (2.2 + r() * 1.2) * s });
    }
  };
  tree(c.x, c.z, 1.25, 3);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399;
    const d = 1.2 + (i % 4) * 0.5;
    put('flowers', V(c.x + Math.cos(a) * d, 0.45, c.z + Math.sin(a) * d), [0xff8a00, 0xffc21a, 0xd81e3a, 0xf6f0e4][i % 4]);
  }
  if (!low) for (let i = 0; i < 40; i++) put('twinkleA', V(c.x + Math.cos((i / 40) * Math.PI * 2) * c.island, 0.5, c.z + Math.sin((i / 40) * Math.PI * 2) * c.island), [0xfff1c4, 0xffc86a][i % 2]);

  // the street lamps: a pole, an arm out over the road, a lamp lit, its light on the ground
  const toward = (x, z) => (Math.hypot(x - c.x, z - c.z) < c.r + c.pave + 1 ? [c.x - x, c.z - z] : [-x, 0]);
  for (const [x, z] of COURT.lamps) {
    const [dx, dz] = toward(x, z);
    const n = Math.hypot(dx, dz);
    const [ux, uz] = [dx / n, dz / n];
    kit.add('cyl', pole, { p: [x, 3.25, z], s: [0.16, 6.5, 0.16] });
    kit.add('cyl', pole, { p: [x, 0.3, z], s: [0.3, 0.6, 0.3] });
    kit.add('box', pole, { p: [x + ux * 0.8, 6.45, z + uz * 0.8], r: [0, Math.atan2(ux, uz), 0], s: [0.08, 0.08, 1.7] });
    kit.add('box', frame, { p: [x + ux * 1.6, 6.42, z + uz * 1.6], r: [0, Math.atan2(ux, uz), 0], s: [0.3, 0.12, 0.6] });
    kit.add('box', streetGlow, { p: [x + ux * 1.6, 6.35, z + uz * 1.6], r: [0, Math.atan2(ux, uz), 0], s: [0.24, 0.03, 0.5] });
    if (!low) kit.addGeo(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), pool, { p: [x + ux * 1.6, KERB + 0.02, z + uz * 1.6] });
  }

  // the street’s name on its post (painted when the fonts are in)
  const [sx, sz] = COURT.sign;
  kit.add('cyl', pole, { p: [sx, 1.5, sz], s: [0.08, 3, 0.08] });
  kit.add('box', pole, { p: [sx + 0.03, 2.85, sz], s: [0.03, 0.46, 1.66] });
  const ready = paintSign({ w: 1024, h: 256, bg: '#1f6a3c', edge: '#f4f1e6', lines: [{ en: 'GRANBY CT', y: 132, size: 150, color: '#f4f1e6' }] }).then((tex) => {
    const m = kit.keep(new THREE.MeshStandardMaterial({ map: kit.keep(tex), roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
    const sign = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(1.6, 0.4)), m);
    sign.position.set(sx + 0.01, 2.85, sz);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
  });

  // a car: its body, its cabin glass under the roof, its wheels, its lights (on, if it’s waiting)
  const car = (x, z, yaw, hex, lit = false) => {
    const [cs, sn] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (lx, ly, lz) => [x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs];
    const part = (shape, m, p, s, r = [0, 0, 0]) => kit.add(shape, m, { p: at(...p), s, r: [r[0], yaw + r[1], r[2]], order: 'YXZ' });
    const body = paintOf(hex);
    part('box', body, [0, 0.58, 0], [1.84, 0.58, 4.4]);
    part('box', body, [0, 0.84, -1.55], [1.8, 0.1, 1.2], [-0.12, 0, 0]);
    part('box', glass, [0, 1.1, 0.25], [1.6, 0.48, 2.3]);
    part('box', body, [0, 1.36, 0.35], [1.62, 0.07, 1.9]);
    for (const s of [-1, 1]) for (const lz of [-0.88, 1.38]) part('box', body, [s * 0.79, 1.1, lz], [0.05, 0.5, 0.1]);
    for (const s of [-1, 1])
      for (const lz of [-1.4, 1.45]) {
        part('cyl', tyre, [s * 0.82, 0.34, lz], [0.68, 0.24, 0.68], [0, 0, Math.PI / 2]);
        part('cyl', steel, [s * 0.95, 0.34, lz], [0.36, 0.02, 0.36], [0, 0, Math.PI / 2]);
      }
    for (const s of [-1, 1]) {
      part('box', lit ? head : glass, [s * 0.62, 0.66, -2.2], [0.42, 0.14, 0.04]);
      part('box', tail, [s * 0.66, 0.7, 2.2], [0.36, 0.12, 0.04]);
    }
    for (const lz of [-2.21, 2.21]) part('box', kit.mat('plate', { color: 0xf2f0e6, roughness: 0.5 }), [0, 0.45, lz], [0.5, 0.12, 0.02]);
    kit.addGeo(new THREE.PlaneGeometry(2.8, 5.4).rotateX(-Math.PI / 2), shade, { p: [x, 0.045, z], r: [0, yaw, 0] });
    return at;
  };
  COURT.cars.forEach(([x, z, yaw, hex]) => car(x, z, yaw, hex));

  // the baraat’s car: white, garlands over its bonnet and along its sides, a heart of roses on its bonnet
  {
    const [x, z, yaw] = COURT.baraat;
    const at = car(x, z, yaw, 0xf4f4f2, true);
    const P = (lx, ly, lz) => V(...at(lx, ly, lz));
    swag(P(-0.85, 0.9, -2.15), P(0, 1.36, -0.85), 0.12, MARIGOLD);
    swag(P(0.85, 0.9, -2.15), P(0, 1.36, -0.85), 0.12, MARIGOLD);
    swag(P(-0.8, 1.42, -0.6), P(0.8, 1.42, -0.6), 0.05, ROSES);
    swag(P(-0.8, 1.42, 1.2), P(0.8, 1.42, 1.2), 0.05, ROSES);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) swag(P(s * 0.94, 0.86, -2 + k), P(s * 0.94, 0.86, -1 + k), 0.18, k % 2 ? ROSES : MARIGOLD);
      swag(P(s * 0.81, 1.38, -0.88), P(s * 0.81, 1.38, 1.38), 0.08, [0xfbf7ea], 'small', 0.06);
    }
    for (let k = 0; k < 7; k++) swag(P(-0.75 + k * 0.25, 0.86, 2.21), P(-0.75 + k * 0.25, 0.45, 2.21), 0.01, ROSES);
    const heart = kit.keep(heartGeometry(0.42, 0.08));
    // (its lobes to the windscreen, a string of jasmine round it)
    kit.addGeo(heart, kit.mat('roses', { color: 0xc8102e, roughness: 0.75, emissive: 0x2a0206 }), { p: at(0, 0.95, -1.6), r: [Math.PI / 2 - 0.12, yaw, 0], order: 'YXZ' });
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const hx = 0.16 * Math.sin(a) ** 3;
      const hz = 0.13 * Math.cos(a) - 0.05 * Math.cos(2 * a) - 0.02 * Math.cos(3 * a) - 0.01 * Math.cos(4 * a) + 0.045;
      put('small', P(hx * 1.7, 0.97, -1.6 + hz * 1.7), 0xfbf7ea);
    }
  }

  // the neighbours: each house on its lot behind its compound wall
  const r = rng(77);
  const fairy = [];
  COURT.houses.forEach((h, i) => {
    const lot = lotOf(h);
    const { s } = lot;
    const wall = wallOf(h.wall);
    const [hx0, hx1, hz0, hz1] = lot.house;
    const face = s > 0 ? hx1 : hx0; // (the front, toward the road)
    const back = s > 0 ? hx0 : hx1;
    const top = SILL + STOREY * 2;
    box(stone, [hx0 - 0.3, hx1 + 0.3, hz0 - 0.3, hz1 + 0.3], 0, SILL);
    box(wall, lot.house, SILL, top);
    box(stone, [hx0 - 0.08, hx1 + 0.08, hz0 - 0.08, hz1 + 0.08], SILL + STOREY - 0.1, SILL + STOREY + 0.1);
    // windows: on the front, the two sides and the back, each under its sunshade
    const win = (x, z, y, alongX, out) => {
      const lit = r() < h.lit ? (r() < 0.3 ? windowBright : windowLit) : night;
      const k = alongX ? [x, z + out * 0.03] : [x + out * 0.03, z];
      kit.add('box', frame, { p: [k[0], y, k[1]], s: alongX ? [1.5, 1.7, 0.06] : [0.06, 1.7, 1.5] });
      kit.add('box', lit, { p: [k[0] + (alongX ? 0 : out * 0.02), y, k[1] + (alongX ? out * 0.02 : 0)], s: alongX ? [1.3, 1.5, 0.06] : [0.06, 1.5, 1.3] });
      // (a grille of bars across it)
      if (tier > 1) for (const b of [-0.33, 0, 0.33]) kit.add('box', iron, { p: [k[0] + (alongX ? b : out * 0.06), y, k[1] + (alongX ? out * 0.06 : b)], s: [0.025, 1.5, 0.025] });
      const j = alongX ? [x, z + out * 0.33] : [x + out * 0.33, z];
      kit.add('box', wall, { p: [j[0], y + 1.05, j[1]], s: alongX ? [1.9, 0.08, 0.66] : [0.66, 0.08, 1.9] });
    };
    for (let f = 0; f < 2; f++) {
      const y = SILL + STOREY * f + 1.7;
      for (const dz of [-4.5, -1]) win(face, h.z + dz, y, false, s);
      for (const dx of [-2.5, 2.5]) for (const zz of [hz0, hz1]) win(lot.house[0] + 5 + dx, zz, y, true, zz === hz0 ? -1 : 1);
      if (!low) for (const dz of [-4, 0, 4]) win(back, h.z + dz, y, false, -s);
    }
    // the front door, its steps and a lamp by it; a balcony over it
    const [dx, dz] = lot.door;
    box(teak, [dx + s * 0.02 - 0.04, dx + s * 0.02 + 0.04, dz - 0.6, dz + 0.6], SILL, SILL + 2.3);
    box(frame, [dx + s * 0.02 - 0.05, dx + s * 0.02 + 0.05, dz - 0.72, dz + 0.72], SILL + 2.3, SILL + 2.42);
    for (let k = 0; k < 2; k++) box(stone, s > 0 ? [dx, dx + 0.9 - k * 0.45, dz - 1, dz + 1] : [dx - 0.9 + k * 0.45, dx, dz - 1, dz + 1], 0, (k + 1) * 0.3);
    kit.add('box', globe, { p: [dx + s * 0.12, SILL + 2.0, dz + 0.95], s: [0.16, 0.24, 0.16] });
    toran(kit, dz - 0.7, dz + 0.7, SILL + 2.55, dx + s * 0.1, true);
    box(stone, s > 0 ? [dx, dx + 1.3, dz - 1.4, dz + 1.4] : [dx - 1.3, dx, dz - 1.4, dz + 1.4], SILL + STOREY - 0.1, SILL + STOREY + 0.06);
    for (const y of [0.35, 0.7, 1.0]) box(iron, s > 0 ? [dx + 1.24, dx + 1.3, dz - 1.4, dz + 1.4] : [dx - 1.3, dx - 1.24, dz - 1.4, dz + 1.4], SILL + STOREY + y, SILL + STOREY + y + 0.04);
    box(night, [dx + s * 0.02 - 0.03, dx + s * 0.02 + 0.03, dz - 0.55, dz + 0.55], SILL + STOREY + 0.1, SILL + STOREY + 2.2);
    // the roof: Mangalore tiles, or flat with a parapet, the water tank and the stair’s head
    if (h.roof === 'flat') {
      for (const [x0, x1, z0, z1] of [
        [hx0, hx1, hz0, hz0 + 0.2],
        [hx0, hx1, hz1 - 0.2, hz1],
        [hx0, hx0 + 0.2, hz0, hz1],
        [hx1 - 0.2, hx1, hz0, hz1],
      ])
        box(wall, [x0, x1, z0, z1], top, top + 1);
      box(terrace, [hx0 + 0.2, hx1 - 0.2, hz0 + 0.2, hz1 - 0.2], top - 0.05, top + 0.02);
      box(wall, s > 0 ? [back + 0.2, back + 3.2, hz1 - 3.2, hz1 - 0.2] : [back - 3.2, back - 0.2, hz1 - 3.2, hz1 - 0.2], top, top + 2.6);
      kit.add('cyl', frame, { p: [back + s * 1.6, top + 3.3, hz1 - 1.7], s: [1.3, 1.3, 1.3] });
    } else {
      kit.addGeo(kit.keep(hipRoof(hx1 - hx0, hz1 - hz0, 2.6, 0.7)), h.roof === 0x8e3a22 ? tiles : darkTiles, { p: [(hx0 + hx1) / 2, top, h.z] });
      box(stone, [hx0 - 0.7, hx1 + 0.7, hz0 - 0.7, hz1 + 0.7], top - 0.1, top);
    }
    // the compound wall: its coping, its pillars, a lamp on each of the gate’s, the gate open; a kolam outside it
    const [wx0, wx1, wz0, wz1] = lot.wall;
    const cw = COURT.lot.wall;
    const backWall = s > 0 ? wx0 : wx1;
    const pieces = [
      [backWall - 0.15, backWall + 0.15, wz0, wz1],
      [wx0, wx1, wz0 - 0.15, wz0 + 0.15],
      [wx0, wx1, wz1 - 0.15, wz1 + 0.15],
      [lot.front - 0.15, lot.front + 0.15, wz0, lot.gate[0]],
      [lot.front - 0.15, lot.front + 0.15, lot.gate[1], wz1],
    ];
    for (const [x0, x1, z0, z1] of pieces) {
      box(wall, [x0, x1, z0, z1], 0, cw);
      box(stone, [x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05], cw, cw + 0.08);
    }
    for (const gz of lot.gate) {
      box(wall, [lot.front - 0.3, lot.front + 0.3, gz - 0.3, gz + 0.3], 0, cw + 0.5);
      kit.add('sphere', tier > 0 ? globe : stone, { p: [lot.front, cw + 0.72, gz], s: 0.34 });
      box(iron, s > 0 ? [lot.front - 1.8, lot.front - 0.2, gz - 0.03, gz + 0.03] : [lot.front + 0.2, lot.front + 1.8, gz - 0.03, gz + 0.03], 0.1, 1.5);
    }
    // (its drive out across the verge to the pavement, a kolam on it at the gate)
    const gz = (lot.gate[0] + lot.gate[1]) / 2;
    const rim = c.r + c.pave;
    const edge = Math.abs(gz - c.z) < rim ? Math.sqrt(rim * rim - (gz - c.z) ** 2) : COURT.road[1] + c.pave;
    box(kit.mat('yard', { color: 0x8f8a80, roughness: 0.9 }), s > 0 ? [lot.front, -edge, lot.gate[0], lot.gate[1]] : [edge, lot.front, lot.gate[0], lot.gate[1]], 0, 0.04);
    kit.addGeo(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), kolam, { p: [lot.front + s * 1.6, 0.05, gz] });
    // the yard: paved from the gate to the door, the car, the tulsi, a tree at the back
    box(kit.mat('yard', { color: 0x8f8a80, roughness: 0.9 }), s > 0 ? [face + 0.9, lot.front, hz0 + 1, hz1 - 1] : [lot.front, face - 0.9, hz0 + 1, hz1 - 1], 0, 0.03);
    const [cx, cz] = lot.car;
    car(cx, cz, (s * Math.PI) / 2, COURT.cars[(i * 2 + 1) % COURT.cars.length][3]);
    const [tx, tz] = lot.tulsi;
    box(wall, [tx - 0.35, tx + 0.35, tz - 0.35, tz + 0.35], 0, 0.9);
    box(kit.mat('kumkum', { color: 0xb3122e, roughness: 0.7 }), [tx - 0.36, tx + 0.36, tz - 0.36, tz + 0.36], 0.4, 0.55);
    kit.add('sphere', neem, { p: [tx, 1.15, tz], s: [0.6, 0.6, 0.6] });
    tree(...lot.tree, 1, i + 11);
    // fairy lights hung down its front, and along its wall, for the two that are joining in
    if (h.lights && !low) for (let k = 0, z = hz0 + 0.3; z < hz1 - 0.2; z += tier > 1 ? 0.45 : 0.9, k++) for (let y = top - 0.15; y > SILL + 0.3; y -= 0.24) fairy.push([V(face + s * 0.12, y, z), k]);
    if (h.lights && !low) for (let z = wz0; z < wz1; z += 0.3) fairy.push([V(lot.front + s * 0.18, cw + 0.12, z), 1]);
  });
  for (const [p, k] of fairy) put(k % 2 ? 'twinkleA' : 'twinkleB', p, [0xffd27a, 0xfff1c4, 0xff7ad0, 0x7ad8ff][Math.floor(p.y * 4) % 4]);

  // the strings, a draw each; the fairy lights in two sets, twinkling in turn
  const glows = [];
  for (const [k, list] of Object.entries(strings)) {
    if (!list.length) continue;
    const mesh = kit.beads(
      list.map(([p]) => p),
      list.map(([, h]) => h),
      ...SIZE[k],
    );
    scene.add(mesh);
    if (k.startsWith('twinkle')) glows.push(kit.live(mesh.material)); // (they twinkle: kept their own draws)
  }

  return {
    ready,
    update(dt, t) {
      glows.forEach((m, i) => m.color.setScalar(0.55 + 0.45 * Math.max(0, Math.sin(t * 2.2 + i * Math.PI))));
    },
  };
}
