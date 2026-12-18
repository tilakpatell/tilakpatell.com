// Where things are on every ship, read off the models the site already
// draws: its parts (each a named region that a hit falls in), its barrels'
// mouths, its turrets and, for a capital ship, the mount and hit region of
// each of lib/capital/systems.js's systems. Pure data and lookups: no three,
// no React. The space-combat design, §4.5 (hulls and parts), §4.6 (shots and
// mounts) and §6 (capital ships), reads it; nothing here changes how a ship
// looks.
//
// One frame for all of it: the hull's own unit frame (lib/combat/hulls.js),
// nose +z, up +y, port +x (starboard −x), the ship 1 long and its box's
// middle at the origin, so every number scales with the kind's metres in
// data/hulls.js. Each row says which file it was read from, and each part
// whether it is a node or piece of that file or placed by hand on it.
//
//   SHIP_PARTS[kind] → { file, nose, hull, parts, mounts, turrets, systems? }, or { file: null, done: false, why }
//     file: the model measured (under public/); nose: the turn about y that brings its nose to +z
//     hull: { tris, fit } the hit hull's budget, the least that fits the drawn model to 97%, and the
//       agreement it measured (scripts/hull-fit.mjs --find, 2,000 rays)
//     parts: [{ id, kind, box: [x0, y0, z0, x1, y1, z1], material, from, root?, at?, axis? }]
//       kind: PART_KINDS; material: MATERIALS; root: where a wing, panel or foil comes off;
//       an engine's at and axis: its nozzle's middle and the way its exhaust leaves
//     mounts: [{ id, at, dir, group, part, from }] a barrel's mouth, its bore and which barrels fire together;
//       hardpoint: true where the model draws no gun there yet (a place and facing to mount one)
//     turrets: [{ id, pivot, axis, yawArc, pitchArc, slew, barrels: [{ at, dir }], blockedBy, kind?, from }]
//       yawArc, pitchArc: [least, most] radians from the rest (yaw 0 the bow, + to port; pitch + up from
//       the turret's base); slew: radians a second; blockedBy: the part ids its fire may not cross;
//       kind: lib/capital/batteries.js's KINDS, on a capital ship's batteries
//     systems: a capital ship's { [systems.js id]: { at, box, from, axis?, width?, height? } }
//     a breakable part (BREAKS: a wing, panel, foil, engine, turret, the dish, a shield dome) also has
//       break: { root, seam, mass, collider }: where it comes off (root; a part's own where it names one,
//       else the middle of its box's face nearest the ship's middle), the way it leaves (seam, unit, from
//       the root through the part's middle), its share of the ship's mass (lib/combat/shipPartsMass.js, from
//       the model: plating by surface, contents by room, scripts/part-mass.mjs; a row not yet measured, by
//       its box's volume, the parts together never past BODY_LEAST short of one) and a collider for
//       lib/physics (a cuboid round the part: { shape, at, size }, unit frame, times the metres)
//   EXPOSED[kind] → [{ part, shape }]: what a break shows that the model has no geometry for (a torn
//     root, a ruptured bell): the pieces to be made, none yet
//   CLASS_PARTS[class] → the part kinds every measured ship of that class has (classes.js's ids)
//   a capital ship's hull is in sections (kind 'section': fore, mid and aft, or a ring's halves and its core), each
//     breakable at its join; the seven capital kinds beside the Destroyer are lib/combat/shipPartsCapitals.js's rows, the other corvettes
//     lib/combat/shipPartsCorvettes.js's
//   the small craft that fight the player, the TIEs, the A-wing and the Y-wing, are lib/combat/shipPartsFighters.js's rows
//   TRIS: the budget a kind not yet measured is given, by size class: { fighter, corvette, capital }
//   FIT_FLOOR: the least fit a measured kind may have
//   partsOf(kind) → the row, or null for a kind not done
//   partAt(kind, local) → the part a point of the hull (unit frame) is in: the smallest box holding it,
//     the body where none does; null for a kind not done
//   materialAt(kind, local) → that part's material, or null
//   gaps(kinds) → the kinds asked for that have no measured row yet (the sphere still stands in)

