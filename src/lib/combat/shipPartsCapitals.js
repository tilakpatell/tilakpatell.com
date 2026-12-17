// lib/combat/shipParts.js's rows for the eight capital kinds the galaxy's battles field beside the Star
// Destroyer (the hull table's lengths, #2857), each in sections so a capital ship takes damage, and breaks,
// a section at a time. Every box is read off the ship's own model (models/galaxy/<kind>.glb, as
// components/galaxy/models.js loads it) in the hull's unit frame (nose +z, port +x, 1 long, its box's middle
// at the origin): the hull's three sections are the tight boxes of the model's vertices in each third of its
// length (the Lucrehulk: its ring's two halves and its core); the bridge is the tower above the deck (the top
// fifth of the height, or the top 30% clustered from above); the bells are the clusters of vertices on the
// stern face; batteries are the model's own turret pieces where it has a mesh of them (the Venator, the
// Lucrehulk's CannonA), placed by hand on the hull's edge where it is one mesh. A hangar, the shields, the
// sensors and the tractor are placed by hand where the model draws no node for them, and say so. Pure data.
//   CAPITALS[kind] → a row as shipParts.js documents it, with `systems` by lib/capital/systems.js's ids
//   CAPITAL_FIT[kind] → { tris, fit }: scripts/hull-fit.mjs --find, 2,000 rays, seed 1, 2026-12-16

import { AFT, BY_HAND, box, r3 } from './shipPartsFrame';

const PI = Math.PI;
export const UP = [0, 1, 0];
export const DOWN = [0, -1, 0];
const THIRDS = 'the model\'s vertices in that third of its length';
const STERN = 'a cluster of the model\'s vertices on its stern face';
const mid = (b) => [0, 1, 2].map((k) => r3((b[k] + b[k + 3]) / 2));

