// Hogwarts, composed: the castle as a list of parts from the kit (parts.js),
// the site’s own reading of the films’ silhouette, not a copy of anything
// drawn for them. Seen from the lake: the Great Hall’s long steep roof along
// the cliff, the Entrance Hall’s battlements at its east end over the
// lawns, the Grand Staircase’s square tower behind, Gryffindor’s round
// tower beside it, the clock tower with its face and its pendulum on the
// courtyard’s east side, the Headmaster’s tower, the library’s range, and
// highest of everything, at the north-west corner, the Astronomy Tower.
// The viaduct runs out north-east across the ravine to the glen; the
// covered bridge runs west to the stone circle; the boathouse sits at the
// cliff’s foot with its stair up the face; the Owlery stands alone on its
// knoll; the greenhouses below the castle’s south-east corner.
//
// Its skyline in steps, so from the lake it reads at once: the Astronomy
// Tower a fifth again over anything else, off the middle at the back; the
// Grand Staircase’s broad square tower and the Headmaster’s next; then the
// rest each a few metres apart, a squat drum (Gryffindor’s) among needles;
// the Great Hall’s steep roof broken by its corner turrets and its flèche;
// and the castle stepping down its rock, a bastion and a turret rooted down
// the cliffs, a lower range along the crag’s lip, an east range over its
// south-east corner (plan.test.js holds it to all of that).
//
// Pure data and pure reads (no three), so the Map, the colliders, the
// doors and a test read the same castle the builder draws.
//
//   PLAN: [{ kind, id, …the part’s spec }] (parts.js’s kinds; `at` [x, z], heights over `base`)
//   BRIDGES: the viaduct’s and the covered bridge’s ends, [x, y, z]
//   CLOCK: the clock tower’s faces and its pendulum’s bay (for the hands and the swing)
//   DOORS: [{ id, place, at: [x, z], y, faces, w, h, leaves, room?, kind: 'room' | 'gate' }]
//   LAMPS: [{ id, door, kind: 'post' | 'bracket', at: [x, y, z] (the lantern’s middle), foot: [x, y, z] (a post’s
//     foot, or where a bracket meets the wall), turn, pool }]: the lanterns at the doors and the gates; `pool`
//     the few whose light the stone and the leaves round them take (materials.js); LAMP_CAP; LAMP_LIT (when they light)
//   footprints() → [{ id, kind: 'circle', at, r } | { id, kind: 'box', at, w, d, turn }]: what you can’t walk through
//   floors() → [{ id, line: [[x, y, z], …], width }]: what you walk on that isn’t the ground (bridges, stairs)
//   spans() → [{ id, x, z, w, d, turn, y0, y1 }]: the bridges’ solids a broom meets that the plan’s outlines
//     don’t give (rules/airspace.js’s box shape): the viaduct’s piers up to its deck, the covered bridge’s roof
//   floorAt(floors, x, z, y) → the deck or step under a point near that height, or null

import { CASTLE_FLOOR, placeById } from '../../rules/places';

const F = CASTLE_FLOOR;
const E = Math.PI / 2;
const S = 0;

// the bridges’ ends: the viaduct from its gate on the crag’s north-east
// shoulder over the ravine to the ridge the glen runs down from, the
// covered bridge from the west gate to the stone circle’s knoll
export const BRIDGES = {
  viaduct: { from: [64, F, -115], to: [214, 33.2, -232] },
  covered: { from: [-117, F, -60], to: [-204, 37.4, -80] },
};
const across = ({ from, to }) => Math.atan2(to[0] - from[0], to[2] - from[2]) - Math.PI; // (a gate across the way: its towers either side; it faces along it, away from the castle)

export const CLOCK = { at: [74, -40], w: 13, h: 54, face: { y: 43, r: 4.8, faces: ['right', 'left'] }, bay: { y: 18, w: 5.4, h: 17, faces: ['right'] } };