import { HEAVY_BATTERIES, TURRET } from '../capital/destroyerHardpoints';
import { CAPITAL_FIT, CAPITALS, thirds } from './shipPartsCapitals';
import { CORVETTE_FIT, CORVETTES } from './shipPartsCorvettes';
import { FIGHTER_FIT, FIGHTERS } from './shipPartsFighters';
import { AFT, BY_HAND, FWD, box, r3 } from './shipPartsFrame';
import { PART_MASS } from './shipPartsMass';

export const TRIS = Object.freeze({ fighter: 600, corvette: 4000, capital: 12000 });
export const FIT_FLOOR = 0.97;
export const PART_KINDS = Object.freeze(['cockpit', 'engine', 'wing', 'panel', 'foil', 'gun', 'shield', 'turret', 'bridge', 'hangar', 'sensors', 'tractor', 'dock', 'droid', 'ordnance', 'section', 'body']);
// what every measured ship of a class has (lib/combat/flight/classes.js's ids): its job needs them. A
// bomber's ordnance is its bay or launcher; a capital's are lib/capital/systems.js's places
export const CLASS_PARTS = Object.freeze({
  interceptor: Object.freeze(['cockpit', 'engine', 'gun']),
  fighter: Object.freeze(['cockpit', 'engine']),
  bomber: Object.freeze(['cockpit', 'engine', 'gun', 'ordnance']),
  gunship: Object.freeze(['cockpit', 'engine']),
  freighter: Object.freeze(['cockpit', 'engine', 'turret']),
  support: Object.freeze(['cockpit', 'engine']),
  corvette: Object.freeze(['bridge', 'engine', 'turret']),
  capital: Object.freeze(['bridge', 'engine', 'turret', 'hangar', 'shield', 'sensors', 'tractor']),
});
export const MATERIALS = Object.freeze(['plating', 'glass', 'engine', 'panel', 'shield-emitter']);

const PI = Math.PI;

// ── the ships you fly ──

// the hero X-wing (its file faces −z). Its wings are four foils of one mesh (S_045FoilStarboardTop), each
// read as its own piece of it; each foil ends in a cannon, a barrel 0.367 long whose mouth is the wing's front
const XW_FOILS = [
  ['upper-port', 1, 1, 0.017, 0.039],
  ['lower-port', 1, -1, -0.019, -0.042],
  ['upper-starboard', -1, 1, 0.017, 0.039],
  ['lower-starboard', -1, -1, -0.019, -0.042],
];
const xwing = {
  file: 'models/galaxy/hero/xwing.glb',
  nose: PI,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: box([0, 0.039, -0.005], [0.1, 0.091, 0.139]), material: 'glass', from: 'node ForwardCanopy' },
    { id: 'droid', kind: 'droid', box: box([0, 0.058, -0.095], [0.07, 0.04, 0.06]), material: 'plating', from: 'pieces of node Fuselage behind the canopy' },
    { id: 'shield', kind: 'shield', box: box([0, 0, -0.33], [0.1, 0.08, 0.1]), material: 'shield-emitter', from: BY_HAND },
    ...XW_FOILS.map(([id, sx, sy, y]) => ({ id: `engine-${id}`, kind: 'engine', box: box([sx * 0.122, sy > 0 ? 0.061 : -0.064, -0.422], [0.045, 0.046, 0.155]), material: 'engine', at: [sx * 0.122, sy > 0 ? 0.061 : -0.064, -0.5], axis: AFT, from: `piece of node S_045FoilStarboardTop (its ${y > 0 ? 'upper' : 'lower'} can)` })),
    ...XW_FOILS.map(([id, sx, , y]) => ({ id: `foil-${id}`, kind: 'foil', box: box([sx * 0.259, y, -0.24], [0.362, 0.035, 0.35]), root: [sx * 0.078, y, -0.317], material: 'plating', from: 'piece of node S_045FoilStarboardTop' })),
    ...XW_FOILS.map(([id, sx, , , gy]) => ({ id: `gun-${id}`, kind: 'gun', box: box([sx * 0.42, gy, -0.009], [0.036, 0.036, 0.367]), material: 'plating', from: 'piece of node S_045FoilStarboardTop (the barrel)' })),
    { id: 'body', kind: 'body', box: [-0.154, -0.082, -0.5, 0.154, 0.087, 0.5], material: 'plating', from: 'node Fuselage' },
  ],
  // in turn, or linked in pairs: a diagonal pair fires together (§4.6)
  mounts: XW_FOILS.map(([id, sx, , , gy]) => ({ id, at: [sx * 0.42, gy, 0.175], dir: FWD, group: (sx > 0) === (gy > 0) ? 'a' : 'b', part: `gun-${id}`, from: 'the barrel piece\'s front' })),
  // the droid's dome turns; it carries no gun
  turrets: [{ id: 'dome', pivot: [0, 0.075, -0.095], axis: [0, 1, 0], yawArc: [-PI, PI], pitchArc: [0, 0], slew: 3, barrels: [], blockedBy: ['cockpit'], from: 'pieces of node Fuselage behind the canopy' }],
};

