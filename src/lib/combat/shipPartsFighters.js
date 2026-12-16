// lib/combat/shipParts.js's rows for the small craft that fight the player:
// the six TIEs (lib/three/imperial.js's masters), the A-wing and the Y-wing,
// each read off its own model in the hull's unit frame (nose +z, port +x, 1
// long, its box's middle at the origin), by class: an interceptor's wings and
// tip guns, a fighter's chin guns, a bomber's ordnance pod or launcher. Every
// box is the tight box of the model's own vertices in a region named in its
// `from` (scripts/ship-nodes.mjs --pieces); an engine's nozzle is
// lib/three/imperial.js's port on a TIE (measured on its rear face), and the
// nacelle's or pod's rear face on the A-wing and the Y-wing. Pure data.
//   FIGHTERS[kind] → a row as shipParts.js documents it (no `hull`, no `break`: shipParts.js adds both)
//   FIGHTER_FIT[kind] → { tris, fit }: scripts/hull-fit.mjs --find, 2,000 rays, seed 1, 2026-12-16

import { AFT, BY_HAND, FWD, box, r3 } from './shipPartsFrame';

const PI = Math.PI;
const SIDES = [[1, 'port'], [-1, 'starboard']];
// lib/three/imperial.js's engine ports (file units: x, y, z, rim radius) in the unit frame of a file
// `length` long whose box's middle is `mid` (the frame scripts/lib/ship-model.mjs reads)
const port = ([x, y, z, rad], length, mid = [0, 0, 0]) => ({ at: [r3((x - mid[0]) / length), r3((y - mid[1]) / length), r3((z - mid[2]) / length)], w: r3((2 * rad) / length) });
const nozzle = (id, p, deep, from) => ({ id, kind: 'engine', box: box([p.at[0], p.at[1], r3(p.at[2] + deep / 2)], [p.w, p.w, deep]), at: p.at, axis: AFT, material: 'engine', from });
const IMPERIAL_PORT = 'lib/three/imperial.js\'s engine port, on the rear face';
// a barrel's mouth, fixed forward
const mouth = (id, at, group, part, from) => ({ id, at, dir: FWD, group, part, from });

// ── interceptors ──

// the TIE/In (tie-interceptor.glb, 7.300 long, one mesh): the ball sits aft, the dagger wings run forward of
// it, and each wing carries two cannons at its tip, above and below (pieces 0.145 long, mouths at z 0.48)
const IN_LEN = 7.3;
const interceptor = {
  file: 'models/imperial/tie-interceptor.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.084, -0.084, -0.284, 0.084, 0.158, -0.027], material: 'glass', from: 'material viewport' },
    ...SIDES.map(([s, side]) => nozzle(`engine-${side}`, port([s * 0.55, 0, -2.5, 0.08], IN_LEN), 0.04, IMPERIAL_PORT)),
    ...SIDES.map(([s, side]) => ({ id: `wing-${side}`, kind: 'wing', box: s > 0 ? [0.202, -0.362, -0.5, 0.469, 0.362, 0.5] : [-0.469, -0.362, -0.5, -0.202, 0.362, 0.5], root: [s * 0.119, 0, -0.199], material: 'panel', from: `the ${side} wing and its pylon, the mesh beyond |x| 0.2` })),
    ...SIDES.flatMap(([s, side]) => [1, -1].map((u) => ({ id: `gun-${u > 0 ? 'upper' : 'lower'}-${side}`, kind: 'gun', box: box([s * 0.394, u * 0.127, 0.408], [0.013, 0.013, 0.145]), material: 'plating', from: `the barrel piece at the ${side} wing's ${u > 0 ? 'upper' : 'lower'} tip` }))),
    { id: 'body', kind: 'body', box: [-0.119, -0.13, -0.374, 0.119, 0.13, -0.023], material: 'plating', from: 'the ball: the mesh within |x| 0.12' },
  ],
  // four, linked: the uppers, then the lowers
  mounts: SIDES.flatMap(([s, side]) => [1, -1].map((u) => mouth(`${u > 0 ? 'upper' : 'lower'}-${side}`, [r3(s * 0.394), r3(u * 0.127), 0.48], u > 0 ? 'upper' : 'lower', `gun-${u > 0 ? 'upper' : 'lower'}-${side}`, 'the barrel piece\'s front'))),
  turrets: [],
};

