// Home’s inside: the concourse, the hub every crew passes through. The
// atrium on the spine, 48 m across under a dome with the sun in it, the
// orrery of the home system hung in its middle over the way to the screen
// (so the way stays straight ahead and no longer than it was: the hall is as
// deep as it has always been, and grew sideways); and three wings off it:
// the cantina through its west wall, the garden through its east, and the
// observation gallery north-east, its north and east walls windows to space
// (insideKit.js’s SPACE_KINDS). The portrait, what I work on now,
// Northeastern and the focus areas hang in the atrium; off the clock is in
// the cantina, the three rows of skills are in the garden, the worlds out of
// the windows are named in the gallery, and the lobby has the directory of
// the site’s pages. Its words are homeWords.js’s, by slot. What moves and
// what is built in code (the dome, the orrery, the pool, the lamps) and the
// furniture below are drawn by its scene, homeScene.js. Pure: the tools are
// homePlan.js’s (panel, prop, onWall).
//
//   ATRIUM = { soffit, dome: { r, rise } }   the atrium’s false ceiling (its slab is above it, out of
//     sight) and the dome let into it over the hall’s middle: its mouth’s radius and how far it rises
//   ORRERY = { y, ring, step, sun }   the orrery, metres: its middle’s height, the stations’ ring’s
//     radius, how much further out each world beyond them hangs, the sun’s radius
//   orreryPlace(at, centre, r) → [x, z]   where a world hangs about the orrery’s middle: on the ring of
//     radius r, on the bearing it has from its star on the map (at, centre: the map’s [x, y, z])
//   POOL = { x, z, r, rim }   the garden’s pool, by the garden’s middle (x, z are offsets from it)
//   furnitureOf(B) → [{ piece, room, x, y, z, yaw, s, solid? }]   the CC0 furniture
//     (scripts/home-home-models.mjs, public/models/universe/home/home/<piece>), where each stands, turned
//     to face (sin yaw, cos yaw) and scaled by s; solid: the radius of what the walker goes round, where
//     it stops one. B: every room’s box by its id (homePlan.js’s)
//   GLOBE = { z, r, y }   the gallery’s globe of the worlds: how far in from its door, its radius, its
//     middle’s height
//   BAR = { w, d, h }   the cantina’s bar (the inside kit’s, public/models/universe/inside/own-bar), and
//   barOf(B) → { x, z, yaw } where it stands
//   CONSOLE = { x, s, stand }   the course console by the orrery (its model scripts/meshy-home-home.mjs’s)
//   POSTCARDS: the postcards from the worlds, a thing to find each: { id, world, room, line }, and
//   postcardsOf(B) → [{ id, world, room, line, x, y, z, stand: [x, z] }] where each lies (on a table top,
//     y its height) and where you stand to read it; the scene draws them (homeScene.js)
//   (and the station’s `todo`, places/homeDo.js’s shape: set a course at the console, its sheet
//   homeSheets.jsx’s Course on homeCourse.js; meet five of the regulars; order at the bar, its sheet the Bar;
//   find the postcards)

import { WORLDS } from '../homeCast';

export const ATRIUM = Object.freeze({ soffit: 8.5, dome: Object.freeze({ r: 7.4, rise: 3.9 }) });
export const ORRERY = Object.freeze({ y: 5.5, ring: 3.3, step: 0.75, sun: 0.62 });
export const POOL = Object.freeze({ x: 0, z: 0, r: 2.6, rim: 0.45 });
export const BAR = Object.freeze({ w: 5, d: 2.7, h: 2.6 });
export const GLOBE = Object.freeze({ z: 6.2, r: 1.05, y: 2.1 });
// the course console on the atrium’s floor: how far east of the way, its middle on the hall’s; you stand
// `stand` metres west of it, facing it and the orrery beyond
export const CONSOLE = Object.freeze({ x: 4.4, s: 1.1, stand: 1.4 });

export function orreryPlace(at, centre, r) {
  const dx = at[0] - centre[0];
  const dz = at[2] - centre[2];
  const l = Math.hypot(dx, dz);
  return l > 0 ? [(dx / l) * r, (dz / l) * r] : [0, r];
}

const mid = (b) => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
export const barOf = (B) => ({ x: B.cantina.x0 + 0.95 + BAR.d / 2, z: mid(B.cantina)[1], yaw: Math.PI / 2 });