// the fleet's Falcon (its file faces +z). The saucer, its fork, the side cockpit and the sublight band
const FAL_R = 0.356; // the saucer's radius, half the drawn beam
const FAL_MID = -0.109; // the saucer's middle, along z
const falEngine = (a, id) => ({ id, kind: 'engine', box: box([r3(Math.sin(a) * FAL_R), -0.018, r3(FAL_MID - Math.cos(a) * FAL_R + 0.03)], [0.17, 0.035, 0.08]), material: 'engine', at: [r3(Math.sin(a) * FAL_R), -0.018, r3(FAL_MID - Math.cos(a) * FAL_R)], axis: [r3(Math.sin(a)), 0, r3(-Math.cos(a))], from: 'the third of mesh Drive at that bearing' });
const quad = (id, y, up) => ({
  id,
  pivot: [0.003, y, -0.051],
  axis: [0, up, 0],
  yawArc: [-PI, PI],
  pitchArc: [0, PI / 2],
  slew: 1.6,
  barrels: [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ({ at: [r3(0.003 + sx * 0.012), r3(y + up * (0.012 + sy * 0.004)), 0.002], dir: FWD }))),
  blockedBy: up > 0 ? ['dish'] : [],
  from: `the ring piece of mesh Main_Shader1 or Details_Shader1 at the ${up > 0 ? 'top' : 'bottom'}; barrels ${BY_HAND}`,
});
const falcon = {
  file: 'models/universe/arrivals/falcon-sm.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.345, -0.03, 0.13, -0.26, 0.035, 0.23], material: 'glass', from: 'mesh Windows_Shader1 and the tube behind it' },
    { id: 'dish', kind: 'sensors', box: box([0.132, 0.063, 0.07], [0.056, 0.067, 0.047]), root: [0.128, 0.045, 0.066], material: 'panel', from: 'the dish piece of mesh Rim' },
    { id: 'mandible-port', kind: 'panel', box: [0.054, -0.04, 0.112, 0.252, 0.005, 0.5], root: [0.153, -0.018, 0.112], material: 'plating', from: 'the fork pieces of meshes Main_Shader1, Details_Shader1 and Rim' },
    { id: 'mandible-starboard', kind: 'panel', box: [-0.246, -0.04, 0.112, -0.048, 0.005, 0.5], root: [-0.147, -0.018, 0.112], material: 'plating', from: 'the fork pieces of meshes Main_Shader1, Details_Shader1 and Rim' },
    falEngine(0.42, 'engine-port'),
    falEngine(0, 'engine-centre'),
    falEngine(-0.42, 'engine-starboard'),
    { id: 'turret-top', kind: 'turret', box: box([0.003, 0.068, -0.051], [0.1, 0.03, 0.1]), material: 'plating', from: 'the ring piece of mesh Main_Shader1' },
    { id: 'turret-bottom', kind: 'turret', box: box([0.003, -0.104, -0.051], [0.1, 0.03, 0.1]), material: 'plating', from: 'the ring piece of mesh Details_Shader1' },
    { id: 'gun-port', kind: 'gun', box: box([0.035, -0.03, 0.3], [0.02, 0.02, 0.06]), material: 'plating', from: BY_HAND },
    { id: 'gun-starboard', kind: 'gun', box: box([-0.035, -0.03, 0.3], [0.02, 0.02, 0.06]), material: 'plating', from: BY_HAND },
    { id: 'shield', kind: 'shield', box: box([0, -0.005, -0.2], [0.1, 0.06, 0.1]), material: 'shield-emitter', from: BY_HAND },
    { id: 'body', kind: 'body', box: [-0.356, -0.097, -0.5, 0.356, 0.097, 0.5], material: 'plating', from: 'meshes Main_Shader1, Details_Shader1 and Rim' },
  ],
  // the forward pair between the prongs: no gun drawn there, a hardpoint
  mounts: [
    { id: 'port', at: [0.035, -0.03, 0.33], dir: FWD, group: 'pair', part: 'gun-port', hardpoint: true, from: BY_HAND },
    { id: 'starboard', at: [-0.035, -0.03, 0.33], dir: FWD, group: 'pair', part: 'gun-starboard', hardpoint: true, from: BY_HAND },
  ],
  turrets: [quad('top', 0.06, 1), quad('bottom', -0.096, -1)],
};

