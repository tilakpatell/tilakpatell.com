// The Terminal’s inside: the core, a mainframe. The server hall, 36 by 24 m,
// six rows of racks in cold and hot aisles (the middle aisle cold and clear,
// the way to the screen straight down it; a hot aisle shut in between each
// pair of rows that stand back to back), cross aisles to its wings: west,
// the round core chamber, the data core a lit column over a well and a
// bridge out to it; east, the operator’s den with its CRTs, and the cooling
// plant. Its words are homeWords.js’s, by slot; what moves (the core, the
// fans, the aisles’ lights) is terminalScene.js’s. Pure: the contract is
// contract.js’s, the tools are homePlan.js’s.
//
//   AISLES: the hall’s rows, for the scene to roof and light:
//     rows: [x] each row’s middle (its racks face `face`: 1 toward +x, −1 toward −x)
//     hot:  [[x0, x1]] the hot aisles, between two rows’ backs; cold: [[x0, x1]] between their faces
//     blocks: [[z0, z1]] a row’s runs of racks, as metres north of the hall’s south wall; cross: [z] the
//       cross aisles’ middles, the same
//   CORE: the core chamber’s own, metres from its middle: its well’s half-side, the platform’s, the
//     bridge’s half-width, the column’s radius
//   coreRing(cx, cz) → { desks: [{ i, a, x, z }], pipes: [{ a, x, z }] }   what stands round the chamber’s wall
//   DEN, PLANT: the den’s and the cooling plant’s own things, where each stands

import { roles } from '../../../../data/roles';

const RACK = Object.freeze({ w: 1.25, d: 1.7, h: 2.2 }); // a rack’s pitch along its row, its depth, its height
const ROWS = Object.freeze([
  { x: -14.2, face: 1 },
  { x: -8.2, face: -1 },
  { x: -3.6, face: 1 },
  { x: 3.6, face: -1 },
  { x: 8.2, face: 1 },
  { x: 14.2, face: -1 },
]);
// (a row’s runs of racks, metres north of the hall’s south wall, the cross aisles between them, to the wings’ doors at 6, 12 and 18)
const BLOCKS = Object.freeze([
  [1, 3],
  [7.5, 2],
  [14, 2],
  [19.15, 3],
]);
export const AISLES = Object.freeze({
  rack: RACK,
  rows: ROWS,
  hot: Object.freeze([
    [-7.35, -4.45],
    [4.45, 7.35],
  ]),
  cold: Object.freeze([
    [-13.35, -9.05],
    [-2.75, 2.75],
    [9.05, 13.35],
  ]),
  blocks: Object.freeze(BLOCKS.map(([s, n]) => Object.freeze([s, s + n * RACK.w]))),
  cross: Object.freeze([6, 12, 18]),
});
export const CORE = Object.freeze({ w: 28, h: 14, well: 8, platform: 3, bridge: 1.5, column: 1.2, depth: 26 });
// (the consoles and the pipes round the core chamber’s wall, about its middle: `a` the way out to each from
// the middle, 0 south and a quarter turn east, where the hall’s door is)
export function coreRing(cx, cz, r = CORE.w / 2) {
  const at = (a, out) => ({ a, x: cx + Math.sin(a) * (r - out), z: cz + Math.cos(a) * (r - out) });
  const desks = Array.from({ length: 8 }, (_, i) => ({ i, ...at(((i + 0.5) * Math.PI) / 4, 1.7) }));
  // (a pipe either side of each console, but for the four by the door and the panel; none on a diagonal, where
  // the ring is narrowest past the well’s corner)
  const pipes = desks.flatMap((d) => [-1, 1].map((s) => ({ s, i: d.i, a: d.a + s * 0.192 }))).filter((p) => !((p.i === 1 || p.i === 3) && p.s === 1) && !((p.i === 2 || p.i === 4) && p.s === -1)).map((p) => at(p.a, 1.15));
  return { desks, pipes };
}
// the den’s own, metres from its middle: the scopes on its north wall ([x, height], a row at a time), the
// operators’ consoles ([x, z, yaw]) and the lamps
export const DEN = Object.freeze({
  scopes: Object.freeze([3.1, 2.35, 1.6].flatMap((y) => [-4.4, -3.25, 3.25, 4.4].map((x) => Object.freeze([x, y])))),
  desks: Object.freeze([
    [-4.85, -3.7, Math.PI / 2],
    [-4.85, 3.7, Math.PI / 2],
  ]),
  lamps: Object.freeze([
    [-4.7, -4.9],
    [4.7, -4.9],
    [-4.7, 4.9],
  ]),
});
// the Meshy pieces a visitor stops at (scripts/meshy-home-terminal.mjs), each the footprint it is fitted to
// (metres: w across its front, d front to back), so what the walker meets is what is drawn: the core’s
// housing round the column’s foot, an operator’s desk at each of the den’s consoles, a chiller each in the plant
export const MADE = Object.freeze({
  housing: Object.freeze({ w: 3 }),
  desk: Object.freeze({ w: 2.4, d: 1.6 }),
  chiller: Object.freeze({ w: 2.3, d: 3 }),
});
export const PLANT = Object.freeze({
  // the chillers, a tank each with its fan on top, metres from the plant’s north-west corner
  chillers: Object.freeze([
    [3.2, 3.2],
    [7, 3.2],
    [10.8, 3.2],
    [3.2, 8.8],
    [7, 8.8],
    [10.8, 8.8],
  ]),
  tank: 2.6, // a tank’s height
  pipeY: 4.7, // the pipe runs’ height over each row of tanks
  // the fans in its north (−1) and south (1) walls: [x, height, wall]
  wallFans: Object.freeze([
    [5.1, 4.5, -1],
    [8.9, 4.5, -1],
    [5.1, 4.5, 1],
    [8.9, 4.5, 1],
  ]),
  drums: Object.freeze([
    [1.5, 2.2],
    [1.45, 3.2],
    [12.6, 9.6],
    [12.5, 10.6],
    [12.55, 1.6],
  ]),
});