export const PLAN = [
  // the south range along the cliff: the Great Hall, its two towers at the west end, the Entrance Hall at the east
  { kind: 'hall', id: 'great-hall', at: [-12, 11], len: 70, w: 22, h: 26, roof: { h: 25 }, windows: { n: 7, w: 3.2, h: 15, sill: 5.5 }, ends: { window: { w: 7, h: 16, sill: 4.5 } }, dormers: 5, fleche: true, corners: { h: 17, cone: 10 } },
  { kind: 'square', id: 'entrance-hall', at: [37, 8], w: 26, d: 30, h: 30, roof: 'battlement', turrets: { r: 2.8, h: 43, cone: 12 }, windows: { rows: [13.5, 21.5], per: 3, side: 3, w: 1.6, h: 3.6 } },
  { kind: 'tower', id: 'sw-tower', at: [-55, 6], r: 8, h: 34, roof: 'both', cone: { h: 16 }, windows: { rows: [10, 18, 26], per: 6 } },
  { kind: 'tower', id: 'sw-turret', at: [-61, 26], r: 4.5, h: 38, cone: { h: 15 }, windows: { rows: [12, 22], per: 4 }, tone: 'old' },
  { kind: 'tower', id: 'se-tower', at: [58, 24], r: 6, h: 50, cone: { h: 21 }, stage: { from: 40, out: 1 }, windows: { rows: [10, 20, 30, 44], per: 5 }, tone: 'pale' },
  { kind: 'tower', id: 'stair-tower', at: [-14, 34], r: 3.6, h: 20, roof: 'both', cone: { h: 8 }, windows: { rows: [8, 14], per: 3, w: 0.8, h: 1.8 }, tone: 'old' },
  { kind: 'wall', id: 'terrace', from: [-58, 33], to: [-18, 36], h: 1.3, thick: 0.7, battlement: false },
  { kind: 'wall', id: 'terrace-east', from: [-10, 36], to: [50, 38], h: 1.3, thick: 0.7, battlement: false },
  // the middle: the Grand Staircase’s tower, Gryffindor’s, the west wing, Ravenclaw’s
  { kind: 'square', id: 'grand-staircase', at: [2, -24], w: 22, h: 80, roof: 'both', spire: 27, turrets: { r: 2.6, h: 90, cone: 13 }, windows: { rows: [10, 20, 30, 40, 50, 60, 70], per: 3, w: 1.4, h: 3.2 } },
  { kind: 'tower', id: 'gryffindor', at: [-34, -22], r: 8.5, h: 62, cone: { h: 22 }, stage: { from: 48, out: 1.6 }, windows: { rows: [12, 22, 32, 42, 52, 58], per: 6 } },
  { kind: 'square', id: 'west-wing', at: [-74, -12], w: 26, d: 20, h: 24, roof: 'gable', ridge: 9, windows: { rows: [6, 14], per: 4, side: 3, w: 1.3, h: 2.8 }, tone: 'old' },
  { kind: 'tower', id: 'ravenclaw', at: [-94, -32], r: 6, h: 72, roof: 'both', cone: { h: 26 }, windows: { rows: [14, 26, 38, 50, 62], per: 5 }, tone: 'pale' },
  // the north: the library’s range, the Astronomy Tower at the corner, the Defence tower, the north range, the Headmaster’s tower
  { kind: 'square', id: 'library', at: [-40, -60], w: 48, d: 18, h: 24, roof: 'gable', ridge: 9, windows: { rows: [7, 15], per: 6, side: 2, w: 1.5, h: 4.2 } },
  { kind: 'tower', id: 'astronomy', at: [-82, -86], r: 8.5, h: 102, gallery: { height: 8, bays: 10, doorAngle: Math.PI * 0.75 }, roof: 'both', cone: { h: 56, flare: 1.6 }, windows: { rows: [14, 28, 42, 56, 70, 84, 90], per: 4 } },
  { kind: 'square', id: 'defence', at: [-38, -96], w: 13, h: 54, roof: 'pyramid', spire: 20, windows: { rows: [10, 22, 34], per: 2 }, tone: 'old' },
  { kind: 'square', id: 'north-range', at: [-4, -100], w: 30, d: 16, h: 22, roof: 'gable', ridge: 8, windows: { rows: [6, 13], per: 5, side: 2 } },
  { kind: 'tower', id: 'headmaster', at: [26, -80], r: 6.5, h: 76, cone: { h: 26 }, stage: { from: 56, out: 1.2 }, windows: { rows: [12, 24, 36, 48, 60, 68], per: 5 }, tone: 'pale' },
  // the Entrance Hall’s porch over the great doors, on its east front
  { kind: 'porch', id: 'great-porch', at: [50.05, 8], turn: E, w: 5, h: 9 },
  // the courtyard: the clock tower on its east side, the fountain in its middle
  { kind: 'square', id: 'clock-tower', at: CLOCK.at, w: CLOCK.w, h: CLOCK.h, roof: 'pyramid', spire: 19, windows: { rows: [7, 40], per: 1 }, clock: CLOCK.face, bay: CLOCK.bay },
  { kind: 'fountain', id: 'fountain', at: [44, -52], r: 4.2 },
  // (its flagged ways, the door to the fountain, round it and on to the cloister: terrain.js’s worn ways of those names)
  { kind: 'paving', id: 'courtyard-paving', ways: ['courtyard', 'fountain', 'cloister'] },
  // (and its cloister: a walk under a lean-to along the east wall’s inner face and the north wall’s)
  { kind: 'arcade', id: 'cloister-east', from: [70.2, -104], to: [80.5, -50], side: -1 },
  { kind: 'arcade', id: 'cloister-north', from: [34.8, -85.2], to: [54.8, -105.2], side: -1 },
  // the skyline’s turrets
  { kind: 'tower', id: 'turret-a', at: [-18, -44], r: 3.2, h: 64, cone: { h: 16 }, windows: { rows: [20, 32], per: 3, w: 0.8, h: 1.8 } },
  { kind: 'tower', id: 'turret-b', at: [16, -44], r: 2.8, h: 46, cone: { h: 11 }, windows: { rows: [26], per: 3, w: 0.8, h: 1.8 } },
  { kind: 'tower', id: 'turret-c', at: [-64, -50], r: 4, h: 70, cone: { h: 19 }, stage: { from: 60, out: 0.8 }, windows: { rows: [18, 30, 42], per: 3 }, tone: 'old' },
  // (and the crag’s west shoulder, a turret stood out on the rock below the floor)
  { kind: 'tower', id: 'turret-d', at: [-103, 16], base: 30, r: 4.5, h: 34, cone: { h: 14 }, windows: { rows: [10, 18, 26], per: 3 }, stone: 'rubble', tone: 'old' },
  { kind: 'tower', id: 'turret-e', at: [46, -86], r: 3, h: 44, cone: { h: 12 }, windows: { rows: [22, 30], per: 3, w: 0.8, h: 1.8 } },
  { kind: 'tower', id: 'turret-f', at: [-20, -114], r: 3.6, h: 58, cone: { h: 16 }, windows: { rows: [18, 32], per: 3 } },
  { kind: 'tower', id: 'turret-g', at: [90, -64], r: 3, h: 30, cone: { h: 9 }, windows: { rows: [18], per: 3, w: 0.8, h: 1.8 }, tone: 'pale' },
  // (and the back’s: needles behind the north range, so the skyline has a third layer from the lake)
  { kind: 'tower', id: 'turret-h', at: [16, -110], r: 3, h: 58, cone: { h: 17 }, windows: { rows: [24, 40, 54], per: 3, w: 0.8, h: 1.8 }, tone: 'pale' },
  { kind: 'tower', id: 'turret-i', at: [-58, -106], r: 3.4, h: 52, cone: { h: 15 }, windows: { rows: [20, 36], per: 3 }, tone: 'old' },
  // the castle stepping down its rock: a bastion rooted half-way down the cliff west of the boathouse
  // stair, and east of it a lower range along the crag’s lip, its windows a second row of lights under
  // the Great Hall’s, ending in a tower over the slope
  { kind: 'tower', id: 'cliff-bastion', at: [-46, 45], base: 30, r: 6.5, h: 21, roof: 'both', cone: { h: 13 }, windows: { rows: [7, 14], per: 5 }, stone: 'rubble', tone: 'old' },
  { kind: 'wall', id: 'cliff-wall', from: [-56, 34], to: [-48, 43], base: 36, h: 11, thick: 2.4 },
  { kind: 'square', id: 'lower-range', at: [24, 47], w: 34, d: 8, base: 35, h: 10, roof: 'battlement', windows: { rows: [3.5], per: 7, w: 1.2, h: 3, faces: ['front'] }, tone: 'old' },
  { kind: 'tower', id: 'lower-tower', at: [46, 49], base: 38, r: 5.5, h: 28, cone: { h: 15 }, windows: { rows: [4, 12, 20], per: 5 } },
  // the east range over the crag’s south-east corner, the castle’s east end stepping down to the lawns
  { kind: 'square', id: 'east-range', at: [76, 30], w: 26, d: 11, h: 17, roof: 'gable', ridge: 8, windows: { rows: [5, 11], per: 6, side: 2, w: 1.3, h: 2.8 }, tone: 'old' },
  { kind: 'tower', id: 'east-tower', at: [94, 26], r: 6, h: 26, roof: 'both', cone: { h: 16 }, windows: { rows: [4, 12, 20], per: 5 } },
  // the curtain walls between them
  { kind: 'wall', id: 'wall-west', from: [-62, -2], to: [-88, -24], h: 16 },
  { kind: 'wall', id: 'wall-bridge', from: [-98, -40], to: [-110, -54], h: 14 },
  { kind: 'wall', id: 'wall-astronomy', from: [-112, -64], to: [-88, -80], h: 16 },
  { kind: 'wall', id: 'wall-north', from: [-74, -92], to: [-45, -97], h: 15 },
  { kind: 'wall', id: 'wall-north-east', from: [11, -98], to: [21, -86], h: 14 },
  { kind: 'wall', id: 'wall-to-viaduct', from: [32, -84], to: [56, -108], h: 14 },
  { kind: 'wall', id: 'wall-east', from: [70, -110], to: [82, -48], h: 14 },
  // the gates and the bridges
  { kind: 'gatehouse', id: 'viaduct-gate', at: [BRIDGES.viaduct.from[0] - 3, BRIDGES.viaduct.from[2] + 2.3], turn: across(BRIDGES.viaduct), gap: 5.4, h: 16, arch: 8 },
  { kind: 'viaduct', id: 'viaduct', from: BRIDGES.viaduct.from, to: BRIDGES.viaduct.to, width: 5.4, span: 13 },
  { kind: 'gatehouse', id: 'bridge-gate', at: [BRIDGES.covered.from[0] + 3, BRIDGES.covered.from[2] + 0.7], turn: across(BRIDGES.covered), gap: 4.2, h: 14, arch: 6 },
  { kind: 'covered', id: 'covered-bridge', from: BRIDGES.covered.from, to: BRIDGES.covered.to, width: 3.6, height: 3.2 },
  // the boathouse under the cliff and its stair up the face
  { kind: 'boathouse', id: 'boathouse', at: [-25, 55], len: 14, w: 9, h: 6, turn: -E, base: 1.2, jetty: 10 },
  // (the jetty beside the boathouse’s arch, out into the lake: the boats lie along it, world/placed.js)
  { kind: 'jetty', id: 'jetty', from: [-33.5, 62], to: [-33.5, 80], width: 2.2, y: 0.6 },
  {
    kind: 'stair',
    id: 'boathouse-stair',
    width: 2.4,
    open: 1,
    lamps: true,
    points: [
      [-22, 1.2, 48],
      [-3, 12, 47],
      [-3, 12, 45.2],
      [-22, 23, 44],
      [-22, 23, 42.2],
      [-4, 34, 41],
      [-4, 34, 39.2],
      [-14, F, 37.5],
    ],
  },
  // the Owlery on its knoll
  // (a tall thin drum, its loft jettied out and open to the wind on three rows of unglazed arches, under a steep cone)
  { kind: 'tower', id: 'owlery', at: [-30, -268], base: 50, r: 5.5, h: 27, cone: { h: 15, flare: 1.25 }, stage: { from: 14, out: 1 }, windows: { rows: [6, 15.2, 19, 22.8], per: 8, w: 1.1, h: 2.5, voids: true }, stone: 'rubble', tone: 'old' },
  // the greenhouses below the south-east corner, in a row, their doors to the castle
  { kind: 'glasshouse', id: 'greenhouse-1', at: [128, 41], len: 24, w: 10, turn: -E },
  { kind: 'glasshouse', id: 'greenhouse-3', at: [150, 41], len: 24, w: 10, turn: -E, open: true },
  { kind: 'glasshouse', id: 'greenhouse-5', at: [172, 41], len: 24, w: 10, turn: -E },
];