// the RV with its wings (its file's cab faces −x): slugs fired out of the side windows
const rv = {
  file: 'models/universe/rv-wings.glb',
  nose: PI / 2,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: [-0.121, 0, 0.33, 0.121, 0.115, 0.474], material: 'glass', from: 'the windscreen and cab pieces of mesh RV_Glass' },
    ...[1, -1].map((sx) => ({ id: `engine-${sx > 0 ? 'port' : 'starboard'}`, kind: 'engine', box: box([sx * 0.353, -0.095, 0.111], [0.073, 0.072, 0.195]), at: [sx * 0.353, -0.095, 0.014], axis: AFT, material: 'engine', from: 'the jet piece of mesh RV_Wings' })),
    ...[1, -1].map((sx) => ({ id: `wing-${sx > 0 ? 'port' : 'starboard'}`, kind: 'wing', box: box([sx * 0.388, -0.045, 0.069], [0.531, 0.048, 0.185]), root: [sx * 0.123, -0.055, 0.069], material: 'plating', from: 'the wing piece of mesh RV_Wings' })),
    { id: 'body', kind: 'body', box: [-0.13, -0.125, -0.5, 0.13, 0.125, 0.5], material: 'plating', from: 'mesh RV_Body' },
  ],
  mounts: [1, -1].map((sx) => ({ id: sx > 0 ? 'port-window' : 'starboard-window', at: [sx * 0.125, 0.055, 0.222], dir: [r3(sx * 0.2), 0, r3(Math.sqrt(1 - 0.04))], group: 'window', from: 'the side window piece of mesh RV_Glass' })),
  turrets: [],
};

// the cruiser, the saucer of the C-137 page (its file faces +z): two drive pods astern of a glass bubble
const cruiser = {
  file: 'games/meshy/saucer.glb',
  nose: 0,
  parts: [
    { id: 'cockpit', kind: 'cockpit', box: box([0, 0.137, 0], [0.601, 0.3, 0.601]), material: 'glass', from: 'node Bubble' },
    ...[1, -1].map((sx) => ({ id: `engine-${sx > 0 ? 'port' : 'starboard'}`, kind: 'engine', box: box([sx * 0.517, 0.001, -0.082], [0.17, 0.17, 0.234]), at: [sx * 0.517, 0.001, -0.216], axis: AFT, material: 'engine', from: 'the pod pieces of nodes Pod_Gunmetal and Pod_Drive_coil' })),
    { id: 'body', kind: 'body', box: [-0.492, -0.27, -0.492, 0.492, 0.29, 0.492], material: 'plating', from: 'node Hull_Steel' },
  ],
  // plasma from the pods' fronts: no gun drawn, a hardpoint each
  mounts: [1, -1].map((sx) => ({ id: sx > 0 ? 'port' : 'starboard', at: [sx * 0.517, 0.001, 0.037], dir: FWD, group: 'pair', part: `engine-${sx > 0 ? 'port' : 'starboard'}`, hardpoint: true, from: 'the pod piece\'s front' })),
  turrets: [],
};

