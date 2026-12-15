// Résumé station, "the archive": a true-size bay, the lobby, a reading room two decks tall with the résumé's four sections
// standing down its nave, and up the stairs the stacks, the vault and the print room. Ships are never scaled: see BAY.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU, clamp } from '../kit.js';
import { canvasTex, paintDecal, FONT_D, FONT_M, rng } from '../tex.js';
import '../tex3.js';
import { buildSky } from '../world.js';
import { room, hull, field, bay, panel, nameSign, departures, markers, spot, point, decal, drawPanel, T as WT, CLAD } from '../shell.js';
import * as P from '../props.js';
import { PROFILE, WORLDS } from '../content.js';
import { ACC, ACCH, LAMP, CANDLE, GREEN, GOLD, DECK, ROLES as PAGE_ROLES, HB, LB, AB, SB, KB, PB, VB, VAULT, BAY, CLEAR, GAL, floorY, door, hole, surfaces, SECTIONS, sectionCard, COUNTS, PDF, PAGE, TODO, todoLines, mark, sealCount, onDeck } from './resume_plan.js';
import { buildStacks, buildVault, buildPrint, buildScreen, seal } from './resume_wings.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const E = DECK + 1.75;                                                                  // eye height on the upper deck
const J = [0, 1.75, 12.4], D1 = [0, 1.75, .6], D2 = [0, 1.75, 9.8];
const WST = [[-14.3, E, 15.6], [-12.7, E, 15.2], [-4.4, 1.75, 15.2], J], EST = [[14.3, E, 15.6], [12.7, E, 15.2], [4.4, 1.75, 15.2], J];   // up the west and east stairs
const STOPS = [
  { id: 'hangar', zone: 'hangar', label: 'Hangar', kicker: 'Résumé station · the archive', title: 'Hangar bay', accent: ACCH, stack: ['Pad 01 · freighters', 'Pads 02, 03 · fighters'],
    lines: ['A bay at true size: a 50 m mouth, 72 m by 104 m of deck, 24 m to the trusses. The hull on pad 01 is 35 m long; the figure beside it is 1.8 m.', 'The archive is through the lobby: one page, as a PDF, and a library two decks tall that holds it.'],
    here: 'The departures board on the left wall lists the six stations.', p: [11.5, 1.75, -34], look: [0, 4.5, -64], via: [[6, 1.9, -12], [0, 1.9, -2.2], D1, [0, 1.75, 5.2], D2, J] },
  { id: 'lobby', zone: 'lobby', label: 'Lobby', kicker: 'Between the bay and the reading room', title: 'Lobby', accent: ACCH, stack: ['Directory', 'Things to do'],
    lines: ['The directory on the left names every room of the archive and takes you to it. The board on the right lists five things to do here.'], here: 'Straight on for the reading room.', p: [2.2, 1.75, 2.6], look: [-6, 2.4, 5.6], via: [D2, J] },
  { id: 'hall', zone: 'hall', label: 'Reading room', kicker: 'Two decks · 36 m by 20 m', title: 'The reading room', accent: ACCH, stack: SECTIONS.map(s => s.title),
    lines: ['The résumé stands in four frames along the nave, in the order the page has them: the roles, the work, the school, the skills.', 'Under the galleries, the book walls that carry them. Up the stairs: the stacks and the vault to the west, the print room to the east.'],
    here: 'Ask at the archivist’s desk on the right, and follow the lamps.', p: [-1.2, 1.75, 15.2], look: [2.4, 4.2, 28], via: [J] },
  { id: 'desk', zone: 'hall', label: 'Archivist’s desk', kicker: 'The enquiry desk', title: 'The archivist’s desk', accent: ACCH, stack: ['Six questions'],
    lines: [COUNTS, 'Ask a question here and a trail of small gold lamps leads to the answer.'], here: 'Use the desk to ask.', p: [5.5, 1.75, 20.4], look: [8.4, 1.1, 20.6], via: [[5.8, 1.75, 16.4], J] },
  { id: 'gallery', zone: 'gallery', label: 'Galleries', kicker: 'The upper deck · 4.4 m up', title: 'The galleries', accent: ACCH, stack: ['Special collections', 'Two seals'],
    lines: ['A walnut gallery round three sides of the room, the shelves to the ceiling, and six things on plinths from the worlds on the universe map.', 'A seal waits on each armchair at the galleries’ south ends.'],
    here: 'West: the stacks. East: the print room.', p: [-14.6, E, 26.4], look: [4, 5.2, 17], via: [[-14.3, E, 20.4], ...WST] },
  { id: 'stacks', zone: 'stacks', label: 'Stacks', kicker: 'Upper deck, west · 22 m by 20 m', title: 'The stacks', accent: ACCH, stack: ['16 rows', 'The vault door'],
    lines: ['Eight rows of shelves either side of an avenue, back to back. Carts run the avenue and stop for you.', 'The vault is through the door at the end of the fourth aisle on the right.'],
    here: 'A seal is on the desk at the far end.', p: [-23.6, E, 20.4], look: [-40, 5.6, 20.4], via: [[-21, E, 20.4], [-14.3, E, 20.4], ...WST] },
  { id: 'vault', zone: 'vault', label: 'Vault', kicker: 'Beyond the stacks', title: 'The vault', accent: GOLD, stack: ['The reliquary', 'Four seal sockets', 'Catalogue'],
    lines: ['The résumé, under glass: the whole page, as the site has it. Four catalogue cabinets round the wall count its entries by skill.', 'The door opens to the four seals.'],
    here: 'Use the case to lift the glass.', p: [-30.3, E, 33.2], look: [-30.3, 5.7, 37.6], via: [[-30.3, E, 31], [-30.3, E, 29.3], [-30.3, E, 20.4], [-21, E, 20.4], [-14.3, E, 20.4], ...WST],
    redirect: () => sealCount() < 4 ? { ...STOPS.find(s => s.id === 'vault'), redirect: null, zone: 'stacks', p: [-30.3, E, 28.6], look: [-30.3, 5.6, 33], via: STOPS.find(s => s.id === 'vault').via.slice(2), here: `The door opens to the four seals: ${sealCount()} of 4 are in.`, msg: `The vault is sealed: ${sealCount()} of 4 seals are in` } : null },
  { id: 'print', zone: 'print', label: 'Print room', kicker: 'Upper deck, east', title: 'The print room', accent: ACCH, stack: ['The press', 'The lectern'],
    lines: ['The press prints the one page. Pages dry on the line overhead; the lectern holds the page you read on the screen.', 'Set from the same data as the rest of the site, so the page and the site never drift apart.'],
    here: 'Use the press to print the résumé.', p: [21.6, E, 22.8], look: [29.6, 5.4, 20.4], via: [[20.6, E, 20.4], [14.3, E, 20.4], ...EST] },
  { id: 'screen', zone: 'screen', label: 'Résumé screen', kicker: 'Straight ahead from the bay', title: 'The Résumé screen', accent: ACCH, stack: ['tilakpatell.com/resume'],
    lines: ['The page on the wall, read top to bottom.'], here: 'Use the screen for the PDF.', p: [0, 1.75, 33.4], look: [0, 4.3, 43.6], via: [[0, 1.75, 31], [0, 1.75, 28], J] },
  { id: 'ext', zone: 'ext', label: 'Exterior', kicker: 'Outside the hull', title: 'Résumé station, outside', accent: '#d8d0f0', stack: ['Bay', 'Reading room', 'Stacks', 'Vault', 'Print room'],
    lines: ['The bay is most of the hull: it takes a 35 m freighter. Behind it the reading room, its lantern lit; the stacks to the west with a window for each aisle, the vault’s drum beyond them, the print room’s chimney to the east.', 'Drag to orbit the station. Scroll, or push the stick, to move in or out.'],
    here: 'The bay mouth faces the sun.', p: [-80, 60, -260], look: [0, 6, -40], via: [] },
];


