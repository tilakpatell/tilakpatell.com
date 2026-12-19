// lib/combat/shipParts.js's rows for the corvettes (lib/combat/flight/classes.js's class) the galaxy flies
// beside the Acclamator and the Hammerhead: the Nebulon-B, the light cruiser, the Gozanti, the transport, the
// Gauntlet and the corvette. Read off each ship's own model (models/galaxy/<kind>.glb, as
// components/galaxy/models.js loads it, turned by its nose) the way lib/combat/shipPartsCapitals.js reads the
// capitals: three hull sections at thirds of the length, the bridge from a named mesh or the tallest cluster
// seen from above, the bells from the stern face's clusters (or a named engine mesh), batteries from the
// model's own turret clusters where it has them, else placed by hand on the hull's edge. A corvette has no
// tractor, and a hangar only where it carries craft. Pure data.
//   CORVETTES[kind] → a row as shipParts.js documents it, with `systems` for the systems it has
//   CORVETTE_FIT[kind] → { tris, fit }: scripts/hull-fit.mjs --find, 2,000 rays, seed 1, 2026-12-16

import { BY_HAND, box, r3 } from './shipPartsFrame';
import { DOWN, battery, bells, capital, hangar, part, section, thirds } from './shipPartsCapitals';

const PI = Math.PI;

// the Nebulon-B (the forward section with its hanging keel, the thin spar, the engine block astern), its file's
// bow to -z, so its nose is a half turn (models.js; till 2026-12-19 it flew engine first, and these were read off
// it that way round: each is the same place on the hull turned with it, (x, y, z) to (-x, y, -z)); the bridge
// on the forward section's top, one bank of drives on the block's stern; turbolasers on both placed by hand
const nebulon = capital({
  file: 'models/galaxy/nebulon.glb',
  nose: PI,
  sections: [
    section('aft', [-0.092, -0.084, -0.5, 0.092, 0.142, -0.182], [0, 0.03, -0.182], 'the engine block'),
    section('mid', [-0.057, -0.156, -0.137, 0.051, 0.135, 0.164], [0, 0, 0], 'the spar between the two'),
    section('fore', [-0.057, -0.198, 0.167, 0.062, 0.198, 0.5], [0, 0, 0.167], 'the forward section and its hanging keel'),
  ],
  bridge: part('bridge', 'bridge', [-0.043, 0.089, 0.285, 0.017, 0.168, 0.322], 'glass', 'the forward section\'s tallest cluster, seen from above'),
  shields: [part('shield', 'shield', box([0, 0.17, 0.31], [0.02, 0.006, 0.02]), 'shield-emitter', `the bridge's top, ${BY_HAND}`)],
  engines: bells([[0.001, 0.067, 0.064, 0.055]], ['centre']),
  sensors: part('sensors', 'sensors', [-0.063, 0.08, -0.415, -0.012, 0.142, -0.341], 'panel', 'the mast on the engine block, its tallest cluster'),
  batteries: [
    ...[1, -1].map((s) => battery(s > 0 ? 'port-1' : 'starboard-1', [r3(s * 0.09), 0.03, -0.35], 'heavy', `the engine block's flank, ${BY_HAND}`)),
    ...[1, -1].map((s) => battery(s > 0 ? 'port-2' : 'starboard-2', [r3(s * 0.06), 0.1, 0.35], 'defence', `the forward section's flank, ${BY_HAND}`)),
  ],
  body: [-0.092, -0.198, -0.5, 0.092, 0.198, 0.5],
});

// the light cruiser (its file's nose to +z by a quarter turn back; named meshes): the command bridge on its
// back (mesh CommandBridge), the drive bank astern (mesh Engine, in three), batteries placed on its flanks
const LC_BELLS = [-1, 0, 1].map((k) => [r3(k * 0.127), -0.04, 0.127, 0.095]);
const lightcruiser = capital({
  file: 'models/galaxy/lightcruiser.glb',
  nose: -PI / 2,
  sections: thirds([-0.19, -0.088, -0.5, 0.19, 0.055, -0.167], [-0.204, -0.097, -0.167, 0.204, 0.097, 0.166], [-0.135, -0.067, 0.167, 0.135, 0.013, 0.5]),
  bridge: part('bridge', 'bridge', box([0, 0.063, -0.14], [0.081, 0.068, 0.078]), 'glass', 'mesh M_ImperialCruiser_CommandBridge_01'),
  shields: [part('shield', 'shield', box([0, 0.095, -0.13], [0.02, 0.004, 0.02]), 'shield-emitter', `the bridge's top, ${BY_HAND}`)],
  engines: bells(LC_BELLS, ['starboard', 'centre', 'port'], 'a third of mesh M_ImperialCruiser_Engine_01 (its stern face)'),
  sensors: part('sensors', 'sensors', box([0, 0.068, -0.107], [0.071, 0.012, 0.01]), 'panel', 'mesh M_Windows, the bridge\'s front'),
  batteries: [0.05, -0.2].flatMap((z, i) => [1, -1].map((s) => battery(`${s > 0 ? 'port' : 'starboard'}-${i + 1}`, [r3(s * 0.19), 0.03, z], i ? 'defence' : 'heavy', `the flank, ${BY_HAND}`))),
  body: [-0.204, -0.097, -0.5, 0.204, 0.097, 0.5],
});