// a section of the hull; `join` the middle of the face it breaks away at
export const section = (id, b, join, from = THIRDS) => ({ id: `section-${id}`, kind: 'section', box: b, root: join, material: 'plating', from });
export const thirds = (aft, midB, fore) => [
  section('aft', aft, [0, r3((aft[1] + aft[4]) / 2), aft[5]]),
  section('mid', midB, [0, r3((midB[1] + midB[4]) / 2), 0]),
  section('fore', fore, [0, r3((fore[1] + fore[4]) / 2), fore[2]]),
];
// a bell from its stern cluster: [x, y, width, height, the stern face's z (−0.5 unless the bells sit forward of it)]
export const bells = (list, ids, from = STERN) => list.map(([x, y, w, h, z = -0.5], i) => ({ id: `engine-${ids[i]}`, kind: 'engine', box: box([x, y, r3(z + 0.02)], [w, h, 0.04]), at: [x, y, z], axis: AFT, material: 'engine', from }));
// a battery: its turret part and its turret, facing out over its own side
export const battery = (id, at, kind, from, reach = 0.012) => {
  const side = at[0] >= 0 ? 1 : -1;
  return {
    part: { id: `turret-${id}`, kind: 'turret', box: box(at, [reach * 1.6, reach, reach * 1.6]), material: 'plating', from },
    turret: { id, kind, pivot: at, axis: UP, yawArc: [r3(side * PI / 2 - PI / 2), r3(side * PI / 2 + PI / 2)], pitchArc: [r3(-PI / 12), r3(PI / 3)], slew: kind === 'defence' ? 1.2 : 0.35, barrels: [{ at: [r3(at[0] + side * reach), at[1], at[2]], dir: [side, 0, 0] }], blockedBy: ['bridge'], from },
  };
};
// a row from its parts, batteries and systems' places; every systems.js id gets its { at, box }
// (a corvette may lack a hangar, a tractor or shields: its systems then have no such id)
export function capital({ file, nose, sections, bridge, shields = [], engines, hangars = [], sensors: sensorParts, tractor = null, batteries, body, extra = [] }) {
  // one sensors part, or several that are all the sensors system (the Interdictor's wells)
  const sensorList = [].concat(sensorParts);
  const sys = (parts, extraSys = {}) => {
    const span = (ps) => [0, 1, 2].map((k) => Math.min(...ps.map((p) => p.box[k]))).concat([0, 1, 2].map((k) => Math.max(...ps.map((p) => p.box[k + 3]))));
    return {
      bridge: { at: mid(bridge.box), box: bridge.box, from: bridge.from },
      ...(shields.length ? { shields: { at: mid(span(shields)), box: span(shields), from: `the ${shields.length > 1 ? `${shields.length} shield parts` : 'shield part'}` } } : {}),
      engines: { at: engines[0].at, box: span(engines), axis: AFT, from: `the ${engines.length} engine parts` },
      ...(hangars.length ? { hangar: { at: mid(hangars[0].box), box: span(hangars), axis: hangars[0].axis, width: r3(hangars[0].box[3] - hangars[0].box[0]), height: r3(hangars[0].box[5] - hangars[0].box[2]), from: hangars[0].from } } : {}),
      sensors: { at: mid(span(sensorList)), box: span(sensorList), from: sensorList.length > 1 ? `the ${sensorList.length} ${sensorList.map((p) => p.id).join(' and ')} parts` : sensorList[0].from },
      ...(tractor ? { tractor: { at: mid(tractor.box), box: tractor.box, from: tractor.from } } : {}),
      ...extraSys,
      ...Object.fromEntries(batteries.map((b) => [`battery:${b.turret.id}`, { at: b.turret.pivot, box: b.part.box, from: b.turret.from }])),
    };
  };
  const parts = [...sections, bridge, ...shields, ...engines, ...hangars.map((h) => { const { axis, ...rest } = h; return axis ? rest : h; }), ...sensorList, ...(tractor ? [tractor] : []), ...batteries.map((b) => b.part), ...extra, { id: 'body', kind: 'body', box: body, material: 'plating', from: 'the whole model' }];
  return { file, nose, parts, mounts: [], turrets: batteries.map((b) => b.turret), systems: sys(parts) };
}
export const part = (id, kind, b, material, from) => ({ id, kind, box: b, material, from });
export const hangar = (id, b, axis, from = BY_HAND) => ({ id, kind: 'hangar', box: b, material: 'panel', axis, from });

// ── the capital ships ──

// the Venator (1,137 m): the dagger, its twin control towers aft (mesh DetailControlTower), the dorsal flight
// deck along the bow, three bells, eight turrets down the flanks (mesh Turret_01, its pieces)
const VEN_GUNS = [[0.061, -0.027, -0.033], [0.064, -0.023, -0.1], [0.067, -0.019, -0.169], [0.07, -0.016, -0.238]];
const venator = capital({
  file: 'models/galaxy/venator.glb',
  nose: 0,
  sections: thirds([-0.24, -0.12, -0.5, 0.24, 0.12, -0.167], [-0.151, -0.108, -0.167, 0.151, 0.11, 0.167], [-0.118, -0.094, 0.167, 0.118, -0.03, 0.5]),
  bridge: part('bridge', 'bridge', box([0.001, 0.103, -0.201], [0.081, 0.034, 0.146]), 'glass', 'mesh M_VenatorStarDestroyer_DetailControlTower_01 (the tower tops)'),
  shields: [part('shield', 'shield', box([0, 0.117, -0.245], [0.03, 0.006, 0.03]), 'shield-emitter', `the tower's top, ${BY_HAND}`)],
  engines: bells([[-0.053, -0.078, 0.042, 0.04], [0.053, -0.08, 0.042, 0.036], [0, -0.04, 0.046, 0.043]], ['starboard', 'port', 'centre']),
  hangars: [hangar('hangar', box([0, -0.032, 0.32], [0.07, 0.006, 0.3]), UP, `the dorsal flight deck along the bow, ${BY_HAND}`)],
  sensors: part('sensors', 'sensors', box([0, 0.118, -0.16], [0.03, 0.004, 0.02]), 'panel', `the tower's top, ${BY_HAND}`),
  tractor: part('tractor', 'tractor', box([0, -0.092, 0.3], [0.03, 0.004, 0.03]), 'panel', `the keel under the bow, ${BY_HAND}`),
  batteries: VEN_GUNS.flatMap(([x, y, z], i) => [1, -1].map((s) => battery(`${s > 0 ? 'port' : 'starboard'}-${i + 1}`, [r3(s * x), y, z], 'heavy', 'a piece of mesh M_VenatorStarDestroyer_Turret_01'))),
  body: [-0.24, -0.12, -0.5, 0.24, 0.12, 0.5],
});