// ------------------------------------------------------------------ hangar bay, at true size
function buildHangar(ctx, M) {
  const { L, zones } = ctx, Z = zones.hangar, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(91);
  room(ctx, Z, M.hangar, HB, { open: { n: [BAY.mouth], s: [door(-2, 2, 3.6)] }, frame: M.brass });
  field(ctx, Z, 'n', HB, BAY.mouth, [.72, .62, 1]);
  bay(ctx, Z, HB, { mouth: 'n', way: 's', pads: BAY.pads, name: 'Résumé', sub: 'The archive · pad 01', accent: ACC, truss: M.iron, pier: M.hangar.wall, lamp: 0xfff0e0, pitch: 11, seed: 21 });
  // the way in: a walnut and brass portal, the station's sign over it (18 by 4.5)
  b.box(M.woodDark, 1, 4.6, .7, -3, 2.3, -.36).box(M.woodDark, 1, 4.6, .7, 3, 2.3, -.36).box(M.woodDark, 7.6, .8, .8, 0, 5, -.4).box(M.brass, 7.8, .1, .9, 0, 5.45, -.4).box(M.brass, 7.8, .08, .9, 0, 4.58, -.4).box(M.stone, 8, .12, 1.6, 0, .06, -.8);
  for (const sx of [-1, 1]) { ctx.blocks.push([sx * 3, 0, -.36, .6]); b.box(M.brass, .08, 4.4, .74, sx * 2.46, 2.2, -.36); }
  nameSign(ctx, Z, 0, 9.4, -.07, Math.PI, 18, 4.5, 'Résumé', 'One page, as a PDF', ACCH);
  // the deck's furniture keeps to the walls, clear of every pad's line and slide
  for (const [x, z, n] of [[-31, -92, 3], [31, -90, 2], [-32, -62, 2], [32, -44, 3], [-31, -30, 2], [31, -8, 2], [-30, -6, 3], [-33, -78, 1], [33, -70, 2]]) {
    if (CLEAR(x, z)) continue;
    for (let k = 0; k < n; k++) { const s = 1.3 - k * .17; b.box([L.crateGrey, L.crateSand, L.crateBlue][(k + n) % 3], s * 1.3, s, s, x + (R() - .5) * .4, s / 2 + (k ? 1.3 + (k - 1) * 1.1 : 0), z + (R() - .5) * .4, { ry: (R() - .5) * .5 }); }
    ctx.blocks.push([x, 0, z, 1.4]);
  }
  for (const s of [-1, 1]) { for (const z of [-90, -68, -46, -24]) P.sconce(ctx, b, s * (HB.x1 - .3), 5.2, z, -s * Math.PI / 2, { i: 6, cup: M.brass }); P.bench(ctx, Z, s * 34.6, -14, -s * Math.PI / 2, { w: 3, mat: PM.black, base: M.woodDark, leg: M.brass }); }
  for (const [z, t, u] of [[-84, 'Pad 01', 'Freighters · up to 38 m'], [-58, 'The archive', 'A library two decks tall'], [-30, 'Pads 02 · 03', 'Fighters and saucers · up to 16 m']]) nameSign(ctx, Z, HB.x1 - .07, 12, z, -Math.PI / 2, 9, 2.2, t, u, ACCH);
  // the crane parks at the back, high over the deck, clear of the way in
  b.box(M.iron, HB.x1 - HB.x0 - 1, 1.1, .9, 0, 20.4, -6).box(M.iron, HB.x1 - HB.x0 - 1, .2, 1.4, 0, 21.1, -6).box(L.hazard, 2.4, 1.2, 1.8, 9, 19.6, -6).cyl(M.iron, .03, 9, 9, 14.4, -6, { seg: 6 }).box(L.hazard, .6, .5, .5, 9, 9.8, -6);
  for (const s of [-1, 1]) b.box(M.iron, .6, .6, 104, s * (HB.x1 - 1.2), 20.9, -52);
  b.finish();
  departures(ctx, Z, 'w', HB, -16, 6, ACCH, { w: 7.2 });
  P.consoleStand(ctx, Z, 30.6, -14, -Math.PI / 2, '#c7b8ff', 'EVA', 'step outside the station', 'Go outside', () => { ctx.act.stop('ext'); });
  // the scale: a 1.8 m figure by the 35 m hull on pad 01
  P.figure(ctx, Z.group, ...BAY.standIn.figure, -.6, { vest: ACC });
  const k = (24 / 14) ** 2;                                                                  // brighter by the square of the extra height
  Z.rig = {
    spots: [spot([9, 23, -44], [0, 1, -66], 3600 * k, { c: 0xfff0de, a: .62, pen: .7, d: 62 }), spot([-24, 23, -88], [-2, 1, -64], 2000 * k, { c: 0xd8dcff, a: .58, d: 64 }), spot([0, 23, -30], [0, 0, -18], 1800 * k, { c: 0xffe6c8, a: .9, d: 50 }), spot([0, 23, -96], [0, 0, -100], 1200 * k, { c: 0xffd9b0, a: 1, d: 46 })],
    points: [point([-34, 9, -50], 260, { c: 0xffe4c0, d: 42 }), point([34, 9, -50], 260, { c: 0xffe4c0, d: 42 }), point([0, 6.4, -2.4], 70, { c: LAMP, d: 14 }), point([0, 18, -103], 520, { c: 0xffa860, d: 48 })],
  };
}

