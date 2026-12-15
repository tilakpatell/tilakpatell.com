// Terminal station, "the core": a true-size bay, the lobby, and the server hall: sixty racks in six rows, face to face over
// three cold aisles and back to back over two hot ones shut under amber glass, the Terminal screen straight down the middle.
// The core chamber, the operator's den, the cooling plant and the screen are in terminal_wings.js.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU } from '../kit.js';
import { canvasTex, paintDecal, FONT_D, FONT_M, rng } from '../tex.js';
import '../tex3.js';
import { buildSky } from '../world.js';
import { room, hull, field, bay, panel, nameSign, departures, markers, spot, point, decal, T as WT, CLAD } from '../shell.js';
import * as P from '../props.js';
import { PROFILE } from '../content.js';
import { ACC, ACCH, GREEN, AMBER, COOL, RED, HB, LB, TB, KB, DB, PB, SB, CORE, CROSS, ROWS, RACK, RUNS, HOT, BREAKERS, BAY, CLEAR, walkMask, door, hole, surfaces, SHELL, TODO, todoLines, mark, throwBreaker, isThrown, whenCore, readLog } from './terminal_plan.js';
import { buildCore, buildDen, buildPlant, buildScreen, coreState } from './terminal_wings.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const J = [0, 1.75, 12.4], D1 = [0, 1.75, .6], D2 = [0, 1.75, 9.8], CJ = [0, 1.75, 22.4];
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

const STOPS = [
  { id: 'hangar', zone: 'hangar', label: 'Hangar', kicker: 'Terminal station · the core', title: 'Hangar bay', accent: ACCH, stack: ['Pad 01 · freighters', 'Pads 02, 03 · fighters'],
    lines: ['A bay at true size: a 50 m mouth, 72 m by 104 m of deck, 24 m to the trusses. The hull on pad 01 is 35 m long; the figure beside it is 1.8 m.', 'Through the lobby: the server hall, and the core beyond it.'],
    here: 'The departures board on the left wall lists the six stations.', p: [11.5, 1.75, -34], look: [0, 4.5, -64], via: [[6, 1.9, -12], [0, 1.9, -2.2], D1, [0, 1.75, 5.2], D2, J] },
  { id: 'lobby', zone: 'lobby', label: 'Lobby', kicker: 'Between the bay and the server hall', title: 'Lobby', accent: ACCH, stack: ['Directory', 'Things to do'],
    lines: ['The directory on the left names every room of the core and takes you to it. The board on the right lists five things to do here.'], here: 'Straight on for the server hall.', p: [2.2, 1.75, 2.6], look: [-6, 2.4, 5.6], via: [D2, J] },
  { id: 'hall', zone: 'hall', label: 'Server hall', kicker: 'The server hall · 36 m by 24 m', title: 'The server hall', accent: ACCH, stack: ['60 racks', '3 cold aisles', '2 hot aisles'],
    lines: ['Sixty racks in six rows: face to face across the cold aisles, back to back across the hot ones, shut in under amber glass.', 'The middle aisle is cold and clear: the Terminal screen is straight down it. Three breakers on the walls bring the core up.'],
    here: 'The core is west, through the door on the middle cross aisle. The den and the plant are east.', p: [-1.2, 1.75, 12.8], look: [0, 2.4, 34.4], via: [J] },
  { id: 'rack', zone: 'hall', label: 'Rack 07', kicker: 'The rack nearest the lobby door', title: 'Rack 07', accent: ACCH, stack: ['uptime 99.98%'],
    lines: ['What the shell runs on, in a manner of speaking.'], here: 'Use the rack on your left.', p: [-1.4, 1.75, 13.4], look: [-3.6, 1.3, 12.6], via: [J] },
  { id: 'core', zone: 'core', label: 'Core chamber', kicker: 'West of the hall · 28 m across', title: 'The core chamber', accent: ACCH, stack: ['The core', 'The well, 26 m deep'],
    lines: ['A ring of deck round a square well, and a bridge out to the core: every fact on this site lives once, as data, and is read from here.', 'Until the three breakers are in, it runs at a sixth.'],
    here: 'Cross the bridge to the core.', p: [-22.2, 1.75, 21], look: [-33.2, 6, 22.4], via: [[-20.4, 1.75, 22.4], [-17, 1.75, 22.4], [-3, 1.75, 22.4], CJ, J] },
  { id: 'heart', zone: 'core', label: 'The core', kicker: 'On the platform', title: 'The data core', accent: ACCH, stack: ['Every page reads from here'],
    lines: ['Every fact on this site lives once, as data: the profile, the roles, the projects, the résumé.', 'The pages and these stations read the same files, so one never says other than another.'],
    here: 'Use the plaque at the bridge end.', p: [-28.6, 1.75, 22.4], look: [-33.2, 3.6, 22.4], via: [[-22.4, 1.75, 22.4], [-20.4, 1.75, 22.4], [-17, 1.75, 22.4], [-3, 1.75, 22.4], CJ, J] },
  { id: 'den', zone: 'den', label: 'Operator’s den', kicker: 'North-east, by the screen', title: 'The operator’s den', accent: ACCH, stack: ['The old terminal', 'The shell'],
    lines: ['Three CRT desks on the east wall; the first is the shell. It reads the same data as every page.', 'The big screen types the session; twelve scopes watch the hall.'], here: 'Use the first terminal to ask the shell.', p: [25.4, 1.75, 27.6], look: [31.2, 1.1, 25.6], via: [[21.6, 1.75, 28.4], [17, 1.75, 28.4], [3, 1.75, 28.4], [0, 1.75, 26], J] },
  { id: 'plant', zone: 'plant', label: 'Cooling plant', kicker: 'South-east, by the lobby', title: 'The cooling plant', accent: ACCH, stack: ['Six chillers', '~$ sensors'],
    lines: ['Six chillers for a site with nothing to cool: it is static, built once and served as files.', 'The plant is here because a mainframe should have one.'], here: 'Read the sensors on the wall.', p: [23.2, 1.75, 16.4], look: [30, 1.8, 13], via: [[17, 1.75, 16.4], [3, 1.75, 16.4], [0, 1.75, 14], J] },
  { id: 'screen', zone: 'screen', label: 'Terminal screen', kicker: 'Straight down the middle aisle', title: 'The Terminal screen', accent: ACCH, stack: ['The whole site as a shell'],
    lines: ['The site’s Terminal page on the screen: type help on it, and the whole site answers.'], here: 'Watch it, or use it.', p: [0, 1.75, 38.6], look: [0, 3.8, 47.6], via: [[0, 1.75, 33.6], J] },
  { id: 'ext', zone: 'ext', label: 'Outside', kicker: 'Outside the station', title: 'The core', accent: ACCH, stack: ['The core’s dome', 'The plant’s towers', 'The bay'],
    lines: ['Outside, the station agrees with its rooms: the core’s drum and dome to the west, the plant’s fan towers to the east, the bay’s mouth to the south.'], here: 'Drag to look round; the station turns under you.', p: [60, 40, -180], look: [-6, 6, 0], via: [] },
];