// the Lucrehulk (3,170 m across): the ring's two halves, open at the bow, round the core sphere; the
// command tower on the core aft (mesh RadarDetails), the hangars inside the arms (mesh m_DoorGlow), three
// bells, and the ring's quad batteries (mesh CannonA) by quarter
const lucrehulk = capital({
  file: 'models/galaxy/lucrehulk.glb',
  nose: 0,
  sections: [
    section('ring-port', [0.119, -0.154, -0.5, 0.444, 0.154, 0.5], [0.119, 0, -0.027], 'the model\'s vertices outside the core, to port'),
    section('core', [-0.119, -0.154, -0.198, 0.118, 0.149, 0.143], [0, 0, -0.027], 'mesh MainHull within |x| 0.12 (the core sphere)'),
    section('ring-starboard', [-0.444, -0.154, -0.5, -0.119, 0.154, 0.5], [-0.119, 0, -0.027], 'the model\'s vertices outside the core, to starboard'),
  ],
  bridge: part('bridge', 'bridge', [-0.079, 0.062, -0.35, 0.05, 0.154, -0.232], 'glass', 'the tallest cluster seen from above, the core\'s aft tower'),
  shields: [1, -1].map((s) => part(`shield-${s > 0 ? 'port' : 'starboard'}`, 'shield', box([r3(s * 0.096), 0.097, -0.348], [0.006, 0.06, 0.014]), 'shield-emitter', 'the twin masts either side of the tower')),
  engines: bells([[-0.1, -0.033, 0.052, 0.052], [0.002, -0.033, 0.052, 0.052], [0.104, -0.033, 0.052, 0.052]], ['starboard', 'centre', 'port']),
  hangars: [1, -1].map((s) => hangar(`hangar-${s > 0 ? 'port' : 'starboard'}`, s > 0 ? [0, -0.061, -0.017, 0.216, -0.027, 0.413] : [-0.229, -0.061, -0.017, 0, -0.027, 0.413], DOWN, 'mesh m_DoorGlow (the bay doors), that side')),
  sensors: part('sensors', 'sensors', box([0.002, 0.085, -0.343], [0.267, 0.139, 0.099]), 'panel', 'the aft piece of mesh RadarDetails'),
  tractor: part('tractor', 'tractor', box([0, -0.15, 0.05], [0.04, 0.008, 0.04]), 'panel', `the core's keel, ${BY_HAND}`),
  batteries: [
    battery('port-fore', [0.427, -0.048, 0.141], 'defence', 'mesh CannonA, its fore port quarter'),
    battery('port-aft', [0.366, -0.048, -0.182], 'heavy', 'mesh CannonA, its aft port quarter'),
    battery('starboard-fore', [-0.423, -0.048, 0.141], 'defence', 'mesh CannonA, its fore starboard quarter'),
    battery('starboard-aft', [-0.362, -0.048, -0.182], 'heavy', 'mesh CannonA, its aft starboard quarter'),
  ],
  body: [-0.444, -0.154, -0.5, 0.444, 0.154, 0.5],
});

