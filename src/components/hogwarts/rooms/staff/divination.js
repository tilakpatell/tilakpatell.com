// The Divination room (the staff’s design, part two), at the top of the
// North Tower: you come up a silver ladder through a trapdoor in its floor
// into a round room kept too warm, curtained, lit red through scarves over
// the lamps; little round tables crowded with pouffes and squashy chairs, a
// teacup turned over in its saucer on every one; shelves round the wall of
// crystal balls, cups and dusty candles; the fire with a copper kettle on it,
// and Professor Trelawney’s winged chair beside it. Something to do: look
// into a crystal ball, and it tells you something; and read the cup on your
// table (part three’s lesson, `lessons.divination`).
//
//   default: commonRoom’s { id, name, build, spec }    TABLES: [[x, z]]    SEEN: what the balls say

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { armchair, commonRoom, roundWalls, lowTable } from '../common/shared';
import { tuffet } from '../common/furnish';
import { fireplace } from '../parts/furniture';
import { instanced } from '../kit';
import { teacher } from './shell';
import { classDoor } from './lessonDoor';

const R = 7;
const H = 4.2;
export const TABLES = [[-3.2, -1.6], [0, -2.2], [3.2, -1.6], [-4.2, 1.6], [-1.4, 1.0], [1.4, 1.0], [4.2, 1.6], [-2.4, 4.0], [2.4, 4.0]];
const HATCH = [0, 5.2];
const FIRE_A = Math.PI; // the fire in the north wall (−z)

// what the crystal balls show, a line a look, in her vein (never anything good, never anything exact)
export const SEEN = [
  'A mist. Then a darker mist. That is, she would say, extremely significant.',
  'Something round, falling. A pudding, possibly. Or a planet. Possibly both.',
  'A long journey, or a short one taken slowly. Bring a scarf.',
  'Your own face, looking worried. That one is not a prophecy.',
  'A grim shape in the fog. It might be a dog. It is probably a cloud. She says it is a dog.',
];