// the TIE Advanced x1 (tie-advanced.glb, 5.160 long, named nodes): the ball forward, a long rear block, bent
// wings; two cannons under the front ring (node cockpit_guns)
const ADV_LEN = 5.16;
const tieadvanced = {
  file: 'models/imperial/tie-advanced.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.13, -0.132, 0.085, 0.13, 0.202, 0.398], material: 'glass', from: 'nodes cockpit_front_window and cockpit_top_glass, and the ball round them' },
    ...SIDES.map(([s, side]) => nozzle(`engine-${side}`, port([s * 0.22, 0, -2.38, 0.1], ADV_LEN), 0.05, IMPERIAL_PORT)),
    ...SIDES.map(([s, side]) => ({ id: `wing-${side}`, kind: 'wing', box: s > 0 ? [0.25, -0.327, -0.5, 0.561, 0.327, 0.5] : [-0.561, -0.327, -0.5, -0.25, 0.327, 0.5], root: [s * 0.25, 0, 0.152], material: 'panel', from: `the ${side} wing nodes, beyond |x| 0.25` })),
    ...SIDES.map(([s, side]) => ({ id: `gun-${side}`, kind: 'gun', box: box([s * 0.059, -0.147, 0.356], [0.023, 0.023, 0.022]), material: 'plating', from: `the ${side} piece of node cockpit_guns` })),
    { id: 'body', kind: 'body', box: [-0.25, -0.21, -0.462, 0.25, 0.208, 0.4], material: 'plating', from: 'the cockpit nodes and the rear block, within |x| 0.25' },
  ],
  mounts: SIDES.map(([s, side]) => mouth(side, [r3(s * 0.059), -0.147, 0.366], 'pair', `gun-${side}`, 'node cockpit_guns\'s front')),
  turrets: [],
};

// the TIE Defender (tie-defender.glb, 7.299 long, one mesh): three wings at 120°, one up and two down and out,
// each with a cannon either side of its tip (pieces 0.108 long, mouths at z 0.414)
const DEF_LEN = 7.299;
const DEF_WINGS = [
  ['top', [-0.39, 0.307, -0.5, 0.39, 0.626, 0.5], [0, 0.18, -0.088], [[0.189, 0.456], [-0.189, 0.456]]],
  ['port', [0.3, -0.626, -0.5, 0.722, 0.053, 0.5], [0.15, -0.05, -0.088], [[0.478, -0.044], [0.289, -0.371]]],
  ['starboard', [-0.722, -0.626, -0.5, -0.3, 0.053, 0.5], [-0.15, -0.05, -0.088], [[-0.478, -0.044], [-0.289, -0.371]]],
];
const tiedefender = {
  file: 'models/imperial/tie-defender.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.085, -0.071, -0.132, 0.085, 0.174, 0.129], material: 'glass', from: 'material viewport' },
    ...SIDES.map(([s, side]) => nozzle(`engine-${side}`, port([s * 0.34, 0.1, -2.25, 0.09], DEF_LEN), 0.04, IMPERIAL_PORT)),
    ...DEF_WINGS.map(([id, b, root]) => ({ id: `wing-${id}`, kind: 'wing', box: b, root, material: 'panel', from: `the ${id} wing, the mesh outside the ball` })),
    ...DEF_WINGS.flatMap(([id, , , guns]) => guns.map(([x, y], i) => ({ id: `gun-${id}-${i + 1}`, kind: 'gun', box: box([x, y, 0.36], [0.07, 0.05, 0.108]), material: 'plating', from: `the barrel piece at the ${id} wing's tip` }))),
    { id: 'body', kind: 'body', box: [-0.15, -0.15, -0.309, 0.15, 0.18, 0.133], material: 'plating', from: 'the ball: the mesh within |x| 0.15' },
  ],
  // six, linked by wing
  mounts: DEF_WINGS.flatMap(([id, , , guns]) => guns.map(([x, y], i) => mouth(`${id}-${i + 1}`, [x, y, 0.414], id, `gun-${id}-${i + 1}`, 'the barrel piece\'s front'))),
  turrets: [],
};