// the Imperial II, the owner's hull (its file faces −z, in metres): 1,601.9 m long as drawn, the
// middle of its box at y 103.075 and z −0.254 (the file's own, turned)
const ISD = { L: 1601.892, y: 103.075, z: 0.254 };
const isd = ([x, y, z]) => [r3(-x / ISD.L), r3((y - ISD.y) / ISD.L), r3((-z - ISD.z) / ISD.L)];
// lib/three/imperial.js's stern: the three great bells on the centreline, then the four small (file metres, rim radius)
const ISD_BELLS = [[0, 0, 800, 50], [-211, 0, 731, 50], [211, 0, 731, 50], [-106, 39, 737, 29], [106, 39, 737, 29], [-106, -39, 737, 29], [106, -39, 737, 29]];
const ISD_BELL_IDS = ['engine-centre', 'engine-starboard', 'engine-port', 'engine-upper-starboard', 'engine-upper-port', 'engine-lower-starboard', 'engine-lower-port'];
const isdEngines = ISD_BELLS.map(([x, y, z, r], i) => {
  const at = isd([x, y, z]);
  const w = r3((2 * r) / ISD.L);
  return { id: ISD_BELL_IDS[i], kind: 'engine', box: box([at[0], at[1], r3(at[2] + 0.02)], [w, w, 0.04]), at, axis: AFT, material: 'engine', from: 'lib/three/imperial.js\'s stern rims (mesh Drives)' };
});
const isdTurrets = HEAVY_BATTERIES.map((b) => {
  const pivot = isd(b.at);
  const side = pivot[0] > 0 ? 1 : -1; // port +x
  const reach = r3(TURRET.span / ISD.L / 2);
  return {
    id: b.id,
    kind: b.kind,
    pivot,
    axis: [0, 1, 0],
    // its row's arc, about its facing (yaw 0 the bow, + to port: the negative of a battery's facing)
    yawArc: [r3(-b.facing - b.arc.yaw), r3(-b.facing + b.arc.yaw)],
    pitchArc: [r3(-b.arc.down), r3(b.arc.up)],
    slew: 0.35,
    barrels: [-1, 1].map((k) => ({ at: [r3(pivot[0] + side * reach), r3(pivot[1] + 0.004), r3(pivot[2] + k * reach * 0.25)], dir: [side, 0, 0] })),
    blockedBy: ['bridge'],
    from: 'lib/capital/destroyerHardpoints.js (the stacks of the file\'s cyl instances)',
  };
});
const destroyer = {
  file: 'models/imperial/star-destroyer.glb',
  nose: PI,
  parts: [
    { id: 'bridge', kind: 'bridge', box: box([0, 0.115, -0.313], [0.06, 0.025, 0.02]), material: 'glass', from: 'node Bridge windows and the tower top of node Hull' },
    { id: 'shield-port', kind: 'shield', box: box([0.018, 0.126, -0.316], [0.013, 0.012, 0.013]), material: 'shield-emitter', from: `the tower top of node Hull; port and starboard ${BY_HAND}` },
    { id: 'shield-starboard', kind: 'shield', box: box([-0.018, 0.126, -0.316], [0.013, 0.012, 0.013]), material: 'shield-emitter', from: `the tower top of node Hull; port and starboard ${BY_HAND}` },
    ...isdEngines,
    ...isdTurrets.map((t) => ({ id: `turret-${t.id}`, kind: 'turret', box: box(t.pivot, [0.0187, 0.012, 0.0187]), material: 'plating', from: t.from })),
    { id: 'hangar', kind: 'hangar', box: box([0, -0.112, 0], [0.04, 0.01, 0.06]), material: 'panel', from: BY_HAND },
    { id: 'tractor', kind: 'tractor', box: box([0, -0.1, 0.2], [0.03, 0.01, 0.03]), material: 'panel', from: BY_HAND },
    { id: 'sensors', kind: 'sensors', box: box([0, 0.105, -0.3], [0.03, 0.012, 0.02]), material: 'panel', from: BY_HAND },
    // its three sections, as the seven capitals' (lib/combat/shipPartsCapitals.js): the model's vertices in each third
    ...thirds([-0.303, -0.152, -0.5, 0.303, 0.152, -0.167], [-0.238, -0.152, -0.167, 0.239, 0.061, 0.167], [-0.126, -0.099, 0.167, 0.127, -0.028, 0.5]),
    { id: 'body', kind: 'body', box: [-0.303, -0.14, -0.5, 0.303, 0.153, 0.5], material: 'plating', from: 'node Hull' },
  ],
  // nothing forward at all (§4.6): its guns are its batteries
  mounts: [],
  turrets: isdTurrets,
  systems: {
    shields: { at: [0, 0.126, -0.316], box: [-0.025, 0.12, -0.323, 0.025, 0.132, -0.309], from: 'the two shield parts' },
    bridge: { at: [0, 0.115, -0.313], box: box([0, 0.115, -0.313], [0.06, 0.025, 0.02]), from: 'node Bridge windows' },
    engines: { at: isdEngines[0].at, box: [-0.161, -0.1, -0.5, 0.161, -0.03, -0.43], axis: AFT, from: 'the seven engine parts' },
    // lib/capital/hangar.js's mouth: out of the bay is down
    hangar: { at: [0, -0.117, 0], box: box([0, -0.112, 0], [0.04, 0.01, 0.06]), axis: [0, -1, 0], width: 0.04, height: 0.06, from: BY_HAND },
    sensors: { at: [0, 0.105, -0.3], box: box([0, 0.105, -0.3], [0.03, 0.012, 0.02]), from: BY_HAND },
    tractor: { at: [0, -0.105, 0.2], box: box([0, -0.1, 0.2], [0.03, 0.01, 0.03]), from: BY_HAND },
    ...Object.fromEntries(isdTurrets.map((t) => [`battery:${t.id}`, { at: t.pivot, box: box(t.pivot, [0.0187, 0.012, 0.0187]), from: t.from }])),
  },
};

