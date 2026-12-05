// Professor Sprout’s office, through the door in greenhouse three’s far
// gable: a low, warm room that belongs to the glasshouses more than to the
// castle; earthen plaster rather than dressed stone, a flagged floor with
// soil tracked across it, a long potting bench under the window stacked with
// clay pots and seed trays, a tall chest of seed drawers each with its brass
// pull and its label, pressed specimens framed on the wall, bunches of herbs
// drying from the beams, an iron stove with a kettle on it, a patched hat on
// a peg and a pair of muddy boots by the door. Something to find: the
// drawers’ labels.
//
//   default: commonRoom’s { id, name, build, spec }    DRAWERS: what the labels say

import * as THREE from 'three';
import { commonRoom } from '../common/shared';
import { picture } from '../common/dress';
import { pot } from '../common/furnish';
import { chair, table } from '../parts/furniture';
import { boxRoom, teacher } from './shell';
import { paneMaterial } from '../parts/pane';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { mix, mx_fractal_noise_float, smoothstep, uv, vec3 } from 'three/tsl';

// the glasshouse through the glazed opening: daylight paling to the top of the glass, and the leaves of what grows
// against it in two greens, the near ones darker (unlit: it is the light coming in)
function glasshouse() {
  const m = new MeshBasicNodeMaterial({ fog: false });
  m.userData.noHouse = true;
  const p = uv();
  const sky = mix(vec3(0.5, 0.62, 0.42), vec3(0.78, 0.84, 0.7), p.y);
  const far = smoothstep(0.05, 0.2, mx_fractal_noise_float(vec3(p.x.mul(7), p.y.mul(4), 1.3), 3));
  const near = smoothstep(0.1, 0.25, mx_fractal_noise_float(vec3(p.x.mul(4), p.y.mul(2.5).add(p.x.mul(0.6)), 4.1), 3)).mul(smoothstep(0.85, 0.3, p.y));
  m.colorNode = mix(mix(sky, vec3(0.28, 0.42, 0.2), far.mul(0.8)), vec3(0.1, 0.2, 0.08), near);
  return m;
}

const W = 3.4;
const L = 3.6;
const H = 3.2;
const BENCH = { x: -W + 0.45, z0: -2.6, z1: 1.2, top: 0.86 };
const CHEST = [W - 0.3, -1.6];
const STOVE = [1.6, -L + 0.7];

// the drawers’ labels, in her round hand, one a look
export const DRAWERS = [
  'Mandrake, seed. Sow in earmuffs.',
  'Moonwort. Picked by a full moon, or so the last owner of this drawer claimed.',
  'Sneezewort. Open slowly. Then shut it quickly.',
  'Wolfsbane: dried, labelled, locked. Do not borrow without asking. Do not ask.',
  'Something that was here last spring and is not here now. She has her suspicions.',
]