// ------------------------------------------------------------------ lobby
function buildLobby(ctx, M) {
  const { zones } = ctx, Z = zones.lobby, PM = P.mats(ctx), b = new Builder(Z.group);
  room(ctx, Z, M.lobby, LB, { open: { n: [hole(-2, 2, 3.6)], s: [door(-2, 2, 3.6)] }, cove: LAMP, coveIn: .5, coveI: 3.4, skirt: M.brass, frame: M.brass });
  P.rug(ctx, Z, M.runner, 0, 5.2, 2.2, 7.6);
  decal(Z, paintDecal(1024, 1024, (c, w) => { c.translate(w / 2, w / 2); c.strokeStyle = '#b78d45'; c.lineWidth = 10; c.beginPath(); c.arc(0, 0, 470, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 430, 0, 7); c.stroke();
    c.fillStyle = '#b78d45'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 120px ${FONT_D}`; c.fillText('ONE PAGE', 0, -40); c.font = `500 44px ${FONT_M}`; c.fillText(COUNTS.toUpperCase().slice(0, 34), 0, 70); c.fillText(COUNTS.toUpperCase().slice(34), 0, 130); }, .25, 47), 3.4, 3.4, 0, 5.2, 0, .02, { rough: .32 });
  for (const s of [-1, 1]) { P.bench(ctx, Z, s * 5.1, 2.9, -s * Math.PI / 2, { w: 1.8, mat: PM.oxblood, base: M.woodDark, leg: M.brass }); P.floorLamp(ctx, Z, s * 5.2, 8.5, { c: LAMP }); }
  b.geo(M.brass, new THREE.TorusGeometry(1.3, .05, 10, 64), 0, 4.3, 5.2, { rx: Math.PI / 2 }).geo(glow(LAMP, 5), new THREE.TorusGeometry(1.3, .022, 6, 64), 0, 4.245, 5.2, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8; b.cyl(M.wax, .018, .14, Math.cos(a) * 1.3, 4.38, 5.2 + Math.sin(a) * 1.3, { seg: 8, cast: false }).geo(glow(CANDLE, 8), new THREE.SphereGeometry(.018, 8, 6), Math.cos(a) * 1.3, 4.48, 5.2 + Math.sin(a) * 1.3, { cast: false }); }
  for (let k = 0; k < 3; k++) b.cyl(M.ink, .008, .7, Math.cos(k * TAU / 3) * 1.3, 4.65, 5.2 + Math.sin(k * TAU / 3) * 1.3, { seg: 6, cast: false });
  b.finish();
  const rooms = [['The reading room', 'Four frames, the archivist’s desk, a globe', 'hall', 'ground floor'], ['The galleries', 'Special collections, two seals', 'gallery', 'upper deck'], ['The stacks', 'Sixteen rows, a seal on the desk', 'stacks', 'upper deck, west'],
    ['The vault', 'The résumé under glass', 'vault', 'beyond the stacks'], ['The print room', 'The press, the lectern', 'print', 'upper deck, east'], ['The Résumé screen', 'The page, top to bottom', 'screen', 'straight on']];
  const dir = canvasTex(1024, 1100, (c, w) => {
    c.fillStyle = '#0b0910'; c.fillRect(0, 0, w, 1100); c.fillStyle = ACCH; c.fillRect(0, 0, w, 12); c.font = `500 28px ${FONT_M}`; c.fillText('THE ARCHIVE', 56, 86); c.font = `700 92px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText('Directory', 54, 184);
    rooms.forEach((r, i) => { const y = 300 + i * 132; c.fillStyle = '#b78d45'; c.fillRect(56, y - 58, 12, 92); c.font = `700 54px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText(r[0], 96, y - 8); c.font = `500 28px ${FONT_D}`; c.fillStyle = '#bdb6cc'; c.fillText(r[1], 96, y + 34); c.textAlign = 'right'; c.font = `500 24px ${FONT_M}`; c.fillStyle = ACCH; c.fillText(r[3].toUpperCase(), w - 56, y - 14); c.textAlign = 'left'; });
  });
  panel(ctx, Z, 'w', LB, 5.2, 2.55, 3.1, 3.33, { title: 'Directory', accent: ACCH }, { tex: dir, label: 'Read the directory', frame: M.woodDark, fn: () => ctx.act.card({ accent: ACCH, kicker: 'The archive', title: 'Directory', sub: 'Every room of the archive. Pick one to go to it.', stack: [], lines: [COUNTS],
    pick: rooms.map(r => [r[0], r[1], () => ctx.act.stop(r[2]), ACCH, r[3]]) }) });
  panel(ctx, Z, 'e', LB, 5.2, 2.55, 3.1, 3.33, { kicker: 'On this station', title: 'Things to do', accent: ACCH, lines: TODO.map(t => t[1]), body: .04 }, { label: 'Read the board', frame: M.woodDark, fn: () => ctx.act.card({ accent: ACCH, kicker: 'On this station', title: 'Things to do', stack: [], lines: todoLines() }) });
  Z.rig = { spots: [spot([-1.2, 4.7, 5.2], [-6, 2.4, 5.2], 240, { a: .8, d: 9 }), spot([1.2, 4.7, 5.2], [6, 2.4, 5.2], 240, { a: .8, d: 9 }), spot([0, 4.8, 5.2], [0, 0, 5.2], 360, { c: LAMP, a: .8, d: 8 })], points: [point([0, 3.9, 5.2], 34, { c: CANDLE, d: 9 }), point([0, 2.6, 2], 12, { c: LAMP, d: 6 }), point([0, 2.4, 8.4], 16, { c: LAMP, d: 7 })] };
}

// ------------------------------------------------------------------ the reading room
/** A rail from (x0, z0) to (x1, z1), its foot rising from y0 to y1: a brass top rail, a bottom rail, turned balusters. */
function rail(b, M, x0, z0, x1, z1, y0, y1) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ry = Math.atan2(dx, dz), rx = -Math.atan2(y1 - y0, len), sl = Math.hypot(len, y1 - y0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, my = (y0 + y1) / 2;
  b.box(M.brass, .07, .06, sl, mx, my + 1.1, mz, { ry, rx, order: 'YXZ' }).box(M.woodDark, .1, .05, sl, mx, my + 1.05, mz, { ry, rx, order: 'YXZ' }).box(M.brass, .04, .04, sl, mx, my + .13, mz, { ry, rx, order: 'YXZ' });
  const n = Math.max(2, Math.round(len / .3));
  for (let k = 1; k < n; k++) { const t = k / n, y = y0 + (y1 - y0) * t; b.cyl(k % 6 ? M.woodDark : M.brass, k % 6 ? .02 : .03, .92, x0 + dx * t, y + .58, z0 + dz * t, { seg: 6, cast: false }); }
  for (const t of [0, 1]) b.cyl(M.woodDark, .05, 1.2, x0 + dx * t, (t ? y1 : y0) + .6, z0 + dz * t, { seg: 8 }).geo(M.brass, new THREE.SphereGeometry(.06, 10, 8), x0 + dx * t, (t ? y1 : y0) + 1.24, z0 + dz * t);
}

/** A green-shaded reading lamp. */
function bankLamp(b, M, x, y, z, ry = 0) {
  b.cyl(M.brass, .08, .02, x, y + .01, z, { seg: 16 }).cyl(M.brass, .012, .3, x, y + .16, z, { seg: 8 });
  b.geo(M.green, new THREE.CylinderGeometry(.12, .12, .3, 18, 1, false, 0, Math.PI), x, y + .34, z, { rz: Math.PI / 2, ry, cast: false }).geo(glow(GREEN, 4), new THREE.BoxGeometry(.24, .01, .1), x, y + .32, z, { ry, cast: false });
}

async function buildHall(ctx, M) {
  const { L, zones } = ctx, Z = zones.hall, ZG = zones.gallery, PM = P.mats(ctx), b = new Builder(Z.group), gb = new Builder(ZG.group), R = rng(83), H = AB.h, S = GAL.side, DT = DECK - GAL.slab;
  room(ctx, Z, M.hall, AB, { open: { n: [hole(-2, 2, 3.6)], s: [door(-2.5, 2.5, 3.6)], w: [hole(18.9, 21.9, DECK + 3, DECK)], e: [hole(18.9, 21.9, DECK + 3, DECK)] }, ceil: false, roof: false, skirt: M.brass, frame: M.brass });
  // the ceiling: coffered walnut round a glazed lantern over the nave
  b.bb(M.coffer, AB.x0 - WT, -GAL.nave, H, H + WT, AB.z0 - WT, AB.z1 + WT).bb(M.coffer, GAL.nave, AB.x1 + WT, H, H + WT, AB.z0 - WT, AB.z1 + WT).bb(M.coffer, -GAL.nave, GAL.nave, H, H + WT, AB.z0 - WT, GAL.ret0).bb(M.coffer, -GAL.nave, GAL.nave, H, H + WT, GAL.ret1, AB.z1 + WT);
  const LT = H + 2.8, zl = (GAL.ret0 + GAL.ret1) / 2, ll = GAL.ret1 - GAL.ret0;
  b.bb(M.coffer, -GAL.nave - .3, GAL.nave + .3, LT, LT + .4, GAL.ret0 - .3, GAL.ret1 + .3);
  for (const s of [-1, 1]) { mesh(Z.group, new THREE.PlaneGeometry(ll, LT - H), M.roofGlass, s * GAL.nave, (H + LT) / 2, zl, { ry: Math.PI / 2, cast: false, recv: false }); mesh(Z.group, new THREE.PlaneGeometry(2 * GAL.nave, LT - H), M.roofGlass, 0, (H + LT) / 2, s > 0 ? GAL.ret1 : GAL.ret0, { cast: false, recv: false }); }
  for (let z = GAL.ret0; z <= GAL.ret1 + .01; z += ll / 8) for (const s of [-1, 1]) b.box(M.brass, .1, LT - H, .1, s * GAL.nave, (H + LT) / 2, z);
  for (let x = -GAL.nave; x <= GAL.nave + .01; x += 2) for (const z of [GAL.ret0, GAL.ret1]) b.box(M.brass, .1, LT - H, .1, x, (H + LT) / 2, z);
  for (const y of [H + .08, LT - .06]) { b.bb(M.brass, -GAL.nave - .08, GAL.nave + .08, y - .08, y + .04, GAL.ret0 - .08, GAL.ret0 + .08).bb(M.brass, -GAL.nave - .08, GAL.nave + .08, y - .08, y + .04, GAL.ret1 - .08, GAL.ret1 + .08); for (const s of [-1, 1]) b.bb(M.brass, s * GAL.nave - .08, s * GAL.nave + .08, y - .08, y + .04, GAL.ret0, GAL.ret1); }
  // sun shafts from the lantern's south glazing: soft additive sheets along the sun's line
  const shaft = canvasTex(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,230,189,.9)'); g.addColorStop(1, 'rgba(255,230,189,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); const g2 = c.createLinearGradient(0, 0, w, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g2; c.fillRect(0, 0, w, h); }, { mips: false });
  const sm = new THREE.MeshBasicMaterial({ map: shaft, transparent: true, opacity: .09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let k = 0; k < 5; k++) { const x = -3 + k * 1.5, m = mesh(Z.group, new THREE.PlaneGeometry(1.2 + R(), 12), sm, x, H - 3.4, GAL.ret0 + 5.4, { cast: false, recv: false }); m.rotation.set(-1.27, .3, 0); ctx.noAO.push(m); ctx.noProbe.push(m); }
  // the decks: side galleries and two returns bridging the nave, walnut beneath, parquet on top, a brass fascia
  const deck = (x0, x1, z0, z1) => { b.bb(M.coffer, x0, x1, DT, DECK - .04, z0, z1).bb(M.deckFloor, x0, x1, DECK - .04, DECK, z0, z1); };
  for (const s of [-1, 1]) { const xa = s < 0 ? AB.x0 : S, xb = s < 0 ? -S : AB.x1; deck(xa, xb, AB.z0, AB.z1); }
  deck(-S, S, AB.z0, GAL.ret0); deck(-S, S, GAL.ret1, AB.z1);
  b.bb(M.brass, -S, S, DT - .05, DT + .1, GAL.ret0 - .02, GAL.ret0 + .06).bb(M.brass, -S, S, DT - .05, DT + .1, GAL.ret1 - .06, GAL.ret1 + .02);
  for (const s of [-1, 1]) b.bb(M.brass, s * S - .06, s * S + .06, DT - .05, DT + .1, GAL.ret0, GAL.ret1);
  // the book walls that carry them: shelves to the gallery, walnut pilasters every 2.4 m, a cornice
  for (const s of [-1, 1]) { const xa = s < 0 ? AB.x0 : S, xb = s < 0 ? -S : AB.x1; b.bb(M.books, xa, xb, 0, DT, AB.z0, AB.z1); b.bb(M.books, s < 0 ? -S : GAL.nave, s < 0 ? -GAL.nave : S, 0, DT, AB.z0, GAL.ret0).bb(M.books, s < 0 ? -S : GAL.nave, s < 0 ? -GAL.nave : S, 0, DT, GAL.ret1, AB.z1); }
  for (const s of [-1, 1]) {
    for (let z = GAL.ret0; z <= GAL.ret1 + .01; z += 2.4) b.box(M.woodDark, .2, DT, .24, s * (S - .06), DT / 2, z).box(M.brass, .24, .06, .28, s * (S - .06), DT - .5, z);
    for (let x = GAL.nave; x <= S + .01; x += 2.25) for (const z of [GAL.ret0, GAL.ret1]) b.box(M.woodDark, .24, DT, .2, s * x, DT / 2, z + (z === GAL.ret0 ? .06 : -.06));
    for (const z of [AB.z0 + 1, AB.z0 + 3, AB.z1 - 1, AB.z1 - 3]) b.box(M.woodDark, .2, DT, .24, s * (GAL.nave + .06), DT / 2, z);
    b.bb(M.woodDark, s < 0 ? -S - .12 : S - .02, s < 0 ? -S + .02 : S + .12, DT - .32, DT - .02, GAL.ret0, GAL.ret1).bb(M.woodDark, s < 0 ? -S : GAL.nave - .1, s < 0 ? -GAL.nave + .1 : S, DT - .32, DT - .02, GAL.ret0 - .02, GAL.ret0 + .12).bb(M.woodDark, s < 0 ? -S : GAL.nave - .1, s < 0 ? -GAL.nave + .1 : S, DT - .32, DT - .02, GAL.ret1 - .12, GAL.ret1 + .02);
  }
  // the stairs: twelve risers either side, rising outward along the south return to the galleries
  const run = (GAL.sx1 - GAL.sx0) / GAL.risers, rise = DECK / GAL.risers;
  for (const s of [-1, 1]) {
    for (let k = 0; k < GAL.risers; k++) { const xa = s * (GAL.sx0 + run * k), xb = s * (GAL.sx0 + run * (k + 1)), h = rise * (k + 1); b.bb(M.woodDark, Math.min(xa, xb), Math.max(xa, xb), 0, h - .04, GAL.ret0, GAL.sz1).bb(M.runner, Math.min(xa, xb), Math.max(xa, xb), h - .04, h, GAL.ret0 + .3, GAL.sz1 - .3).bb(M.brass, Math.min(xa, xb), Math.max(xa, xb), h - .045, h + .005, GAL.sz1 - .3, GAL.sz1 - .02); }
    b.bb(M.woodDark, s < 0 ? -S : GAL.sx1, s < 0 ? -GAL.sx1 : S, 0, DECK - .04, GAL.ret0, GAL.sz1).bb(M.deckFloor, s < 0 ? -S : GAL.sx1, s < 0 ? -GAL.sx1 : S, DECK - .04, DECK, GAL.ret0, GAL.sz1);
    rail(b, M, s * (GAL.sx0 - .2), GAL.sz1 - .06, s * GAL.sx1, GAL.sz1 - .06, .1, DECK); rail(b, M, s * GAL.sx1, GAL.sz1 - .06, s * S, GAL.sz1 - .06, DECK, DECK);
    rail(gb, M, s * S, GAL.sz1, s * S, GAL.ret1, DECK, DECK); rail(gb, M, s * S, GAL.ret1 + .04, s * GAL.nave, GAL.ret1 + .04, DECK, DECK);
    rail(gb, M, s * GAL.sx1, GAL.ret0 - .04, s * GAL.nave, GAL.ret0 - .04, DECK, DECK);
  }
  rail(gb, M, -GAL.nave, GAL.ret1 + .04, GAL.nave, GAL.ret1 + .04, DECK, DECK); rail(gb, M, -GAL.nave, GAL.ret0 - .04, GAL.nave, GAL.ret0 - .04, DECK, DECK);
  // shelves to the ceiling round the upper deck, a rail for the ladders, walnut above
  const CH = 3.3, CT = DECK + CH;
  for (const s of [-1, 1]) {
    for (const [z0, z1] of [[AB.z0, 18.6], [22.2, AB.z1]]) gb.bb(M.books, s < 0 ? AB.x0 : AB.x1 - .45, s < 0 ? AB.x0 + .45 : AB.x1, DECK, CT, z0, z1);
    gb.bb(M.woodDark, s < 0 ? AB.x0 : AB.x1 - .6, s < 0 ? AB.x0 + .6 : AB.x1, CT, CT + .22, AB.z0, AB.z1).bb(M.brass, s < 0 ? AB.x0 + .5 : AB.x1 - .54, s < 0 ? AB.x0 + .54 : AB.x1 - .5, CT - .06, CT - .02, AB.z0, AB.z1);
    gb.bb(M.books2, -S - 5 + (s > 0 ? 0 : 0), S + 5, DECK, CT, s < 0 ? AB.z0 : AB.z1 - .45, s < 0 ? AB.z0 + .45 : AB.z1).bb(M.woodDark, AB.x0, AB.x1, CT, CT + .22, s < 0 ? AB.z0 : AB.z1 - .6, s < 0 ? AB.z0 + .6 : AB.z1);
    for (let z = AB.z0 + 2.4; z < AB.z1 - 1; z += 2.4) if (z < 18.3 || z > 22.5) gb.box(M.woodDark, .52, CH, .12, s * (AB.x1 - .26), DECK + CH / 2, z);
    for (let x = -16.8; x < 17; x += 2.4) for (const zz of [AB.z0 + .26, AB.z1 - .26]) gb.box(M.woodDark, .12, CH, .52, x, DECK + CH / 2, zz);
    for (const z of [18.75, 22.05]) gb.box(M.woodDark, .6, 3.3, .3, s * (AB.x1 - .3), DECK + 1.65, z);
    for (const z of [14, 26.8]) P.sconce(ctx, gb, s * (AB.x1 - .5), DECK + 4.4, z, -s * Math.PI / 2, { i: 5, c: LAMP, cup: M.brass });
  }
  // ground floor: a runner up the nave, the four frames, reading tables with green lamps, the globe, the archivist's desk
  P.rug(ctx, Z, M.runner, 0, (AB.z0 + AB.z1) / 2, 2.4, AB.z1 - AB.z0 - .2);
  SECTIONS.forEach((s, i) => frame(ctx, Z, M, s, i));
  for (const sx of [-1, 1]) for (const z of [17.4, 23.8]) {
    const x = sx * 8.4, g = P.grp(Z.group, x, 0, z), tb = new Builder(g);
    tb.box(M.wood, 2.3, .07, 1.05, 0, .76, 0).box(M.woodDark, 2.2, .1, .95, 0, .68, 0).box(M.leather, 1.6, .005, .62, 0, .8, 0);
    for (const ax of [-1, 1]) for (const az of [-1, 1]) tb.cyl(M.woodDark, .045, .7, ax * 1, .35, az * .4, { seg: 10, r2: .03 });
    bankLamp(tb, M, -.6, .795, -.2); bankLamp(tb, M, .6, .795, -.2);
    for (let k = 0; k < 3; k++) P.books(ctx, tb, R, -.1 + k * .35, .8, .15, 1 + (k % 2));
    tb.box(M.paper, .44, .01, .3, .2, .81, .05, { ry: .2 }).box(M.paper, .44, .01, .3, -.22, .81, .02, { ry: -.15 });
    tb.finish(); P.block(ctx, x, z, 0, 2.3, .7);
    for (const az of [-1, 1]) chair(ctx, Z, M, x + (R() - .5) * .4, z + az * .85, az > 0 ? Math.PI : 0);
  }
  ctx.loadModel('globe', { parent: Z.group, h: 1.6, pos: [-8.4, 0, 20.6], ry: .5, envI: 1.3 }).catch(() => { const fb = new Builder(Z.group); fb.geo(L.pBlue, new THREE.SphereGeometry(.55, 32, 20), -8.4, 1.05, 20.6).cyl(M.woodDark, .3, .5, -8.4, .25, 20.6, { seg: 16 }); fb.finish(); });
  ctx.blocks.push([-8.4, 0, 20.6, .8]);
  const stars = new THREE.BufferGeometry(), sp = [];
  for (let k = 0; k < 140; k++) { const a = R() * TAU, r = 1 + R() * .7, y = .4 + R() * 1.8; sp.push(-8.4 + Math.cos(a) * r, y, 20.6 + Math.sin(a) * r); }
  stars.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starPts = new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffe9b8, size: .035, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false })); Z.group.add(starPts); ctx.noAO.push(starPts); ctx.noProbe.push(starPts);
  Z.tick.push(t => { starPts.rotation.y = t * .05; starPts.position.set(-8.4 * (1 - Math.cos(t * .05)) - 20.6 * Math.sin(t * .05), 0, 20.6 * (1 - Math.cos(t * .05)) + 8.4 * Math.sin(t * .05)); });
  hot(ctx, 'hall', Z.group, [1.8, 2, 1.8], [-8.4, 1, 20.6], 'Turn the globe', () => ctx.act.card({ accent: ACCH, kicker: 'Where the work was done', title: 'The celestial globe', sub: 'Every station on it, and every place on the page', stack: [], lines: PAGE_ROLES.map(r => `${r.org} · ${r.where}`) }), 6, [0, 1.9, 0]);
  deskAndTrail(ctx, Z, M);
  for (const s of [-1, 1]) { P.armchair(ctx, Z, s * 10.8, 25.6, s < 0 ? Math.PI * .75 : -Math.PI * .75, { mat: PM.oxblood, base: M.woodDark }); scrollRack(ctx, Z, M, s * 12.45, 19.2, -s * Math.PI / 2); scrollRack(ctx, Z, M, s * 12.45, 22.2, -s * Math.PI / 2); }
  // two chandeliers from the lantern's frame
  for (const z of [17.4, 23.4]) {
    const y = 7.1; b.cyl(M.brass, .015, H - y, 0, (H + y) / 2, z, { seg: 6, cast: false }).geo(M.brass, new THREE.TorusGeometry(1.1, .045, 8, 48), 0, y, z, { rx: Math.PI / 2 }).geo(M.brass, new THREE.TorusGeometry(.6, .035, 8, 36), 0, y + .45, z, { rx: Math.PI / 2 }).geo(M.brass, new THREE.SphereGeometry(.16, 14, 10), 0, y - .2, z);
    for (let k = 0; k < 4; k++) b.cyl(M.brass, .01, 1.15, Math.cos(k * TAU / 4) * .55, y + .3, z + Math.sin(k * TAU / 4) * .55, { rz: Math.PI / 2, ry: -k * TAU / 4, seg: 6, cast: false });
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12, r = k % 2 ? 1.1 : .6, yy = k % 2 ? y : y + .45; b.cyl(M.wax, .02, .16, Math.cos(a) * r, yy + .1, z + Math.sin(a) * r, { seg: 8, cast: false }).geo(glow(CANDLE, 9), new THREE.SphereGeometry(.024, 8, 6), Math.cos(a) * r, yy + .21, z + Math.sin(a) * r, { cast: false }); }
  }
  b.finish(); gb.finish();
  floating(ctx, Z, M, R); flock(ctx, Z, M); ladders(ctx, ZG, M);
  // the galleries: special collections on plinths, the two seals on the armchairs at the south ends
  const GD = P.grp(ZG.group, 0, DECK, 0), GZ = { name: 'gallery', group: GD };
  const pieces = [['An owl, in bronze', 'Harry Potter', -15.4, 17.2, 'owl'], ['A gold doubloon', 'Pirates of the Caribbean', -15.4, 25, 'coin'], ['A plain gold ring', 'The Lord of the Rings', -8.6, 28.6, 'ring'],
    ['A swirl of green light', 'Rick and Morty', 15.4, 17.2, 'portal'], ['A pair of tabla', 'Indian classical music', 15.4, 25, 'tabla'], ['A pocket globe', 'Travel', 8.6, 28.6, 'earth']];
  await onDeck(ctx, async () => {
    for (const [title, world, x, z, kind] of pieces) await plinth(ctx, GZ, M, x, z, title, WORLDS.find(w => w[0] === world), kind);
    for (const s of [-1, 1]) { P.armchair(ctx, GZ, s * 15.6, 12.2, 0, { mat: PM.oxblood, base: M.woodDark }); seal(ctx, 'gallery', GD, [s * 15.6, .52, 12.25], s < 0 ? 'school' : 'skills'); }
  });
  nameSign(ctx, ZG, AB.x0 + .07, DECK + 3.9, 20.4, Math.PI / 2, 3.4, .7, 'The stacks', 'And the vault beyond', ACCH);
  nameSign(ctx, ZG, AB.x1 - .07, DECK + 3.9, 20.4, -Math.PI / 2, 3.4, .7, 'The print room', 'The press, the lectern', ACCH);
  nameSign(ctx, Z, 0, 3.05, GAL.ret1 + .08, 0, 4.2, .62, 'The Résumé screen', 'Straight on', ACCH);
  nameSign(ctx, Z, 0, 8.6, AB.z1 - .5, Math.PI, 9, 1.5, 'The archive', 'One page, as a PDF', ACCH);
  // light: the ground floor and the upper deck have a rig each
  Z.rig = {
    spots: [spot([-6, 10.8, 20.6], [-8.4, 0, 20.6], 1100, { c: LAMP, a: .75, pen: .8, d: 16 }), spot([6, 10.8, 20.6], [8.4, 0, 20.6], 1100, { c: LAMP, a: .75, pen: .8, d: 16 }), spot([0, 10.8, 15], [0, 0, 18.2], 700, { c: 0xffe6bd, a: .8, d: 14 }), spot([0, 10.8, 26], [0, 0, 22.6], 700, { c: 0xffe6bd, a: .8, d: 14 })],
    points: [point([0, 6.8, 17.4], 110, { c: CANDLE, d: 15 }), point([0, 6.8, 23.4], 110, { c: CANDLE, d: 15 }), point([-8.4, 1.3, 17.4], 10, { c: GREEN, d: 4 }), point([8.4, 1.7, 20.6], 22, { c: LAMP, d: 6 })],
  };
  ZG.rig = {
    spots: [spot([-12, 10.8, 20.4], [-17.6, DECK + 1.2, 20.4], 1000, { c: LAMP, a: .95, d: 16 }), spot([12, 10.8, 20.4], [17.6, DECK + 1.2, 20.4], 1000, { c: LAMP, a: .95, d: 16 }), spot([0, 10.8, 14], [0, DECK + 1, 10.8], 700, { c: LAMP, a: 1.1, d: 14 }), spot([0, 10.8, 26.8], [0, DECK + 1, 30], 700, { c: LAMP, a: 1.1, d: 14 })],
    points: [point([0, 6.8, 17.4], 110, { c: CANDLE, d: 15 }), point([0, 6.8, 23.4], 110, { c: CANDLE, d: 15 }), point([-15.5, DECK + 3, 13], 30, { c: LAMP, d: 8 }), point([15.5, DECK + 3, 13], 30, { c: LAMP, d: 8 })],
  };
}

/** A reading chair. */
function chair(ctx, Z, M, x, z, ry) {
  const g = P.grp(Z.group, x, 0, z, ry), b = new Builder(g);
  b.box(M.leather, .46, .07, .44, 0, .46, 0, { round: .02 }).box(M.woodDark, .46, .5, .05, 0, .78, -.22, { rx: -.08 }).box(M.leather, .38, .34, .03, 0, .8, -.19, { rx: -.08, round: .01 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(M.woodDark, .022, .44, sx * .19, .22, sz * .18, { seg: 8 });
  b.finish(); ctx.blocks.push([x, 0, z, .3]);
}
/** A standing frame for one section of the résumé, turned to the nave. */
function frame(ctx, Z, M, s, i) {
  const [x, z] = s.at, side = Math.sign(x), g = P.grp(Z.group, x, 0, z, side < 0 ? Math.PI / 2 : -Math.PI / 2), b = new Builder(g), w = 1.7, h = 2.2;
  b.box(M.woodDark, w + .22, h + .22, .1, 0, 1.75, 0).box(M.brass, w + .3, .05, .14, 0, 1.75 + h / 2 + .13, 0).box(M.brass, w + .3, .05, .14, 0, 1.75 - h / 2 - .13, 0);
  for (const sx of [-1, 1]) b.box(M.woodDark, .08, .62, .08, sx * (w / 2 - .1), .31, 0).box(M.woodDark, .08, .05, .7, sx * (w / 2 - .1), .03, 0);
  b.cyl(M.brass, .01, .45, 0, 3.3, -.15, { rx: .6, seg: 6, cast: false }).cyl(M.ink, .08, .12, 0, 3.12, .18, { rx: -1.1, seg: 14 }).cyl(glow(LAMP, 5), .07, .01, 0, 3.08, .22, { rx: -1.1, seg: 14, cast: false });
  b.finish();
  const t = canvasTex(1024, Math.round(1024 * h / w), (c, cw, ch) => drawPanel(c, cw, ch, { kicker: `The résumé · ${i + 1} of 4`, title: s.title, lines: s.lines, accent: s.accent, light: true, body: .04, foot: 'TILAKPATELL.COM/RESUME' }));
  mesh(g, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .74, metalness: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .06 }), 0, 1.75, .056, { cast: false });
  ctx.blocks.push([x, 0, z, .62]);
  hot(ctx, 'hall', g, [w, h, .4], [0, 1.75, .2], `Read the frame: ${s.title}`, () => ctx.act.card(sectionCard(s, i)), 7, [0, 3.2, 0]);
}
/** A rack of scrolls: a walnut frame of round pigeonholes. */
function scrollRack(ctx, Z, M, x, z, ry) {
  const g = P.grp(Z.group, x, 0, z, ry), b = new Builder(g), R = rng(Math.round(x * 7 + z));
  b.box(M.woodDark, 1.5, 2.1, .5, 0, 1.05, -.02).box(M.wood, 1.56, .06, .54, 0, 2.13, -.02);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { const px = -.6 + c * .24, py = .32 + r * .3; b.cyl(M.ink, .1, .02, px, py, .23, { rx: Math.PI / 2, seg: 14, cast: false }); if (R() < .8) b.cyl(R() < .5 ? M.paper : ctx.L.pSand, .075, .46, px, py, .2, { rx: Math.PI / 2, seg: 12 }).cyl(M.brass, .08, .02, px, py, .43 + R() * .03, { rx: Math.PI / 2, seg: 12, cast: false }); }
  b.finish(); P.block(ctx, x, z, ry, 1.5, .4);
}
/** Forty candles that float in the void and bob. */
function floating(ctx, Z, M, R) {
  const n = 40, wax = new THREE.InstancedMesh(new THREE.CylinderGeometry(.022, .024, .2, 8), M.wax, n), fl = new THREE.InstancedMesh(new THREE.SphereGeometry(.022, 8, 6), glow(CANDLE, 10), n), pos = [], o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { let x, z; do { x = (R() * 2 - 1) * 11.5; z = 14.8 + R() * 11.2; } while (Math.abs(x) < 1.6 && (Math.abs(z - 17.4) < 1.6 || Math.abs(z - 23.4) < 1.6)); pos.push([x, i < 14 ? 5.6 + R() * .8 : 7.6 + R() * 2, z, R() * TAU]); }
  wax.castShadow = false; fl.castShadow = false; Z.group.add(wax, fl); ctx.noAO.push(wax, fl);
  Z.tick.push(t => { pos.forEach(([x, y, z, ph], i) => { const yy = y + Math.sin(t * .7 + ph) * .08; o.position.set(x, yy, z); o.updateMatrix(); wax.setMatrixAt(i, o.matrix); o.position.y = yy + .12; o.scale.setScalar(.85 + .25 * Math.sin(t * 9 + ph * 3)); o.updateMatrix(); fl.setMatrixAt(i, o.matrix); o.scale.setScalar(1); }); wax.instanceMatrix.needsUpdate = fl.instanceMatrix.needsUpdate = true; });
}
/** A flock of books turning in the void, opening and closing; it dips toward you when you stand on the gallery. */
function flock(ctx, Z, M) {
  const L = ctx.L, n = 18, books = [], cols = [0x5c1a1a, 0x1d2c4a, 0x1f3d2e, 0x6b4a2a, 0x3d2a4a, 0x7a2f1f], g = new THREE.Group(); Z.group.add(g);
  for (let i = 0; i < n; i++) {
    const bk = new THREE.Group(), cover = L.plain({ color: cols[i % cols.length], metalness: 0, roughness: .45 }, 1), halves = [];
    for (const s of [-1, 1]) { const h = new THREE.Group(); mesh(h, new THREE.BoxGeometry(.16, .012, .24), cover, s * .08, 0, 0, { cast: false }); mesh(h, new THREE.BoxGeometry(.15, .016, .225), M.paper, s * .075, s > 0 ? -.014 : -.014, 0, { cast: false }); bk.add(h); halves.push(h); }
    g.add(bk); books.push({ bk, halves, a: i / n * TAU, r: 3.4 + (i % 3) * 1.1, y: 8.3 + (i % 4) * .35, sp: .1 + (i % 5) * .012, ph: i * 1.7 });
  }
  const cam = new THREE.Vector3();
  Z.tick.push(t => { ctx.camera.getWorldPosition(cam); const up = cam.y > DECK + 1 ? 1 : 0;
    for (const B of books) { const a = B.a + t * B.sp, x = Math.cos(a) * B.r * 1.9, z = 20.4 + Math.sin(a) * B.r, d = Math.hypot(cam.x - x, cam.z - z), dip = up * Math.max(0, 1 - d / 8) * 1.2;
      B.bk.position.set(x, B.y - dip + Math.sin(t * .9 + B.ph) * .2, z); B.bk.rotation.set(.25 * Math.sin(t + B.ph), -a, .2); const op = .45 + .5 * Math.sin(t * 2.4 + B.ph); B.halves[0].rotation.z = op; B.halves[1].rotation.z = -op; } });
}
/** Rolling ladders on the upper shelves: they keep level with you, and wander when you are away. */
function ladders(ctx, ZG, M) {
  const L = [], cam = new THREE.Vector3();
  for (const s of [-1, 1]) {
    const g = new THREE.Group(), b = new Builder(g); ZG.group.add(g);
    for (const sx of [-1, 1]) b.box(M.woodDark, .05, 3.5, .06, 0, DECK + 1.72, sx * .24, { rz: s * .13 });
    for (let k = 0; k < 10; k++) b.cyl(M.brass, .014, .48, s * (k * .033 - .16), DECK + .25 + k * .33, 0, { rx: Math.PI / 2, seg: 6 });
    for (const sx of [-1, 1]) b.cyl(M.brass, .04, .03, -s * .2, DECK + .04, sx * .24, { rz: Math.PI / 2, seg: 12 });
    b.finish(); g.position.x = s * (AB.x1 - .9); L.push({ g, s, z: 14 + s * 2, v: 0 });
  }
  for (const s of [-1, 1]) { const b = new Builder(ZG.group); b.box(M.brass, .04, .04, AB.z1 - AB.z0, s * (AB.x1 - .52), DECK + 3.4, (AB.z0 + AB.z1) / 2); b.finish(); }
  ZG.tick.push((t, dt = .016) => { ctx.camera.getWorldPosition(cam);
    for (const l of L) { const near = cam.y > DECK + .9 && Math.abs(cam.x - l.g.position.x) < 6, want = near ? clamp(cam.z + l.s * .8, AB.z0 + 1, AB.z1 - 1) : 20.4 + Math.sin(t * .11 + l.s) * 8.5;
      l.z += clamp(want - l.z, -1.6 * dt, 1.6 * dt); l.g.position.z = (l.z > 18.2 && l.z < 22.6) ? (l.z < 20.4 ? 18.2 : 22.6) : l.z; } });
}
/** A special collection: a piece on a plinth, from one of the worlds on the universe map. */
async function plinth(ctx, Z, M, x, z, title, world, kind) {
  const L = ctx.L, g = P.grp(Z.group, x, 0, z), b = new Builder(g), acc = world ? world[2] : ACCH;
  b.box(M.stone, .62, .08, .62, 0, .04, 0).box(M.woodDark, .5, 1.02, .5, 0, .59, 0).box(M.brass, .58, .04, .58, 0, 1.12, 0).box(M.stone, .56, .03, .56, 0, 1.155, 0);
  const y = 1.17;
  if (kind === 'coin') { b.box(L.blackGloss, .3, .04, .3, 0, y + .02, 0); b.cyl(L.gold, .09, .012, 0, y + .14, 0, { rx: 1.2, seg: 32 }).box(M.brass, .02, .08, .02, 0, y + .08, -.02); }
  else if (kind === 'ring') { b.box(L.blackGloss, .2, .06, .2, 0, y + .03, 0); b.geo(L.gold, new THREE.TorusGeometry(.05, .012, 12, 40), 0, y + .12, 0, { rx: .2 }); }
  else if (kind === 'portal') { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x58ff7a).multiplyScalar(2.4), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); b.cyl(M.iron, .06, .3, 0, y + .15, 0, { seg: 12 }); b.finish(); const d = mesh(g, new THREE.TorusGeometry(.16, .03, 10, 48), m, 0, y + .5, 0, { cast: false }); const d2 = mesh(g, new THREE.CircleGeometry(.14, 40), m.clone(), 0, y + .5, 0, { cast: false }); d2.material.opacity = .3; ctx.noAO.push(d, d2); ctx.zones.gallery.tick.push(t => { d.rotation.z = t * 1.7; d2.rotation.z = -t; d.scale.setScalar(1 + .05 * Math.sin(t * 3)); }); }
  else if (kind === 'tabla') { b.geo(L.walnut, new THREE.CylinderGeometry(.07, .085, .2, 24), -.08, y + .1, 0).geo(L.copper, new THREE.SphereGeometry(.11, 24, 14, 0, TAU, Math.PI * .35, Math.PI * .65), .09, y + .1, 0).cyl(M.leather, .07, .01, -.08, y + .205, 0, { seg: 24 }).cyl(M.ink, .03, .004, -.08, y + .212, 0, { seg: 16 }); }
  else if (kind === 'earth') { b.cyl(M.brass, .015, .16, 0, y + .08, 0, { seg: 8 }).geo(L.pBlue, new THREE.SphereGeometry(.12, 28, 18), 0, y + .3, 0).geo(M.brass, new THREE.TorusGeometry(.14, .006, 6, 40), 0, y + .3, 0, { ry: Math.PI / 2 }); }
  if (kind === 'owl') await ctx.loadModel('owl', { parent: g, h: .5, pos: [0, y, 0], envI: 1.3 }).catch(() => b.geo(M.brass, new THREE.SphereGeometry(.12, 16, 12), 0, y + .2, 0));
  if (kind !== 'portal') b.finish();
  const lab = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#f0e8d6'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2420'; c.font = `700 26px ${FONT_D}`; c.fillText(title, 12, 36, w - 24); c.fillStyle = '#7a5d3c'; c.font = `500 18px ${FONT_M}`; c.fillText((world ? world[1] : '').toUpperCase(), 12, 70, w - 24); });
  mesh(g, new THREE.PlaneGeometry(.36, .135), new THREE.MeshStandardMaterial({ map: lab, roughness: .7 }), 0, .9, .252, { cast: false });
  ctx.blocks.push([x, 0, z, .45]);
  hot(ctx, 'gallery', g, [.8, 1.8, .8], [0, .9, 0], `Read: ${title.toLowerCase()}`, () => ctx.act.card({ accent: acc, kicker: 'Special collections', title, sub: world ? `${world[0]} · ${world[1]}` : '', stack: [], lines: [world ? `Its world is on the universe map: ${world[1]}, one of thirteen beyond the home system.` : ''] }), 5, [0, 1.85, 0]);
}

// ------------------------------------------------------------------ the archivist's desk, and the lamps that lead to an answer
const ASKS = [
  { q: 'Where has he worked?', a: 'The Experience frame, by the nave. Follow the lamps.', path: [[6.4, 20.6], [2.4, 20.2], [-2.4, 18.4], [-3.8, 18.2]] },
  { q: 'What has he built?', a: 'The Projects frame, across the nave. Follow the lamps.', path: [[6.4, 20.6], [5, 19.2], [3.8, 18.2]] },
  { q: 'Where did he study?', a: 'The Education frame, nearer the screen. Follow the lamps.', path: [[6.4, 20.6], [2, 21.6], [-3.8, 22.6]] },
  { q: 'What does he work in?', a: 'The Skills frame, by the stairs. Follow the lamps.', path: [[6.4, 20.6], [5, 21.8], [3.8, 22.6]] },
  { q: 'Is there a copy of the whole of it?', a: 'Under glass, in the vault, up the stairs and through the stacks. Its door opens to the four seals. Follow the lamps.', path: [[6.4, 20.6], [1, 18.4], [-3.4, 15.3], [-4.6, 15.2], [-12.6, 15.2], [-15.4, 15.7], [-15.4, 20.4], [-21, 20.4], [-30.3, 20.4], [-30.3, 29.6]] },
  { q: 'Can I take one away?', a: 'The press prints one: up the stairs, through the east gallery. Follow the lamps.', path: [[6.4, 20.6], [4.2, 17.6], [4.6, 15.2], [12.6, 15.2], [15.4, 15.7], [15.4, 20.4], [20.6, 20.4], [27.4, 20.4]] },
];
function deskAndTrail(ctx, Z, M) {
  const g = P.grp(Z.group, 8.4, 0, 20.6, -Math.PI / 2), b = new Builder(g), R = rng(19);
  // a curved walnut counter open to the wall, a brass bell, a card index, a lamp
  b.geo(M.woodDark, new THREE.CylinderGeometry(1.25, 1.25, 1.0, 40, 1, true, -Math.PI / 2, Math.PI), 0, .5, 0, { cast: true }).geo(M.wood, new THREE.CylinderGeometry(1.05, 1.05, 1.0, 40, 1, true, -Math.PI / 2, Math.PI), 0, .5, 0);
  b.geo(M.wood, new THREE.RingGeometry(1.0, 1.32, 40, 1, -Math.PI / 2 + Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), 0, 1.03, 0).geo(M.brass, new THREE.TorusGeometry(1.32, .02, 6, 40, Math.PI), 0, 1.03, 0, { rx: Math.PI / 2 });
  b.geo(M.brass, new THREE.SphereGeometry(.06, 16, 10, 0, TAU, 0, Math.PI / 2), .3, 1.05, .95).box(M.woodDark, .4, .18, .3, -.4, 1.12, .95).box(M.paper, .34, .02, .26, -.4, 1.22, .95);
  for (let k = 0; k < 12; k++) b.box(M.paper, .3, .12, .004, -.4, 1.24, .84 + k * .02, { rx: -.2 + R() * .1 });
  bankLamp(b, M, .9, 1.05, .45); b.box(M.paper, .5, .006, .36, .1, 1.04, 1.05, { ry: .1 });
  b.finish(); ctx.blocks.push([8.4, 0, 20.6, 1.4]);
  // the trail: small gold lamps 1.1 m apart along the way to the answer, laid in turn
  const N = 140, lm = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 10, 8), glow(0xffcf6a, 9), N), o = new THREE.Object3D(); lm.count = 0; lm.frustumCulled = false; ctx.scene.add(lm); ctx.noAO.push(lm); ctx.noProbe.push(lm);
  let pts = [], t0 = 0, end = null, live = false, which = null;
  const lay = k => { const path = ASKS[k].path; pts = []; let y = 0;
    for (let i = 0; i + 1 < path.length; i++) { const [x0, z0] = path[i], [x1, z1] = path[i + 1], len = Math.hypot(x1 - x0, z1 - z0); for (let d = i ? 0 : 1.1; d < len; d += 1.1) { const x = x0 + (x1 - x0) * d / len, z = z0 + (z1 - z0) * d / len; y = floorY(x, z, y); pts.push([x, y + .05, z]); } }
    const [ex, ez] = path[path.length - 1]; end = [ex, floorY(ex, ez, y), ez]; pts.push([end[0], end[1] + .05, end[2]]); lm.count = Math.min(N, pts.length); t0 = -1; live = true; which = k; };
  const cam = new THREE.Vector3();
  Z.tick.push(t => { if (!live) return; if (t0 < 0) t0 = t; const shown = Math.min(lm.count, Math.floor((t - t0) * 9) + 1);
    for (let i = 0; i < lm.count; i++) { const p = pts[i]; o.position.set(p[0], p[1] + .04 * Math.sin(t * 3 + i * .7), p[2]); o.scale.setScalar(i < shown ? .8 + .3 * Math.sin(t * 4 - i * .5) : .001); o.updateMatrix(); lm.setMatrixAt(i, o.matrix); }
    lm.instanceMatrix.needsUpdate = true;
    ctx.camera.getWorldPosition(cam);
    if (Math.hypot(cam.x - end[0], cam.z - end[2]) < 2 && Math.abs(cam.y - 1.75 - end[1]) < 1.5) { live = false; lm.count = 0; mark(ctx, 'ask'); ctx.act.toast(`Here: ${ASKS[which].a.split('.')[0].toLowerCase()}.`); } });
  const ask = k => { lay(k); ctx.act.card({ accent: ACCH, kicker: 'The archivist’s desk', title: ASKS[k].q, sub: 'The archivist answers', stack: [], lines: [ASKS[k].a], pick: ASKS.map((a, i) => [a.q, i === k ? 'Asked: the lamps are lit' : '', () => ask(i), ACCH, '']) }); };
  hot(ctx, 'hall', g, [2.8, 1.6, 2.8], [0, .8, .4], 'Ask the archivist', () => ctx.act.card({ accent: ACCH, kicker: 'What the archive holds', title: 'The archivist’s desk', sub: COUNTS, stack: [], lines: ['The four sections stand in frames along the reading room.', 'Up the stairs: the stacks and the vault to the west, the print room to the east.', 'Pick a question, and follow the lamps to the answer.'], pick: ASKS.map((a, i) => [a.q, '', () => ask(i), ACCH, '']) }), 7, [0, 1.7, .9]);
}

// ------------------------------------------------------------------ outside
function buildExterior(ctx, M) {
  const { L, zones } = ctx, Z = zones.ext, G = Z.group, b = new Builder(G), O = WT + CLAD, H = AB.h, R = rng(29);
  hull(ctx, { plate: M.plate, dark: M.plateDark, port: 0xffd9a0, portP: .14, accent: ACC, seed: 73, greeble: .35, keepOff: (x, z) => CLEAR(x, z) && Math.abs(x) < 25 && z < -60 });
  // the reading room's roof, cut for the lantern; the lantern lit from within, its brass frame and a plated cap
  const top = H + O, lx = GAL.nave + .1, z0 = GAL.ret0 - .1, z1 = GAL.ret1 + .1;
  b.bb(M.plate, AB.x0 - O, -lx, H + WT, top, AB.z0 - O, AB.z1 + O).bb(M.plate, lx, AB.x1 + O, H + WT, top, AB.z0 - O, AB.z1 + O).bb(M.plate, -lx, lx, H + WT, top, AB.z0 - O, z0).bb(M.plate, -lx, lx, H + WT, top, z1, AB.z1 + O);
  b.bb(M.plateDark, AB.x0 - O, AB.x1 + O, -1.6, -1.2, AB.z0 - O, AB.z1 + O);
  const LT = H + 2.8; b.bb(M.plateDark, -lx - .3, lx + .3, LT + .4, LT + .9, z0 - .3, z1 + .3).bb(M.plateBrass, -lx - .4, lx + .4, LT + .9, LT + 1.05, z0 - .4, z1 + .4);
  b.box(M.plateBrass, .3, .4, z1 - z0, 0, LT + 1.25, (z0 + z1) / 2);
  b.bb(M.plateBrass, -lx - .25, lx + .25, top, top + .25, z0 - .25, z1 + .25);
  // the stacks: a lit slit for every aisle on the west face, a brass cornice
  const wx = KB.x0 - O; for (let k = 0; k < 7; k++) { const z = 11.6 + k * 2.75; b.box(glow(0xffd9a0, 2.4), .05, 3.2, .5, wx - .02, DECK + 2.4, z, { cast: false }).box(M.plateBrass, .3, 3.6, .8, wx - .1, DECK + 2.4, z - .7); }
  b.bb(M.plateBrass, wx - .5, KB.x1, KB.y + KB.h + O, KB.y + KB.h + O + .3, KB.z0 - O, KB.z1 + O);
  // the vault: a plated drum and a low dome over the round room, four brass bands
  const vy = VB.y + VB.h + O, vr = 6.2; b.cyl(M.plateDark, vr, 2.4, VAULT.x, vy + 1.2, VAULT.z, { seg: 64, open: true }).geo(M.plate, new THREE.SphereGeometry(vr, 48, 12, 0, TAU, 0, Math.PI * .26), VAULT.x, vy + 2.4 - vr * Math.cos(Math.PI * .26), VAULT.z);
  for (const y of [.2, 1.2, 2.3]) b.geo(M.plateBrass, new THREE.TorusGeometry(vr + .05, .12, 6, 64), VAULT.x, vy + y, VAULT.z, { rx: Math.PI / 2 });
  for (let k = 0; k < 16; k++) { const a = k * TAU / 16; b.box(M.plateBrass, .3, 2.4, .3, VAULT.x + Math.cos(a) * (vr + .1), vy + 1.2, VAULT.z + Math.sin(a) * (vr + .1)); }
  // the print room: a chimney with a brass cap, and a lit band of windows over the press
  const py = PB.y + PB.h + O; b.box(M.plateDark, 1.6, 5.2, 1.6, 30.4, py + 2.6, 24).box(M.plateBrass, 2, .3, 2, 30.4, py + 5.3, 24).box(M.plateDark, 2.4, .4, 2.4, 30.4, py + 5.6, 24);
  for (let k = 0; k < 6; k++) b.box(glow(0xffe2b8, 2.6), .05, .9, 1.4, PB.x1 + O + .02, DECK + 3.2, 15.6 + k * 1.9, { cast: false });
  // the bay: the station's name over the mouth, beacons on the lip
  b.finish();
  const st = canvasTex(2048, 320, (c, w, h) => { c.fillStyle = '#0c0a12'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 200px ${FONT_D}`; c.fillText('R É S U M É', w / 2, h * .56 + 8, w - 120); c.font = `500 44px ${FONT_M}`; c.textAlign = 'left'; c.fillText('THE ARCHIVE', 60, 56); c.textAlign = 'right'; c.fillText('TP · STATION 04 OF 06', w - 60, 56); });
  mesh(G, new THREE.PlaneGeometry(30, 4.7), screenMat(st, 1.5, { transparent: false, side: THREE.FrontSide }), 0, BAY.mouth.y1 + 4.6, HB.z0 - O - .86, { ry: Math.PI, cast: false }).material.depthWrite = true;
  void R;
  Z.rig = { spots: zones.hangar.rig.spots.slice(), points: zones.hangar.rig.points.slice() };
}

export default {
  id: 'resume', name: 'Résumé', title: 'Tilak Patel · Résumé station', code: 'Résumé station · the archive',
  STOPS, ROLES: [], PROFILE: { links: PROFILE.links }, walk: [], hub: 'hangar', bay: BAY, floorY,
  preload: [
    ['Brushing brass and iron', ['brushed', 'paint', 'micro', 'fabric', 'cloth', 'planks']], ['Rolling hull plate', ['hull', 'plating', 'solar', 'foil']], ['Panelling the archive in walnut', ['rWalnut', 'rCoffer', 'rHull']],
    ['Laying parquet and slate', ['rParquet', 'rSlate']], ['Shelving the books', ['rBooks', 'rBooks2']], ['Fitting out the stacks and the vault', ['rStack', 'rVault', 'rStone']], ['Tiling the print room', ['rTile']], ['Padding the screen room', ['rPad', 'rRunner', 'ceil']], ['Crating the bay', ['crate', 'hazard']],
  ],
  zones(Zone) {
    const Z = {}, z = (k, B, probe, o, h) => { Z[k] = new Zone(k, [B.x0, B.y || 0, B.z0], [B.x1, (B.y || 0) + (h || B.h), B.z1], probe, o); };
    z('hangar', HB, [0, 9, -40], { exposure: 1.15 }); z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.15 }); z('hall', AB, [0, 2.4, 20.4], { exposure: 1.25, envIntensity: 1.4 }, AB.h + 2.8);
    Z.gallery = new Zone('gallery', [AB.x0, 0, AB.z0], [AB.x1, AB.h + 2.8, AB.z1], [-15.4, DECK + 1.8, 20.4], { exposure: 1.25, envIntensity: 1.4 });
    Z.gallery.contains = (p, pad = 0) => p.x > AB.x0 - pad && p.x < AB.x1 + pad && p.z > AB.z0 - pad && p.z < AB.z1 + pad && p.y > DECK + .9 && p.y < AB.h + 2.8;
    z('stacks', KB, [-26, DECK + 2.6, 20.4], { exposure: 1.25 }); z('vault', VB, [VAULT.x, DECK + 2.2, VAULT.z - 2], { exposure: 1.3 }); z('print', PB, [24.4, DECK + 2.4, 20.4], { exposure: 1.2 }); z('screen', SB, [0, 4.2, 37.6], { exposure: 1.25 });
    Z.ext = new Zone('ext', [-900, -900, -900], [900, 900, 900], [0, 90, -200], { exposure: .8, envIntensity: 2.4 }); Z.ext.contains = () => false;
    return Z;
  },
  zoneOrder: ['lobby', 'gallery', 'hall', 'stacks', 'vault', 'print', 'screen', 'hangar'],
  sun: { center: [-2, 6, -30], bounds: [[-44, 38], [-6, 28], [-107, 46]] },
  orbit: { tgt: [-2, 6, -34], az: -.62, el: .34, r: 200, min: 130, max: 420, ell: [70, 44, 112] },
  outside: p => p.z < -106.5 || p.y > 40 || p.x < -44 || p.x > 38 || p.z > 46,
  door: [[0, 8, -60], [0, 8, -104], [0, 8, -150]],
  farZones: ['hangar', 'hall'],
  async build(ctx, step) {
    const M = surfaces(ctx);
    await step(.38, 'Opening the bay to true size');
    buildSky(ctx, { planetDir: [.58, -.36, .73] }); buildHangar(ctx, M); buildLobby(ctx, M);
    await step(.42, 'Raising the reading room, two decks tall'); await buildHall(ctx, M); await tick();
    await step(.48, 'Shelving the stacks'); await onDeck(ctx, () => buildStacks(ctx, M)); await tick();
    await step(.51, 'Hanging the vault door'); await onDeck(ctx, () => buildVault(ctx, M)); await tick();
    await step(.54, 'Inking the press'); await onDeck(ctx, () => buildPrint(ctx, M)); await tick();
    await step(.56, 'Hanging the screen'); buildScreen(ctx, M); await tick();
    await step(.58, 'Plating the hull'); buildExterior(ctx, M);
    const pad = BAY.pads[0], si = BAY.standIn;
    await ctx.loadShip({ zone: 'hangar', pos: [pad.centre[0], 0, pad.centre[1]], ry: si.ry, len: si.len }).catch(e => console.warn('ship model unavailable', e));
    if (ctx.ship) { const [cx, cz] = pad.centre, views = [[[16, 3, -40], [0, 4, -64]], [[-24, 5, -70], [0, 4, -66]], [[6, 14, -100], [0, 3, -66]]]; let vi = 0;
      hot(ctx, 'hangar', ctx.zones.hangar.group, [27, 9, 36], [cx, 4.5, cz], 'Inspect the hull on pad 01', () => { const v = views[vi++ % views.length]; ctx.act.fly(v[0], v[1]); }, 40, [0, 9.4, 0]); }
    markers(ctx);
  },
};
void PDF; void PAGE; void GOLD;