// the Munificent (825 m, one mesh): the prow's comms mast (the tall cluster forward), the spine, the wide
// beam amidships with a heavy battery at each end, two bells
const munificent = capital({
  file: 'models/galaxy/munificent.glb',
  nose: 0,
  sections: thirds([-0.106, -0.123, -0.5, 0.105, 0.088, -0.167], [-0.299, -0.123, -0.167, 0.299, 0.033, 0.166], [-0.149, -0.125, 0.167, 0.149, 0.125, 0.5]),
  bridge: part('bridge', 'bridge', [-0.007, 0.052, -0.318, 0.007, 0.088, -0.249], 'glass', 'the two risers on the spine aft, clustered from above'),
  shields: [part('shield', 'shield', box([0, 0.06, -0.2], [0.02, 0.01, 0.02]), 'shield-emitter', `the spine, ${BY_HAND}`)],
  engines: bells([[-0.027, -0.037, 0.019, 0.024], [0.025, -0.039, 0.017, 0.019]], ['starboard', 'port']),
  hangars: [hangar('hangar', box([0, -0.12, 0], [0.06, 0.006, 0.2]), DOWN, `the keel amidships, ${BY_HAND}`)],
  sensors: part('sensors', 'sensors', [-0.023, 0.05, 0.291, 0.022, 0.125, 0.389], 'panel', 'the prow\'s mast, the tallest cluster seen from above'),
  tractor: part('tractor', 'tractor', box([0, -0.11, 0.3], [0.03, 0.006, 0.03]), 'panel', `the keel under the prow, ${BY_HAND}`),
  batteries: [1, -1].map((s) => battery(s > 0 ? 'port-1' : 'starboard-1', [r3(s * 0.285), -0.031, -0.11], 'heavy', 'the end of the beam amidships (the model\'s widest point)')),
  body: [-0.299, -0.125, -0.5, 0.299, 0.125, 0.5],
});

// the Providence (1,088 m, one mesh): tall and narrow, the command tower at the top of the stern, one wide
// bell, the bow's hangar under its chin, batteries down both flanks
const providence = capital({
  file: 'models/galaxy/providence.glb',
  nose: 0,
  sections: thirds([-0.09, -0.169, -0.5, 0.09, 0.169, -0.167], [-0.09, -0.119, -0.166, 0.09, 0.069, 0.167], [-0.081, -0.138, 0.167, 0.081, 0.037, 0.5]),
  bridge: part('bridge', 'bridge', [-0.016, 0.119, -0.435, 0.016, 0.169, -0.337], 'glass', 'the tower at the top of the stern, its top fifth'),
  shields: [part('shield', 'shield', box([0, 0.125, -0.3], [0.02, 0.01, 0.02]), 'shield-emitter', `before the tower, ${BY_HAND}`)],
  engines: bells([[0, -0.059, 0.1, 0.064]], ['centre']),
  hangars: [hangar('hangar', box([0, -0.13, 0.3], [0.08, 0.006, 0.18]), DOWN, `under the bow, ${BY_HAND}`)],
  sensors: part('sensors', 'sensors', box([0, 0.165, -0.39], [0.02, 0.008, 0.03]), 'panel', `the tower's top, ${BY_HAND}`),
  tractor: part('tractor', 'tractor', box([0, -0.138, 0.42], [0.02, 0.006, 0.02]), 'panel', `the keel at the bow, ${BY_HAND}`),
  batteries: [0.1, -0.2].flatMap((z, i) => [1, -1].map((s) => battery(`${s > 0 ? 'port' : 'starboard'}-${i + 1}`, [r3(s * 0.088), 0, z], 'heavy', `the flank, ${BY_HAND}`))),
  body: [-0.09, -0.169, -0.5, 0.09, 0.169, 0.5],
});

