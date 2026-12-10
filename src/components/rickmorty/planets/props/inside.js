// The planets' rooms you go into, built in code (galaxy/surface/props/
// index.js has what a builder gives; insideBespin.js is the galaxy's, the
// same way): Gazorpazorp's sand-burrow, a cave the wind dug under the south
// mesa, its round chamber off a short tunnel, lit by glass that grew in its
// walls. In metres, its floor at y = 0, the way out at +z. BOUNDS is each
// one's [hw, hd, h].

import * as THREE from 'three';
import { box, dome, part, rockGeometry } from '../../../galaxy/shared/surface';

const { PI, cos, sin } = Math;
const lit = (c, k = 2) => new THREE.Color(c).multiplyScalar(k);
const ROCK = '#7a3224';
const SAND = '#b85a38';

export const BOUNDS = { sandburrow: [11, 15, 6] };

export const PROPS = {
  sandburrow(k) {
    const parts = [];
    const solids = [];
    const floors = [];
    const R = 9;
    // the chamber: a sand floor, and a rock dome over it seen from inside (its faces turned in)
    parts.push(part(new THREE.CircleGeometry(R, 40).rotateX(-PI / 2), { at: [0, 0.01, -2], color: SAND, to: 'sand' }));
    parts.push(part(dome(R, 5.2, 28).scale(-1, 1, 1), { at: [0, 0, -2], color: ROCK, to: 'rock' }));
    floors.push({ x: 0, z: -2, r: R, y: 0 });
    // its wall, as solids round the round (the tunnel's mouth left open, south)
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      if (Math.abs(a - PI / 2) < 0.3) continue;
      solids.push({ circle: [cos(a) * (R + 0.6), -2 + sin(a) * (R + 0.6), 1] });
    }
    // the tunnel out, south: its floor, walls and roof of the same rock
    parts.push(part(box(3.6, 0.05, 7), { at: [0, 0, 9.5], color: SAND, to: 'sand' }));
    for (const x of [-1, 1]) {
      parts.push(part(box(0.6, 3.4, 7), { at: [x * 2.1, 0, 9.5], color: ROCK, to: 'rock' }));
      solids.push({ box: [x * 2.1, 9.5, 0.3, 3.5] });
    }
    parts.push(part(box(4.8, 0.6, 7), { at: [0, 3.4, 9.5], color: ROCK, to: 'rock' }));
    floors.push({ x: 0, z: 9.5, hw: 1.8, hd: 3.5, yaw: 0, y: 0 });
    // the glass grown out of the walls, glowing green and amber, and fallen rock about the floor
    for (let i = 0; i < 9; i++) {
      const a = PI * 0.75 + (i / 8) * PI * 1.5;
      const h = 0.6 + (i % 3) * 0.35;
      parts.push(part(new THREE.ConeGeometry(0.22, h, 5).translate(0, h / 2, 0), { at: [cos(a) * (R - 0.8), 0.1 + (i % 2) * 1.6, -2 + sin(a) * (R - 0.8)], rot: [0.3 * sin(i), 0, 0.4 * cos(i)], color: lit(i % 2 ? '#8dff5a' : '#ffb84a', 1.8), to: 'glow' }));
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3 + 0.4;
      const s = 0.7 + (i % 2) * 0.5;
      const x = cos(a) * 6;
      const z = -2 + sin(a) * 6;
      parts.push(part(rockGeometry(30 + i, { sharp: 0.4, flat: 0.5 }).scale(s, s * 0.8, s), { at: [x, s * 0.3, z], color: ROCK, to: 'rock' }));
      solids.push({ circle: [x, z, s * 0.5] });
    }
    // the bright way out at the tunnel's end
    parts.push(part(new THREE.PlaneGeometry(3.6, 3.2).rotateY(PI), { at: [0, 1.6, 12.95], color: '#ffd8a0', to: 'glow' }));
    return { object: k.build(parts, { name: 'sandburrow' }), solids, floors };
  },
};