// the cantina’s tables: [x from its east wall, z from its north wall, where its stools sit (radians)]
const TABLES = Object.freeze([
  [-4.5, 3, [0.4, 2.5, 4.6]],
  [-12.5, 3, [0.4, 2.5, 4.6]],
  [-7.5, 12.5, [0.2, 2.3, 4.4]],
  [-5, 16.4, [Math.PI - 0.55, Math.PI + 0.55]],
  [-10.5, 16.4, [Math.PI - 0.55, Math.PI + 0.55]],
]);
// the garden’s beds, a tree in each: offsets from its middle
const BEDS = Object.freeze([
  [-5, -6.5],
  [5.5, -6.5],
  [-5, 6.5],
  [5.5, 6.5],
]);
export const BED = Object.freeze({ r: 2.2, h: 0.3 });
export const bedsOf = (B) => BEDS.map(([dx, dz]) => ({ x: mid(B.garden)[0] + dx, z: mid(B.garden)[1] + dz }));

// the postcards: [id, world (places/homeCast.js’s WORLDS), what it says]; where each lies is postcardsOf’s
export const POSTCARDS = Object.freeze(
  [
    ['c137', 'c137', 'From the Citadel: the gift shop sells portal guns. Do not buy the portal gun.'],
    ['shire', 'middleearth', 'From the Shire: second breakfast was excellent. Elevenses, better.'],
    ['castle', 'hogwarts', 'From the castle: the stairs moved twice before lunch. The owls send their regards.'],
    ['rim', 'galaxy', 'From the Outer Rim: two suns, sand everywhere. Wish you were here. Bring water.'],
    ['scranton', 'office', 'From Scranton: the paper is very good. Ask anyone. Ask everyone.'],
    ['desert', 'albuquerque', 'From the desert: the sky at dawn is something else. Call before you visit.'],
  ].map(([id, world, line]) => Object.freeze({ id: `postcard-${id}`, world, line })),
);
const TOP = Object.freeze({ table: 1.01, side: 0.56 }); // (a table’s top and a side table’s, metres: index.json’s heights)

export function postcardsOf(B) {
  const H = B.hall;
  const C = B.cantina;
  const O = B.gallery;
  const [, hz] = mid(H);
  // [room, the card’s x, z, its height, the way from it to where you stand (radians, as a yaw)]
  const where = [
    ['hall', 11.4, hz + 0.25, TOP.table, Math.PI],
    ['cantina', C.x1 + TABLES[0][0] + 0.3, C.z0 + TABLES[0][1] - 0.2, TOP.table, 3.55],
    ['gallery', O.x0 + 4, O.z0 + 2.7, TOP.side, 0],
    ['gallery', O.x1 - 2.7, O.z0 + 5.6, TOP.side, -Math.PI / 2],
    ['cantina', C.x1 + TABLES[2][0] - 0.3, C.z0 + TABLES[2][1] + 0.2, TOP.table, 3.45],
    ['cantina', C.x1 + TABLES[1][0] + 0.3, C.z0 + TABLES[1][1] - 0.2, TOP.table, 3.55],
  ];
  return POSTCARDS.map((p, i) => {
    const [room, x, z, y, a] = where[i];
    return { ...p, room, x, y, z, stand: [x + Math.sin(a) * 1.5, z + Math.cos(a) * 1.5] };
  });
}

