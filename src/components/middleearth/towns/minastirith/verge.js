// The Pelennor either side of the causeway to the Great Gate, made in code:
// a low kerb of dressed limestone along the flat of the road, angular boulders
// and scree banked against the retaining walls of the ramp, and tussocks of
// long grass in four tones (fresh, deep, dry straw, a bleached tip) standing
// among them, so the verge is stone and clump and shadow instead of one flat
// olive carpet. Set on the ground by `height(x, z)`.
//
//   makeVerge({ mats, height, tier }) → { group }

import * as THREE from 'three';
import { blob, parts, rng } from '../../shire/props';
import { ROAD, ROAD_W } from './layout';

// (the road's first stretch, out on the field: past the first wall, the kit's own parapets take over)
const WALL_R_OUT = 140;
const TUSSOCK = [0x6f9238, 0x4f7a2c, 0xa19a58, 0x86904a];
const ROOT = new THREE.Color(0x24381a);
const _c = new THREE.Color();

// One tussock's blades, written straight into the arrays: each a curved strip of
// three rings, dark at the root and pale at the tip, leaning out from the centre.
function tussock(out, at, rand, size) {
  const tone = new THREE.Color(TUSSOCK[Math.floor(rand() * TUSSOCK.length)]);
  const blades = 14 + Math.floor(rand() * 9);
  for (let b = 0; b < blades; b++) {
    const a = rand() * Math.PI * 2;
    const lean = 0.25 + rand() * 0.55;
    const h = size * (0.6 + rand() * 0.8);
    const w = size * (0.05 + rand() * 0.04);
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const px = -dz;
    const pz = dx;
    const r0 = rand() * size * 0.12;
    const ring = (k) => {
      const out2 = r0 + lean * h * k * k;
      return [at[0] + dx * out2, at[1] + h * k, at[2] + dz * out2, w * (1 - k * 0.9)];
    };
    const rings = [ring(0), ring(0.5), ring(1)];
    const shade = 0.75 + rand() * 0.4;
    rings.forEach(([x, y, z, hw], k) => {
      _c.copy(ROOT).lerp(tone, Math.min(1, k * 0.55 + 0.1)).multiplyScalar(shade);
      if (k === 2) _c.lerp(tone, 0.5).offsetHSL(0, -0.05, 0.1);
      for (const s of [-1, 1]) {
        out.pos.push(x + px * hw * s, y, z + pz * hw * s);
        out.col.push(_c.r, _c.g, _c.b);
        out.nor.push(dx * 0.35, 0.9, dz * 0.35);
      }
    });
    const base = out.pos.length / 3 - 6;
    for (let k = 0; k < 2; k++) {
      const i = base + k * 2;
      out.idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
}

export function makeVerge({ mats, height, tier = 'high' }) {
  const group = new THREE.Group();
  group.name = 'verge';
  const rand = rng(61);
  const bk = parts();
  const hw = ROAD_W / 2;
  const many = tier === 'high' ? 1 : tier === 'mid' ? 0.65 : 0.4;
  const grass = { pos: [], col: [], nor: [], idx: [] };
  const { pts } = ROAD;
  let since = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0, z0] = pts[i - 1];
    const [x1, y1, z1] = pts[i];
    if (x1 < WALL_R_OUT) break;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    since += len;
    if (since < 1.5) continue;
    const step = since;
    since = 0;
    const [ux, uz] = [dx / len, dz / len];
    const [rx, rz] = [-uz, ux];
    const flat = y1 < 0.15;
    for (const side of [-1, 1]) {
      const at = (off, along = 0) => [x1 + rx * side * off + ux * along, z1 + rz * side * off + uz * along];
      // a kerb of dressed blocks along the flat of the road, a little proud of the grass
      if (flat) {
        const [kx, kz] = at(hw + 0.28);
        const g = new THREE.BoxGeometry(step * (0.9 + rand() * 0.08), 0.3 + rand() * 0.08, 0.5);
        g.rotateY(-Math.atan2(dz, dx));
        const k = 0.9 + rand() * 0.1;
        bk.add(mats.wall, g, { p: [kx, Math.max(height(kx, kz), y1 - 0.2) + 0.1, kz], uv: 1 / 3, color: _c.setRGB(k, k * 0.98, k * 0.94).getHex() });
      }
      // scree banked against the ramp's walls and strewn on the field: angular boulders, big and small
      if (rand() < 0.62 * many) {
        const [bx, bz] = at(hw + (flat ? 1.2 : 0.9) + rand() * 3.2);
        const big = 0.5 + rand() * rand() * 1.5;
        for (let n = 0; n < 1 + Math.floor(rand() * 3 * many); n++) {
          const sz = n === 0 ? big : big * (0.25 + rand() * 0.35);
          const g = blob(1, { detail: 1, amp: 0.5, freq: 1.9, seed: 5 + Math.floor(rand() * 90) }).toNonIndexed();
          g.scale(sz * (1 + rand() * 0.5), sz * (0.55 + rand() * 0.35), sz * (0.8 + rand() * 0.5));
          g.computeVertexNormals();
          const ox = bx + (n ? (rand() - 0.5) * big * 2.4 : 0);
          const oz = bz + (n ? (rand() - 0.5) * big * 2.4 : 0);
          bk.add(mats.rock, g, { p: [ox, height(ox, oz) - sz * 0.18, oz], r: [rand() * 0.5, rand() * 6.3, rand() * 0.5], uv: 1 / 3, color: _c.setRGB(0.42 + rand() * 0.3, 0.4 + rand() * 0.27, 0.37 + rand() * 0.25).getHex() });
        }
      }
      // tussocks, in clumps that thin out with distance from the road
      for (let n = 0; n < Math.round(7 * many); n++) {
        const [tx, tz] = at(hw + 0.7 + rand() * rand() * 10, (rand() - 0.5) * step);
        tussock(grass, [tx, height(tx, tz) - 0.04, tz], rand, 0.5 + rand() * 0.55);
      }
    }
  }
  bk.build(group);
  if (grass.idx.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(grass.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(grass.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(grass.col, 3));
    g.setIndex(grass.idx);
    mats.tussock ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, mats.tussock);
    mesh.name = 'tussocks';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group };
}