// ------------------------------------------------------------------ hangar bay, at true size
function buildHangar(ctx, M) {
  const { L, zones } = ctx, Z = zones.hangar, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(71);
  room(ctx, Z, M.hangar, HB, { open: { n: [BAY.mouth], s: [door(-2, 2, 3.6)] }, frame: M.iron });
  field(ctx, Z, 'n', HB, BAY.mouth, [.45, 1, .6]);
  bay(ctx, Z, HB, { mouth: 'n', way: 's', pads: BAY.pads, name: 'Terminal', sub: 'The core · pad 01', accent: ACC, truss: M.iron, pier: M.hangar.wall, lamp: 0xe8fff0, pitch: 11, seed: 41 });
  // the way in: a black portal with a green scan line, a rack of status lamps over it
  b.box(M.iron, 1.1, 4.6, .8, -3.1, 2.3, -.4).box(M.iron, 1.1, 4.6, .8, 3.1, 2.3, -.4).box(M.iron, 7.4, .9, .9, 0, 5.05, -.44).box(M.dark, 8, .1, 1.8, 0, .05, -.9);
  for (const sx of [-1, 1]) { ctx.blocks.push([sx * 3.1, 0, -.4, .65]); b.box(glow(GREEN, 4), .04, 4.2, .04, sx * 2.53, 2.2, -.82, { cast: false }); }
  for (let k = 0; k < 24; k++) b.box(glow(k % 7 === 3 ? AMBER : GREEN, 5), .08, .05, .02, -3.3 + k * .287, 5.05, -.9, { cast: false });
  nameSign(ctx, Z, 0, 9.4, -.07, Math.PI, 18, 4.5, 'Terminal', 'The whole site as a shell', ACCH);
  for (const [x, z, n] of [[-31, -92, 3], [31, -88, 2], [-32, -60, 2], [32, -46, 3], [-31, -28, 2], [31, -10, 2], [-30, -8, 3], [-33, -76, 1], [33, -66, 2]]) {
    if (CLEAR(x, z)) continue;
    for (let k = 0; k < n; k++) { const s = 1.25 - k * .16; b.box([L.crateGrey, L.crateSand, L.crateBlue][(k + n) % 3], s * 1.3, s, s, x + (R() - .5) * .4, s / 2 + (k ? 1.25 + (k - 1) * 1.08 : 0), z + (R() - .5) * .4, { ry: (R() - .5) * .5 }); }
    ctx.blocks.push([x, 0, z, 1.4]);
  }
  // spare racks waiting on pallets by the walls
  for (const [x, z] of [[-33.6, -44], [33.6, -26]]) { b.box(M.rack, 1.2, 2.2, 1.1, x, 1.24, z).box(M.wood, 1.4, .14, 1.3, x, .07, z).box(glow(GREEN, 2), .02, 1.6, .02, x + (x < 0 ? .61 : -.61), 1.3, z, { cast: false }); ctx.blocks.push([x, 0, z, 1]); }
  for (const s of [-1, 1]) { for (const z of [-90, -68, -46, -24]) P.sconce(ctx, b, s * (HB.x1 - .3), 5.2, z, -s * Math.PI / 2, { i: 6, cup: M.steel, c: 0xe8fff0 }); P.bench(ctx, Z, s * 34.6, -14, -s * Math.PI / 2, { w: 3, mat: PM.black, base: M.dark, leg: M.steel }); }
  for (const [z, t, u] of [[-84, 'Pad 01', 'Freighters · up to 38 m'], [-58, 'The core', 'Sixty racks and the data core'], [-30, 'Pads 02 · 03', 'Fighters and saucers · up to 16 m']]) nameSign(ctx, Z, HB.x1 - .07, 12, z, -Math.PI / 2, 9, 2.2, t, u, ACCH);
  b.box(M.iron, HB.x1 - HB.x0 - 1, 1.1, .9, 0, 20.4, -6).box(M.iron, HB.x1 - HB.x0 - 1, .2, 1.4, 0, 21.1, -6).box(L.hazard, 2.4, 1.2, 1.8, 12, 19.6, -6).cyl(M.iron, .03, 9, 12, 14.4, -6, { seg: 6 }).box(L.hazard, .6, .5, .5, 12, 9.8, -6);
  for (const s of [-1, 1]) b.box(M.iron, .6, .6, 104, s * (HB.x1 - 1.2), 20.9, -52);
  b.finish();
  departures(ctx, Z, 'w', HB, -16, 6, ACCH, { w: 7.2 });
  P.consoleStand(ctx, Z, 30.6, -14, -Math.PI / 2, ACCH, 'EVA', 'step outside the station', 'Go outside', () => { ctx.act.stop('ext'); });
  P.figure(ctx, Z.group, ...BAY.standIn.figure, -2.4, { vest: ACC });
  const k = (24 / 14) ** 2;
  Z.rig = {
    spots: [spot([9, 23, -44], [0, 1, -66], 3200 * k, { c: 0xeafff0, a: .62, pen: .7, d: 62 }), spot([-24, 23, -88], [-2, 1, -64], 1900 * k, { c: 0xd8e8ff, a: .58, d: 64 }), spot([0, 23, -30], [0, 0, -18], 1600 * k, { c: 0xeafff0, a: .9, d: 50 }), spot([0, 23, -96], [0, 0, -100], 1100 * k, { c: 0xa8ffc6, a: 1, d: 46 })],
    points: [point([-34, 9, -50], 230, { c: 0xe0f0ea, d: 42 }), point([34, 9, -50], 230, { c: 0xe0f0ea, d: 42 }), point([0, 6.4, -2.4], 70, { c: ACC, d: 14 }), point([0, 18, -103], 460, { c: 0x7dff9a, d: 48 })],
  };
}