// the doors that open (doors.js): where each stands, which way it faces
// (yaw from +z), its size and its leaves, and what is through it
const door = (id, o) => ({ id, place: o.place ?? id, at: o.at, y: o.y === undefined ? F : o.y, faces: o.faces, w: o.w, h: o.h, leaves: o.leaves ?? 2, room: o.room ?? null, kind: o.room ? 'room' : 'gate', ...(o.shut ? { shut: o.shut } : {}), ...(o.plain ? { plain: true } : {}) });
export const DOORS = [
  door('great-doors', { at: [50.2, 8], faces: E, w: 5, h: 9, room: 'greatHall' }),
  door('courtyard-door', { at: [13.2, -24], faces: E, w: 3.2, h: 5.6, room: 'staircase' }),
  door('viaduct-gate', { at: [BRIDGES.viaduct.from[0] - 3, BRIDGES.viaduct.from[2] + 2.3], faces: across(BRIDGES.viaduct) + Math.PI, w: 5.2, h: 7.4 }),
  door('bridge-gate', { at: [BRIDGES.covered.from[0] + 3, BRIDGES.covered.from[2] + 0.7], faces: across(BRIDGES.covered) + Math.PI, w: 4, h: 5.6 }),
  // (in the arched gable at the back of the boathouse’s model, at the stair’s foot: its own stone frame round it)
  door('boathouse', { at: [-25, 47.85], y: 1.2, faces: Math.PI, w: 2, h: 3, leaves: 1, room: 'boathouse' }),
  door('owlery', { at: [-30, -262.4], y: 50, faces: S, w: 1.6, h: 3, leaves: 1, room: 'owlery' }),
  door('greenhouse-door', { at: [150, 29], y: null, faces: Math.PI, w: 1.8, h: 2.6, shut: 'Go in', plain: true }),
  // (Professor Sprout's office, through a plain door in greenhouse three's far gable, beside the Tentacula and out
  // of its reach: you face it from inside the glasshouse. The room is the rooms' to register; until it is, Locked)
  door('sprout-office', { at: [153.6, 52.85], y: null, faces: Math.PI, w: 1.2, h: 2.3, leaves: 1, room: 'sprout-office', plain: true }),
].map((d) => ({ ...d, name: placeById(d.place)?.door ?? d.id }));