export default Object.freeze({
  id: 'terminal',
  hall: Object.freeze({ kind: 'servers', w: 36, d: 24, h: 8 }),
  kinds: Object.freeze(['core', 'den', 'plant']),
  wings({ room, door, at }) {
    const H = at.hall;
    const mid = (H.z0 + H.z1) / 2;
    // the core chamber, round, west of the hall: a ring of deck round a square well, a bridge from the
    // door’s side out to the platform round the core
    const { w, h, well, platform, bridge } = CORE;
    const ring = (w / 2 - well) / 2 + well; // a strip’s middle, out from the room’s
    const strip = w / 2 - well;
    room('core', 'core', 'The core chamber', H.x0 - w, mid - w / 2, w, w, h, {
      round: true,
      floors: [
        { x: 0, z: -ring, w, d: strip, y: 0 },
        { x: 0, z: ring, w, d: strip, y: 0 },
        { x: -ring, z: 0, w: strip, d: well * 2, y: 0 },
        { x: ring, z: 0, w: strip, d: well * 2, y: 0 },
        { x: (well + platform) / 2, z: 0, w: well - platform, d: bridge * 2, y: 0 },
        { x: 0, z: 0, w: platform * 2, d: platform * 2, y: 0 },
      ],
    });
    door('hall-core', 'hall', 'core', H.x0, mid, { axis: 'z', w: 3 });
    // the operator’s den and the cooling plant, east
    room('den', 'den', 'The operator’s den', H.x1, H.z0, 12, 12, 5);
    door('hall-den', 'hall', 'den', H.x1, H.z0 + 6, { axis: 'z' });
    room('plant', 'plant', 'The cooling plant', H.x1, H.z0 + 12, 14, 12, 7);
    door('hall-plant', 'hall', 'plant', H.x1, H.z0 + 18, { axis: 'z', w: 3 });
  },
  things({ H, B, panel, prop, panels, spots, solids }) {
    // ── the hall: six rows of racks, the middle aisle clear ──
    for (const { x, face } of ROWS)
      for (const [s, n] of BLOCKS)
        for (let i = 0; i < n; i++) {
          // (the rack by the lobby’s door, on your left as you come in, is the one that answers)
          const slot = x === -3.6 && s === BLOCKS[0][0] && i === 0 ? 'rack' : null;
          prop('rack', 'hall', [x, H.z1 - s - RACK.w * (i + 0.5)], (face * Math.PI) / 2, RACK.h, [1.2, RACK.d], { free: true, h: RACK.h, slot });
        }
    // (a hot aisle is shut in, a door of glass at each end of each run: nobody walks into one)
    for (const [x0, x1] of AISLES.hot) for (const [b0, b1] of AISLES.blocks) solids.push({ room: 'hall', box: { x0, x1, z0: H.z1 - b1, z1: H.z1 - b0, y0: 0, y1: RACK.h } });
    // the aisles’ signs, high on the north wall either side of the screen’s door
    panel('cold', 'hall', 'n', -11.2, { y: 4.6, w: 4, h: 2.4, style: 'crt' });
    panel('hot', 'hall', 'n', 11.2, { y: 4.6, w: 4, h: 2.4, style: 'crt' });

    // ── the core chamber: the core’s plaque at the bridge’s end, and the column itself to the walker ──
    const C = B.core;
    const [cx, cz] = [(C.x0 + C.x1) / 2, (C.z0 + C.z1) / 2];
    solids.push({ room: 'core', box: { x0: cx - CORE.column, x1: cx + CORE.column, z0: cz - CORE.column, z1: cz + CORE.column, y0: 0, y1: CORE.h } });
    // (and the housing round its foot)
    const hw = MADE.housing.w / 2;
    solids.push({ room: 'core', box: { x0: cx - hw, x1: cx + hw, z0: cz - hw, z1: cz + hw, y0: 0, y1: 1.6 } });
    const ring = coreRing(cx, cz);
    for (const c of ring.desks) solids.push({ room: 'core', box: { x0: c.x - 0.55, x1: c.x + 0.55, z0: c.z - 0.55, z1: c.z + 0.55, y0: 0, y1: 2 } });
    for (const c of ring.pipes) solids.push({ room: 'core', box: { x0: c.x - 0.6, x1: c.x + 0.6, z0: c.z - 0.6, z1: c.z + 0.6, y0: 0, y1: CORE.h } });
    panels.push({ id: 'core-core', style: 'plaque', room: 'core', x: cx + CORE.column + 0.42, y: 1.25, z: cz, yaw: Math.PI / 2, w: 1.7, h: 0.95, slot: 'core' });
    spots.push({ id: 'core-core', kind: 'read', room: 'core', x: cx + CORE.platform - 0.5, z: cz, px: cx, pz: cz, reach: 1.9, slot: 'core' });
    // (and what the ring says, north and south: the well, and the uplink)
    panels.push({ id: 'core-well', style: 'crt', room: 'core', x: cx, y: 3.2, z: C.z0 + 1.35, yaw: 0, w: 4.4, h: 2.6, slot: 'well' });
    spots.push({ id: 'core-well', kind: 'read', room: 'core', x: cx, z: C.z0 + 3.6, px: cx, pz: C.z0 + 1.35, reach: 1.9, slot: 'well' });

    // ── the operator’s den: the old terminal on its desk, its screens round the walls ──
    const D = B.den;
    const dz = (D.z0 + D.z1) / 2;
    prop('crt', 'den', ['e', dz], 0, 1.8, [1.8, 1.4], { slot: 'crt', h: 1.4 });
    prop('crt', 'den', ['e', dz - 3.4], 0, 1.8, [1.8, 1.4], { h: 1.4 });
    prop('crt', 'den', ['e', dz + 3.4], 0, 1.8, [1.8, 1.4], { h: 1.4 });
    panel('crt', 'den', 'n', (D.x0 + D.x1) / 2, { y: 2.7, w: 5, h: 3.1, style: 'crt', read: false });
    // (the operators’ desks, turned to face into the room: their depth across x, their width along z)
    for (const [dx, ddz] of DEN.desks) solids.push({ room: 'den', box: { x0: (D.x0 + D.x1) / 2 + dx - MADE.desk.d / 2, x1: (D.x0 + D.x1) / 2 + dx + MADE.desk.d / 2, z0: dz + ddz - MADE.desk.w / 2, z1: dz + ddz + MADE.desk.w / 2, y0: 0, y1: 2 } });
    panel('help', 'den', 's', D.x0 + 3.3, { y: 2.7, w: 3.6, h: 2.4, style: 'crt' });
    panel('fetch', 'den', 's', D.x1 - 3.3, { y: 2.7, w: 3.6, h: 2.4, style: 'crt' });

    // ── the cooling plant: its gauge on the east wall ──
    const P = B.plant;
    panel('cooling', 'plant', 'e', (P.z0 + P.z1) / 2, { y: 3, w: 4, h: 2.6, style: 'crt' });
    for (const [px, pz] of PLANT.drums) solids.push({ room: 'plant', box: { x0: P.x0 + px - 0.35, x1: P.x0 + px + 0.35, z0: P.z0 + pz - 0.35, z1: P.z0 + pz + 0.35, y0: 0, y1: 1.4 } });
    for (const [px, pz] of PLANT.chillers) solids.push({ room: 'plant', box: { x0: P.x0 + px - MADE.chiller.w / 2, x1: P.x0 + px + MADE.chiller.w / 2, z0: P.z0 + pz - MADE.chiller.d / 2, z1: P.z0 + pz + MADE.chiller.d / 2, y0: 0, y1: 3 } });
  },
  // its things to do (places/homeDo.js): three breakers on the walls that bring the core up, the site’s
  // shell at the old terminal, and the logs on the walls (the things-to-do lane’s showing; the core’s
  // own lane makes them its own)
  todo({ H, usable, props, onWall, wallOut }) {
    for (const [letter, side, t] of BREAKERS) {
      // (you stand a step to its side, square to the wall: straight in front, your lead’s back hides it)
      const [px, pz] = onWall(H, side, H.z0 + t + ASIDE, wallOut(H));
      const [x, z] = onWall(H, side, H.z0 + t + ASIDE, wallOut(H) + 1.3);
      usable(`breaker-${letter}`, 'hall', [x, z], [px, pz], { verb: 'Throw', sign: `Breaker ${letter.toUpperCase()}` });
    }
    const crt = props.find((p) => p.piece === 'crt'); // (the old terminal’s first desk, in the operator’s den)
    if (crt) usable('shell', crt.room, [crt.x + Math.sin(crt.yaw) * 1.8, crt.z + Math.cos(crt.yaw) * 1.8], [crt.x, crt.z], { verb: 'Type', sign: 'The shell', sheet: 'shell' });
    return [
      { id: 'breakers', name: 'Bring the core up', where: 'The server hall', blurb: 'Throw the three breakers on its walls', by: 'use', of: BREAKERS.map(([letter]) => `breaker-${letter}`), prize: 2 },
      { id: 'shell', name: 'Ask the shell who built this', where: 'The old terminal', blurb: 'Type about, or anything it knows', by: 'use', of: 'shell-run', via: 'shell' },
      { id: 'logs', name: 'Read the logs', where: 'The hall’s and the den’s walls', blurb: 'The session, the help and the rack', by: 'read', of: ['crt', 'help', 'rack'], need: 2 },
    ];
  },
  // ── who is in it (places/homeCast.js says the shape): droids, Soundwave by the core, a hacker or two at
  // the den’s desks, an engineer on the chillers; what each says is true of the place, or of the owner’s
  // work as src/data/ has it ──
  cast({ B }) {
    const C = B.core;
    const [cx, cz] = [(C.x0 + C.x1) / 2, (C.z0 + C.z1) / 2];
    const ring = (CORE.well + CORE.w / 2) / 2; // (the middle of the deck round the well)
    const now = roles.find((r) => !r.end) ?? roles[0];
    return [
      // (the core chamber: placed by hand, on the deck, since the well is a hole the seed would not see. The low
      // tier keeps the core rows and every second of the rest, so the heavy ones stand at odd places: the plant’s
      // door looks through the hall into the chamber, and low’s row is met only without them)
      { who: 'astromech', room: 'core', at: [cx - 4, cz - ring - 0.6], yaw: 0 },
      { who: 'soundwave', room: 'core', at: [cx - ring, cz], yaw: Math.PI / 2, line: ['Soundwave: superior.', 'Three breakers on the hall’s walls. All three in, and the core comes up.'] },
      { who: 'astromech', core: true },
      { who: 'gearhead', line: ['Sixty racks in six rows, hot aisles shut in under glass.', 'The middle aisle is cold and clear: the screen is straight down it.'] },
      { who: 'lobot', room: 'den', does: 'work', core: true, line: [`He is ${now.shortTitle} at ${now.company} now.`, 'The shell on that desk reads the same data as every page. Type experience.'] },
      { who: 'quill', room: 'den', line: ['Every fact on this site lives once, as data. The pages and the stations read the same files.', 'Type logs at the shell. His roles, as a log.'] },
      { who: 'mousedroid', room: 'den' },
      { who: 'ugnaught', room: 'plant', does: 'work', line: 'Six chillers, and the site is static: built once, served as files. Nothing here runs hot.' },
      { who: 'tikk', does: 'walk', to: ['hall', 'den', 'hall', 'plant'], line: 'The core is west, the den and the plant east. I check them all, every round.' },
      { who: 'gonk', room: 'plant' },
    ];
  },
  // ── its light (places/homeLights.js says the shape): dark, green and amber from the racks, the core’s own
  // light, red while it is down and green once it is up, its pulse falling down the column as real light
  // (rows that answer what terminalScene.js’s `lit()` says), warm lamps over the operators’ desks, cold over
  // the chillers. The red strips that say the core is down are the scene’s own glow ──
  lights({ B, H }) {
    const rows = [];
    // the cold aisles: a green strip along each one’s middle; the hot aisles, amber, under their glass
    for (const [x0, x1] of AISLES.cold) if (x1 - x0 < 5) rows.push({ kind: 'strip', room: 'hall', from: [(x0 + x1) / 2, H.z0 + 1.5], to: [(x0 + x1) / 2, H.z1 - 1.5], colour: '#39ff6a', strength: 2.4, reach: 5, spill: 1.4 });
    for (const [x0, x1] of AISLES.hot) rows.push({ kind: 'strip', room: 'hall', from: [(x0 + x1) / 2, H.z0 + 1.5], to: [(x0 + x1) / 2, H.z1 - 1.5], colour: '#ffb347', strength: 2.2, reach: 4.5, spill: 1.2 });
    // (and the way to the screen, down the middle aisle: two cool spots from the roof)
    for (const f of [0.3, 0.7]) rows.push({ kind: 'spot', room: 'hall', at: [0, H.h - 0.4, H.z0 + (H.z1 - H.z0) * f], to: [0, 0, H.z0 + (H.z1 - H.z0) * f], colour: '#bfe9ff', strength: 120, reach: 12, angle: 0.5, soft: 0.8, cone: 0.6 });
    // the core: its light on the deck round the well, red and low while it is down, green once its breakers
    // are in (the scene’s `core`, its power, 0 … 1), breathing as its glow does, and going down the column
    // with each pulse that falls (the scene’s `beat` and `beatY`), so the shadows move; and a work light on
    // the bridge to the platform
    const C = B.core;
    const [cx, cz] = [(C.x0 + C.x1) / 2, (C.z0 + C.z1) / 2];
    rows.push({ kind: 'point', room: 'core', at: [cx, 4.5, cz], colour: '#4dff86', strength: 60, reach: 14, glow: 0, pool: 0.35, flag: 'core', off: { colour: '#ff2b2b', strength: 20 }, pulse: { period: 3.7, depth: 0.12 }, path: (_t, said) => pulseLamp(said, cx, cz, C.h) });
    rows.push({ kind: 'spot', room: 'core', at: [cx + CORE.well + 2, C.h - 0.6, cz], to: [cx + CORE.platform, 0, cz], colour: '#e8f4ff', strength: 90, reach: 16, angle: 0.36, soft: 0.7, cone: 0.6 });
    // the den: a warm lamp over each operator’s desk and one over the old terminal
    const D = B.den;
    const [dx, dz] = [(D.x0 + D.x1) / 2, (D.z0 + D.z1) / 2];
    for (const [x, z] of DEN.lamps) rows.push({ kind: 'spot', room: 'den', at: [dx + x * 0.8, 4.6, dz + z * 0.8], to: [dx + x, 0.9, dz + z], colour: '#ffcf8a', strength: 45, reach: 7, angle: 0.55, soft: 0.8, cone: 0.5 });
    // the plant: cold from over the chillers
    const P = B.plant;
    for (const pz of [3.2, 8.8]) rows.push({ kind: 'spot', room: 'plant', at: [P.x0 + 7, 6.5, P.z0 + pz], to: [P.x0 + 7, 0, P.z0 + pz], colour: '#9fd4ff', strength: 110, reach: 10, angle: 0.62, soft: 0.8, cone: 0.7 });
    return rows;
  },
  grade: Object.freeze({
    base: Object.freeze({ key: 0.42, keyColour: '#cfe8ff', fill: 0.18, fillColour: '#3d7a52', ambient: 0.09, ambientColour: '#4d6b5a', haze: 0.55, hazeColour: '#a8ffc6', strips: 0.05, reflections: 0.22 }),
    rooms: Object.freeze({
      hall: Object.freeze({ key: 0.4, keyColour: '#cfe8ff', fill: 0.2, fillColour: '#2f6b46', ambient: 0.09, ambientColour: '#4d6b5a', haze: 0.55, hazeColour: '#a8ffc6', strips: 0.05, reflections: 0.22 }),
      core: Object.freeze({ key: 0.2, keyColour: '#b8ffd2', fill: 0.14, fillColour: '#2a6a44', ambient: 0.06, ambientColour: '#3c5a4e', haze: 0.45, hazeColour: '#cfe8dc', exposure: 1.05, strips: 0.02, reflections: 0.14 }),
      den: Object.freeze({ key: 0.3, keyColour: '#ffdcae', fill: 0.16, fillColour: '#3d7a52', ambient: 0.08, ambientColour: '#6b5a44', haze: 0.4, hazeColour: '#ffcf8a', strips: 0.04, reflections: 0.18 }),
      plant: Object.freeze({ key: 0.5, keyColour: '#cfe6ff', fill: 0.22, fillColour: '#3f6f9a', ambient: 0.1, ambientColour: '#4a6070', haze: 0.6, hazeColour: '#bfe2ff', strips: 0.05, reflections: 0.24 }),
    }),
    reflect: Object.freeze({ walls: '#070b09', deck: '#050806', strips: '#a8ffc6', band: '#39ff6a' }),
  }),
});