// ------------------------------------------------------------------ lobby
function buildLobby(ctx, M) {
  const { zones } = ctx, Z = zones.lobby, PM = P.mats(ctx), b = new Builder(Z.group);
  room(ctx, Z, M.lobby, LB, { open: { n: [hole(-2, 2, 3.6)], s: [door(-2, 2, 3.6)] }, cove: GREEN, coveIn: .5, coveI: 2.6, skirt: M.steel, frame: M.steel });
  decal(Z, paintDecal(1024, 1024, (c, w) => { c.fillStyle = '#7dff9a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 104px ${MONO}`; c.fillText('~$ help', w / 2, w / 2 - 60); c.font = `500 34px ${MONO}`; c.fillText('THE WHOLE SITE AS A SHELL', w / 2, w / 2 + 50);
    c.strokeStyle = '#7dff9a'; c.lineWidth = 6; c.strokeRect(60, 60, w - 120, w - 120); c.lineWidth = 2; c.strokeRect(90, 90, w - 180, w - 180); }, .25, 51), 3.2, 3.2, 0, 5.2, 0, .02, { rough: .3 });
  for (const s of [-1, 1]) { P.bench(ctx, Z, s * 5.1, 2.9, -s * Math.PI / 2, { w: 1.8, mat: PM.black, base: M.dark, leg: M.steel }); P.floorLamp(ctx, Z, s * 5.2, 8.5, { c: 0xe0fff0 }); }
  for (let k = 0; k < 9; k++) b.box(glow(k % 4 === 2 ? AMBER : GREEN, 4), .5, .015, .05, -2 + k * .5, 4.97, 5.2, { cast: false });
  b.finish();
  const rooms = [['The server hall', 'Sixty racks, three breakers', 'hall', 'straight on'], ['The core chamber', 'The well and the core', 'core', 'west of the hall'], ['The operator’s den', 'The old terminal: the shell', 'den', 'north-east'],
    ['The cooling plant', 'Six chillers, the sensors', 'plant', 'south-east'], ['The Terminal screen', 'The whole site as a shell', 'screen', 'straight on, at the far end']];
  const dir = canvasTex(1024, 1000, (c, w) => {
    c.fillStyle = '#05080a'; c.fillRect(0, 0, w, 1000); c.fillStyle = ACCH; c.fillRect(0, 0, w, 12); c.font = `500 28px ${MONO}`; c.fillText('~$ ls /station', 56, 86); c.font = `700 92px ${FONT_D}`; c.fillStyle = '#e8fff0'; c.fillText('Directory', 54, 184);
    rooms.forEach((r, i) => { const y = 300 + i * 136; c.fillStyle = ACCH; c.fillRect(56, y - 58, 10, 92); c.font = `700 52px ${FONT_D}`; c.fillStyle = '#e8fff0'; c.fillText(r[0], 92, y - 8); c.font = `500 28px ${MONO}`; c.fillStyle = '#8fb8a0'; c.fillText(r[1], 92, y + 34);
      c.textAlign = 'right'; c.font = `500 22px ${MONO}`; c.fillStyle = ACCH; c.fillText(r[3].toUpperCase(), w - 56, y - 8); c.textAlign = 'left'; });
  });
  panel(ctx, Z, 'w', LB, 5.2, 2.55, 3.1, 3.03, { title: 'Directory', accent: ACCH }, { tex: dir, label: 'Read the directory', frame: M.iron, fn: () => ctx.act.card({ accent: ACCH, kicker: 'The core', title: 'Directory', sub: 'Every room of the core. Pick one to go to it.', stack: [], lines: [],
    pick: rooms.map(r => [r[0], r[1], () => ctx.act.stop(r[2]), ACCH, r[3]]) }) });
  panel(ctx, Z, 'e', LB, 5.2, 2.55, 3.1, 3.2, { kicker: 'On this station', title: 'Things to do', accent: ACCH, lines: TODO.map(t => t[1]), body: .04 }, { label: 'Read the board', frame: M.iron, fn: () => ctx.act.card({ accent: ACCH, kicker: 'On this station', title: 'Things to do', stack: [], lines: todoLines() }) });
  Z.rig = { spots: [spot([-1.2, 4.7, 5.2], [-6, 2.4, 5.2], 200, { a: .8, d: 9 }), spot([1.2, 4.7, 5.2], [6, 2.4, 5.2], 200, { a: .8, d: 9 }), spot([0, 4.8, 5.2], [0, 0, 5.2], 280, { c: 0xe0fff0, a: .8, d: 8 })], points: [point([0, 3.9, 5.2], 20, { c: ACC, d: 8 }), point([0, 2.6, 2], 10, { c: 0xe0fff0, d: 6 }), point([0, 2.4, 8.4], 12, { c: ACC, d: 6 })] };
}