// the A-wing (galaxy/hero/awing.glb, its file's nose to +z by a quarter turn; one 300,000-triangle mesh, so
// every part is a region of it): the wedge, two engine pods astern with a fin above and below each, the
// canopy over them, and a cannon on each wingtip (0.35 long, mouths at z 0.16)
const awing = {
  file: 'models/galaxy/hero/awing.glb',
  nose: PI / 2,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.056, 0.07, -0.337, 0.056, 0.135, 0.083], material: 'glass', from: 'the canopy: the mesh above y 0.07 between the pods' },
    ...SIDES.map(([s, side]) => ({ id: `engine-${side}`, kind: 'engine', box: s > 0 ? [0.05, -0.1, -0.5, 0.225, 0.1, -0.2] : [-0.226, -0.1, -0.5, -0.05, 0.1, -0.2], at: [r3(s * 0.138), 0, -0.5], axis: AFT, material: 'engine', from: `the ${side} pod, the mesh astern of z −0.2 within |y| 0.1` })),
    ...SIDES.flatMap(([s, side]) => [
      { id: `fin-upper-${side}`, kind: 'panel', box: s > 0 ? [0.13, 0.1, -0.489, 0.151, 0.178, -0.238] : [-0.152, 0.1, -0.489, -0.131, 0.178, -0.238], root: [r3(s * 0.141), 0.1, -0.363], material: 'plating', from: `the ${side} pod's upper fin` },
      { id: `fin-lower-${side}`, kind: 'panel', box: s > 0 ? [0.157, -0.178, -0.499, 0.18, -0.1, -0.26] : [-0.181, -0.178, -0.499, -0.157, -0.1, -0.26], root: [r3(s * 0.169), -0.1, -0.38], material: 'plating', from: `the ${side} pod's lower fin` },
    ]),
    ...SIDES.map(([s, side]) => ({ id: `gun-${side}`, kind: 'gun', box: s > 0 ? [0.3, -0.025, -0.19, 0.337, 0.014, 0.16] : [-0.337, -0.024, -0.19, -0.3, 0.014, 0.16], material: 'plating', from: `the ${side} wingtip cannon, the mesh beyond |x| 0.3` })),
    { id: 'body', kind: 'body', box: [-0.337, -0.1, -0.5, 0.337, 0.1, 0.5], material: 'plating', from: 'the wedge: the mesh within |y| 0.1' },
  ],
  mounts: SIDES.map(([s, side]) => mouth(side, [r3(s * 0.32), -0.009, 0.16], 'pair', `gun-${side}`, 'the cannon\'s front')),
  turrets: [],
};

// ── fighters ──

// the TIE/ln (tie-fighter.glb, 6.180 long, named nodes): the ball, two pylons (WingsSuport) and two flat
// hexagonal wings (Wings_Plane); twin cannons under the chin (pieces of node Cockpit, mouths at z 0.151)
const LN_LEN = 6.18;
const tie = {
  file: 'models/imperial/tie-fighter.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.101, -0.099, 0.12, 0.1, 0.102, 0.158], material: 'glass', from: 'node Glass.001 (the front viewport)' },
    { id: 'hatch', kind: 'panel', box: [-0.098, 0.13, -0.1, 0.098, 0.184, 0.086], root: [0, 0.13, -0.007], material: 'plating', from: 'the top hatch pieces of node Cockpit.001' },
    // the TIE fighter's two ports, read from its emissive map (lib/three/imperial.js)
    ...SIDES.map(([s, side]) => nozzle(`engine-${side}`, port([s * 0.751, 0, -0.795, 0.06], LN_LEN), 0.04, IMPERIAL_PORT)),
    ...SIDES.map(([s, side]) => ({ id: `pylon-${side}`, kind: 'panel', box: s > 0 ? [0.101, -0.115, -0.077, 0.422, 0.109, 0.068] : [-0.422, -0.115, -0.077, -0.101, 0.109, 0.068], root: [r3(s * 0.161), 0, -0.004], material: 'plating', from: `node WingsSuport.00${s > 0 ? 3 : 2}` })),
    ...SIDES.map(([s, side]) => ({ id: `wing-${side}`, kind: 'wing', box: box([s * 0.452, 0, 0], [0.076, 1.146, 1]), root: [r3(s * 0.422), 0, -0.004], material: 'panel', from: `node Wings_Plane.00${s > 0 ? 1 : 2}` })),
    ...SIDES.map(([s, side]) => ({ id: `gun-${side}`, kind: 'gun', box: s > 0 ? [0.021, -0.143, 0.082, 0.059, -0.11, 0.151] : [-0.059, -0.143, 0.082, -0.02, -0.11, 0.151], material: 'plating', from: `the ${side} chin cannon, pieces of node Cockpit.001` })),
    { id: 'body', kind: 'body', box: [-0.161, -0.168, -0.19, 0.161, 0.184, 0.159], material: 'plating', from: 'node Cockpit.001 (the ball)' },
  ],
  mounts: SIDES.map(([s, side]) => mouth(side, [r3(s * 0.04), -0.127, 0.151], 'pair', `gun-${side}`, 'the chin cannon\'s front')),
  turrets: [],
};