// The lanterns at the doors and gates, lit first of anything on the castle at dusk. A great door has an
// iron standard either side of its steps, a gate a bracket either side of its arch on both its faces, the
// boathouse one bracket by its door. Pure, so a test can hold them clear of the ways through.
const LANTERN = 0.58; // m from a lantern’s middle to the top of its cap: a post’s foot is this and its height under it
function lampsFor(d) {
  const fx = Math.sin(d.faces);
  const fz = Math.cos(d.faces);
  // (u along the wall, to the door’s right looking at it; o out from it toward where you stand)
  const P = (u, y, o) => [d.at[0] - fz * u + fx * o, y, d.at[1] + fx * u + fz * o];
  const y = d.y ?? 0;
  const out = [];
  if (d.plain) return out;
  if (d.kind === 'room' && d.w > 3) {
    // (standards beyond the bottom step, either side of the way in: a portal’s steps run out about half its width)
    const o = d.w > 4 ? 3.6 : 3.1;
    const u = d.w / 2 + (d.w > 4 ? 0.9 : 0.7);
    for (const side of [1, -1]) out.push({ kind: 'post', foot: P(side * u, y, o), at: P(side * u, y + 3.05, o), turn: d.faces, pool: true });
  } else if (d.kind === 'gate') {
    // (either side of the arch, on its lintel block’s two faces, 1.7 m off the gate’s line)
    for (const face of [1, -1])
      for (const side of [1, -1]) {
        // (on the gatehouse towers’ drums, which stand about 2 m off the gate’s line there)
        const u = side * (d.w / 2 + 0.75);
        const h = y + Math.min(d.h * 0.62, 4.6);
        out.push({ kind: 'bracket', foot: P(u, h + 0.45, face * 2.0), at: P(u, h, face * 2.75), turn: face > 0 ? d.faces : d.faces + Math.PI, pool: false });
      }
  } else if (d.id === 'boathouse') out.push({ kind: 'bracket', foot: P(-(d.w / 2 + 0.9), y + 3.05, 0.05), at: P(-(d.w / 2 + 0.9), y + 2.6, 0.62), turn: d.faces, pool: true });
  return out.map((l, i) => ({ id: `${d.id}:${i}`, door: d.id, ...l }));
}
export const LAMPS = DOORS.flatMap(lampsFor);
export const LAMP_CAP = LANTERN;
// (the night’s share at which the lanterns are lit: the first thing on the castle at dusk, before any window)
export const LAMP_LIT = 0.04;