// the Interdictor (600 m, one mesh): an Imperial dagger, its wide command block aft and two risers astern of
// it (the gravity-well projectors, well-1 and well-2, parts of the sensors system: the mesh draws two, not four), three bells
const interdictor = capital({
  file: 'models/galaxy/interdictor.glb',
  nose: 0,
  sections: thirds([-0.261, -0.113, -0.5, 0.261, 0.113, -0.167], [-0.187, -0.109, -0.167, 0.187, 0.035, 0.166], [-0.098, -0.079, 0.167, 0.097, -0.003, 0.5]),
  bridge: part('bridge', 'bridge', [-0.099, 0.046, -0.39, 0.099, 0.113, -0.341], 'glass', 'the tallest cluster seen from above, the command block aft'),
  shields: [part('shield', 'shield', box([0, 0.11, -0.365], [0.03, 0.006, 0.02]), 'shield-emitter', `the command block's top, ${BY_HAND}`)],
  engines: bells([[0.061, -0.092, 0.078, 0.03], [-0.045, -0.094, 0.11, 0.037], [-0.005, 0.046, 0.082, 0.077]], ['port', 'starboard', 'upper']),
  hangars: [hangar('hangar', box([0, -0.07, -0.05], [0.06, 0.006, 0.12]), DOWN, `the keel amidships, ${BY_HAND}`)],
  sensors: [
    part('well-1', 'sensors', [0.011, 0.054, -0.449, 0.02, 0.091, -0.392], 'panel', 'the port riser astern of the command block, clustered from above'),
    part('well-2', 'sensors', [-0.026, 0.053, -0.457, -0.012, 0.091, -0.392], 'panel', 'the starboard riser astern of the command block, clustered from above'),
  ],
  tractor: part('tractor', 'tractor', box([0, -0.075, 0.25], [0.02, 0.006, 0.02]), 'panel', `the keel at the bow, ${BY_HAND}`),
  batteries: [0, -0.15].flatMap((z, i) => [1, -1].map((s) => battery(`${s > 0 ? 'port' : 'starboard'}-${i + 1}`, [r3(s * 0.17), 0.03, z], 'heavy', `the edge of the deck, ${BY_HAND}`))),
  body: [-0.261, -0.113, -0.5, 0.261, 0.113, 0.5],
});

// ── corvettes (lib/combat/flight/classes.js puts these two there) ──

// the Acclamator (752 m): the wedge, the tower on its spine aft, four bells, the ventral bays; turrets
// placed on the deck's edge
const acclamator = capital({
  file: 'models/galaxy/acclamator.glb',
  nose: 0,
  sections: thirds([-0.281, -0.089, -0.5, 0.281, 0.089, -0.169], [-0.281, -0.089, -0.166, 0.281, 0.084, 0.164], [-0.146, -0.048, 0.173, 0.143, 0, 0.5]),
  bridge: part('bridge', 'bridge', [-0.018, 0.037, -0.228, 0.017, 0.089, -0.141], 'glass', 'the tower on the spine, the tallest cluster seen from above'),
  shields: [part('shield', 'shield', box([0, 0.087, -0.3], [0.02, 0.004, 0.012]), 'shield-emitter', 'the aftmost riser on the spine')],
  engines: bells([[-0.009, -0.025, 0.018, 0.034], [0.014, -0.025, 0.01, 0.034], [0.014, 0.008, 0.01, 0.011], [-0.009, 0.008, 0.018, 0.011]], ['lower-starboard', 'lower-port', 'upper-port', 'upper-starboard']),
  hangars: [hangar('hangar', box([0, -0.087, -0.05], [0.12, 0.006, 0.3]), DOWN, `the ventral bays along the keel, ${BY_HAND}`)],
  sensors: part('sensors', 'sensors', box([0, 0.085, -0.245], [0.03, 0.006, 0.01]), 'panel', 'the riser behind the tower'),
  tractor: part('tractor', 'tractor', box([0, -0.085, 0.12], [0.02, 0.006, 0.02]), 'panel', `the keel forward, ${BY_HAND}`),
  batteries: [0.05, -0.2].flatMap((z, i) => [1, -1].map((s) => battery(`${s > 0 ? 'port' : 'starboard'}-${i + 1}`, [r3(s * 0.15), 0.04, z], 'defence', `the deck's edge, ${BY_HAND}`))),
  body: [-0.281, -0.089, -0.5, 0.281, 0.089, 0.5],
});