// ------------------------------------------------------------------ the server hall
/** Three rack faces: server blades with lamps; redrawn a few times a second so the lamps blink. */
function rackFaces() {
  const T = [0, 1, 2].map(() => canvasTex(256, 512, () => {}, { mips: false })), R = rng(5);
  const units = T.map(() => { const u = []; let y = 14; while (y < 498) { const h = [16, 16, 32, 32, 48][Math.floor(R() * 5)]; if (y + h > 498) break; u.push([y, h, Math.floor(R() * 4)]); y += h + 2; } return u; });
  const paint = (t, k) => T.forEach((tx, i) => { const c = tx.image.getContext('2d'); c.fillStyle = '#07090b'; c.fillRect(0, 0, 256, 512); c.fillStyle = '#1a1e24'; c.fillRect(8, 8, 240, 496);
    for (const [y, h, kind] of units[i]) { c.fillStyle = kind === 3 ? '#262b33' : '#14181d'; c.fillRect(14, y, 228, h - 2); c.fillStyle = '#0a0c0f'; for (let x = 60; x < 200; x += 6) c.fillRect(x, y + 3, 3, h - 8);
      const on = Math.sin(t * (2 + kind) + y * .3 + i) > -.2, hot = (Math.floor(t * 3 + y) % 23) === 0; c.fillStyle = hot ? '#ffb347' : on ? '#39ff6a' : '#103a1c'; c.fillRect(22, y + 4, 8, 5); c.fillStyle = Math.sin(t * 7 + y) > .6 ? '#bfe9ff' : '#123'; c.fillRect(34, y + 4, 8, 5);
      c.fillStyle = '#3a404a'; c.fillRect(226, y + 2, 10, h - 6); }
    tx.needsUpdate = true; });
  return { T, paint };
}