// the hit hulls' budgets: for each kind the least of scripts/hull-fit.mjs's LADDER that fits 97% with
// hulls.js's reducer (its --find; 2,000 rays, seed 1, 2026-12-15), and the fit it measured. Under
// 0.97 fails the test. The reducer melts a fighter's foils and barrels at the old 600 (the X-wing 77%);
// a hull is made in the worker and a bolt's cost grows with the log of its triangles (8.8 µs at 16,000)
const FIT = {
  xwing: { tris: 16000, fit: 0.98 },
  falcon: { tris: 6000, fit: 0.974 },
  rv: { tris: 4000, fit: 0.978 },
  cruiser: { tris: 6000, fit: 0.973 },
  destroyer: { tris: 9000, fit: 0.974 },
  ...FIGHTER_FIT,
  ...CAPITAL_FIT,
  ...CORVETTE_FIT,
};

const inBox = (b, [x, y, z]) => x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5];
const volume = (b) => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);

const DONE = { xwing, falcon, rv, cruiser, destroyer, ...FIGHTERS, ...CAPITALS, ...CORVETTES };

export const BREAKS = Object.freeze(['wing', 'panel', 'foil', 'engine', 'turret', 'sensors', 'shield', 'section']);
const mid = (b) => [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2);
// the middle of the box's face nearest the ship's middle
function rootOf(b) {
  const m = mid(b);
  let best = null;
  for (let k = 0; k < 3; k++) for (const side of [0, 3]) {
    const f = [...m];
    f[k] = b[k + side];
    if (!best || Math.hypot(...f) < Math.hypot(...best)) best = f;
  }
  return best.map(r3);
}
// a row the mass table has no entry for yet: its parts by their boxes' volume, the body keeping at least this
export const BODY_LEAST = 0.25;
function withBreaks(row, measured = null) {
  const body = row.parts.find((p) => p.kind === 'body');
  const whole = volume(body.box);
  const byBox = row.parts.filter((p) => BREAKS.includes(p.kind)).reduce((s, p) => s + Math.min(0.5, volume(p.box) / whole), 0);
  const fold = byBox > 1 - BODY_LEAST ? (1 - BODY_LEAST) / byBox : 1;
  const massOf = (p) => (measured && Object.hasOwn(measured, p.id) ? measured[p.id] : Math.min(0.5, volume(p.box) / whole) * fold);
  const parts = row.parts.map((p) => {
    if (!BREAKS.includes(p.kind)) return p;
    const root = p.root ?? rootOf(p.box);
    const m = mid(p.box);
    const d = m.map((v, k) => v - root[k]);
    const l = Math.hypot(...d);
    // (a part whose middle is its root, a bell seen end on: it leaves along its own axis, or outward; a
    // section round the ship's middle, which has no outward, lifts away)
    const out = Math.hypot(...m);
    const seam = l > 1e-6 ? d.map((v) => r3(v / l)) : (p.axis ?? (out > 1e-6 ? m.map((v) => v / out) : [0, 1, 0])).map(r3);
    return { ...p, break: { root, seam, mass: Math.max(1e-4, r3(massOf(p))), collider: { shape: 'cuboid', at: m.map(r3), size: [0, 1, 2].map((k) => r3(p.box[k + 3] - p.box[k])) } } };
  });
  return { ...row, parts };
}