// the Hammerhead (315 m, its file's nose to +z by a quarter turn; one mesh): the hammer prow, the spine's
// command deck aft, four bells; turrets placed on the spine
const hammerhead = capital({
  file: 'models/galaxy/hammerhead.glb',
  nose: PI / 2,
  sections: thirds([-0.261, -0.249, -0.5, 0.261, 0.162, -0.167], [-0.119, -0.122, -0.166, 0.119, 0.144, 0.166], [-0.1, -0.221, 0.167, 0.101, 0.249, 0.5]),
  bridge: part('bridge', 'bridge', [-0.052, 0.1, -0.483, 0.053, 0.162, -0.335], 'glass', 'the spine\'s tallest cluster aft, seen from above'),
  shields: [part('shield', 'shield', box([0, 0.15, -0.25], [0.03, 0.006, 0.03]), 'shield-emitter', 'the spine\'s middle riser')],
  engines: bells([[0, 0.088, 0.091, 0.084], [0.11, 0.016, 0.063, 0.063], [-0.112, 0.015, 0.061, 0.06], [0.01, -0.183, 0.047, 0.065]], ['upper', 'port', 'starboard', 'lower']),
  hangars: [hangar('hangar', box([0, -0.12, -0.05], [0.06, 0.006, 0.12]), DOWN, `the keel amidships, ${BY_HAND}`)],
  sensors: part('sensors', 'sensors', [-0.038, 0.1, 0.353, 0.039, 0.249, 0.466], 'panel', 'the hammer prow\'s top, the tallest cluster seen from above'),
  tractor: part('tractor', 'tractor', box([0, -0.2, 0.42], [0.02, 0.006, 0.02]), 'panel', `the prow's keel, ${BY_HAND}`),
  batteries: [-0.07, -0.25].flatMap((z, i) => [1, -1].map((s) => battery(`${s > 0 ? 'port' : 'starboard'}-${i + 1}`, [r3(s * 0.06), 0.13, z], 'defence', `the spine's edge, ${BY_HAND}`))),
  body: [-0.261, -0.249, -0.5, 0.261, 0.249, 0.5],
});

