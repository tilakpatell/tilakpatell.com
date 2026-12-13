// Granby Ct: the mansion the party is at. A white house of three floors at
// the top of the lawn, built wall by wall from its plan (./granbyplan.js, the
// one it’s walked by): quoins up its corners, a cornice with its teeth under
// the eaves, every window framed and lit, hipped roofs of Mangalore tiles with
// a brass kalasam at each end of the ridges, its name over the door and a
// balcony over the portico for looking down on everyone. Its doors stand open
// on the rooms inside (./mansioninside.js). A pool in front of it with diyas
// and lotuses floating on it; a garden gazebo off to the side with the way
// to the island swirling inside it; at the bottom of the lawn the gate,
// dressed for a South Indian wedding: banana plants tied to its posts, mango
// leaves over it, marigolds everywhere, a brass lamp each side and a welcome
// in Telugu; and out of the gate, the court itself (./granbyct.js).
//
// buildMansion(kit, scene, { detail }) → { portal, portalAt, update(dt, t), spots }
// (`portal`: the gazebo’s swirl, to click; `spots`: where the camera goes to
// look at each, { target, dist, yaw, pitch })

import * as THREE from 'three';
import { buildCourt } from './granbyct';
import { HOUSE, LEVEL, PORCH, WALLS, wallPieces } from './granbyplan';
import { banana, garland, hipRoof, lamp, tileTexture, toran } from './housekit';
import { buildInside } from './mansioninside';
import { paintSign } from './signs';

export const MANSION = { front: HOUSE.front, width: HOUSE.wing * 2, depth: HOUSE.front - HOUSE.back };
export { banana, garland, lamp, toran }; // (./heroset.js and ./heroprops.js dress the party with them)
export const POOL = { x0: -10, x1: 10, z0: -20, z1: -6 };
export const GAZEBO = new THREE.Vector3(30, 0, -8);
export const GATE_Z = 46;
// the coconut palms round the lawn (./herogrounds.js plants between them)
export const PALMS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  const r = 52 + (i % 3) * 4;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r * 0.9, h: 9 + (i % 4) * 1.6, lean: 1.2 + (i % 3) * 0.6, a: a + 2 };
}).filter(({ x, z }) => !(z < -40 && Math.abs(x) < 30) && !(z > 40 && Math.abs(x) < 9)); // (not behind the house, nor in the gate)