export default commonRoom({
  id: 'divination',
  name: 'The Divination room',
  bounds: { x0: -R + 1.6, x1: R - 1.6, z0: -R + 1.6, z1: R - 1.2 },
  colliders: [
    ...TABLES.map(([x, z]) => ({ kind: 'circle', at: [x, z], r: 0.55 })),
    { kind: 'circle', at: [-1.8, -R + 1.9], r: 0.6 },
  ],
  spawn: { at: [HATCH[0], 0, HATCH[1] - 0.6], yaw: 0 },
  places: [{ id: 'divination', name: 'The Divination room', at: [0, 0], r: R }],
  // (red through the scarves, and the fire)
  // (warm through the scarves, not one red: the fire’s amber, the lamps’ rose, the hemisphere near a candle’s)
  light: { tone: 0.5, hemi: [0xffd2b0, 0x3a2418, 0.85], points: [[0, 2.5, 0, 0xffa880, 3.6], [0, 1.0, -R + 1.2, 0xffa050, 6], [-4, 2.6, 3, 0xff9a80, 3], [4, 2.6, 3, 0xffb090, 3]] },
  shade: 0x2a1410,
  poses: {
    room: { at: [0, 1.7, HATCH[1] - 0.4], look: [0, 1.0, -3] },
    fire: { at: [1.6, 1.5, -2.2], look: [-1.0, 1.0, -R + 1] },
    balls: { at: [-2.2, 1.6, 2.2], look: [-R + 0.6, 1.6, 4.2] },
  },
  make(kit, { group, rt, tell, toast, props, lesson }) {
    // the round wall, its ceiling low and hung with cloth, the floor boards under rugs
    roundWalls(kit, { r: R, h: H, mat: 'stonewarm', gaps: [], segs: 24 });
    kit.cyl('board', 0, -0.3, 0, R + 0.4, R + 0.4, 0.3, { seg: 32 });
    kit.cyl('darkoak', 0, H, 0, R + 0.4, R + 0.4, 0.3, { seg: 32 });
    const drape = kit.cloth('#7a3442', { side: THREE.DoubleSide, weave: 0.004, sheen: 0.5, nap: 0.25 });
    // (the cloth slung from the middle of the ceiling to the wall top in swags)
    // (gathered at the middle and hung in swags to the wall top: folds running out from the middle, deeper toward the
    // wall, and each swag sagging between the points it is caught up at)
    const cone = new THREE.ConeGeometry(R, 0.9, 96, 8, true).rotateX(Math.PI);
    const cp = cone.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i);
      const z = cp.getZ(i);
      const r = Math.hypot(x, z);
      const k = r / R;
      const a = Math.atan2(x, z);
      const fold = 1 + Math.sin(a * 24) * 0.035 * k;
      cp.setXYZ(i, x * fold, cp.getY(i) - Math.abs(Math.sin(a * 4)) * 0.35 * k * k, z * fold);
    }
    cone.computeVertexNormals();
    kit.add(drape, cone, { at: [0, H - 0.45, 0] });
    // the trapdoor and the top of the silver ladder through it
    kit.box('darkoak', HATCH[0], -0.02, HATCH[1], 1.2, 0.04, 0.9);
    kit.box(kit.glow('#000000', 1), HATCH[0], -0.01, HATCH[1], 0.9, 0.03, 0.66);
    for (const s of [-1, 1]) kit.cyl('pewter', HATCH[0] + s * 0.3, -0.6, HATCH[1] + 0.2, 0.02, 0.02, 1.5, { seg: 6, rx: -0.25 });
    // the fire, the copper kettle on its hob, her chair beside it
    const fireAt = fireplace(kit, { at: [Math.sin(FIRE_A) * (R - 0.4), 0, Math.cos(FIRE_A) * (R - 0.4)], ry: 0, w: 2.0, h: 1.6 });
    kit.add(kit.paint('#b8642a', { rough: 0.35, metal: 0.8 }), new THREE.LatheGeometry([[0.001, 0], [0.13, 0.02], [0.15, 0.1], [0.1, 0.2], [0.03, 0.22], [0.001, 0.23]].map(([r, y]) => new THREE.Vector2(r, y)), 14), { at: [0.5, 0.05, -R + 0.9] });
    armchair(kit, { at: [-1.8, 0, -R + 1.9], ry: 0.4, cloth: '#5a2a5a' });
    // the little tables: a pouffe or a squashy chair at each, a cup over in its saucer
    const cloths = ['#7a2a3a', '#5a2a5a', '#2a4a4a', '#8a5a2a'];
    const cups = [];
    for (const [i, [x, z]] of TABLES.entries()) {
      lowTable(kit, { at: [x, 0, z], r: 0.42 });
      kit.add(kit.cloth(cloths[i % 4], { side: THREE.DoubleSide }), new THREE.CylinderGeometry(0.45, 0.6, 0.3, 16, 1, true), { at: [x, 0.3, z] });
      for (const a of [0.6, 2.6, 4.6]) {
        const [px, pz] = [x + Math.sin(a + i) * 0.95, z + Math.cos(a + i) * 0.95];
        tuffet(kit, { at: [px, 0, pz], cloth: cloths[(i + Math.round(a)) % 4], trim: cloths[(i + 1) % 4], ry: a + i });
      }
      cups.push({ at: [x + 0.1, 0.455, z], ry: i, s: 1 });
    }
    const cupGeo = new THREE.LatheGeometry([[0.001, 0.03], [0.03, 0.03], [0.045, 0.06], [0.042, 0.075], [0.001, 0.075]].map(([r, y]) => new THREE.Vector2(r, y)), 12);
    const saucerGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.012, 16).translate(0, 0.006, 0);
    const china = new MeshStandardNodeMaterial({ color: '#efe6d8', roughness: 0.3 });
    // (the cup turned over: its lip on the saucer)
    cupGeo.rotateX(Math.PI).translate(0, 0.087, 0);
    group.add(instanced(cupGeo, china, cups), instanced(saucerGeo, china, cups));
    // the shelves round the wall, crystal balls on them on little stands
    const balls = [];
    for (let i = 0; i < 9; i++) {
      const a = -0.6 + (i / 8) * Math.PI * 1.2 - Math.PI / 2;
      const [x, z] = [Math.sin(a) * (R - 0.35), Math.cos(a) * (R - 0.35)];
      kit.box('darkoak', x, 1.5, z, 1.0, 0.04, 0.35, { ry: a });
      kit.box('darkoak', x, 2.2, z, 1.0, 0.04, 0.35, { ry: a });
      for (const [y, d] of [[1.54, -0.25], [1.54, 0.25], [2.24, 0]]) {
        const [bx, bz] = [x + Math.cos(a) * d, z - Math.sin(a) * d];
        kit.cyl('brass', bx, y, bz, 0.06, 0.04, 0.04, { seg: 8 });
        balls.push({ at: [bx, y + 0.13, bz], s: 1 });
      }
    }
    const ballGeo = new THREE.SphereGeometry(0.1, 16, 12);
    const glass = new MeshStandardNodeMaterial({ color: '#c8d8ee', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, emissive: new THREE.Color('#3a4a6a') });
    group.add(instanced(ballGeo, glass, balls));
    // the lamps: red scarves over brass lamps on the tables by the wall
    for (const [k, a] of [0.9, 2.2, 4.1, 5.4].entries()) scarfLamp(kit, { at: [Math.sin(a) * (R - 1.1), 0, Math.cos(a) * (R - 1.1)], ry: a, scarf: cloths[k % 4] });
    const prof = teacher({ rt, who: 'trelawney', at: [-1.2, 0, -R + 2.5], yaw: 0.5, spot: 'divination', props: { ...props, room: 'divination' }, tell, toast, talk: [-0.6, -R + 3.6], group });
    let look = 0;
    return {
      fires: [{ at: fireAt, w: 1.0, h: 0.8, tongues: 4 }],
      lessons: { divination: { at: [TABLES[4][0], 0, TABLES[4][1] + 0.72], yaw: 0 } },
      doors: [
        prof.door,
        classDoor({ id: 'divination', subject: 'divination', name: 'Divination: the tea leaves', at: [TABLES[4][0] + 0.2, TABLES[4][1] + 1.2], spot: [TABLES[4][0], 0, TABLES[4][1] + 0.72], yaw: 0, teacher: 'Professor Trelawney', lesson, toast, props }),
        { id: 'ball', at: [-R + 1.6, 0.2], r: 1.0, verb: 'Look into', name: 'A crystal ball', act: () => toast(SEEN[look++ % SEEN.length]) },
      ],
      live: [
        prof.live,
        {
          dispose() {
            cupGeo.dispose();
            saucerGeo.dispose();
            china.dispose();
            ballGeo.dispose();
            glass.dispose();
          },
        },
      ],
    };
  },
});