// What a figure walks into: each standing part’s outline on the ground
export function footprints(plan = PLAN) {
  const out = [];
  for (const p of plan) {
    if (p.kind === 'tower') out.push({ id: p.id, kind: 'circle', at: p.at, r: p.r + 0.3 });
    else if (p.kind === 'square') {
      out.push({ id: p.id, kind: 'box', at: p.at, w: p.w, d: p.d ?? p.w, turn: p.turn ?? 0 });
      if (p.turrets) {
        const c = Math.cos(p.turn ?? 0);
        const s = Math.sin(p.turn ?? 0);
        const d = p.d ?? p.w;
        for (const [u, v] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) out.push({ id: `${p.id}:turret`, kind: 'circle', at: [p.at[0] + ((u * p.w) / 2) * c + ((v * d) / 2) * s, p.at[1] - ((u * p.w) / 2) * s + ((v * d) / 2) * c], r: (p.turrets.r ?? 2.4) + 0.3 });
      }
    } else if (p.kind === 'hall') out.push({ id: p.id, kind: 'box', at: p.at, w: p.len + 3, d: p.w + 3, turn: p.turn ?? 0 });
    else if (p.kind === 'wall') {
      const L = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1]);
      out.push({ id: p.id, kind: 'box', at: [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2], w: L, d: p.thick ?? 2.2, turn: Math.atan2(p.to[0] - p.from[0], p.to[1] - p.from[1]) - Math.PI / 2 });
    } else if (p.kind === 'porch') {
      // (its two turrets, either side of the doors)
      const c = Math.cos(p.turn ?? 0);
      const s = Math.sin(p.turn ?? 0);
      for (const side of [1, -1]) {
        const u = side * ((p.w + 3.4) / 2 + 0.9);
        out.push({ id: `${p.id}:turret`, kind: 'circle', at: [p.at[0] + u * c + 0.9 * s, p.at[1] - u * s + 0.9 * c], r: 1.8 });
      }
    } else if (p.kind === 'gatehouse') {
      const c = Math.cos(p.turn ?? 0);
      const s = Math.sin(p.turn ?? 0);
      for (const side of [1, -1]) {
        const u = side * ((p.gap ?? 5) / 2 + 2.6);
        out.push({ id: `${p.id}:tower`, kind: 'circle', at: [p.at[0] + u * c, p.at[1] - u * s], r: 3.1 });
      }
    } else if (p.kind === 'glasshouse' && p.open) {
      // (the open one walked into: its two long sides, its far end, and its door’s end either side of the door)
      const c = Math.cos(p.turn ?? 0);
      const s = Math.sin(p.turn ?? 0);
      const P = (u, v) => [p.at[0] + u * c + v * s, p.at[1] - u * s + v * c];
      const wall = (u, v, w, d) => out.push({ id: p.id, kind: 'box', at: P(u, v), w, d, turn: p.turn ?? 0 });
      for (const side of [1, -1]) wall(0, (side * p.w) / 2, p.len, 0.4);
      wall(p.len / 2, 0, 0.4, p.w);
      const half = p.w / 2 - 1.1;
      for (const side of [1, -1]) wall(-p.len / 2, side * (1.1 + half / 2), 0.4, half);
    } else if (p.kind === 'glasshouse' || p.kind === 'boathouse') out.push({ id: p.id, kind: 'box', at: p.at, w: p.len, d: p.w, turn: p.turn ?? 0 });
    else if (p.kind === 'fountain') out.push({ id: p.id, kind: 'circle', at: p.at, r: (p.r ?? 4) + 0.2 });
  }
  return out;
}