const exposes = (row, shapeOf) => row.parts.filter((p) => BREAKS.includes(p.kind)).map((p) => ({ part: p.id, shape: shapeOf(p) }));
const SHAPE = {
  wing: 'the torn root: a ragged plate edge with spars and cable ends showing, on the wing and on the hull',
  foil: 'the torn root: a ragged plate edge with spars and cable ends showing, on the foil and on the hull',
  panel: 'the broken seam: a jagged section through the plating, its frames inside',
  engine: 'a ruptured bell: the nozzle split open, its liner and feed lines showing, a scorched socket on the hull',
  turret: 'the empty ring: a torn mount with the training gear showing, and the house\'s broken underside',
  sensors: 'the snapped mast: a broken stub on the hull and the dish\'s torn back',
  shield: 'a cracked dome: its shell split open over the emitter, the shards',
  section: 'the torn join: decks, frames, bulkheads and conduits open to space on both faces, and the debris between them',
};
export const EXPOSED = Object.freeze(Object.fromEntries(Object.entries(DONE).map(([k, row]) => [k, Object.freeze(exposes(row, (p) => SHAPE[p.kind]))])));

// every kind data/hulls.js and the hunters know; a row not yet measured keeps the sphere
const NOT_YET = { file: null, done: false, why: 'sphere only, not yet done' };

export const SHIP_PARTS = Object.freeze(Object.fromEntries(Object.entries(DONE).map(([k, v]) => [k, Object.freeze({ ...withBreaks(v, PART_MASS[k] ?? null), done: true, hull: FIT[k] })])));

export const partsOf = (kind) => (typeof kind === 'string' && Object.hasOwn(SHIP_PARTS, kind) ? SHIP_PARTS[kind] : null);
export const rowOf = (kind) => partsOf(kind) ?? NOT_YET;
export const gaps = (kinds) => [...kinds].filter((k) => !partsOf(k));


export function partAt(kind, local) {
  const row = partsOf(kind);
  if (!row) return null;
  let best = null;
  for (const p of row.parts) if (p.kind !== 'body' && inBox(p.box, local) && (!best || volume(p.box) < volume(best.box))) best = p;
  return best ?? row.parts.find((p) => p.kind === 'body') ?? null;
}

export const materialAt = (kind, local) => partAt(kind, local)?.material ?? null;

