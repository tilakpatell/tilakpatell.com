// What stands for a thing that can't be put in a case: a speech bubble with
// the word in it, a heart in two halves, and a question mark in gold.

import * as THREE from 'three';
import { wordTexture } from '../textures';
import { brass, builder, extrude, gloss, lathe, metal, rbox, std, tube } from './kit';

// a small turned foot of black stone for a thing to stand on
const foot = (b, r = 0.2) => b.add(lathe([[0, 0], [r, 0], [r, 0.03], [r * 0.9, 0.045], [r * 0.78, 0.05], [r * 0.74, 0.085], [r * 0.6, 0.1], [0, 0.1]], 28), gloss(0x16110f, { roughness: 0.25 }));

export async function speech(ex) {
  const b = builder();
  const outline = () => {
    const s = new THREE.Shape();
    s.moveTo(-0.5, -0.1);
    s.quadraticCurveTo(-0.55, 0.32, 0, 0.34);
    s.quadraticCurveTo(0.55, 0.32, 0.5, -0.1);
    s.quadraticCurveTo(0.45, -0.32, 0, -0.32);
    s.lineTo(-0.18, -0.32);
    s.lineTo(-0.36, -0.5);
    s.lineTo(-0.3, -0.28);
    s.quadraticCurveTo(-0.5, -0.24, -0.5, -0.1);
    return s;
  };
  const Y = 0.72;
  // the bubble, enamelled, and an ink line round it (the same shape, a little larger, behind)
  b.add(extrude(outline(), 0.07, 0.022, { segments: 3, curve: 14 }), gloss(0xfff7e6, { roughness: 0.3 }), { at: [0, Y, 0] });
  b.add(extrude(outline(), 0.05, 0.012, { segments: 1, curve: 14 }), gloss(0x1c0d10, { roughness: 0.4 }), { at: [0, Y - 0.004, 0], scale: [1.075, 1.085, 1] });
  // the word is the exhibit's first, out of the sealed exhibits
  const word = await wordTexture(String(ex?.word ?? ex?.items?.[0] ?? '…').toUpperCase());
  const face = std(0xffffff, { map: word, roughness: 0.35 });
  for (const s of [-1, 1]) b.add(new THREE.PlaneGeometry(0.8, 0.4), face, { at: [0, Y + 0.02, s * 0.0585], rot: [0, s < 0 ? Math.PI : 0, 0] });
  // on a brass rod, on a foot
  foot(b, 0.19);
  b.add(new THREE.CylinderGeometry(0.011, 0.013, 0.36, 10), brass(), { at: [0.1, 0.27, 0] });
  return b.build();
}

export function heart() {
  const b = builder();
  // half a heart, from the point at the bottom round one lobe to the notch;
  // the other half is its mirror, and the two lean apart: friendzoned
  const s = new THREE.Shape();
  s.moveTo(0, -0.3);
  s.bezierCurveTo(-0.08, -0.2, -0.42, 0.0, -0.36, 0.2);
  s.bezierCurveTo(-0.3, 0.4, -0.06, 0.38, 0, 0.22);
  s.lineTo(-0.035, 0.12);
  s.lineTo(0.02, 0.03);
  s.lineTo(-0.03, -0.08);
  s.lineTo(0.012, -0.18);
  s.lineTo(0, -0.3);
  const red = gloss(0xd4142f, { roughness: 0.22, emissive: 0x2a0008 });
  const gold = brass();
  const Y = 0.68;
  for (const side of [-1, 1]) {
    // (deep bevels: a heart is a cushion, not a biscuit)
    b.add(extrude(s, 0.07, 0.05, { segments: 4, curve: 16 }), red, { at: [side * 0.075, Y, 0], rot: [0, 0, side * -0.15], scale: [-side, 1, 1] });
    b.add(new THREE.CylinderGeometry(0.009, 0.011, 0.42, 8), gold, { at: [side * 0.13, 0.29, 0], rot: [0, 0, side * -0.2] });
  }
  // two chips fallen out of the break, and a plaster that didn't hold
  // faceted: chips broken off, all sharp faces
  for (const [x, y, z, a] of [[0.03, 0.115, 0.07, 0.4], [-0.06, 0.112, -0.05, 1.3]]) b.add(new THREE.TetrahedronGeometry(0.03), red, { at: [x, y, z], rot: [a, a * 2, 0] });
  const plaster = std(0xe6c29a, { roughness: 0.8 });
  b.add(rbox(0.2, 0.05, 0.006, 0.003), plaster, { at: [-0.165, Y + 0.1, 0.087], rot: [0, 0.1, 0.5] });
  b.add(rbox(0.06, 0.042, 0.008, 0.003), std(0xf6ead6, { roughness: 0.9 }), { at: [-0.165, Y + 0.1, 0.088], rot: [0, 0.1, 0.5] });
  foot(b, 0.21);
  return b.build();
}

// a big gold question mark: the things he did not know
export function question() {
  const b = builder();
  const gold = metal(0xf0c24a, 0.2);
  // drawn in one stroke, round in section, as a sign-maker's letter is
  b.add(tube([[-0.19, 0.84, 0], [-0.15, 0.95, 0], [-0.05, 1.02, 0], [0.07, 1.02, 0], [0.17, 0.95, 0], [0.2, 0.84, 0], [0.15, 0.72, 0], [0.05, 0.63, 0], [0.0, 0.54, 0], [0.0, 0.44, 0]], 0.062, { seg: 64, radial: 14 }), gold);
  b.add(new THREE.SphereGeometry(0.062, 14, 10), gold, { at: [-0.19, 0.84, 0] });
  b.add(new THREE.SphereGeometry(0.062, 14, 10), gold, { at: [0, 0.44, 0] });
  b.add(new THREE.SphereGeometry(0.078, 20, 14), gold, { at: [0, 0.25, 0] });
  b.add(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), brass(), { at: [0, 0.14, 0] });
  foot(b, 0.2);
  return b.build();
}