export function furnitureOf(B) {
  const out = [];
  const put = (piece, room, x, z, yaw = 0, s = 1, solid = 0, y = 0) => out.push({ piece, room, x, y, z, yaw, s, solid });
  const H = B.hall;
  const [, hz] = mid(H);
  // ── the atrium: a tall plant either side of each of its five doors, and the east lounge ──
  for (const side of [-1, 1]) {
    put('palm', 'hall', side * 3.5, H.z1 - 1.5, 0, 1.6, 0.4);
    put('palm', 'hall', side * 3.5, H.z0 + 1.5, 0, 1.6, 0.4);
    put('palm', 'hall', H.x0 + 1.5, hz + side * 3.5, 0, 1.6, 0.4);
    put('palm', 'hall', H.x1 - 1.5, hz + side * 3.5, 0, 1.6, 0.4);
    put('palm', 'hall', 16 + side * 3.5, H.z0 + 1.5, 0, 1.6, 0.4);
  }
  const lounge = [11, hz];
  put('table', 'hall', lounge[0], lounge[1], 0, 1, 0.75);
  put('plant', 'hall', lounge[0], lounge[1], 0.6, 0.8, 0, 1);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    put('lounger', 'hall', lounge[0] + Math.sin(a) * 2.1, lounge[1] + Math.cos(a) * 2.1, a + Math.PI, 1, 0.55);
  }
  // (the made pieces, scripts/meshy-home-home.mjs: the orrery’s brass crown, hung over its sun, its foot clear
  // of it; and the course console on the floor’s map east of the way, turned to the orrery)
  put('crown', 'hall', 0, hz, 0, 1.3, 0, ORRERY.y + ORRERY.sun + 0.2);
  put('console', 'hall', CONSOLE.x, hz, -Math.PI / 2, CONSOLE.s, 0.6);
  // ── the cantina: the bar back against the wall behind the bar, stools at the bar, barrels by it, tables with their stools, a lamp over each ──
  const C = B.cantina;
  const bar = barOf(B);
  const top = 2.35; // (a lamp’s foot, over heads: its rod to the ceiling is the scene’s)
  for (let i = -2; i <= 2; i++) put('stool', 'cantina', bar.x + BAR.d / 2 + 0.55, bar.z + i * 1.05, -Math.PI / 2, 1, 0.3);
  for (const i of [-1.5, 0, 1.5]) put('lamp', 'cantina', bar.x + 0.5, bar.z + i, 0, 1, 0, top);
  for (const [dx, dz, yaw] of [[1.5, 1.4, 0.3], [2.6, 1.35, 1.2], [1.55, 2.5, 2.2]]) put('barrel', 'cantina', C.x0 + dx, C.z0 + dz, yaw, 1, 0.42);
  for (const [dx, dz, seats] of TABLES) {
    const [x, z] = [C.x1 + dx, C.z0 + dz];
    put('table', 'cantina', x, z, dx * 0.7, 1, 0.75);
    put('lamp', 'cantina', x, z, dz, 1, 0, top);
    for (const a of seats) put('stool', 'cantina', x + Math.sin(a) * 1.12, z + Math.cos(a) * 1.12, a + Math.PI, 1, 0.3);
  }
  put('backbar', 'cantina', C.x0 + 0.52, bar.z, Math.PI / 2, 0.8);
  put('palm', 'cantina', C.x1 - 1.4, C.z0 + 1.4, 1, 1.5, 0.4);
  put('palm', 'cantina', C.x0 + 1.4, C.z1 - 1.4, 2, 1.5, 0.4);
  // ── the garden: a tree in each bed with what grows under it, the bronze in the pool, two benches ──
  const G = B.garden;
  const [gx, gz] = mid(G);
  bedsOf(B).forEach((b, i) => {
    put('tree', 'garden', b.x, b.z, i * 1.7, 1.35, 0.35, BED.h - 0.05);
    put('rocks', 'garden', b.x + 0.5, b.z - 0.6, i * 2.1, 0.2, 0, BED.h);
    put('fern', 'garden', b.x - 0.9, b.z + 0.8, i * 0.9, 0.9, 0, BED.h);
    put('fern', 'garden', b.x + 1, b.z + 0.9, i * 0.9 + 2.5, 0.75, 0, BED.h);
    put('shrub', 'garden', b.x - 0.2, b.z - 1.3, i * 1.3, 1.6, 0, BED.h);
    put('flowers', 'garden', b.x + 0.2, b.z + 1.5, i * 0.7, 1.5, 0, BED.h);
    put('flowers', 'garden', b.x - 1.4, b.z - 0.3, i * 0.7 + 1.6, 1.3, 0, BED.h);
  });
  put('bronze', 'garden', gx + POOL.x, gz + POOL.z, Math.PI / 2, 1, 0, 0.95);
  put('bench', 'garden', gx, gz - 4.6, 0, 1.5, 0.8);
  put('bench', 'garden', gx, gz + 4.6, Math.PI, 1.5, 0.8);
  for (const side of [-1, 1]) {
    put('planter', 'garden', G.x0 + 1.5, gz + side * 5.2, Math.PI / 2, 2, 0.7);
    put('plant', 'garden', G.x0 + 1.5, gz + side * 5.2, side, 1.1, 0, 0.6);
  }
  // ── the gallery: chairs in pairs turned to the windows, a small table between each pair, the telescope ──
  const O = B.gallery;
  for (const x of [O.x0 + 4, O.x0 + 9.5]) {
    put('lounger', 'gallery', x - 0.95, O.z0 + 2.9, Math.PI, 1, 0.55);
    put('lounger', 'gallery', x + 0.95, O.z0 + 2.9, Math.PI, 1, 0.55);
    put('sidetable', 'gallery', x, O.z0 + 2.7, 0, 1, 0);
  }
  for (const z of [O.z0 + 5.6]) {
    put('lounger', 'gallery', O.x1 - 2.9, z - 0.95, Math.PI / 2, 1, 0.55);
    put('lounger', 'gallery', O.x1 - 2.9, z + 0.95, Math.PI / 2, 1, 0.55);
    put('sidetable', 'gallery', O.x1 - 2.7, z, Math.PI / 2, 1, 0);
  }
  put('telescope', 'gallery', O.x1 - 2.4, O.z0 + 2.4, (3 * Math.PI) / 4, 1, 0.6);
  put('palm', 'gallery', O.x0 + 1.4, O.z1 - 1.4, 0.5, 1.5, 0.4);
  put('palm', 'gallery', O.x1 - 1.6, O.z1 - 1.4, 2.5, 1.5, 0.4);
  return out;
}