// the Gozanti (named meshes): the cockpit forward (mesh ReflectiveGlass), the drive glow astern (mesh
// BlueEngineGlow, its two halves), the three dorsal turrets (clusters on its back), the docking clamps under
// its keel for the craft it carries
const gozanti = capital({
  file: 'models/galaxy/gozanti.glb',
  nose: 0,
  sections: thirds([-0.231, -0.08, -0.5, 0.231, 0.096, -0.167], [-0.201, -0.12, -0.167, 0.201, 0.12, 0.167], [-0.153, -0.067, 0.167, 0.153, 0.08, 0.5]),
  bridge: part('bridge', 'bridge', box([0, 0.02, 0.403], [0.107, 0.019, 0.161]), 'glass', 'mesh MainHull_ReflectiveGlass'),
  shields: [part('shield', 'shield', box([0, 0.1, 0.1], [0.02, 0.006, 0.02]), 'shield-emitter', `the back, ${BY_HAND}`)],
  engines: bells([[0.085, -0.016, 0.17, 0.056, -0.435], [-0.085, -0.016, 0.17, 0.056, -0.435]], ['port', 'starboard'], 'a half of mesh MainHull_BlueEngineGlow (its aft face)'),
  hangars: [hangar('dock', [-0.123, -0.12, -0.29, 0.123, -0.073, 0.144], DOWN, 'the docking clamps: the model\'s keel, its bottom fifth')],
  sensors: part('sensors', 'sensors', box([0, -0.027, 0.4], [0.065, 0.006, 0.081]), 'panel', 'mesh Greebles1_WhiteLight, under the cockpit'),
  batteries: [
    battery('dorsal-1', [0, 0.065, 0.261], 'heavy', 'the forward cluster on its back'),
    battery('dorsal-2', [-0.017, 0.088, -0.074], 'heavy', 'the middle cluster on its back'),
    battery('dorsal-3', [0, 0.075, -0.254], 'defence', 'the aft cluster on its back'),
  ],
  body: [-0.231, -0.12, -0.5, 0.231, 0.12, 0.5],
});

// the transport (named meshes): the cockpit pod on its back aft (mesh CockPit_1 and the cluster round it),
// the cargo pods in its belly (meshes Cargo_1 to 3), three bells; two point-defence guns placed by hand
const transport = capital({
  file: 'models/galaxy/transport.glb',
  nose: 0,
  sections: thirds([-0.114, -0.081, -0.5, 0.114, 0.101, -0.168], [-0.154, -0.101, -0.166, 0.154, 0.063, 0.164], [-0.151, -0.097, 0.168, 0.151, 0.061, 0.5]),
  bridge: part('bridge', 'bridge', [-0.027, 0.044, -0.299, 0.027, 0.101, -0.205], 'glass', 'the cockpit pod: mesh CockPit_1 and the tallest cluster round it'),
  shields: [part('shield', 'shield', box([0, 0.06, 0], [0.02, 0.006, 0.02]), 'shield-emitter', `the spine, ${BY_HAND}`)],
  engines: bells([[0, -0.004, 0.026, 0.026], [0.033, -0.017, 0.015, 0.017], [-0.033, -0.017, 0.015, 0.017]], ['centre', 'port', 'starboard']),
  hangars: [hangar('cargo', [-0.12, -0.095, -0.017, 0.12, -0.017, 0.418], DOWN, 'meshes Cargo_1, Cargo_2 and Cargo_3, the pods in its belly')],
  sensors: part('sensors', 'sensors', box([0, 0.06, 0.151], [0.01, 0.007, 0.01]), 'panel', 'the small cluster on the spine forward'),
  batteries: [1, -1].map((s) => battery(s > 0 ? 'port-1' : 'starboard-1', [r3(s * 0.03), 0.06, -0.15], 'defence', `the spine, ${BY_HAND}`)),
  body: [-0.154, -0.101, -0.5, 0.154, 0.101, 0.5],
});