// the TIE/sk striker (tie-striker.glb, 8.658 long, its box's middle 1.535 forward of the file's origin): a
// flat body astern with the ion drive in it (material ion), long swept wings ahead of it, a cannon under
// each wingtip (0.492 long, mouths at z 0.5)
const SK_LEN = 8.658;
const SK_MID = [0, 0.012, 1.535];
const tiestriker = {
  file: 'models/imperial/tie-striker.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.081, -0.083, -0.247, 0.081, 0.08, -0.054], material: 'glass', from: 'materials viewport and console' },
    ...SIDES.map(([s, side]) => nozzle(`engine-${side}`, port([s * 0.678, 0, -1.95, 0.101], SK_LEN, SK_MID), 0.1, `${IMPERIAL_PORT} of material ion`)),
    ...SIDES.map(([s, side]) => ({ id: `wing-${side}`, kind: 'wing', box: s > 0 ? [0.15, -0.083, -0.5, 0.534, 0.048, 0.5] : [-0.534, -0.083, -0.5, -0.15, 0.048, 0.5], root: [r3(s * 0.15), -0.018, -0.225], material: 'panel', from: `the ${side} wing: materials hull and solar beyond |x| 0.15` })),
    ...SIDES.map(([s, side]) => ({ id: `gun-${side}`, kind: 'gun', box: s > 0 ? [0.501, -0.08, 0.008, 0.534, -0.052, 0.5] : [-0.534, -0.08, 0.008, -0.501, -0.052, 0.5], material: 'plating', from: `the barrel piece under the ${side} wingtip` })),
    { id: 'body', kind: 'body', box: [-0.191, -0.125, -0.5, 0.191, 0.125, 0.05], material: 'plating', from: 'material hull within |x| 0.2' },
  ],
  mounts: SIDES.map(([s, side]) => mouth(side, [r3(s * 0.518), -0.066, 0.5], 'pair', `gun-${side}`, 'the barrel piece\'s front')),
  turrets: [],
};

// ── bombers ──

// the TIE/sa bomber (tie-bomber.glb, 5.160 long, one mesh): two pods on a neck between two bent wings, the
// cockpit in the starboard pod with twin cannons under its viewport, the ordnance bay the port pod
const SA_LEN = 5.16;
const tiebomber = {
  file: 'models/imperial/tie-bomber.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.289, -0.086, 0.434, -0.117, 0.086, 0.467], material: 'glass', from: 'material viewport (the starboard pod\'s front)' },
    { id: 'ordnance', kind: 'ordnance', box: [0.08, -0.197, -0.299, 0.33, 0.173, 0.404], material: 'plating', from: 'the port pod: the mesh between x 0.08 and 0.33' },
    ...SIDES.map(([s, side]) => nozzle(`engine-${side}`, port([s * 1, 0, -1.544, 0.16], SA_LEN), 0.04, `${IMPERIAL_PORT} of its pod`)),
    ...SIDES.map(([s, side]) => ({ id: `wing-${side}`, kind: 'wing', box: s > 0 ? [0.38, -0.342, -0.5, 0.614, 0.342, 0.5] : [-0.614, -0.342, -0.5, -0.38, 0.342, 0.5], root: [r3(s * 0.38), 0, 0], material: 'panel', from: `the ${side} wing, the mesh beyond |x| 0.38` })),
    { id: 'gun-chin', kind: 'gun', box: [-0.267, -0.1, 0.38, -0.139, -0.069, 0.439], material: 'plating', from: 'the barrel pieces under the viewport' },
    { id: 'body', kind: 'body', box: [-0.33, -0.183, -0.299, 0.08, 0.183, 0.471], material: 'plating', from: 'the starboard pod and the neck, the mesh between x −0.33 and 0.08' },
  ],
  mounts: [
    ...[-0.168, -0.238].map((x, i) => mouth(`chin-${i + 1}`, [x, -0.083, 0.439], 'pair', 'gun-chin', 'the barrel piece\'s front')),
    // the bay's mouth: no tube drawn, a hardpoint at the port pod's front
    { ...mouth('bay', [0.205, -0.03, 0.404], 'ordnance', 'ordnance', BY_HAND), hardpoint: true },
  ],
  turrets: [],
};