function buildHall(ctx, M) {
  const { L, zones } = ctx, Z = zones.hall, b = new Builder(Z.group), H = TB.h, R = rng(81);
  const cross = (a, w = 3) => [a - w / 2, a + w / 2];
  room(ctx, Z, M.hall, TB, { open: { n: [hole(-2, 2, 3.6)], s: [door(-2.75, 2.75, 4)], w: [door(...cross(CROSS[1]), 3.2)], e: [door(...cross(CROSS[2]), 3), door(...cross(CROSS[0]), 3)] }, skirt: M.steel, frame: M.steel, ceil: false });
  // a raised-floor look: tile grid, and a ceiling of cable trays and dark grid
  b.bb(L.blackMetal, TB.x0 - WT, TB.x1 + WT, H, H + WT, TB.z0 - WT, TB.z1 + WT);
  for (let x = TB.x0 + 2; x < TB.x1; x += 4) b.bb(M.iron, x - .08, x + .08, H - .5, H, TB.z0, TB.z1);
  const faces = rackFaces(), fm = faces.T.map(t => { const m = screenMat(t, 1.25, { transparent: false, side: THREE.FrontSide }); m.depthWrite = true; return m; });
  let n = 0;
  for (const [rx, face] of ROWS) for (const [z0, cnt] of RUNS) for (let k = 0; k < cnt; k++) {
    const z = z0 + RACK.pitch * (k + .5), id = ++n;
    b.box(M.rack, RACK.depth, RACK.h, RACK.pitch - .04, rx, RACK.h / 2 + .02, z).box(M.mesh, RACK.depth + .02, .06, RACK.pitch, rx, RACK.h + .05, z).box(M.iron, RACK.depth, .06, RACK.pitch - .04, rx, .03, z);
    b.geo(fm[(id * 7) % 3], new THREE.PlaneGeometry(RACK.pitch - .14, RACK.h - .16), rx + face * (RACK.depth / 2 + .005), RACK.h / 2 + .02, z, { ry: face * Math.PI / 2, cast: false });
    b.box(M.steel, .02, RACK.h - .1, .02, rx + face * (RACK.depth / 2 + .02), RACK.h / 2, z + RACK.pitch / 2 - .1).box(M.mesh, .03, RACK.h - .16, RACK.pitch - .14, rx - face * (RACK.depth / 2 + .01), RACK.h / 2 + .02, z);
  }
  // the hot aisles: amber glass roof and end doors over each run, amber strips down the floor
  for (const [a, c] of HOT) for (const [z0, cnt] of RUNS) { const z1 = z0 + cnt * RACK.pitch, mx = (a + c) / 2;
    b.bb(M.amber, a, c, RACK.h + .02, RACK.h + .06, z0, z1, { cast: false }).bb(M.iron, a, c, RACK.h + .06, RACK.h + .12, z0 - .03, z0 + .03).bb(M.iron, a, c, RACK.h + .06, RACK.h + .12, z1 - .03, z1 + .03);
    for (const z of [z0 + .01, z1 - .01]) { b.bb(M.amber, a, c, 0, RACK.h + .02, z - .02, z + .02, { cast: false }).bb(M.iron, mx - .02, mx + .02, 0, RACK.h, z - .03, z + .03).bb(M.steel, mx + .1, mx + .14, .9, 1.1, z - .06, z + .06); }
    b.bb(glow(AMBER, 3), mx - .05, mx + .05, .004, .012, z0 + .2, z1 - .2, { cast: false }); }
  // green strips down the outer cold aisles, cool marks down the middle; cross aisles marked
  for (const s of [-1, 1]) b.bb(glow(GREEN, 2.6), s * 11.2 - .04, s * 11.2 + .04, .004, .012, TB.z0 + .6, TB.z1 - .6, { cast: false });
  for (let z = TB.z0 + 1; z < TB.z1 - .5; z += 1.5) b.bb(glow(COOL, 1.6), -.3, .3, .004, .01, z, z + .1, { cast: false });
  // cable trays over the middle cross aisle, west to the core; and over each row
  b.bb(M.mesh, TB.x0, TB.x1, H - 1.2, H - 1.1, CROSS[1] - .45, CROSS[1] + .45).bb(M.steel, TB.x0, TB.x1, H - 1.2, H - 1, CROSS[1] - .47, CROSS[1] - .43).bb(M.steel, TB.x0, TB.x1, H - 1.2, H - 1, CROSS[1] + .43, CROSS[1] + .47);
  for (const [rx] of ROWS) { b.bb(M.mesh, rx - .3, rx + .3, RACK.h + .7, RACK.h + .78, TB.z0 + .5, TB.z1 - .5); for (let z = TB.z0 + 1; z < TB.z1; z += 3) b.cyl(M.steel, .012, H - RACK.h - .7, rx, (H + RACK.h + .7) / 2, z, { seg: 4, cast: false }); }
  b.finish();
  // dashes of light running west along the tray to the core
  const N = 40, dash = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .03, .06), glow(GREEN, 6), N), o = new THREE.Object3D(); dash.frustumCulled = false; Z.group.add(dash); ctx.noAO.push(dash); ctx.noProbe.push(dash);
  Z.tick.push(t => { const st = coreState(); for (let i = 0; i < N; i++) { const q = ((i / N) + t * .12 * (st.up ? 1 : .2)) % 1; o.position.set(TB.x1 - q * (TB.x1 - TB.x0), H - 1.05, CROSS[1] + ((i % 3) - 1) * .22); o.updateMatrix(); dash.setMatrixAt(i, o.matrix); } dash.instanceMatrix.needsUpdate = true;
    dash.material.color.set(st.up ? GREEN : RED).multiplyScalar(st.up ? 6 : 2); });
  let last = 0; Z.tick.push(t => { if (t - last < .3) return; last = t; faces.paint(t); }); faces.paint(0);
  // the rack that answers: Rack 07, nearest the lobby door on the left
  hot(ctx, 'hall', Z.group, [.6, 2.2, 1.3], [-3.6 + RACK.depth / 2 + .2, 1.1, RUNS[0][0] + RACK.pitch * .5], 'Read: Rack 07', () => { readLog(ctx, 'rack'); ctx.act.card({ accent: ACCH, kicker: 'Rack 07 · uptime 99.98%', title: 'The racks', sub: 'What the shell runs on, in a manner of speaking', stack: [], lines: ['This site is static: built once, served from the edge.', 'The shell is the site’s own pages, as commands.'] }); }, 5, [0, 2.6, 0]);
  // CRT panels high on the far wall: the cold aisle and the hot aisle
  const crt = (x, title, lines, card) => { const t = canvasTex(768, 432, (c, w, h) => { c.fillStyle = '#020a05'; c.fillRect(0, 0, w, h); c.fillStyle = '#7dff9a'; c.font = `700 40px ${MONO}`; c.fillText(title, 32, 64); c.font = `500 32px ${MONO}`; lines.forEach((l, i) => c.fillText(l, 32, 140 + i * 56));
      for (let y = 0; y < h; y += 4) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, y, w, 2); } });
    const g = P.grp(Z.group, x, 5.4, TB.z1 - .2, Math.PI), cb = new Builder(g); cb.box(M.dark, 3.2, 2, .3, 0, 0, -.1, { round: .08 }).box(M.iron, 1, .8, .5, 0, -.9, -.2); cb.finish();
    mesh(g, new THREE.PlaneGeometry(2.8, 1.58), screenMat(t, 1.5, { transparent: false, side: THREE.FrontSide }), 0, 0, .06, { cast: false }).material.depthWrite = true;
    hot(ctx, 'hall', g, [3, 2, .6], [0, 0, .3], `Read: ${title}`, () => ctx.act.card(card), 14, [0, 1.3, .2]); };
  crt(-11.2, 'Cold aisle', ['intake   18 °C', 'rows     face to face', 'screen   straight on'], { accent: ACCH, kicker: 'The cold aisle', title: 'Face to face', stack: [], lines: ['The racks stand face to face across a cold aisle and back to back across a hot one, as a real hall’s do.', 'The middle aisle is cold and clear: the Terminal screen is straight down it.'] });
  crt(11.2, 'Hot aisle', ['exhaust  34 °C', 'rows     back to back', 'drawn    to the plant, east'], { accent: '#ffb347', kicker: 'The hot aisle', title: 'Back to back', stack: [], lines: ['What the racks breathe out is shut in between their backs and drawn off to the cooling plant, east of the hall.', 'The core chamber is west, the operator’s den north-east.'] });
  // tty1 on the lobby wall: the shell's own panel
  const tty = canvasTex(1024, 640, (c, w, h) => { c.fillStyle = '#020a05'; c.fillRect(0, 0, w, h); c.fillStyle = '#7dff9a'; c.font = `500 24px ${MONO}`;
    const L2 = ['tilakpatell@tilakpatell.com:~$ whoami', ...SHELL.whoami, 'tilakpatell@tilakpatell.com:~$ ls', ...SHELL.ls, 'tilakpatell@tilakpatell.com:~$ experience', ...SHELL.experience.map(l => '  ' + l), 'tilakpatell@tilakpatell.com:~$ help', '  about · experience · projects · skills · education', '  contact · logs · core · neofetch', 'tilakpatell@tilakpatell.com:~$ _'];
    L2.forEach((l, i) => c.fillText(l.slice(0, 70), 28, 44 + i * 34)); for (let y = 0; y < h; y += 4) { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, y, w, 2); } });
  panel(ctx, Z, 'n', TB, 8.4, 2.7, 3.6, 2.25, { title: 'tty1', accent: ACCH }, { tex: tty, label: 'Read: tty1', frame: M.dark, fn: () => { readLog(ctx, 'crt'); ctx.act.card({ accent: ACCH, kicker: 'tty1', title: 'The whole site as a shell', sub: 'Type help on the Terminal page', stack: [], lines: SHELL.experience, links: [['The Terminal page', 'https://tilakpatell.com/terminal']] }); } });
  panel(ctx, Z, 'n', TB, -8.4, 2.7, 3.2, 1.8, { kicker: 'The server hall', title: 'Sixty racks', lines: ['Six rows: face to face, back to back.', 'Three breakers bring the core up.'], accent: ACCH, body: .06 }, { frame: M.dark, card: false });
  // the three breakers
  for (const br of BREAKERS) breaker(ctx, Z, M, br);
  for (const [z, t, u] of [[CROSS[1], 'The core chamber', 'The well and the core'], [CROSS[2], 'The operator’s den', 'The shell'], [CROSS[0], 'The cooling plant', '~$ sensors']]) { const w = z === CROSS[1]; nameSign(ctx, Z, w ? TB.x0 + .07 : TB.x1 - .07, 4.1, z, w ? Math.PI / 2 : -Math.PI / 2, 3.2, .62, t, u, ACCH); }
  nameSign(ctx, Z, 0, 5.2, TB.z1 - .07, Math.PI, 4.4, .8, 'The Terminal screen', 'Straight down the cold aisle', ACCH);
  // a rain of code in a band over the screen door
  const rain = canvasTex(1024, 192, () => {}, { mips: false }), rm = mesh(Z.group, new THREE.PlaneGeometry(6, 1.1), screenMat(rain, 1.6, { transparent: false, side: THREE.FrontSide }), 0, 4.55, TB.z1 - .08, { ry: Math.PI, cast: false }); rm.material.depthWrite = true;
  const GL = '0123456789ABCDEF$~/|<>=+*:{}[]#ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ', cols = Array.from({ length: 48 }, () => Math.random() * 12); let lr = 0;
  Z.tick.push((t, dt) => { if (t - lr < .08) return; lr = t; const st = coreState(), c = rain.image.getContext('2d'); c.fillStyle = 'rgba(2,8,4,.35)'; c.fillRect(0, 0, 1024, 192); c.font = `600 18px ${MONO}`;
    cols.forEach((y, i) => { c.fillStyle = st.up ? (Math.random() < .1 ? '#e8fff0' : '#39ff6a') : '#ff3b2f'; c.fillText(GL[Math.floor(Math.random() * GL.length)], i * 21.3, y * 18); cols[i] = (y + (st.up ? 1 : .1)) % 12; }); rain.needsUpdate = true; void dt; });
  void R;
  Z.rig = {
    spots: [spot([0, H - .3, 14], [0, 0, 20], 520, { c: COOL, a: .7, d: 14 }), spot([0, H - .3, 28], [0, 0, 33], 520, { c: COOL, a: .7, d: 14 }), spot([-11.2, H - .3, 22], [-11.2, 0, 22], 420, { c: 0xd8ffe0, a: .9, d: 12 }), spot([11.2, H - .3, 22], [11.2, 0, 22], 420, { c: 0xd8ffe0, a: .9, d: 12 })],
    points: [point([-5.9, 1.2, 22], 30, { c: AMBER, d: 10 }), point([5.9, 1.2, 22], 30, { c: AMBER, d: 10 }), point([0, 5, 33], 30, { c: ACC, d: 10 }), point([0, 4, 12], 22, { c: COOL, d: 10 })],
  };
}

