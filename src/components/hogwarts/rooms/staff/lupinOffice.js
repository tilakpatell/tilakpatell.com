// The Defence teacher’s office (the staff’s design, part two), up the stair
// at the back of the Defence classroom: a small, warm, untidy room, every
// surface a book or a tin; what only it has: the tank in the corner with a
// shy green water-creature in it, the battered case on the floor with its
// worn initials, the tea that is always stewed, and a chart on the wall of
// the moon’s phases with one night ringed. He sleeps here (rules/people.js).
//
//   default: commonRoom’s { id, name, build, spec }

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { chair, table, bookcase } from '../parts/furniture';
import { commonRoom, flat } from '../common/shared';
import { bookpile, candlestick } from '../common/dress';
import { createBooks } from '../parts/shelves';
import { boxRoom, teacher } from './shell';

const W = 3.4;
const L = 3.8;
const H = 3.6;
const TANK = [-W + 0.6, -L + 0.8];

// the moon’s phases, a month of them in a row, one ringed in red ink
function paintMoons() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d8c8a4';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(90,70,40,${Math.random() * 0.06})`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 3);
  }
  for (let i = 0; i < 14; i++) {
    const x = 50 + i * 71;
    const k = i / 13;
    g.fillStyle = '#2a241a';
    g.beginPath();
    g.arc(x, 110, 26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f2ead6';
    g.beginPath();
    g.ellipse(x, 110, 26 * Math.abs(Math.cos(k * Math.PI)), 26, 0, 0, Math.PI * 2);
    g.fill();
    if (i === 13) {
      g.strokeStyle = '#a01a14';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(x, 110, 38, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.fillStyle = '#3a2a1a';
  g.font = 'italic 26px Georgia, serif';
  g.fillText('This month', 40, 210);
  return c;
}

export default commonRoom({
  id: 'lupin-office',
  name: 'The Defence teacher’s office',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.4 },
  colliders: [{ kind: 'box', at: [0.6, -1.2], w: 1.6, d: 0.8, turn: 0 }, { kind: 'box', at: TANK, w: 1.0, d: 0.7, turn: 0 }, { kind: 'box', at: [W - 0.3, 1.0], w: 0.5, d: 2.4, turn: 0 }],
  spawn: { at: [0, 0, L - 0.8], yaw: 0 },
  places: [{ id: 'lupin-office', name: 'The Defence teacher’s office', at: [0, 0], r: 3.5 }],
  light: { hemi: [0xffe8c8, 0x3a2a1e, 0.85], points: [[0.6, 2.4, -1.0, 0xffd8a0, 5], [TANK[0], 1.0, TANK[1], 0x6ac8a0, 2]] },
  poses: { desk: { at: [-0.8, 1.5, 2.0], look: [0.2, 1.0, -1.6] }, tank: { at: [0.4, 1.2, 0.4], look: [TANK[0], 0.9, TANK[1]] } },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    const shell = boxRoom(kit, { W, L, H, wall: 'stonewarm', floor: 'board', renderer, sconces: false, windows: [{ z: -1.2, w: 0.9, h: 1.4, sill: 1.5 }] });
    table(kit, { at: [0.6, 0, -1.2], ry: Math.PI / 2, len: 1.5, w: 0.75, top: 0.76, mat: 'oak' });
    chair(kit, { at: [0.6, 0, -1.9], ry: 0 });
    bookpile(kit, { at: [0.2, 0.76, -1.2], n: 4, seed: 3 });
    bookpile(kit, { at: [-1.4, 0, 1.4], n: 6, seed: 7 });
    // the teapot and the chipped cups
    kit.add(kit.paint('#5a6a7a', { rough: 0.3 }), new THREE.SphereGeometry(0.08, 12, 8).scale(1, 0.8, 1), { at: [1.0, 0.82, -1.0] });
    kit.cyl(kit.paint('#e8e0d0', { rough: 0.3 }), 1.15, 0.76, -1.3, 0.035, 0.03, 0.07, { seg: 10 });
    const lit = [candlestick(kit, { at: [0.0, 0.76, -1.5], h: 0.18 })];
    const shelves = bookcase(kit, { at: [W - 0.25, 0, 1.0], ry: -Math.PI / 2, w: 2.2, h: 2.6, shelves: 5 });
    const books = createBooks(shelves, { seed: 23, fill: 0.7 });
    group.add(books.mesh);
    // the tank: a stand, glass, green water, and something shy in the weed
    kit.box('darkoak', TANK[0], 0, TANK[1], 0.9, 0.6, 0.6);
    const water = new MeshStandardNodeMaterial({ color: '#3a8a6a', roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false });
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.55, 0.56), water);
    tank.position.set(TANK[0], 0.88, TANK[1]);
    group.add(tank);
    const creature = new THREE.Group();
    const skin = new MeshStandardNodeMaterial({ color: '#4a7a3a', roughness: 0.5 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), skin);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.12, 4, 8).rotateZ(Math.PI / 2), skin);
    body.position.x = -0.1;
    creature.add(head, body);
    creature.position.set(TANK[0], 0.8, TANK[1]);
    group.add(creature);
    for (let i = 0; i < 5; i++) kit.cyl(kit.paint('#2a5a2a', { rough: 0.8 }), TANK[0] - 0.3 + i * 0.15, 0.6, TANK[1] - 0.1 + (i % 2) * 0.15, 0.01, 0.015, 0.3 + (i % 3) * 0.1, { seg: 4 });
    // the battered case on the floor by the door
    kit.box(kit.paint('#5a3a22', { rough: 0.8, scan: 'wood', metres: 0.3, strength: 0.4 }), -1.6, 0, 2.6, 0.5, 0.34, 0.14, { ry: 0.3 });
    const moons = flat(typeof document !== 'undefined' ? paintMoons() : null, { renderer, w: 1.6, h: 0.4, at: [0.2, 2.1, -L + 0.06] });
    const prof = teacher({ rt, who: 'lupin', at: [0.6, 0, -2.0], yaw: 0, spot: 'lupin-office', props: { ...props, room: 'lupin-office' }, tell, toast, talk: [0.6, 0.0], group });
    let t = 0;
    return {
      tapers: lit,
      flats: [moons],
      doors: [
        prof.door,
        { id: 'tank', at: [TANK[0] + 0.9, TANK[1] + 1.0], r: 0.8, verb: 'Tap', name: 'The tank', act: () => toast('Something green with long fingers darts into the weed and glares at you from it. Shy, then.') },
        { id: 'case', at: [-1.6, 1.8], r: 0.7, verb: 'Look at', name: 'The case', act: () => toast('Patched at the corners, the strap mended twice. The initials on the lid are worn nearly smooth.') },
      ],
      live: [
        prof.live,
        {
          step(dt) {
            t += dt;
            creature.position.set(TANK[0] + Math.sin(t * 0.7) * 0.25, 0.78 + Math.sin(t * 1.3) * 0.05, TANK[1] + Math.cos(t * 0.5) * 0.12);
            creature.rotation.y = Math.cos(t * 0.7) > 0 ? 0 : Math.PI;
          },
          dispose() {
            shell.windows?.dispose();
            books.dispose();
            tank.geometry.dispose();
            water.dispose();
            head.geometry.dispose();
            body.geometry.dispose();
            skin.dispose();
          },
        },
      ],
    };
  },
});