// the BTL Y-wing (galaxy/ywing.glb, 23.727 long): the cockpit fuselage with twin cannons in its nose, the
// ion turret on top of it, the droid behind, the cross spar and the two nacelles
const ywing = {
  file: 'models/galaxy/ywing.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.032, 0.022, 0.203, 0.032, 0.045, 0.368], material: 'glass', from: 'material Mat_Ywing_01_Glass' },
    { id: 'droid', kind: 'droid', box: [-0.015, -0.016, -0.009, 0.015, 0.033, 0.012], material: 'plating', from: 'materials R2D2_1001_MAT and R2D2_1002_MAT' },
    { id: 'ordnance', kind: 'ordnance', box: box([0, -0.03, 0.36], [0.08, 0.035, 0.1]), material: 'plating', from: `the torpedo launcher in the nose under the cockpit, ${BY_HAND}` },
    ...SIDES.map(([s, side]) => ({ id: `engine-${side}`, kind: 'engine', box: s > 0 ? [0.165, -0.047, -0.5, 0.26, 0.05, 0.059] : [-0.26, -0.047, -0.5, -0.165, 0.051, 0.059], at: [r3(s * 0.212), 0.002, -0.5], axis: AFT, material: 'engine', from: `the ${side} nacelle, material Mat_Ywing_01_Wings_LOD beyond |x| 0.165` })),
    ...SIDES.map(([s, side]) => ({ id: `spar-${side}`, kind: 'wing', box: s > 0 ? [0.09, -0.04, -0.192, 0.17, 0.036, 0.098] : [-0.17, -0.04, -0.192, -0.09, 0.036, 0.098], root: [r3(s * 0.09), 0, -0.047], material: 'plating', from: `the ${side} half of the cross spar, material Mat_Ywing_01_Wings_LOD` })),
    { id: 'gun-nose', kind: 'gun', box: [-0.026, -0.02, 0.413, 0.026, -0.003, 0.5], material: 'plating', from: 'the two barrel pieces at the nose' },
    { id: 'turret-ion', kind: 'turret', box: [-0.05, 0.006, 0.071, 0.05, 0.031, 0.188], material: 'plating', from: 'the turret pieces of material Mat_Ywing_01_Wings_LOD on the fuselage' },
    { id: 'body', kind: 'body', box: [-0.09, -0.051, -0.229, 0.09, 0.051, 0.5], material: 'plating', from: 'material Mat_Ywing_01_Body_LOD' },
  ],
  mounts: [
    ...SIDES.map(([s, side]) => mouth(side, [r3(s * 0.02), -0.009, 0.5], 'pair', 'gun-nose', 'the barrel piece\'s front')),
    { ...mouth('torpedo', [0, -0.03, 0.41], 'ordnance', 'ordnance', BY_HAND), hardpoint: true },
  ],
  // the ion cannon: a gunner swings it round (or the pilot locks it ahead), over the top only
  turrets: [{ id: 'ion', pivot: [0, 0.018, 0.129], axis: [0, 1, 0], yawArc: [-PI, PI], pitchArc: [0, PI / 3], slew: 2, barrels: [-1, 1].map((s) => ({ at: [r3(s * 0.02), 0.022, 0.188], dir: FWD })), blockedBy: ['cockpit'], from: 'the turret pieces; its barrels the two pieces 0.067 long at x ±0.02' }],
};

export const FIGHTERS = { tie, interceptor, tieadvanced, tiedefender, tiestriker, tiebomber, awing, ywing };

export const FIGHTER_FIT = {
  tie: { tris: 4000, fit: 0.973 },
  interceptor: { tris: 12000, fit: 0.976 },
  tieadvanced: { tris: 6000, fit: 0.979 },
  tiedefender: { tris: 16000, fit: 0.975 },
  tiestriker: { tris: 4000, fit: 0.9705 },
  tiebomber: { tris: 12000, fit: 0.986 },
  awing: { tris: 9000, fit: 0.975 },
  ywing: { tris: 9000, fit: 1 },
};
