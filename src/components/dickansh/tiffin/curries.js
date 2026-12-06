// The Andhra and Telangana curries as the Tiffin House serves them, each on
// its steel plate beside a mound of rice: the gravy's own colour and gloss
// (a dry fry, a thick iguru, a thin pulusu), the pieces in it drawn at their
// real size (stuffed brinjals, chicken, mutton, fish steaks with their bone,
// prawns curled thick to thin) and what's scattered over it. ./food.js
// lays it on the plate and eats it.
//
// CURRIES: dish id → { gravy (colour), wet (0–1: its gloss), ht (m), pieces?,
//   bits (./foodkit.js BITS: [[name, count]]) }.
// makeCurry(kit, id, { mound, riceGrains }) → a Group (food.js's own mound
//   and rice helpers, so the rice is the meals' rice).

import * as THREE from 'three';
import { crumb, fbm, foodMat, lumpy, moundHeight, sprinkle, tint } from './foodkit';

// the curries, each beside its rice: the gravy's colour, how wet it is, and what's in it
export const CURRIES = {
  tomato_pappu: {
    gravy: 0xe0a02a,
    wet: 0.8,
    ht: 0.014,
    bits: [
      ['tomato', 30],
      ['mustard', 40],
      ['curry', 4],
      ['chilliRed', 2],
      ['coriander', 6],
    ],
  },
  bendakaya_fry: {
    gravy: 0x6a5a22,
    wet: 0,
    ht: 0.02,
    bits: [
      ['okra', 70],
      ['peanut', 14],
      ['mustard', 30],
      ['curry', 4],
    ],
  },
  gutti_vankaya: {
    gravy: 0x7a3a14,
    wet: 0.7,
    ht: 0.012,
    pieces: 'brinjal',
    bits: [
      ['peanut', 6],
      ['curry', 3],
      ['coriander', 8],
    ],
  },
  kodi_kura: {
    gravy: 0xa8381a,
    wet: 0.8,
    ht: 0.012,
    pieces: 'chicken',
    bits: [
      ['curry', 5],
      ['coriander', 10],
      ['tamarindOil', 12],
    ],
  },
  chepala_pulusu: {
    gravy: 0x8a2410,
    wet: 1,
    ht: 0.012,
    pieces: 'fish',
    bits: [
      ['curry', 6],
      ['greenChilli', 2],
      ['tamarindOil', 18],
    ],
  },
  gongura_mutton: {
    gravy: 0x3e3618,
    wet: 0.5,
    ht: 0.014,
    pieces: 'mutton',
    bits: [
      ['gongura', 18],
      ['chilliRed', 2],
      ['tamarindOil', 8],
    ],
  },
  royyala_iguru: {
    gravy: 0x8a3a14,
    wet: 0.3,
    ht: 0.014,
    pieces: 'prawn',
    bits: [
      ['curry', 6],
      ['coriander', 8],
      ['onion', 20],
    ],
  },
};