// the Mon Calamari cruiser (MC80 Liberty, 1,200 m; one hull mesh and its engine modules): broadest a quarter
// aft, tapering to the bow; the bridge the spine's ridge aft, nine bells under the stern's overhang (the
// engine modules' nozzles, each seen from astern), and the guns the site's kit stands on her
// (components/galaxy/capitalKitMounts.js, held to it by its test): gun-<n> is the n-th of gunsOf('moncal'),
// turned into this frame from the fight's (x, y, z) as (−x, y, −z), its box the kit gun's own width
const MC_KIT = 'the site\'s gun kit as components/galaxy/capitalKitMounts.js stands it';
const MC_KIND = { 'heavy-twin': 'heavy', 'point-defence': 'defence', 'ion-cannon': 'ion' };
// the fight frame's mounts, in gunsOf('moncal')'s order: [x, y, z, gun, size]
export const MONCAL_GUNS = [
  [-0.0137, 0.0433, -0.1705, 'heavy-twin', 0.0167], [0.012, 0.0445, -0.2118, 'heavy-twin', 0.0167],
  [-0.092023, 0.008231, 0.017477, 'heavy-twin', 0.0167], [0.094928, 0.008327, 0.030206, 'heavy-twin', 0.0167],
  [-0.0959, 0.0064, 0.2083, 'heavy-twin', 0.0167], [0.0999, 0.0031, 0.2338, 'heavy-twin', 0.0167],
  [-0.0207, 0.0125, -0.396, 'point-defence', 0.0042], [0.0115, 0.0392, -0.2735, 'point-defence', 0.0042],
  [-0.0465, 0.0319, -0.144, 'point-defence', 0.0042], [0.1016, 0.0079, -0.0558, 'point-defence', 0.0042],
  [-0.1371, 0.0026, 0.0543, 'point-defence', 0.0042], [0.1443, 0.0029, 0.1629, 'point-defence', 0.0042],
  [-0.0035, 0.0599, 0.2704, 'point-defence', 0.0042], [0.0098, 0.056, 0.3677, 'point-defence', 0.0042],
  [0.007759, 0.048805, 0.141242, 'ion-cannon', 0.0117], [0, 0.0593, 0.3, 'ion-cannon', 0.0117],
];
const moncal = capital({
  file: 'models/galaxy/moncal.glb',
  nose: 0,
  sections: thirds([-0.192, -0.063, -0.5, 0.192, 0.063, -0.167], [-0.192, -0.058, -0.167, 0.192, 0.063, 0.167], [-0.088, -0.058, 0.167, 0.089, 0.047, 0.5]),
  bridge: part('bridge', 'bridge', [-0.012, 0.05, -0.361, 0.01, 0.063, -0.191], 'glass', 'the spine\'s ridge aft, the tallest cluster seen from above'),
  shields: [1, -1].map((s) => part(`shield-${s > 0 ? 'port' : 'starboard'}`, 'shield', box([r3(s * 0.03), 0.058, -0.05], [0.02, 0.008, 0.02]), 'shield-emitter', `the dorsal crown amidships, ${BY_HAND}`)),
  engines: bells([
    [0.003, -0.002, 0.026, 0.026, -0.339],
    [0.03, -0.022, 0.033, 0.033, -0.284], [-0.022, -0.022, 0.033, 0.033, -0.284],
    [0.052, -0.017, 0.021, 0.021, -0.257], [-0.052, -0.017, 0.021, 0.021, -0.257],
    [0.056, -0.038, 0.018, 0.018, -0.282], [-0.056, -0.038, 0.018, 0.018, -0.282],
    [0.073, -0.012, 0.021, 0.021, -0.246], [-0.075, -0.012, 0.021, 0.021, -0.246],
  ], ['centre', 'port-1', 'starboard-1', 'port-2', 'starboard-2', 'port-lower', 'starboard-lower', 'port-3', 'starboard-3'],
  'a nozzle of the engine modules (M_MC80_Engine_Module_01 to 04), the first face a ray from astern meets'),
  hangars: [1, -1].map((s) => hangar(`hangar-${s > 0 ? 'port' : 'starboard'}`, box([r3(s * 0.185), 0, -0.15], [0.006, 0.03, 0.1]), [s, 0, 0], `the flank at her broadest, ${BY_HAND}`)),
  sensors: part('sensors', 'sensors', box([0, 0.03, 0.36], [0.03, 0.006, 0.04]), 'panel', `the bow's crown, ${BY_HAND}`),
  tractor: part('tractor', 'tractor', box([0, -0.05, 0.1], [0.03, 0.006, 0.03]), 'panel', `the keel forward, ${BY_HAND}`),
  batteries: MONCAL_GUNS.map(([x, y, z, gun, size], n) => battery(`gun-${n}`, [r3(-x), y, r3(-z)], MC_KIND[gun], MC_KIT, r3(size / 1.6))),
  body: [-0.192, -0.063, -0.5, 0.192, 0.063, 0.5],
});

export const CAPITALS = { venator, lucrehulk, munificent, providence, interdictor, acclamator, hammerhead, moncal };

export const CAPITAL_FIT = {
  venator: { tris: 4000, fit: 0.975 },
  lucrehulk: { tris: 6000, fit: 0.979 },
  munificent: { tris: 6000, fit: 0.979 },
  providence: { tris: 2500, fit: 0.971 },
  interdictor: { tris: 2500, fit: 0.975 },
  acclamator: { tris: 1500, fit: 0.974 },
  hammerhead: { tris: 4000, fit: 0.981 },
  moncal: { tris: 1500, fit: 0.972 },
};