/** A breaker on a wall: a box, a lever, a lamp red until thrown, then green. */
function breaker(ctx, Z, M, br) {
  const g = P.grp(Z.group, br.x, 0, br.z, br.ry), b = new Builder(g);
  b.box(M.dark, 1, 1.4, .3, 0, 1.5, .15, { round: .03 }).box(M.iron, 1.06, .06, .34, 0, 2.23, .15).box(M.steel, .8, .02, .02, 0, 1.1, .31);
  const hazard = ctx.L.hazard; b.box(hazard, 1, .12, .31, 0, .74, .15).box(M.dark, .3, .6, .14, 0, .5, .08);
  b.finish();
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(4) })); lamp.position.set(.32, 1.98, .32); g.add(lamp); ctx.noAO.push(lamp);
  const lever = new THREE.Group(); lever.position.set(0, 1.5, .32); g.add(lever); const lb = new Builder(lever); lb.cyl(M.steel, .025, .5, 0, .2, 0, { seg: 10 }).cyl(ctx.L.rubber, .05, .14, 0, .46, 0, { seg: 12 }); lb.finish(); lever.rotation.x = .9;
  const lab = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#0b0d10'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8fff0'; c.font = `700 44px ${MONO}`; c.fillText(`BRK ${br.id}`, 20, 60); });
  mesh(g, new THREE.PlaneGeometry(.5, .19), screenMat(lab, 1.2, { transparent: false, side: THREE.FrontSide }), -.18, 1.98, .305, { cast: false });
  let t0 = -1; Z.tick.push(t => { if (!isThrown(br.id)) return; if (t0 < 0) t0 = t; lever.rotation.x = .9 - Math.min(1, (t - t0) * 3) * 1.8; lamp.material.color.set(0x5dffa0).multiplyScalar(4); });
  ctx.blocks.push([br.x, 0, br.z, .55]);
  hot(ctx, 'hall', g, [1.1, 1.6, .8], [0, 1.4, .4], `Throw · Breaker ${br.id}`, () => { if (!throwBreaker(ctx, br.id)) ctx.act.toast(`Breaker ${br.id} is already in`); }, 5, [0, 2.6, .3]);
}