export function makeCurry(kit, id, { mound, riceGrains }) {
  // a curry's pieces, each made once
  const pieceOf = {
    brinjal: () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        kit.get('geo:brinjal', () => lumpy(new THREE.SphereGeometry(0.016, 28, 18).scale(1.3, 0.85, 0.9), 0.0015, 90, 4)),
        foodMat(kit, 'brinjal', { color: 0x3a1430, rough: 0.3, gloss: 0.7 }),
      );
      // (slit and stuffed: the peanut masala showing in the cut)
      const stuffing = new THREE.Mesh(
        kit.get('geo:stuffing', () => lumpy(new THREE.SphereGeometry(0.0105, 20, 12).scale(1.6, 0.45, 0.55), 0.0012, 140, 6)),
        foodMat(kit, 'stuffing', { color: 0x6a3410, rough: 0.8, bump: crumb(kit, 'crisp'), bumpScale: 2 }),
      );
      stuffing.position.set(0, 0.0115, 0);
      const cap = new THREE.Mesh(
        kit.get('geo:calyx', () => new THREE.ConeGeometry(0.009, 0.014, 6).rotateZ(Math.PI / 2)),
        foodMat(kit, 'calyx', { color: 0x3f5a1e, rough: 0.6 }),
      );
      cap.position.x = -0.024;
      const stem = new THREE.Mesh(
        kit.get('geo:stem', () => new THREE.CylinderGeometry(0.0022, 0.0028, 0.016, 6).rotateZ(Math.PI / 2)),
        foodMat(kit, 'calyx', { color: 0x3f5a1e, rough: 0.6 }),
      );
      stem.position.x = -0.036;
      g.add(body, stuffing, cap, stem);
      return g;
    },
    chicken: () =>
      new THREE.Mesh(
        kit.get('geo:kodi', () => lumpy(new THREE.SphereGeometry(0.014, 28, 18).scale(1.4, 0.8, 1), 0.0016, 60, 3)),
        foodMat(kit, 'kodi', { color: 0x9a3412, rough: 0.45, gloss: 0.5, bump: crumb(kit, 'crisp'), bumpScale: 1.5 }),
      ),
    mutton: () =>
      new THREE.Mesh(
        kit.get('geo:mutton', () => lumpy(new THREE.BoxGeometry(0.022, 0.016, 0.018, 4, 3, 4), 0.002, 60, 5)),
        foodMat(kit, 'mutton', { color: 0x4a1e0e, rough: 0.5, gloss: 0.5, bump: crumb(kit, 'crisp'), bumpScale: 1.5 }),
      ),
    fish: () => {
      const g = new THREE.Group();
      const steak = new THREE.Mesh(
        kit.get('geo:fish', () => {
          const c = new THREE.CylinderGeometry(0.022, 0.022, 0.011, 28, 1).scale(1.35, 1, 0.85);
          const col = new THREE.Color();
          return tint(c, (x, y, z) => col.set(Math.hypot(x / 1.35, z / 0.85) > 0.019 ? 0x5a2a14 : 0xb0501e).offsetHSL(0, 0, fbm(x * 200, y * 200, z * 200, 2) * 0.08));
        }),
        foodMat(kit, 'fish', { vc: true, rough: 0.4, gloss: 0.6 }),
      );
      const bone = new THREE.Mesh(
        kit.get('geo:fishbone', () => new THREE.CylinderGeometry(0.0025, 0.0025, 0.0115, 8)),
        foodMat(kit, 'fishbone', { color: 0xf2ead8, rough: 0.5 }),
      );
      g.add(steak, bone);
      return g;
    },
    prawn: () =>
      new THREE.Mesh(
        kit.get('geo:prawn', () => {
          const t = new THREE.TorusGeometry(0.011, 0.0055, 10, 18, Math.PI * 1.35);
          const p = t.attributes.position;
          // (thick at the head, thin to the tail)
          for (let i = 0; i < p.count; i++) {
            const a = Math.atan2(p.getY(i), p.getX(i));
            const k = 1 - Math.max(0, a / (Math.PI * 1.35)) * 0.55;
            const r = Math.hypot(p.getX(i), p.getY(i));
            const c = 0.011;
            const s = (r - c) * k + c;
            p.setXY(i, (p.getX(i) / r) * s, (p.getY(i) / r) * s);
            p.setZ(i, p.getZ(i) * k);
          }
          t.rotateX(-Math.PI / 2);
          t.computeVertexNormals();
          return t;
        }),
        foodMat(kit, 'prawn', { color: 0xc8501e, rough: 0.4, gloss: 0.6, bump: crumb(kit, 'crisp'), bumpScale: 1 }),
      ),
  };
  const PIECE_AT = {
    brinjal: [
      [-0.018, -0.02, 0.3],
      [0.022, -0.012, 2.6],
      [-0.012, 0.024, 4.1],
      [0.024, 0.026, 1.2],
    ],
    chicken: [
      [-0.02, -0.018, 0.4],
      [0.02, -0.016, 1.9],
      [0.0, 0.006, 3.1],
      [-0.022, 0.026, 4.4],
      [0.024, 0.026, 5.6],
    ],
    mutton: [
      [-0.02, -0.02, 0.2],
      [0.02, -0.018, 1.4],
      [0.0, 0.004, 2.5],
      [-0.024, 0.024, 3.3],
      [0.022, 0.026, 4.7],
    ],
    fish: [
      [-0.016, -0.02, 0.3],
      [0.02, 0.0, 1.8],
      [-0.012, 0.026, 3.4],
    ],
    prawn: [
      [-0.024, -0.02, 0.2],
      [0.004, -0.026, 1.3],
      [0.028, -0.008, 2.6],
      [-0.02, 0.008, 3.5],
      [0.008, 0.016, 4.4],
      [-0.006, -0.002, 5.3],
      [0.026, 0.026, 0.9],
    ],
  };
  // rice on one side of the plate, the curry beside it
  const plate = (id) => {
    const g = new THREE.Group();
    const add = (o) => (g.add(o), o);
    const c = CURRIES[id];
    const [rrad, rht] = [0.054, 0.04];
    const rice = new THREE.Group();
    rice.add(mound('rice', { rad: rrad, ht: rht, lump: 0.004, seed: 9, base: 0xf8f5ec, vary: 0.02, rough: 0.55, bumpRep: 10 }));
    rice.add(riceGrains('sona', 1100, rrad, rht, 0.004, 9));
    rice.position.x = -0.055;
    add(rice);
    const curry = new THREE.Group();
    const crad = 0.056;
    curry.add(
      mound(`gravy:${id}`, { rad: crad, ht: c.ht, lump: c.wet ? 0.0015 : 0.004, seed: id.length, base: c.gravy, vary: 0.08, rough: c.wet ? 0.18 : 0.65, gloss: c.wet, bump: c.wet ? 'soft' : 'crisp' }),
    );
    const h = moundHeight(crad, c.ht, c.wet ? 0.0015 : 0.004, id.length);
    if (c.pieces) {
      PIECE_AT[c.pieces].forEach(([x, z, ry]) => {
        const m = pieceOf[c.pieces]();
        m.position.set(x, h(x, z) - 0.003, z);
        m.rotation.set(0.15 * Math.sin(ry * 3), ry, 0.1 * Math.cos(ry * 2));
        m.traverse((o) => o.isMesh && (o.castShadow = true));
        curry.add(m);
      });
    }
    curry.add(sprinkle(kit, c.bits, { rad: crad * 0.9, h: (x, z) => h(x, z) + (c.pieces ? 0.004 : 0), seed: id.length * 13, tilt: 0.6 }));
    curry.position.x = 0.058;
    add(curry);
    return g;
  };
  return plate(id);
}