// the breakers: each its letter, its wall and how far along it from the hall’s north end, metres: each at
// the end of a cross aisle where no wing’s door is (the west wall’s two, the east wall’s middle one), so no
// run of racks stands between it and whoever looks over your shoulder, and it is seen down the aisle
// (and how far along the wall from it you stand: north of it)
export const ASIDE = -0.8;
export const BREAKERS = Object.freeze([
  ['a', 'w', 18],
  ['b', 'e', 12],
  ['c', 'w', 6.2],
]);

// ── the core, down and up: the three breakers in (homeDo.js’s row `breakers`) bring it up ──
//   UP_TIME: seconds the core takes to come up, or to go down again
//   coreToward(p, up, dt) → its power a frame on: p (0 down … 1 up) moved dt / UP_TIME toward up or down,
//     never past it (proofs/Proofs/HomeTerminal.lean)
//   coreLook(p) → { light, spin, beat, alarm }, each 0 … 1: how bright its inner light and its rings, how fast
//     they turn, how strong the pulse falling down it (none until it is two thirds up), how red the strips
//     round the hall and the chamber (all of it down, none up)
//   pulseLamp(said, cx, cz, h) → { at, k }: the core’s light going with its pulse, where the scene says it is
export const UP_TIME = 3.2;
// the core’s light following its pulse (its `lights` row’s path): at rest 4.5 m up the column; as a pulse
// falls (the scene’s `beat`, how strong, and `beatY`, where) it goes with it, as far as it has come in from
// the top (over 3 m) and has not yet gone into the well (over the 4.6 m to 4 m under the deck), so it
// never jumps; held to the room’s air, and brighter by a third as the pulse passes
const REST = 4.5;
export function pulseLamp(said, cx, cz, h) {
  const y = Number.isFinite(said?.beatY) ? said.beatY : h;
  const beat = Number.isFinite(said?.beat) ? Math.min(1, Math.max(0, said.beat)) : 0;
  const w = beat * Math.min(1, Math.max(0, (h - y) / 3)) * Math.min(1, Math.max(0, (y + 4) / 4.6));
  const along = Math.min(h - 0.6, Math.max(0.6, y));
  return { at: [cx, REST + (along - REST) * w, cz], k: 0.65 + 0.35 * w };
}
const DIM = 0.08; // a core that is down still glows this much: you can see there is one
const SLOW = 0.1; // and turns this fast
const BEAT_FROM = 2 / 3;
export function coreToward(p, up, dt) {
  const step = Math.max(0, dt) / UP_TIME;
  return up ? Math.min(1, p + step) : Math.max(0, p - step);
}
export function coreLook(p) {
  const k = Math.min(1, Math.max(0, p));
  return { light: DIM + (1 - DIM) * k, spin: SLOW + (1 - SLOW) * k, beat: Math.max(0, (k - BEAT_FROM) / (1 - BEAT_FROM)), alarm: 1 - k };
}

// ── the logs: the roles in src/data/roles.js, as a log ──
//   roleLog(roles) → [{ ym, what: 'start' | 'end', short, title }], newest first (on one month, a start after
//     an end, so it reads as a hand-over)
export function roleLog(list) {
  const out = [];
  for (const r of list) {
    out.push({ ym: r.start, what: 'start', short: r.short, title: r.shortTitle });
    if (r.end) out.push({ ym: r.end, what: 'end', short: r.short, title: r.shortTitle });
  }
  return out.sort((a, b) => (a.ym === b.ym ? (a.what === b.what ? 0 : a.what === 'start' ? -1 : 1) : a.ym < b.ym ? 1 : -1));
}