const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// a brass oil lamp on its turned column, a pleated shade on it and a scarf thrown over the shade, its ends hanging,
// the light coming out under the hem and through the cloth (the shade's inside lit, its outside the scarf's cloth)
function scarfLamp(kit, { at, ry = 0, scarf }) {
  const [x, , z] = at;
  kit.add('brass', lathe([[0.001, 0], [0.16, 0], [0.16, 0.025], [0.1, 0.05], [0.05, 0.1], [0.035, 0.3], [0.05, 0.36], [0.03, 0.42], [0.03, 0.72], [0.07, 0.76], [0.09, 0.82], [0.06, 0.86], [0.001, 0.86]], 16), { at: [x, 0, z] });
  // the shade: pleated, wider at the hem; its inside glows
  const pleat = (r0, r1, h, n, deep) => {
    const g = new THREE.CylinderGeometry(r0, r1, h, n * 2, 2, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const f = 1 + Math.cos(a * n) * deep;
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
    }
    g.computeVertexNormals();
    return g;
  };
  const inside = kit.glow('#ff9a72', 0.95);
  inside.side = THREE.DoubleSide;
  kit.add(inside, pleat(0.13, 0.25, 0.3, 14, 0.03).scale(0.97, 1, 0.97), { at: [x, 1.0, z] });
  // the scarf over it: a looser, deeper fold, longer than the shade, its hem sagging between its corners
  const cloth = kit.cloth(scarf, { side: THREE.DoubleSide, weave: 0.003, sheen: 0.55, nap: 0.22, glow: 0.6 });
  const g = new THREE.CylinderGeometry(0.15, 0.3, 0.38, kit.tier === 'low' ? 20 : 48, kit.tier === 'low' ? 2 : 6, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i));
    const low = (0.19 - p.getY(i)) / 0.38; // 0 at the top, 1 at the hem
    const f = 1 + Math.cos(a * 7 + 0.6) * 0.05 * low;
    p.setXYZ(i, p.getX(i) * f, p.getY(i) - Math.abs(Math.sin(a * 2)) * 0.1 * low * low, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  kit.add(cloth, g, { at: [x, 1.02, z], ry });
  // (its top gathered over the shade's crown)
  if (kit.tier !== 'low') kit.add(cloth, new THREE.SphereGeometry(0.15, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), { at: [x, 1.21, z] });
}