// the Gauntlet (its file's nose to +z by a quarter turn; one mesh): a broad wing astern either side of the
// hull, the cockpit block on its back aft, three bells; batteries placed on the wings
const gauntlet = capital({
  file: 'models/galaxy/gauntlet.glb',
  nose: PI / 2,
  sections: thirds([-0.24, -0.088, -0.5, 0.24, 0.088, -0.167], [-0.24, -0.057, -0.167, 0.24, 0.057, 0.166], [-0.237, -0.042, 0.167, 0.237, 0.016, 0.5]),
  bridge: part('bridge', 'bridge', [-0.117, 0.035, -0.419, 0.117, 0.088, -0.286], 'glass', 'the tallest cluster seen from above, the cockpit block'),
  shields: [part('shield', 'shield', box([0, 0.085, -0.35], [0.02, 0.004, 0.02]), 'shield-emitter', `the cockpit block's top, ${BY_HAND}`)],
  engines: bells([[0.257, -0.024, 0.205, 0.093], [-0.223, -0.023, 0.14, 0.09], [-0.328, -0.02, 0.062, 0.073]], ['port', 'starboard', 'starboard-outer']),
  sensors: part('sensors', 'sensors', [-0.032, 0.035, -0.451, 0.042, 0.071, -0.433], 'panel', 'the cluster astern of the cockpit block'),
  batteries: [1, -1].map((s) => battery(s > 0 ? 'port-1' : 'starboard-1', [r3(s * 0.36), 0.03, -0.25], 'heavy', `the wing, ${BY_HAND}`)),
  body: [-0.479, -0.088, -0.5, 0.479, 0.088, 0.5],
  extra: [1, -1].map((s) => ({ id: `wing-${s > 0 ? 'port' : 'starboard'}`, kind: 'wing', box: s > 0 ? [0.24, -0.088, -0.5, 0.479, 0.088, -0.05] : [-0.479, -0.088, -0.5, -0.24, 0.088, -0.05], root: [r3(s * 0.24), 0, -0.28], material: 'plating', from: 'the model\'s vertices beyond |x| 0.24, astern' })),
});

// the corvette (meshes NEWHULL and Extras): the hammer bow, the bridge on its back amidships, eleven bells in
// three rows on the stern block, turrets on the block's top edges
const CR_BELLS = [[-0.12, 0.047], [-0.04, 0.047], [0.041, 0.047], [0.12, 0.047], [-0.076, -0.017], [0, -0.017], [0.076, -0.017], [-0.119, -0.081], [-0.04, -0.081], [0.04, -0.081], [0.12, -0.081]];
const corvette = capital({
  file: 'models/galaxy/corvette.glb',
  nose: 0,
  sections: thirds([-0.16, -0.113, -0.5, 0.16, 0.077, -0.169], [-0.097, -0.099, -0.166, 0.097, 0.113, 0.167], [-0.086, -0.077, 0.167, 0.086, 0.047, 0.5]),
  bridge: part('bridge', 'bridge', [-0.049, 0.046, -0.169, 0.049, 0.113, -0.083], 'glass', 'the tallest cluster seen from above'),
  shields: [part('shield', 'shield', box([0, 0.075, -0.34], [0.03, 0.004, 0.03]), 'shield-emitter', `the stern block's top, ${BY_HAND}`)],
  engines: bells(CR_BELLS.map(([x, y]) => [x, y, 0.054, 0.054]), CR_BELLS.map((_, i) => String(i + 1)), 'a bell of the stern face (two merged in its cluster are split by the rows\' spacing)'),
  sensors: part('sensors', 'sensors', box([0, 0.04, 0.42], [0.04, 0.006, 0.04]), 'panel', `the bow's top, ${BY_HAND}`),
  batteries: [1, -1].map((s) => battery(s > 0 ? 'port-1' : 'starboard-1', [r3(s * 0.13), 0.077, -0.34], 'heavy', 'the stern block\'s top edge (its widest top cluster)')),
  body: [-0.16, -0.113, -0.5, 0.16, 0.113, 0.5],
});

export const CORVETTES = { nebulon, lightcruiser, gozanti, transport, gauntlet, corvette };

export const CORVETTE_FIT = {
  nebulon: { tris: 4000, fit: 1 },
  lightcruiser: { tris: 4000, fit: 0.974 },
  gozanti: { tris: 6000, fit: 0.979 },
  transport: { tris: 6000, fit: 0.973 },
  gauntlet: { tris: 4000, fit: 0.975 },
  corvette: { tris: 4000, fit: 0.977 },
};