export default commonRoom({
  id: 'sprout-office',
  name: 'Professor Sprout’s office',
  bounds: { x0: -W + 0.5, x1: W - 0.5, z0: -L + 0.5, z1: L - 0.4 },
  colliders: [
    { kind: 'box', at: [BENCH.x, (BENCH.z0 + BENCH.z1) / 2], w: 0.8, d: BENCH.z1 - BENCH.z0, turn: 0 },
    { kind: 'box', at: CHEST, w: 0.6, d: 1.2, turn: 0 },
    { kind: 'circle', at: STOVE, r: 0.5 },
    { kind: 'box', at: [0.6, 0.2], w: 1.4, d: 0.8, turn: 0 },
  ],
  spawn: { at: [0.4, 0, L - 0.8], yaw: 0 },
  places: [{ id: 'sprout-office', name: 'Professor Sprout’s office', at: [0, 0], r: 3.5 }],
  // (warm: the stove low by the north wall, the day through the window over the bench, a lamp over her table)
  light: { tone: 0.4, hemi: [0xfff0d4, 0x3a2e1e, 1.0], points: [[STOVE[0], 0.9, STOVE[1] + 0.5, 0xffa860, 4], [-W + 1.2, 2.0, -0.6, 0xf4f0e0, 4], [0.6, 2.2, 0.2, 0xffe0b0, 3]] },
  poses: {
    room: { at: [0.9, 1.6, L - 0.8], look: [-0.6, 1.0, -L + 0.8] },
    bench: { at: [-0.6, 1.5, 0.6], look: [-W + 0.3, 0.9, -1.2] },
    drawers: { at: [0.6, 1.4, -0.4], look: [W - 0.3, 1.1, -1.6] },
  },
  make(kit, { renderer, group, rt, tell, toast, props }) {
    // the shell: earthen plaster over its walls and ceiling, flags underfoot, the window over the bench
    // (the clay scan read softly and large: at full strength its swirls repeat at arm's length)
    const earth = kit.paint('#a98a62', { rough: 0.97, scan: 'adobe', metres: 2.4, strength: 0.4, wash: { top: H, amp: 0.8 } });
    const shell = boxRoom(kit, { W, L, H, wall: earth, floor: 'flags', ceiling: 'roofoak', windows: [{ z: 1.3, w: 1.4, h: 1.3, sill: 1.15 }], renderer, sconces: false, panelWalls: '' });
    // (the window is in the east wall in boxRoom; the bench stands under the west wall's light from the glasshouse
    // door's side: a second, borrowed light, a glazed opening into the glasshouse, painted with its green)
    // (mid and up, the glasshouse beyond along the eye's ray, its leaves and glazing bars, parts/pane.js)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), kit.tier === 'low' ? glasshouse() : paneMaterial({ beyond: 'glasshouse', hour: props.hour ?? 14, warm: '#ffc890' }));
    glass.position.set(-W + 0.02, 1.7, -0.6);
    glass.rotation.y = Math.PI / 2;
    group.add(glass);
    kit.box('darkoak', -W + 0.05, 1.15, -0.6, 0.06, 0.06, 2.3);
    kit.box('darkoak', -W + 0.05, 2.2, -0.6, 0.06, 0.06, 2.3);
    for (const dz of [-1.12, -0.37, 0.37, 1.12]) kit.box('darkoak', -W + 0.05, 1.15, -0.6 + dz, 0.06, 1.1, 0.05);
    // muddy footprints from the door to the bench, left and right
    const soil = kit.paint('#3e2c1c', { rough: 1, scan: 'mud', metres: 0.5, strength: 0.6 });
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const [fx, fz] = [0.4 - t * 2.9, L - 0.9 - t * 3.2];
      const side = i % 2 ? 0.12 : -0.12;
      const turn = Math.atan2(-2.9, -3.2);
      kit.add(soil, new THREE.CylinderGeometry(0.05, 0.05, 0.004, 10).scale(1, 1, 2.4), { at: [fx + Math.cos(turn) * side, 0.002, fz - Math.sin(turn) * side], ry: turn });
    }
    // the potting bench: a thick top on trestles, a shelf under it, pots in stacks and in a row, seed trays, a trowel
    const { x, z0, z1, top } = BENCH;
    const len = z1 - z0;
    const mid = (z0 + z1) / 2;
    kit.box('board', x, top - 0.07, mid, 0.75, 0.07, len);
    for (const z of [z0 + 0.25, z1 - 0.25]) {
      kit.box('oak', x, 0, z, 0.62, top - 0.07, 0.08);
      kit.box('oak', x, 0.22, z, 0.66, 0.06, 0.1);
    }
    kit.box('board', x, 0.22, mid, 0.62, 0.04, len - 0.4);
    for (let i = 0; i < 4; i++) pot(kit, { at: [x + 0.05, top + i * 0.11, z0 + 0.35], s: 0.75 - i * 0.04 });
    const plants = [];
    for (let i = 0; i < 5; i++) plants.push(pot(kit, { at: [x - 0.12, top, z0 + 0.9 + i * 0.42], s: 0.8 + (i % 2) * 0.15 }));
    for (let i = 0; i < 3; i++) pot(kit, { at: [x + 0.08, 0.26, z0 + 0.5 + i * 0.5], s: 0.9 });
    // (the seed trays, the soil in them, a trowel across one)
    for (const [dz, k] of [[z1 - 0.5, 0], [z1 - 0.95, 1]]) {
      kit.box('board', x + 0.08, top, dz, 0.42, 0.06, 0.32, { ry: k * 0.08 });
      kit.box(soil, x + 0.08, top + 0.055, dz, 0.38, 0.01, 0.28, { ry: k * 0.08 });
    }
    kit.box('iron', x + 0.1, top + 0.07, z1 - 0.5, 0.04, 0.01, 0.16, { ry: 0.5 });
    kit.cyl('darkoak', x + 0.04, top + 0.075, z1 - 0.62, 0.012, 0.014, 0.1, { seg: 6, rx: Math.PI / 2, ry: 0.5 });
    // a sack of compost against the bench, its neck rolled
    kit.add(kit.cloth('#8a7650', { rough: 1, weave: 0.004, nap: 0.3 }), new THREE.SphereGeometry(0.26, 12, 9).scale(1, 1.35, 0.85), { at: [x + 0.55, 0.32, z1 - 0.2] });
    // the leaves of what grows in the pots: a fan of blades each, two greens
    const leafGeo = new THREE.ConeGeometry(0.03, 0.22, 4, 1).translate(0, 0.11, 0);
    const leaves = [kit.paint('#4a6a2a', { rough: 0.7, side: THREE.DoubleSide }), kit.paint('#6a8a3a', { rough: 0.7, side: THREE.DoubleSide })];
    plants.forEach((p, i) => {
      for (let k = 0; k < 6; k++) kit.add(leaves[(i + k) % 2], leafGeo.clone(), { at: p, ry: (k / 6) * Math.PI * 2 + i, rz: 0.45 + (k % 2) * 0.25 });
    });
    leafGeo.dispose();
    // the chest of seed drawers: five rows of four, a brass pull and a card label on each
    const [cx, cz] = CHEST;
    kit.box('oak', cx, 0, cz, 0.5, 1.6, 1.2);
    kit.box('darkoak', cx, 1.6, cz, 0.56, 0.05, 1.26);
    const label = kit.paint('#e8dcc0', { rough: 0.9 });
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 4; c++) {
        const [y, z] = [0.15 + r * 0.29, cz - 0.42 + c * 0.28];
        kit.box('darkoak', cx - 0.25, y, z, 0.02, 0.25, 0.25);
        kit.box('brass', cx - 0.27, y + 0.08, z, 0.02, 0.025, 0.07);
        kit.box(label, cx - 0.262, y + 0.15, z, 0.004, 0.05, 0.1);
      }
    // the stove: an iron drum on legs, its door glowing, a pipe to the ceiling, the kettle on its top
    const [sx, sz] = STOVE;
    for (let k = 0; k < 4; k++) kit.cyl('iron', sx + Math.cos(k * 1.57 + 0.78) * 0.2, 0, sz + Math.sin(k * 1.57 + 0.78) * 0.2, 0.03, 0.03, 0.15, { seg: 5 });
    kit.cyl('iron', sx, 0.15, sz, 0.3, 0.3, 0.6, { seg: 16 });
    kit.cyl('iron', sx, 0.75, sz, 0.33, 0.33, 0.05, { seg: 16 });
    kit.cyl(kit.glow('#ff8a3a', 1.6), sx, 0.3, sz + 0.3, 0.09, 0.09, 0.02, { seg: 10, rx: Math.PI / 2 });
    kit.cyl('iron', sx, 0.8, sz - 0.1, 0.07, 0.07, H - 0.8, { seg: 10 });
    kit.add(kit.paint('#b8642a', { rough: 0.35, metal: 0.85 }), new THREE.LatheGeometry([[0.001, 0], [0.1, 0.01], [0.12, 0.07], [0.09, 0.15], [0.03, 0.17], [0.001, 0.18]].map(([r, y]) => new THREE.Vector2(r, y)), 14), { at: [sx + 0.12, 0.8, sz + 0.08] });
    // her table and chair in the middle, a mug, a ledger, a pair of gloves on it
    table(kit, { at: [0.6, 0, 0.2], ry: Math.PI / 2, len: 1.3, w: 0.7, top: 0.76, mat: 'oak' });
    chair(kit, { at: [0.6, 0, -0.45], ry: 0, back: 1.0, mat: 'oak' });
    kit.cyl(kit.paint('#6a4a2a', { rough: 0.6 }), 0.95, 0.76, 0.3, 0.045, 0.04, 0.1, { seg: 10 });
    kit.box(kit.paint('#3a5a2a', { rough: 0.7 }), 0.4, 0.76, 0.15, 0.3, 0.04, 0.22, { ry: 0.1 });
    const hide = kit.paint('#7a5a36', { rough: 0.85, scan: 'adobe', metres: 0.3, strength: 0.4 });
    for (const dx of [0, 0.12]) kit.box(hide, 0.75 + dx, 0.765, 0.45, 0.09, 0.02, 0.2, { ry: 0.3 + dx });
    // herbs drying from the beams: bunches tied at the stalk, hanging heads down
    const herb = [kit.paint('#5a6a34', { rough: 1 }), kit.paint('#7a6a3a', { rough: 1 }), kit.paint('#4a5a3a', { rough: 1 })];
    for (let i = 0; i < 9; i++) {
      const [hx, hz] = [-1.6 + (i % 5) * 0.75, -1.8 + Math.floor(i / 5) * 2.6];
      kit.cyl('darkoak', hx, H - 0.6, hz, 0.004, 0.004, 0.25, { seg: 4 });
      // (a bunch: stalks splayed from the tie, each a thin spray)
      for (let k = 0; k < 5; k++) kit.add(herb[(i + k) % 3], new THREE.ConeGeometry(0.035, 0.3, 5, 1), { at: [hx + Math.sin(k * 1.26) * 0.04, H - 0.76, hz + Math.cos(k * 1.26) * 0.04], rx: Math.cos(k * 1.26) * 0.25, rz: -Math.sin(k * 1.26) * 0.25 });
    }
    // by the door: the peg with her patched hat, the muddy boots
    kit.cyl('darkoak', -1.2, 1.7, L - 0.08, 0.015, 0.015, 0.12, { seg: 6, rx: Math.PI / 2 });
    const felt = kit.cloth('#4a5a3a', { rough: 0.95, weave: 0.003, nap: 0.35 });
    kit.add(felt, new THREE.ConeGeometry(0.13, 0.34, 12, 1).translate(0, 0.17, 0), { at: [-1.2, 1.52, L - 0.2], rz: 0.35 });
    kit.cyl(felt, -1.2, 1.5, L - 0.2, 0.24, 0.24, 0.012, { seg: 18, rz: 0.35 });
    kit.box(kit.cloth('#8a5a3a', { rough: 0.95 }), -1.15, 1.6, L - 0.17, 0.08, 0.06, 0.005, { rz: 0.35 });
    const mud = kit.paint('#3a2a1a', { rough: 0.9 });
    for (const [bx, by] of [[-1.55, 0.2], [-1.32, -0.25]]) {
      kit.cyl(mud, bx, 0, L - 0.35, 0.06, 0.07, 0.34, { seg: 10, ry: by });
      kit.box(mud, bx + 0.07 * Math.sin(by + 1.57), 0, L - 0.35 + 0.07 * Math.cos(by + 1.57), 0.11, 0.07, 0.24, { ry: by });
    }
    // the watering can by the stove, in copper
    kit.cyl(kit.paint('#b8733a', { rough: 0.35, metal: 0.85 }), sx - 0.7, 0, sz + 0.2, 0.12, 0.13, 0.24, { seg: 14 });
    kit.cyl(kit.paint('#b8733a', { rough: 0.35, metal: 0.85 }), sx - 0.55, 0.12, sz + 0.2, 0.012, 0.02, 0.32, { seg: 6, rz: -0.9 });
    // the pressed specimens, framed, on the north wall, and a chart of the glasshouses
    for (const [px, py] of [[-1.6, 2.0], [-0.9, 2.1], [-1.25, 1.35]]) picture(kit, { at: [px, py, -L + 0.07], w: 0.5, h: 0.62, kinds: ['botany'] });
    picture(kit, { at: [0.2, 1.9, -L + 0.07], w: 0.9, h: 0.65, kinds: ['map'] });
    const prof = teacher({ rt, who: 'sprout', at: [0.6, 0, -0.5], yaw: 0, spot: 'sprout-office', props: { ...props, room: 'sprout-office' }, tell, toast, talk: [0.6, 1.2], group });
    let drawer = 0;
    return {
      tapers: [...shell.tapers],
      doors: [prof.door, { id: 'drawers', at: [cx - 1.0, cz], r: 0.9, verb: 'Read', name: 'The drawers’ labels', act: () => toast(DRAWERS[drawer++ % DRAWERS.length]) }],
      live: [prof.live, { dispose: () => (shell.windows?.dispose(), glass.geometry.dispose(), glass.material.dispose()) }],
    };
  },
});