const WATER_VS = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WATER_FS = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
uniform float time;
float caustic(vec2 p, float t) {
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    p += vec2(sin(p.y * 1.3 + t * (0.6 + fi * 0.2)), cos(p.x * 1.1 - t * (0.5 + fi * 0.15))) * 0.6;
    c += 1.0 / (1.0 + 20.0 * abs(sin(p.x + p.y * 0.7) * cos(p.y - p.x * 0.4)));
  }
  return c / 3.0;
}
void main() {
  vec2 p = vWorld.xz * 0.55;
  float c = caustic(p, time);
  float edge = smoothstep(0.0, 0.08, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  vec3 deep = vec3(0.0, 0.18, 0.42);
  vec3 shallow = vec3(0.05, 0.75, 1.0);
  vec3 col = mix(shallow * 1.3, deep, edge * 0.7);
  col += vec3(0.6, 1.0, 1.0) * pow(c, 2.2) * 1.8;
  gl_FragColor = vec4(col, 1.0);
}`;

const SWIRL_FS = /* glsl */ `
varying vec2 vUv;
uniform float time;
uniform float power;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.0) discard;
  float a = atan(q.y, q.x);
  float s = sin(a * 5.0 + r * 14.0 - time * 3.0) * 0.5 + 0.5;
  vec3 col = mix(vec3(0.9, 0.12, 0.1), vec3(1.0, 0.75, 0.25), s);
  col *= 1.2 + (1.0 - r) * 2.0 + power * 3.0;
  float rim = smoothstep(0.86, 1.0, r);
  col = mix(col, vec3(1.0, 0.85, 0.4) * 3.0, rim);
  gl_FragColor = vec4(col, 1.0);
}`;

// a coconut palm: a leaning trunk in rings, fronds hanging from the top
function palm(kit, x, z, h, lean, turn) {
  const bark = kit.mat('bark', { color: 0x7a5a3a, roughness: 0.95 });
  const frond = kit.mat('frond', { color: 0x2f6b2a, roughness: 0.8, side: THREE.DoubleSide });
  const nut = kit.mat('coconut', { color: 0x5a3b1c, roughness: 0.7 });
  const rings = 9;
  let px = x;
  let pz = z;
  let y = 0;
  const dx = Math.sin(turn) * lean;
  const dz = Math.cos(turn) * lean;
  for (let i = 0; i < rings; i++) {
    const seg = h / rings;
    const k = (i / rings) ** 1.6;
    kit.add('cyl', bark, { p: [px + dx * k, y + seg / 2, pz + dz * k], s: [0.42 - i * 0.012, seg * 1.04, 0.42 - i * 0.012] });
    y += seg;
  }
  px += dx;
  pz += dz;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    kit.add('box', frond, { p: [px + Math.cos(a) * 1.5, y - 0.35, pz + Math.sin(a) * 1.5], r: [0, -a, 0.55], s: [3.2, 0.04, 0.7], order: 'YZX' });
  }
  for (let i = 0; i < 4; i++) kit.add('sphere', nut, { p: [px + Math.cos(i * 1.6) * 0.3, y - 0.45, pz + Math.sin(i * 1.6) * 0.3], s: 0.32 });
}

export function buildMansion(kit, scene, { detail = 'high' } = {}) {
  const low = detail === 'low';
  const white = kit.mat('render', { color: 0xf2ece0, roughness: 0.75 });
  const stone = kit.mat('stone', { color: 0xc9bca4, roughness: 0.85 });
  const frame = kit.mat('frame', { color: 0x1d1714, roughness: 0.5 });
  const windowLit = kit.glow('windowLit', 0xffc27a, 1.6);
  const windowBright = kit.glow('windowBright', 0xffd9a0, 2.4);
  const glass = kit.mat('glass', { color: 0x9fd6ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 });
  const brass = kit.mat('brass', { color: 0xd9a441, metalness: 1, roughness: 0.25 });
  const plinthStone = kit.mat('plinthStone', { color: 0x9c8f7a, roughness: 0.9 });
  const paintIn = kit.mat('innerPaint', { color: 0xf4e3c6, roughness: 0.8, emissive: 0x2a1c0c });
  const night = kit.mat('nightGlass', { color: 0x0b1424, roughness: 0.08, metalness: 0.6, emissive: 0x060a18 });
  const curtain = kit.mat('curtain', { color: 0x7d0f1c, roughness: 0.9, emissive: 0x1a0204 });
  const gold = kit.mat('gilt', { color: 0xc8962e, metalness: 0.9, roughness: 0.35 });
  const teak = kit.mat('teak', { color: 0x5a3216, roughness: 0.55 });
  const F = MANSION.front;
  const G = LEVEL.ground;

  // the plinth, its moulded edge, and the house on it: every wall from the plan (./granbyplan.js)
  const [px0, px1, pz0, pz1] = HOUSE.plinth;
  kit.add('box', plinthStone, { p: [(px0 + px1) / 2, G / 2, (pz0 + pz1) / 2], s: [px1 - px0, G, pz1 - pz0] });
  for (const [x, z, w, d] of [
    [(px0 + px1) / 2, pz1, px1 - px0 + 0.3, 0.3],
    [(px0 + px1) / 2, pz0, px1 - px0 + 0.3, 0.3],
    [px0, (pz0 + pz1) / 2, 0.3, pz1 - pz0],
    [px1, (pz0 + pz1) / 2, 0.3, pz1 - pz0],
  ])
    kit.add('box', stone, { p: [x, G - 0.08, z], s: [w, 0.16, d] });
  // (where a box goes on a wall: `a` along it, at height y, `off` out from its outer face, or in from its inner)
  const onWall = (w, a, y, off, [len, h, deep], inner = false) => {
    const [x0, x1, z0, z1] = w.box;
    const out = -w.inside; // (the outward side, +1 or −1)
    const face = w.along === 'x' ? (out > 0 ? z1 : z0) : out > 0 ? x1 : x0;
    const k = inner ? face - out * (HOUSE.t + off) : face + out * off;
    return w.along === 'x' ? { p: [a, y, k], s: [len, h, deep] } : { p: [k, y, a], s: [deep, h, len] };
  };
  for (const w of WALLS) {
    const pieces = wallPieces(w);
    for (const p of pieces) {
      const [x0, x1, z0, z1] = p.box;
      kit.add('box', w.inside === 0 ? paintIn : white, { p: [(x0 + x1) / 2, (p.y0 + p.y1) / 2, (z0 + z1) / 2], s: [x1 - x0, p.y1 - p.y0, z1 - z0] });
      if (w.inside === 0 || p.y0 >= LEVEL.foyerTop) continue;
      // its inside painted, as far up as there’s a room to see it from
      const top = Math.min(p.y1, LEVEL.foyerTop);
      const a0 = w.along === 'x' ? x0 : z0;
      const a1 = w.along === 'x' ? x1 : z1;
      kit.add('box', paintIn, onWall(w, (a0 + a1) / 2, (p.y0 + top) / 2, 0.01, [a1 - a0, top - p.y0, 0.02], true));
    }
    if (w.inside === 0) continue;
    const [x0, x1, z0, z1] = w.box;
    const [a0, a1] = w.along === 'x' ? [x0, x1] : [z0, z1];
    // a band between the floors, the cornice under the eaves and the teeth under it
    for (const y of [LEVEL.first, LEVEL.second]) if (y > w.y0 && y < w.y1) kit.add('box', stone, onWall(w, (a0 + a1) / 2, y, 0.06, [a1 - a0 + 0.24, 0.26, 0.14]));
    kit.add('box', stone, onWall(w, (a0 + a1) / 2, w.y1 - 0.3, 0.18, [a1 - a0 + 0.7, 0.5, 0.36]));
    if (!low) for (let a = a0 + 0.3; a < a1 - 0.2; a += 0.5) kit.add('box', stone, onWall(w, a, w.y1 - 0.66, 0.08, [0.16, 0.2, 0.16]));
    // the windows: frame, pane lit from within, sill, lintel and keystone; inside, the night through the glass between curtains
    for (const { at, floors } of w.windows ?? [])
      for (const f of floors)
        at.forEach((a, i) => {
          const y = G + f * 4.2 + 2.1;
          const lit = (i + f) % 3 === 0 ? windowBright : windowLit;
          kit.add('box', frame, onWall(w, a, y, 0.02, [1.9, 2.7, 0.1]));
          kit.add('box', lit, onWall(w, a, y, 0.06, [1.6, 2.4, 0.05]));
          kit.add('box', stone, onWall(w, a, y - 1.42, 0.12, [2.2, 0.14, 0.34]));
          kit.add('box', stone, onWall(w, a, y + 1.48, 0.08, [2.2, 0.26, 0.24]));
          if (!low) kit.add('box', stone, onWall(w, a, y + 1.5, 0.14, [0.34, 0.42, 0.26]));
          const central = Math.abs(w.box[0] + w.box[1]) < 1 && w.along === 'x';
          const seen = f === 0 ? !(central && w.box[3] === F && a < -7) : f === 1 && central && Math.abs(a) < HOUSE.foyer;
          if (!seen) return;
          kit.add('box', teak, onWall(w, a, y, 0.03, [1.9, 2.7, 0.06], true));
          kit.add('box', night, onWall(w, a, y, 0.06, [1.6, 2.4, 0.02], true));
          if (low) return;
          for (const side of [-1, 1]) kit.add('box', curtain, onWall(w, a + side * 1.05, y - 0.05, 0.12, [0.55, 2.9, 0.08], true));
          kit.add('box', gold, onWall(w, a, y + 1.55, 0.14, [2.8, 0.28, 0.12], true));
        });
  }
  // stone quoins up the front corners, long and short in turn
  if (!low)
    for (const [x, z, top, sx] of [
      [-HOUSE.mid, F, LEVEL.eaves, -1],
      [HOUSE.mid, F, LEVEL.eaves, 1],
      [-HOUSE.wing, HOUSE.wingFront, LEVEL.second, -1],
      [HOUSE.wing, HOUSE.wingFront, LEVEL.second, 1],
    ])
      for (let y = G + 0.3, k = 0; y < top - 0.8; y += 0.6, k++) {
        const long = k % 2 ? 0.5 : 0.85;
        kit.add('box', stone, { p: [x - sx * (long / 2 - 0.05), y, z + 0.05], s: [long, 0.5, 0.12] });
        kit.add('box', stone, { p: [x + sx * 0.05, y, z - (k % 2 ? 0.85 : 0.5) / 2 + 0.05], s: [0.12, 0.5, k % 2 ? 0.85 : 0.5] });
      }

  // the roofs: Mangalore tiles, hipped, a brass kalasam at each end of the ridges
  const tiles = kit.mat('roofTile', { map: kit.keep(tileTexture()), color: 0xffffff, roughness: 0.8 });
  const soffit = kit.mat('soffit', { color: 0xe9dfcc, roughness: 0.85 });
  for (const [x, z, w, d, y, h] of [
    [0, (F + HOUSE.back) / 2, HOUSE.mid * 2, F - HOUSE.back, LEVEL.eaves, 4.2],
    [-(HOUSE.mid + HOUSE.wing) / 2, (HOUSE.wingFront + HOUSE.back) / 2, HOUSE.wing - HOUSE.mid, HOUSE.wingFront - HOUSE.back, LEVEL.second, 3.4],
    [(HOUSE.mid + HOUSE.wing) / 2, (HOUSE.wingFront + HOUSE.back) / 2, HOUSE.wing - HOUSE.mid, HOUSE.wingFront - HOUSE.back, LEVEL.second, 3.4],
  ]) {
    const over = 0.8;
    kit.addGeo(kit.keep(hipRoof(w, d, h, over)), tiles, { p: [x, y, z] });
    kit.add('box', soffit, { p: [x, y - 0.06, z], s: [w + over * 2, 0.12, d + over * 2] });
    const ridge = Math.abs(w / 2 - d / 2);
    const alongX = w >= d;
    kit.add('cyl', tiles, { p: [x, y + h, z], r: alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], s: [0.22, ridge * 2 + 0.2, 0.22] });
    for (const s of [-1, 1]) {
      const [kx, kz] = alongX ? [x + s * ridge, z] : [x, z + s * ridge];
      kit.add('sphere', brass, { p: [kx, y + h + 0.25, kz], s: 0.38 });
      kit.add('cone', brass, { p: [kx, y + h + 0.75, kz], s: [0.16, 0.7, 0.16] });
    }
  }

  // the portico: six columns on their bases, capitals, a beam, and the balcony on it
  const shaft = kit.keep(new THREE.CylinderGeometry(0.3, 0.36, 1, 20));
  for (const [x, z] of PORCH.columns) {
    kit.add('box', stone, { p: [x, G + 0.15, z], s: [1, 0.3, 1] });
    kit.add('cyl', stone, { p: [x, G + 0.38, z], s: [0.86, 0.16, 0.86] });
    kit.addGeo(shaft, white, { p: [x, (G + 0.46 + 4.9) / 2, z], s: [1, 4.9 - G - 0.46, 1] });
    kit.add('cyl', stone, { p: [x, 4.98, z], s: [0.8, 0.16, 0.8] });
    kit.add('box', stone, { p: [x, 5.12, z], s: [0.95, 0.14, 0.95] });
  }
  kit.add('box', stone, { p: [0, 5.2, F + 3.4], s: [18.6, 0.3, 0.7] });
  kit.add('box', stone, { p: [0, 5.55, F + 2], s: [18, 0.4, 4.4] });
  // the balcony’s glass and its rail, with fairy lights along it
  kit.add('box', glass, { p: [0, 6.3, F + 4.1], s: [17.6, 1.1, 0.05] });
  kit.add('box', brass, { p: [0, 6.88, F + 4.1], s: [17.8, 0.08, 0.12] });
  for (const s of [-1, 1]) {
    kit.add('box', glass, { p: [s * 8.9, 6.3, F + 2.05], s: [0.05, 1.1, 4.1] });
    kit.add('box', brass, { p: [s * 8.9, 6.88, F + 2.05], s: [0.12, 0.08, 4.1] });
  }
  scene.add(kit.beads(Array.from({ length: 60 }, (_, i) => new THREE.Vector3(-8.8 + i * 0.3, 6.95, F + 4.12)), [0xfff1c4, 0xffd27a], 0.05, 3));
  // the front doors’ frame (the doors stand open, inside: ./mansioninside.js), the balcony’s door, lanterns
  for (const sx of [-1, 1]) {
    kit.add('box', teak, { p: [sx * 2.03, (G + 4.6) / 2, F + 0.08], s: [0.26, 4.6 - G, 0.16] });
    kit.add('box', teak, { p: [sx * 0.93, 6.65, F + 0.06], s: [0.26, 2.5, 0.12] });
    kit.add('box', brass, { p: [sx * 2.9, 3.6, F + 0.2], s: [0.3, 0.5, 0.3] });
    kit.add('box', kit.glow('lantern', 0xffc070, 3), { p: [sx * 2.9, 3.6, F + 0.2], s: [0.22, 0.38, 0.32] });
  }
  kit.add('box', teak, { p: [0, 4.78, F + 0.08], s: [4.32, 0.36, 0.16] });
  kit.add('box', teak, { p: [0, 7.95, F + 0.06], s: [2.12, 0.2, 0.12] });
  toran(kit, -2, 2, 4.85, F + 0.3);
  scene.add(garland(kit, new THREE.Vector3(-2.2, 4.9, F + 0.35), new THREE.Vector3(2.2, 4.9, F + 0.35), 0.6));
  for (const s of [-1, 1]) scene.add(garland(kit, new THREE.Vector3(s * 2.2, 4.9, F + 0.35), new THREE.Vector3(s * 2.2, 1.4, F + 0.35), 0.15));
  // the steps down from the porch, between their cheeks, an urn on each; the forecourt to the pool
  const [sx0, sx1, sz0, sz1] = PORCH.steps.box;
  for (let i = 0; i < 4; i++) {
    const top = G - (i + 1) * (G / 5);
    kit.add('box', stone, { p: [(sx0 + sx1) / 2, top / 2, sz0 + 0.3 + i * 0.6], s: [sx1 - sx0, top, 0.6] });
  }
  for (const s of [-1, 1]) {
    kit.add('box', plinthStone, { p: [s * (sx1 + 0.3), 0.6, (sz0 + sz1) / 2], s: [0.6, 1.2, sz1 - sz0] });
    kit.add('sphere', brass, { p: [s * (sx1 + 0.3), 1.55, sz1 - 0.4], s: [0.6, 0.5, 0.6] });
    kit.add('cone', kit.mat('urnFlowers', { color: 0xff8a00, roughness: 0.7 }), { p: [s * (sx1 + 0.3), 1.9, sz1 - 0.4], s: [0.5, 0.35, 0.5] });
  }
  kit.add('box', stone, { p: [0, 0.02, -23.8], s: [28, 0.04, 1.6] });
  // the fairy lights along the eaves
  scene.add(kit.beads(Array.from({ length: 70 }, (_, i) => new THREE.Vector3(-10.8 + (i / 69) * 21.6, LEVEL.eaves - 0.1, F + 0.75)), [0xffe2a0, 0xff7ad0, 0x7ad8ff], 0.07, 3));
  for (const s of [-1, 1]) scene.add(kit.beads(Array.from({ length: 40 }, (_, i) => new THREE.Vector3(s * (10.8 + (i / 39) * 12), LEVEL.second - 0.1, HOUSE.wingFront + 0.75)), [0xffe2a0, 0xffb347], 0.07, 3));
  const roofY = LEVEL.eaves + 0.85;
  const inside = buildInside(kit, scene, { detail });
  const court = buildCourt(kit, scene, { detail });

  // the pool: its deck, its tiled sides, the water lit from below
  const deck = kit.mat('deck', { color: 0xe6dccb, roughness: 0.7 });
  const tile = kit.mat('poolTile', { color: 0x1f6fa8, roughness: 0.3 });
  const { x0, x1, z0, z1 } = POOL;
  const pw = x1 - x0;
  const pd = z1 - z0;
  const pcx = (x0 + x1) / 2;
  const pcz = (z0 + z1) / 2;
  const WATER_Y = 0.06;
  for (const [x, z, w, d] of [
    [pcx, z0 - 1.5, pw + 6, 3],
    [pcx, z1 + 1.5, pw + 6, 3],
    [x0 - 1.5, pcz, 3, pd],
    [x1 + 1.5, pcz, 3, pd],
  ])
    kit.add('box', deck, { p: [x, 0.08, z], s: [w, 0.16, d] });
  for (const [x, z, w, d] of [
    [pcx, z0 + 0.05, pw, 0.1],
    [pcx, z1 - 0.05, pw, 0.1],
    [x0 + 0.05, pcz, 0.1, pd],
    [x1 - 0.05, pcz, 0.1, pd],
  ])
    kit.add('box', tile, { p: [x, -0.4, z], s: [w, 0.9, d] });
  const water = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(pw, pd)), kit.keep(new THREE.ShaderMaterial({ vertexShader: WATER_VS, fragmentShader: WATER_FS, uniforms: { time: { value: 0 } } })));
  water.rotation.x = -Math.PI / 2;
  // (above the lawn, which runs under the pool; below the deck)
  water.position.set(pcx, WATER_Y, pcz);
  scene.add(water);
  const poolLight = new THREE.PointLight(0x3ad0ff, 40, 30, 1.6);
  poolLight.position.set(pcx, 1.2, pcz);
  scene.add(poolLight);
  // on the water: diyas, lotuses and two rings to float on
  const lotus = kit.mat('lotus', { color: 0xff6fa8, roughness: 0.6 });
  const pad = kit.mat('lilyPad', { color: 0x2f7a3a, roughness: 0.6 });
  const floats = [];
  const diyaPts = [];
  for (let i = 0; i < 14; i++) {
    const x = x0 + 1.2 + ((i * 7.31) % (pw - 2.4));
    const z = z0 + 1.2 + ((i * 4.77) % (pd - 2.4));
    if (i % 2) {
      kit.add('cyl', pad, { p: [x, WATER_Y + 0.03, z], s: [1.1, 0.03, 1.1] });
      kit.add('cone', lotus, { p: [x, WATER_Y + 0.2, z], s: [0.5, 0.35, 0.5] });
    } else diyaPts.push(new THREE.Vector3(x, WATER_Y + 0.1, z));
  }
  scene.add(kit.beads(diyaPts, [0xffb347], 0.12, 5));
  for (const [x, z, hex] of [
    [-4, -11, 0xff3fa4],
    [5, -16, 0xffd23a],
    [1, -9, 0x3affc8],
  ]) {
    const ring = new THREE.Mesh(kit.keep(new THREE.TorusGeometry(0.75, 0.3, 12, 28)), kit.mat(`float${hex}`, { color: hex, roughness: 0.35 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, WATER_Y + 0.14, z);
    scene.add(ring);
    floats.push({ ring, x, z, k: x * 0.7 + z });
  }

  // the gazebo: eight columns, a copper dome, fairy lights under its eaves,
  // and in its middle the swirl that goes to the island
  const g = GAZEBO;
  const copper = kit.mat('copper', { color: 0xb8733a, metalness: 0.9, roughness: 0.35 });
  kit.add('cyl', stone, { p: [g.x, 0.3, g.z], s: [10, 0.6, 10] });
  // (its steps: 0.15 a rise, to its floor at 0.6)
  for (let i = 0; i < 3; i++) kit.add('box', stone, { p: [g.x - 5.2 - i * 0.45, (0.45 - i * 0.15) / 2, g.z], s: [0.45, 0.45 - i * 0.15, 3] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    kit.add('cyl', white, { p: [g.x + Math.cos(a) * 4.3, 2.4, g.z + Math.sin(a) * 4.3], s: [0.4, 3.6, 0.4] });
  }
  kit.add('cyl', white, { p: [g.x, 4.35, g.z], s: [10.2, 0.4, 10.2] });
  kit.add('half', copper, { p: [g.x, 4.5, g.z], s: [9, 5, 9] });
  kit.add('cone', brass, { p: [g.x, 7.6, g.z], s: [0.5, 1.4, 0.5] });
  kit.add('sphere', brass, { p: [g.x, 7.0, g.z], s: 0.6 });
  scene.add(kit.beads(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(g.x + Math.cos((i / 64) * Math.PI * 2) * 5.1, 4.2, g.z + Math.sin((i / 64) * Math.PI * 2) * 5.1)), [0xffcf86, 0xffc86a], 0.05, 1.3)); // (warm bulbs that bloom, not white discs)
  const swirl = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SWIRL_FS, uniforms: { time: { value: 0 }, power: { value: 0 } }, side: THREE.DoubleSide });
  kit.keep(swirl);
  const portal = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(1.7, 48)), swirl);
  portal.position.set(g.x, 2.3, g.z);
  portal.rotation.y = -Math.PI / 2;
  portal.userData.portal = true;
  scene.add(portal);
  const gazeboLight = new THREE.PointLight(0xffa040, 18, 16, 1.6);
  gazeboLight.position.set(g.x - 2, 3, g.z);
  if (!low) scene.add(gazeboLight); // (on low its fairy lights and the swirl glow, and light nothing)
  banana(kit, g.x - 6.2, g.z - 2.2, 0.9);
  banana(kit, g.x - 6.2, g.z + 2.2, 0.9);
  lamp(kit, g.x - 6.5, g.z - 3.6, 0.9);
  lamp(kit, g.x - 6.5, g.z + 3.6, 0.9);
  // a path of diyas to it from the dance floor
  scene.add(kit.beads(Array.from({ length: 28 }, (_, i) => new THREE.Vector3(10 + (i >> 1) * 1.2, 0.08, g.z + 1.5 + (i % 2) * -3)), [0xffb347], 0.1, 5));

  // the gate at the foot of the lawn, dressed for a wedding
  const gz = GATE_Z;
  for (const s of [-1, 1]) {
    kit.add('box', white, { p: [s * 4.6, 3, gz], s: [1.2, 6, 1.2] });
    kit.add('box', stone, { p: [s * 4.6, 6.2, gz], s: [1.6, 0.4, 1.6] });
    banana(kit, s * 5.8, gz + 0.9, 1.1);
    lamp(kit, s * 3.2, gz + 2.2, 1.2);
    scene.add(garland(kit, new THREE.Vector3(s * 4, 6, gz + 0.65), new THREE.Vector3(s * 4, 0.6, gz + 0.65), 0.2));
  }
  kit.add('box', white, { p: [0, 6.8, gz], s: [10.6, 1.2, 1.2] });
  toran(kit, -4, 4, 6.15, gz + 0.65);
  for (let i = 0; i < 5; i++) scene.add(garland(kit, new THREE.Vector3(-4 + i * 1.6, 6.2, gz + 0.7), new THREE.Vector3(-2.4 + i * 1.6, 6.2, gz + 0.7), 0.7));
  // the welcome boards: in Telugu where it can be written, and the house’s name
  const boards = Promise.all([
    paintSign({ w: 1024, h: 256, bg: '#7a0a14', edge: '#f2c562', lines: [{ te: 'స్వాగతం · సుస్వాగతం', en: 'WELCOME · SUSWAGATHAM', y: 128, size: 120, color: '#ffd24a' }] }),
    paintSign({ w: 1024, h: 256, bg: '#f4e7cf', edge: '#b3122e', lines: [{ en: 'GRANBY CT', y: 128, size: 150, color: '#7a0a14' }] }),
  ]).then(([welcome, name]) => {
    for (const [tex, y, z, w, h] of [
      [welcome, 8.2, gz + 0.7, 9, 2.2],
      [name, roofY + 1.9, F + 0.4, 12, 3],
    ]) {
      const m = kit.keep(new THREE.MeshStandardMaterial({ map: kit.keep(tex), roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55 }));
      const board = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(w, h)), m);
      board.position.set(0, y, z);
      scene.add(board);
    }
  });

  // coconut palms round the lawn, the house’s back to them
  for (const { x, z, h, lean, a } of PALMS) palm(kit, x, z, h, lean, a);
  // a hedge round it all
  const hedge = kit.mat('hedge', { color: 0x1f4a22, roughness: 0.95 });
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const x = Math.cos(a) * 62;
    const z = Math.sin(a) * 60;
    if (z > 40 && Math.abs(x) < 9) continue;
    kit.add('box', hedge, { p: [x, 0.9, z], r: [0, -a, 0], s: [1.6, 1.8, 8.2] });
  }

  const spots = {
    house: { target: new THREE.Vector3(0, 7, F), dist: 34, yaw: 0, pitch: 0.18 },
    balcony: { target: new THREE.Vector3(0, 2, 2), dist: 9, yaw: Math.PI, pitch: 0.22, from: new THREE.Vector3(0, 7.6, F + 3.5) },
    pool: { target: new THREE.Vector3(pcx, 0, pcz), dist: 18, yaw: 0.5, pitch: 0.5 },
    gazebo: { target: new THREE.Vector3(g.x, 2.6, g.z), dist: 15, yaw: -Math.PI / 2 - 0.25, pitch: 0.2 },
    gate: { target: new THREE.Vector3(0, 4, gz), dist: 20, yaw: 0.15, pitch: 0.12 },
  };

  return {
    portal,
    portalAt: portal.position.clone(),
    spots,
    ready: Promise.all([boards, court.ready]),
    setPower(p) {
      swirl.uniforms.power.value = p;
    },
    update(dt, t) {
      inside.update(dt, t);
      court.update?.(dt, t);
      water.material.uniforms.time.value = t;
      swirl.uniforms.time.value = t;
      for (const f of floats) {
        f.ring.position.x = f.x + Math.sin(t * 0.2 + f.k) * 0.8;
        f.ring.position.z = f.z + Math.cos(t * 0.17 + f.k) * 0.6;
        f.ring.position.y = WATER_Y + 0.14 + Math.sin(t * 1.3 + f.k) * 0.03;
      }
    },
  };
}