// who is in it (places/homeCast.js says the shape): its regulars, someone from every world the cast
// draws on, each with one true thing about the owner’s work (src/data’s roles and projects say it: the
// test holds every line to them), and the way on for those who meet you first
const CAST = Object.freeze([
  { who: 'lumen', core: true, line: ['Every crew passes through here sooner or later.', 'He is at AWS now, building the planning tools for generative-AI data-centre capacity.', 'The page is straight on, through the far door: it plays on the wall.'] },
  { who: 'han', line: ['I fly by instinct. He wrote a Game Boy Emulator with every one of its more than five hundred opcodes, at sixty frames a second.', 'Walk up to anything on the walls and press E: it tells you more.'] },
  { who: 'gandalf', core: true, line: ['At SRC he read five hundred radar documents into knowledge graphs, nine in ten facts right.', 'Read the walls. They say what he is working on now.'] },
  { who: 'hermione', room: 'garden', line: ['He studies computer science at Northeastern: graduate AI and graduate HPC among the rest.', 'His skills are on the garden’s walls, three rows of them. I have read them twice.'] },
  { who: 'rick', core: true, line: ['At AWS his agents query Redshift over MCP and tell people their capacity data has gone stale. Finally, someone automating the nagging.', 'The screen at the end is a way through. Walk into it.'] },
  { who: 'vex', does: 'work', line: ['I trade in news. At Bose he built a log platform that took firmware debugging from hours to minutes.', 'The Projects station is the one with the workshop.'] },
  { who: 'michael', does: 'sit', line: 'At Empowerreg he built an assistant that saved every analyst four hours a week, and more. Four hours! That is a whole Friday afternoon.' },
  { who: 'brakk', room: 'bay', core: true, line: ['Mind the pad. Your ship comes back up on the lift.', 'At Pendar he threw out a LabVIEW rig and built its whole replacement in Qt.', 'Lobby is ahead, then the hall, then the screen.'] },
  { who: 'tikk', does: 'walk', to: ['lobby', 'hall', 'cantina', 'hall', 'garden'], core: true, line: ['Can’t stop. The lift needs looking at. It always does.', 'He wrote a FUSE File System in C once. Inodes and all. I respect that.'] },
  { who: 'allen', room: 'gallery', line: ['I came for the view and stayed for the company.', 'At RTX he helped plan the move of a whole enterprise’s applications onto its Xeta Cloud.'] },
  { who: 'finn', room: 'lobby', line: ['The outposts send their regards.', 'Out there we run on DevSpace: his cloud IDE, many hands on one file at once.'] },
  { who: 'astromech', room: 'bay' },
  { who: 'saul', room: 'cantina', line: ['He got work merged into github/awesome-copilot. Thirty-nine thousand stars. That is a reference.', 'You want the Contact station: the one with the dish. Tell them I sent you.'] },
  // (Cybertron’s, since the cast’s table has its world: the Terminal’s lane, H6, which brought it, put it here last,
  // so nobody placed before it moves)
  { who: 'soundwave', line: ['The Terminal’s core is down until its three breakers are in. Soundwave: superior.', 'He wrote a Unix Shell in C: pipes, redirection, processes. Soundwave approves.'] },
]);
// (the regulars there are to meet: everyone with something to say)
const REGULARS = Object.freeze(CAST.filter((r) => r.line).map((r) => r.who));