// ------------------------------------------------------------------ outside
function buildExterior(ctx, M) {
  const { zones } = ctx, Z = zones.ext, G = Z.group, b = new Builder(G), O = WT + CLAD;
  hull(ctx, { plate: M.plate, dark: M.plateDark, port: 0xa8ffc6, portP: .12, accent: ACC, seed: 93, greeble: .4, keepOff: (x, z, r) => (CLEAR(x, z) && Math.abs(x) < 25 && z < -60) || r.B === KB });
  // the core chamber: a plated drum on its box, a low dome, the core's cap glowing at the top
  const top = KB.h + O, cx = CORE.x, cz = CORE.z, R = CORE.r + O;
  b.cyl(M.plateDark, R, 3, cx, top + 1.5, cz, { seg: 64, open: true }).geo(M.plate, new THREE.SphereGeometry(R, 64, 12, 0, TAU, 0, Math.PI * .22), cx, top + 3 - R * Math.cos(Math.PI * .22), cz);
  for (let k = 0; k < 24; k++) { const a = k * TAU / 24; b.box(M.plateGreen, .5, 3, .5, cx + Math.cos(a) * (R + .1), top + 1.5, cz + Math.sin(a) * (R + .1)).box(glow(ACC, 3), .08, 2.2, .52, cx + Math.cos(a) * (R + .36), top + 1.5, cz + Math.sin(a) * (R + .36), { ry: -a, cast: false }); }
  const capY = top + 3 + R * (1 - Math.cos(Math.PI * .22)) - .3; b.cyl(M.plateDark, 2.4, 1.2, cx, capY + .6, cz, { seg: 32 }).geo(glow(ACC, 5), new THREE.TorusGeometry(2.4, .08, 8, 48), cx, capY + 1.1, cz, { rx: Math.PI / 2, cast: false });
  // under the chamber, the well's shaft hangs out of the hull: 26 m of plate, banded green, the core's root glowing at its foot
  const W = CORE.well + O, D = CORE.depth;
  b.box(M.plateDark, W * 2, D, W * 2, cx, -D / 2 - O, cz, { cast: false });
  for (let y = -4; y > -D; y -= 4.4) { b.box(M.plate, W * 2 + .5, .6, W * 2 + .5, cx, y - O, cz, { cast: false });
    for (const s of [-1, 1]) b.box(glow(ACC, 2.5), W * 2 - 1, .1, .06, cx, y - O - .5, cz + s * (W + .03), { cast: false }).box(glow(ACC, 2.5), .06, .1, W * 2 - 1, cx + s * (W + .03), y - O - .5, cz, { cast: false }); }
  b.cyl(M.plateDark, 3.4, 2.4, cx, -D - O - 1.2, cz, { seg: 40 }).geo(glow(ACC, 5), new THREE.TorusGeometry(3.4, .1, 8, 56), cx, -D - O - 2.4, cz, { rx: Math.PI / 2, cast: false }).cyl(glow(ACC, 3), 1.2, .2, cx, -D - O - 2.5, cz, { seg: 32, cast: false });
  // the plant: four fan towers on its roof
  const py = PB.h + O; for (const [x, z] of [[22.6, 12.6], [29.8, 12.6], [22.6, 17.8], [29.8, 17.8]]) { b.cyl(M.plateDark, 2, 2.4, x, py + 1.2, z, { seg: 32, open: true }).cyl(M.iron, 1.9, .1, x, py + 1.8, z, { seg: 32 }).geo(M.steel, new THREE.TorusGeometry(2, .08, 8, 40), x, py + 2.4, z, { rx: Math.PI / 2 }); }
  // the hall: roof vents in rows, lit green below
  for (let x = -14; x <= 14; x += 7) for (let z = 14; z <= 31; z += 8.5) b.box(M.plateDark, 4, .7, 2.4, x, TB.h + O + .35, z).box(glow(ACC, 2), 3.6, .05, 2, x, TB.h + O + .72, z, { cast: false });
  b.finish();
  const st = canvasTex(2048, 320, (c, w, h) => { c.fillStyle = '#05080a'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 190px ${FONT_D}`; c.fillText('T E R M I N A L', w / 2, h * .56 + 8, w - 120); c.font = `500 44px ${FONT_M}`; c.textAlign = 'left'; c.fillText('THE CORE', 60, 56); c.textAlign = 'right'; c.fillText('TP · STATION 06 OF 06', w - 60, 56); });
  mesh(G, new THREE.PlaneGeometry(30, 4.7), screenMat(st, 1.5, { transparent: false, side: THREE.FrontSide }), 0, BAY.mouth.y1 + 4.6, HB.z0 - O - .86, { ry: Math.PI, cast: false }).material.depthWrite = true;
  Z.rig = { spots: zones.hangar.rig.spots.slice(), points: zones.hangar.rig.points.slice() };
}

export default {
  id: 'terminal', name: 'Terminal', title: 'Tilak Patel · Terminal station', code: 'Terminal station · the core',
  STOPS, ROLES: [], PROFILE: { links: PROFILE.links }, walk: [], hub: 'hangar', bay: BAY, walkMask,
  preload: [
    ['Brushing steel', ['brushed', 'paint', 'micro', 'fabric', 'cloth', 'planks']], ['Rolling hull plate', ['hull', 'plating', 'solar', 'foil']], ['Cladding the bay', ['tHull', 'tDeck']],
    ['Laying the raised floor', ['tTile', 'tWall', 'tFloor']], ['Sheathing the core', ['tCore']], ['Carpeting the den', ['tCarpet', 'tPad', 'ceil']], ['Crating the bay', ['crate', 'hazard']],
  ],
  zones(Zone) {
    const Z = {}, z = (k, B, probe, o, h) => { Z[k] = new Zone(k, [B.x0, 0, B.z0], [B.x1, h || B.h, B.z1], probe, o); };
    z('hangar', HB, [0, 9, -40], { exposure: 1.15 }); z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.15 }); z('hall', TB, [0, 2.6, 22.4], { exposure: 1.3, envIntensity: 1.3 });
    Z.core = new Zone('core', [KB.x0, -CORE.depth, KB.z0], [KB.x1, KB.h, KB.z1], [-24, 4, 22.4], { exposure: 1.35, envIntensity: 1.5 });
    z('den', DB, [25.2, 2.4, 28.4], { exposure: 1.45 }); z('plant', PB, [26.2, 3, 15.2], { exposure: 1.15 }); z('screen', SB, [0, 3.6, 41.6], { exposure: 1.25 });
    Z.ext = new Zone('ext', [-900, -900, -900], [900, 900, 900], [0, 90, -200], { exposure: .8, envIntensity: 2.4 }); Z.ext.contains = () => false;
    return Z;
  },
  zoneOrder: ['lobby', 'hall', 'core', 'den', 'plant', 'screen', 'hangar'],
  sun: { center: [-6, 6, -30], bounds: [[-50, 36], [-30, 34], [-107, 50]] },
  orbit: { tgt: [-6, 4, -24], az: -2.3, el: .32, r: 190, min: 130, max: 420, ell: [84, 44, 112] },
  outside: p => p.z < -106.5 || p.y > 40 || p.x < -50 || p.x > 36 || p.z > 50,
  door: [[0, 8, -60], [0, 8, -104], [0, 8, -150]],
  farZones: ['hangar', 'hall', 'core'],
  async build(ctx, step) {
    const M = surfaces(ctx);
    await step(.38, 'Opening the bay to true size');
    buildSky(ctx, { planetDir: [.4, -.5, .77] }); buildHangar(ctx, M); buildLobby(ctx, M);
    await step(.42, 'Racking sixty servers'); buildHall(ctx, M); await tick();
    await step(.48, 'Sinking the well'); buildCore(ctx, M); await tick();
    await step(.52, 'Warming the old terminal'); await buildDen(ctx, M); await tick();
    await step(.55, 'Spinning up the chillers'); await buildPlant(ctx, M); await tick();
    await step(.57, 'Raining code on the screen'); buildScreen(ctx, M); await tick();
    await step(.58, 'Plating the hull'); buildExterior(ctx, M);
    const pad = BAY.pads[0], si = BAY.standIn;
    await ctx.loadShip({ zone: 'hangar', pos: [pad.centre[0], 0, pad.centre[1]], ry: si.ry, len: si.len }).catch(e => console.warn('ship model unavailable', e));
    if (ctx.ship) { const [cx, cz] = pad.centre, views = [[[16, 3, -40], [0, 4, -64]], [[-24, 5, -70], [0, 4, -66]], [[6, 14, -100], [0, 3, -66]]]; let vi = 0;
      hot(ctx, 'hangar', ctx.zones.hangar.group, [27, 9, 36], [cx, 4.5, cz], 'Inspect the hull on pad 01', () => { const v = views[vi++ % views.length]; ctx.act.fly(v[0], v[1]); }, 40, [0, 9.4, 0]); }
    markers(ctx);
  },
};
void whenCore; void KB; void DB; void SB; void TAU;