// What a figure walks on that isn’t the ground: the bridges’ decks and the stair’s flights
export function floors(plan = PLAN) {
  const out = [];
  for (const p of plan) {
    if (p.kind === 'viaduct') out.push({ id: p.id, line: [p.from, p.to], width: (p.width ?? 5) - 0.8 });
    else if (p.kind === 'stair') out.push({ id: p.id, line: p.points, width: (p.width ?? 2.4) - 0.2 });
    else if (p.kind === 'jetty') out.push({ id: p.id, line: [[p.from[0], p.y ?? 0.6, p.from[1]], [p.to[0], p.y ?? 0.6, p.to[1]]], width: (p.width ?? 2.2) - 0.2 });
  }
  out.push({ id: 'covered-bridge', line: [BRIDGES.covered.from, BRIDGES.covered.to], width: 3 });
  return out;
}

// The bridges’ solids for a broom: each of the viaduct’s piers (as parts.js’s viaduct stands them: one each
// span, its width across the deck and a little more) from below the ground to the deck’s underside, the arches
// between them left open to fly through; and the covered bridge’s roof in six lengths down its slope, from
// its eaves to its ridge, the way under it open. Pure: the same numbers the builder lays them by.
export function spans(plan = PLAN) {
  const out = [];
  for (const p of plan) {
    if (p.kind === 'viaduct') {
      const [x0, y0, z0] = p.from;
      const [x1, y1, z1] = p.to;
      const L = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(L / (p.span ?? 12)));
      const w = p.width ?? 5;
      const turn = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        out.push({ id: `${p.id}:pier:${i}`, x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, w: p.pier ?? 2.4, d: w + 0.6, turn, y0: -Infinity, y1: y0 + (y1 - y0) * t - 1.3 });
      }
    } else if (p.kind === 'covered') {
      const [x0, y0, z0] = p.from;
      const [x1, y1, z1] = p.to;
      const L = Math.hypot(x1 - x0, z1 - z0);
      const turn = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
      const H = p.height ?? 3.2;
      const k = 6;
      for (let i = 0; i < k; i++) {
        const t = (i + 0.5) / k;
        // (a length’s floor at its lower end, so the roof is solid all along a slope)
        const deck = Math.min(y0 + (y1 - y0) * (i / k), y0 + (y1 - y0) * ((i + 1) / k));
        out.push({ id: `${p.id}:roof:${i}`, x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, w: L / k + 0.2, d: (p.width ?? 3.6) + 1.4, turn, y0: deck + H - 0.2, y1: deck + H + 2.2 + Math.abs(y1 - y0) / k });
      }
    }
  }
  return out;
}

export const partById = (id) => PLAN.find((p) => p.id === id) ?? null;

// The floor under a point at about height `y`: the deck or the stair whose
// line passes over it (within its width) nearest that height, or null. A
// figure on the viaduct walks its deck, one under it walks the ravine.
export function floorAt(list, x, z, y, { above = 1.2, below = 3 } = {}) {
  let best = null;
  let bestGap = Infinity;
  for (const f of list)
    for (let i = 1; i < f.line.length; i++) {
      const [ax, ay, az] = f.line[i - 1];
      const [bx, by, bz] = f.line[i];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) continue;
      const t = ((x - ax) * dx + (z - az) * dz) / l2;
      if (t < 0 || t > 1) continue;
      const off = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (off > f.width / 2) continue;
      const h = ay + (by - ay) * t;
      if (h > y + above || h < y - below) continue;
      const gap = Math.abs(h - y);
      if (gap < bestGap) {
        bestGap = gap;
        best = h;
      }
    }
  return best;
}