export default Object.freeze({
  id: 'home',
  hall: Object.freeze({ kind: 'atrium', w: 48, d: 16, h: 13 }),
  kinds: Object.freeze(['cantina', 'garden', 'observation']),
  wings({ room, door, at }) {
    const H = at.hall;
    const z = (H.z0 + H.z1) / 2;
    room('cantina', 'cantina', 'The cantina', H.x0 - 18, H.z0, 18, 20, 5);
    door('hall-cantina', 'hall', 'cantina', H.x0, z, { axis: 'z', w: 4 });
    room('garden', 'garden', 'The garden', H.x1, H.z0, 18, 20, 10);
    door('hall-garden', 'hall', 'garden', H.x1, z, { axis: 'z', w: 4 });
    room('gallery', 'observation', 'The observation gallery', at.screen.x1, at.screen.z0, 16, at.screen.z1 - at.screen.z0, 7);
    door('hall-gallery', 'hall', 'gallery', at.screen.x1 + 8, H.z0, { w: 4 });
  },
  things({ H, B, panel, prop, panels, solids }) {
    const hz = (H.z0 + H.z1) / 2;
    // ── the lobby: the directory of the site’s pages ──
    panel('directory', 'lobby', 'w', (B.lobby.z0 + B.lobby.z1) / 2, { y: 2.5, w: 3.4, h: 2.6 });
    // ── the atrium ──
    panel('portrait', 'hall', 'n', -16.5, { y: 3.4, w: 3.4, h: 4.6, style: 'portrait' });
    prop('shelf', 'hall', ['n', -21.2], 0, 2.4, [2.4, 1.1], { h: 3.3 });
    panel('about', 'hall', 'n', -7.6, { w: 5.2, h: 2.6 });
    panel('orrery', 'hall', 'n', 7.6, { w: 5.2, h: 2.6 });
    panel('study', 'hall', 's', -7.6, { w: 5.2, h: 2.6 });
    panel('focus', 'hall', 's', 7.6, { w: 5.2, h: 2.6 });
    // (the wings’ names over their doors)
    panel('toCantina', 'hall', 'w', hz, { y: 5.3, w: 5, h: 1.25, read: false });
    panel('toGarden', 'hall', 'e', hz, { y: 5.3, w: 5, h: 1.25, read: false });
    panel('toGallery', 'hall', 'n', 16, { y: 5.3, w: 5, h: 1.25, read: false });
    const t = prop('holotable', 'hall', [-11, hz], 0, 2.4, [2.4, 2.4], { free: true, h: 1.2, slot: 'portrait' });
    panels.push({ id: 'hall-holo', style: 'holo', room: 'hall', x: t.x, y: 2.5, z: t.z, yaw: 0, w: 3.2, h: 1.4, slot: 'holo' });
    prop('sofa', 'hall', [-11, hz + 4.4], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
    prop('sofa', 'hall', [-15.6, hz], Math.PI / 2, 3.2, [3.2, 1.6], { free: true, h: 1 });
    // ── the cantina: off the clock, and two booths ──
    const C = B.cantina;
    panel('clock', 'cantina', 'n', C.x1 - 8.5, { y: 2.5, w: 5.2, h: 2.4 });
    prop('sofa', 'cantina', ['s', C.x1 - 5], 0, 3.2, [3.2, 1.6], { h: 1 });
    prop('sofa', 'cantina', ['s', C.x1 - 10.5], 0, 3.2, [3.2, 1.6], { h: 1 });
    const bar = barOf(B);
    solids.push({ room: 'cantina', box: { x0: bar.x - BAR.d / 2, x1: bar.x + BAR.d / 2, z0: bar.z - BAR.w / 2, z1: bar.z + BAR.w / 2, y0: 0, y1: BAR.h } });
    // ── the garden: the three rows of skills, a bed each ──
    const G = B.garden;
    const [gx, gz] = [(G.x0 + G.x1) / 2, (G.z0 + G.z1) / 2];
    panel('skill0', 'garden', 'n', gx, { w: 3.6, h: 2.8 });
    panel('skill1', 'garden', 'e', gz, { w: 3.6, h: 2.8 });
    panel('skill2', 'garden', 's', gx, { w: 3.6, h: 2.8 });
    solids.push({ room: 'garden', circle: { x: gx + POOL.x, z: gz + POOL.z, r: POOL.r + 0.25, y0: 0, y1: 1.2 } });
    for (const b of bedsOf(B)) solids.push({ room: 'garden', circle: { x: b.x, z: b.z, r: BED.r + 0.2, y0: 0, y1: 1.2 } });
    // ── the gallery: the worlds out of its windows ──
    const O = B.gallery;
    panel('worlds', 'gallery', 'w', (O.z0 + O.z1) / 2 + 1, { w: 4.4, h: 2.8 });
    solids.push({ room: 'gallery', circle: { x: (O.x0 + O.x1) / 2, z: O.z1 - GLOBE.z, r: 0.75, y0: 0, y1: 1.2 } });
    // ── the furniture (the scene draws it): what the walker goes round ──
    for (const f of furnitureOf(B)) if (f.solid) solids.push({ room: f.room, circle: { x: f.x, z: f.z, r: f.solid, y0: 0, y1: 1.6 } });
  },
  // ── its light (places/homeLights.js gives the shape): warm amber from the dome, lamps at the bar, a cool
  // rim from the windows ──
  lights({ B, H, things }) {
    const rows = [];
    const hz = (H.z0 + H.z1) / 2;
    const AMBER = '#ffc98a';
    // the dome’s sun, down through its mouth onto the floor under the orrery; the orrery’s own sun
    rows.push({ kind: 'spot', room: 'hall', at: [0, ATRIUM.soffit + ATRIUM.dome.rise - 0.4, hz], to: [0, 0, hz], colour: AMBER, strength: 900, reach: 16, angle: 0.62, soft: 0.9, cone: 0.7, fitting: false });
    rows.push({ kind: 'point', room: 'hall', at: [0, ORRERY.y, hz], colour: '#ffb45e', strength: 60, reach: 12, glow: 0, pool: 0 });
    // a spot on the portrait, and one over each lounge
    const portrait = things.panels.find((p) => p.id === 'hall-portrait');
    if (portrait) rows.push({ kind: 'spot', room: 'hall', at: [portrait.x, ATRIUM.soffit - 0.4, portrait.z + 3.4], to: [portrait.x, portrait.y, portrait.z], colour: '#ffe2bd', strength: 220, reach: 11, angle: 0.36, cone: 0.6 });
    for (const x of [-11, 11]) rows.push({ kind: 'spot', room: 'hall', at: [x, ATRIUM.soffit - 0.4, hz], to: [x, 0.6, hz], colour: AMBER, strength: 380, reach: 12, angle: 0.4, soft: 0.8, cone: 0.8 });
    // the cantina: every hung lamp, and a line of light along the foot of the bar
    const furniture = furnitureOf(B);
    for (const f of furniture.filter((x) => x.piece === 'lamp')) rows.push({ kind: 'point', room: 'cantina', at: [f.x, f.y + 0.16, f.z], colour: '#ffae5c', strength: 16, reach: 7, glow: 0.11, pool: 0.9 });
    const bar = barOf(B);
    rows.push({ kind: 'strip', room: 'cantina', from: [bar.x + BAR.d / 2 + 0.06, bar.z - BAR.w / 2 + 0.2], to: [bar.x + BAR.d / 2 + 0.06, bar.z + BAR.w / 2 - 0.2], colour: '#ff9a3c', strength: 4, reach: 6, spill: 1.4 });
    // the garden: a grow lamp over each bed, and a spot on the bronze
    const G = B.garden;
    for (const b of bedsOf(B)) rows.push({ kind: 'spot', room: 'garden', at: [b.x, G.h - 0.6, b.z], to: [b.x, BED.h, b.z], colour: '#f0ffd8', strength: 420, reach: 12, angle: 0.36, soft: 0.8, cone: 0.9, fitting: false });
    const [gx, gz] = [(G.x0 + G.x1) / 2, (G.z0 + G.z1) / 2];
    rows.push({ kind: 'spot', room: 'garden', at: [gx + 2.4, G.h - 0.6, gz + 2.4], to: [gx + POOL.x, 2, gz + POOL.z], colour: '#fff1d6', strength: 380, reach: 13, angle: 0.3, cone: 0.6 });
    // the gallery: a cool strip under its windows, the globe’s own light
    const O = B.gallery;
    rows.push({ kind: 'strip', room: 'gallery', from: [O.x0 + 1.5, O.z0 + 1.25], to: [O.x1 - 1.5, O.z0 + 1.25], colour: '#7fb2ff', strength: 4, reach: 7, spill: 1.6 });
    rows.push({ kind: 'strip', room: 'gallery', from: [O.x1 - 1.25, O.z0 + 1.5], to: [O.x1 - 1.25, O.z1 - 1.5], colour: '#7fb2ff', strength: 4, reach: 7, spill: 1.6 });
    rows.push({ kind: 'point', room: 'gallery', at: [(O.x0 + O.x1) / 2, GLOBE.y, O.z1 - GLOBE.z], colour: '#9fd0ff', strength: 22, reach: 9, glow: 0, pool: 0.8 });
    return rows;
  },
  grade: Object.freeze({
    rooms: Object.freeze({
      hall: Object.freeze({ key: 1.5, keyColour: '#ffdcae', fill: 0.42, ambient: 0.24, ambientColour: '#c7a682', haze: 0.5, hazeColour: '#ffd9a8', strips: 0.3, reflections: 0.5 }),
      cantina: Object.freeze({ key: 0.42, keyColour: '#ffc98a', fill: 0.2, ambient: 0.11, ambientColour: '#a67c54', haze: 0.6, hazeColour: '#ffc07a', exposure: 0.95, strips: 0.06, reflections: 0.22 }),
      garden: Object.freeze({ key: 1.3, keyColour: '#f3ffe2', fill: 0.4, ambient: 0.3, ambientColour: '#a9c49a', haze: 0.55, hazeColour: '#e6ffd0', strips: 0.25, reflections: 0.4 }),
      gallery: Object.freeze({ key: 0.4, keyColour: '#c2d6ff', fill: 0.5, fillColour: '#7fa8ff', ambient: 0.14, ambientColour: '#8fa4c8', haze: 0.35, hazeColour: '#bcd4ff', strips: 0.08, reflections: 0.35 }),
    }),
    reflect: Object.freeze({ walls: '#12100c', deck: '#0c0a08', strips: '#ffe6c4' }),
  }),
  cast: CAST,
  // its things to do (places/homeDo.js): set a course at the console by the orrery, meet the regulars, order
  // at the bar, find the postcards from the worlds
  todo({ B, H, usable }) {
    const hz = (H.z0 + H.z1) / 2;
    usable('course', 'hall', [CONSOLE.x - CONSOLE.stand, hz], [CONSOLE.x, hz], { verb: 'Set', sign: 'A course', sheet: 'course' });
    const bar = barOf(B);
    usable('bar', 'cantina', [bar.x + BAR.d / 2 + 1.3, bar.z + 0.52], [bar.x, bar.z + 0.52], { verb: 'Order', sign: 'The bar', sheet: 'bar' });
    const cards = postcardsOf(B);
    for (const c of cards) usable(c.id, c.room, c.stand, [c.x, c.z], { verb: 'Read', sign: `A postcard from ${WORLDS[c.world]}` });
    return [
      { id: 'course', name: 'Set a course at the orrery', where: 'The atrium', blurb: 'The console by the orrery: pick a station or a world', by: 'use', of: 'course-set', via: 'course' },
      { id: 'regulars', name: 'Meet the regulars', where: 'All over the concourse', blurb: 'Talk to five of them', by: 'talk', of: REGULARS, need: 5 },
      { id: 'bar', name: 'Order at the bar', where: 'The cantina', blurb: 'Whatever the worlds are drinking', by: 'use', of: 'bar-order', via: 'bar' },
      { id: 'postcards', name: 'Find the postcards from the worlds', where: 'On the tables', blurb: `${cards.length} of them, one a world`, by: 'use', of: cards.map((c) => c.id), prize: 2 },
    ];
  },
});
