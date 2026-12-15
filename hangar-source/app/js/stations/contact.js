// Contact station, "the comms array": a true-size bay, the lobby, and the control room whose east wall is one great window on
// the dish. Embassy row, the lounge, the post room, the listening post, the observation deck and the screen are in contact_wings.js.
// No email address is drawn or linked here: the channels are GitHub, LinkedIn and the site's Contact page.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU } from '../kit.js';
import { canvasTex, paintDecal, FONT_D, FONT_M, rng } from '../tex.js';
import '../tex3.js';
import { buildSky } from '../world.js';
import { room, hull, field, bay, panel, nameSign, departures, markers, spot, point, decal, T as WT, CLAD } from '../shell.js';
import * as P from '../props.js';
import { PROFILE } from '../content.js';
import { ACC, ACCH, NIGHT, CONSOLE, SUN, HB, LB, CB, EB, OB, PB, SB, QB, VB, DISH, BAY, CLEAR, CHANNELS, short, door, hole, surfaces, TODO, todoLines, mark } from './contact_plan.js';
import { buildEmbassy, buildLounge, buildPost, buildListen, buildView, buildScreen } from './contact_wings.js';

const tick = () => new Promise(r => setTimeout(r, 0));
/** The operators' floor by the glass is 0.3 m up, its step 0.15; everywhere else is level. */
const floorY = (x, z) => z > 11.2 && z < 25.6 && x > 4.4 && x < 20 ? (x > 5 ? .31 : .16) : 0;
const J = [0, 1.75, 12.4], D1 = [0, 1.75, .6], D2 = [0, 1.75, 9.8], NJ = [0, 1.75, 24.2];
const HELLO = { accent: ACCH, kicker: 'The middle console', title: 'Say hello', sub: PROFILE.identity, stack: ['Open to roles, projects and a chat'],
  lines: ['The quickest way is the Contact page: it has a form, and it reaches the same person as every channel here.', 'GitHub for the code behind this site; LinkedIn for roles, posts and people.'],
  links: [CHANNELS[2].link, CHANNELS[0].link, CHANNELS[1].link] };

const STOPS = [
  { id: 'hangar', zone: 'hangar', label: 'Hangar', kicker: 'Contact station · the comms array', title: 'Hangar bay', accent: ACCH, stack: ['Pad 01 · freighters', 'Pads 02, 03 · fighters'],
    lines: ['A bay at true size: a 50 m mouth, 72 m by 104 m of deck, 24 m to the trusses. The hull on pad 01 is 35 m long; the figure beside it is 1.8 m.', 'Through the lobby: the control room and its window on the dish.'],
    here: 'The departures board on the left wall lists the six stations.', p: [11.5, 1.75, -34], look: [0, 4.5, -64], via: [[6, 1.9, -12], [0, 1.9, -2.2], D1, [0, 1.75, 5.2], D2, J] },
  { id: 'lobby', zone: 'lobby', label: 'Lobby', kicker: 'Between the bay and the control room', title: 'Lobby', accent: ACCH, stack: ['Directory', 'Things to do'],
    lines: ['The directory on the left names every room of the array and takes you to it. The board on the right lists five things to do here.', 'The envoys’ lounge is west of here; the post room east, through the door on the right.'], here: 'Straight on for the control room.', p: [-2.2, 1.75, 2.6], look: [6, 2.4, 3.6], via: [D2, J] },
  { id: 'hall', zone: 'hall', label: 'Control room', kicker: 'The control room · 40 m by 16 m', title: 'The control room', accent: ACCH, stack: ['Five consoles', 'The array', 'The great dish'],
    lines: ['One window, the whole east wall: the great dish stands on its arm 24 m out, and slews across every world on the map.', 'Five consoles face the glass. The middle one says hello the quickest way.'],
    here: 'West: embassy row. North: the screen, with the listening post and the observation deck either side.', p: [-3.2, 1.75, 13.4], look: [20, 5, 19.4], via: [J] },
  { id: 'hello', zone: 'hall', label: 'Say hello', kicker: 'The middle console', title: 'Say hello', accent: ACCH, stack: ['GitHub', 'LinkedIn', 'This site'],
    lines: ['Three channels, one person. The middle console has the quickest way.'], here: 'Use the middle console.', p: [10.4, 2.06, 18.4], look: [20, 2.9, 18.4], via: [[4.4, 1.75, 18.4], J] },
  { id: 'array', zone: 'hall', label: 'The array', kicker: 'On the dais', title: 'The array', accent: ACCH, stack: ['One dish, three channels'],
    lines: ['The array in small, on its dais: one dish, three channels, and a world mote going round it.'], here: 'Use the dais to read it.', p: [-6.2, 1.75, 18.4], look: [-10, 1.9, 18.4], via: [[-3, 1.75, 16], J] },
  { id: 'embassy', zone: 'embassy', label: 'Embassy row', kicker: 'West of the control room · 40 m', title: 'Embassy row', accent: ACCH, stack: ['13 booths', '13 envoys'],
    lines: ['A booth a world, in the map’s order from the south: seven on the west wall, six on the east. Every envoy knows where their world is: ask five.', 'Each booth’s mail goes by the tube over its counter.'],
    here: 'Ask an envoy for their coordinates.', p: [-27.2, 1.75, 18.4], look: [-27.2, 2.4, 4], via: [[-18.4, 1.75, 18.4], [-10, 1.75, 13.8], J] },
  { id: 'lounge', zone: 'lounge', label: 'Lounge', kicker: 'The envoys’ lounge', title: 'The envoys’ lounge', accent: ACCH, stack: ['Always open'],
    lines: ['Where the envoys rest between audiences: a holotable, two sofas and a shelf.', 'Open to roles, projects and a chat.'], here: 'The panel on the far wall says when.', p: [-13, 1.75, 6.6], look: [-17, 1.6, 4], via: [[-13, 1.75, 12], [-6, 1.75, 12.6], J] },
  { id: 'post', zone: 'post', label: 'Post room', kicker: 'East of the lobby', title: 'The post room', accent: ACCH, stack: CHANNELS.map(c => c.name),
    lines: ['Word goes out by tube: a tube a channel, a capsule up each, and out through the hull.', 'Pick a channel and your word is on its way.'], here: 'Use a tube head to send word.', p: [17.6, 1.75, 5.6], look: [22, 2, 8.6], via: [[13, 1.75, 6.8], [13, 1.75, 12], [6, 1.75, 12.6], J] },
  { id: 'listen', zone: 'listen', label: 'Listening post', kicker: 'West of the screen', title: 'The listening post', accent: ACCH, stack: ['A scope a world: 13 signals'],
    lines: ['The dish hears every world at once. Here they are sorted out: a scope a world on the west wall, and a dial to tune it.', 'Lock three worlds and they stay locked.'], here: 'Use the dial on the console.', p: [-12.4, 1.75, 31.6], look: [-19, 2, 33.6], via: [[-13, 1.75, 24.2], [-4, 1.75, 24.2], NJ, J] },
  { id: 'view', zone: 'view', label: 'Observation deck', kicker: 'East of the screen', title: 'The observation deck', accent: ACCH, stack: ['The dish', 'The sun', 'The worlds'],
    lines: ['Glass on two sides: the dish out of the east glass carries every channel on this station.'], here: 'The telescope is tracking.', p: [12.8, 1.75, 32.4], look: [26, 4.4, 36], via: [[13, 1.75, 24.2], [4, 1.75, 24.2], NJ, J] },
  { id: 'screen', zone: 'screen', label: 'Contact screen', kicker: 'The far end', title: 'The Contact screen', accent: ACCH, stack: ['Say hello'],
    lines: ['The site’s Contact page, on the screen, with the dish’s log beside it.'], here: 'Watch it, or use it.', p: [0, 1.75, 30.6], look: [0, 3.8, 39.6], via: [NJ, J] },
  { id: 'ext', zone: 'ext', label: 'Outside', kicker: 'Outside the station', title: 'The comms array', accent: ACCH, stack: ['The great dish', 'Embassy row', 'The bay'],
    lines: ['Outside, the station agrees with its rooms: the dish on its arm off the east glass, the long roof of embassy row, the bay’s mouth to the south.'], here: 'Drag to look round; the station turns under you.', p: [-60, 40, -180], look: [6, 6, 0], via: [] },
];

// ------------------------------------------------------------------ hangar bay, at true size
function buildHangar(ctx, M) {
  const { L, zones } = ctx, Z = zones.hangar, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(61);
  room(ctx, Z, M.hangar, HB, { open: { n: [BAY.mouth], s: [door(-2, 2, 3.6)] }, frame: M.steel });
  field(ctx, Z, 'n', HB, BAY.mouth, [.95, .55, .8]);
  bay(ctx, Z, HB, { mouth: 'n', way: 's', pads: BAY.pads, name: 'Contact', sub: 'The comms array · pad 01', accent: ACC, truss: M.iron, pier: M.hangar.wall, lamp: 0xe8eeff, pitch: 11, seed: 31 });
  // the way in: a steel portal with lit pink jambs, and a ring of antennas over it
  b.box(M.dark, 1.1, 4.6, .8, -3.1, 2.3, -.4).box(M.dark, 1.1, 4.6, .8, 3.1, 2.3, -.4).box(M.dark, 7.4, .9, .9, 0, 5.05, -.44).box(M.steel, 7.6, .08, 1, 0, 5.52, -.44).box(M.white, 8, .1, 1.8, 0, .05, -.9);
  for (const sx of [-1, 1]) { ctx.blocks.push([sx * 3.1, 0, -.4, .65]); b.box(glow(ACC, 4), .05, 4.2, .05, sx * 2.53, 2.2, -.82, { cast: false }).box(glow(ACC, 4), .05, 4.2, .05, sx * 3.67, 2.2, -.82, { cast: false }); }
  for (let k = 0; k < 9; k++) { const x = -3.2 + k * .8; b.cyl(M.steel, .02, .5 + (k % 3) * .25, x, 5.75 + (k % 3) * .125, -.44, { seg: 6 }).geo(glow(k % 2 ? ACC : CONSOLE, 6), new THREE.SphereGeometry(.03, 8, 6), x, 6 + (k % 3) * .25, -.44, { cast: false }); }
  nameSign(ctx, Z, 0, 9.4, -.07, Math.PI, 18, 4.5, 'Contact', 'Say hello', ACCH);
  for (const [x, z, n] of [[-31, -92, 2], [31, -88, 3], [-32, -60, 2], [32, -46, 2], [-31, -28, 3], [31, -10, 2], [-30, -8, 2], [-33, -76, 1], [33, -66, 2]]) {
    if (CLEAR(x, z)) continue;
    for (let k = 0; k < n; k++) { const s = 1.25 - k * .16; b.box([L.crateGrey, L.crateBlue, L.crateSand][(k + n) % 3], s * 1.3, s, s, x + (R() - .5) * .4, s / 2 + (k ? 1.25 + (k - 1) * 1.08 : 0), z + (R() - .5) * .4, { ry: (R() - .5) * .5 }); }
    ctx.blocks.push([x, 0, z, 1.4]);
  }
  // cable reels and a parcel sledge by the walls: the post goes out from here too
  for (const [x, z] of [[-33.4, -40], [33.4, -24]]) { b.cyl(M.dark, .9, .7, x, .9, z, { rz: Math.PI / 2, seg: 28 }).cyl(L.rubber, .62, .72, x, .9, z, { rz: Math.PI / 2, seg: 24 }); ctx.blocks.push([x, 0, z, 1.1]); }
  for (const s of [-1, 1]) { for (const z of [-90, -68, -46, -24]) P.sconce(ctx, b, s * (HB.x1 - .3), 5.2, z, -s * Math.PI / 2, { i: 6, cup: M.steel, c: 0xe8eeff }); P.bench(ctx, Z, s * 34.6, -14, -s * Math.PI / 2, { w: 3, mat: PM.black, base: M.dark, leg: M.steel }); }
  for (const [z, t, u] of [[-84, 'Pad 01', 'Freighters · up to 38 m'], [-58, 'The comms array', 'One dish, three channels'], [-30, 'Pads 02 · 03', 'Fighters and saucers · up to 16 m']]) nameSign(ctx, Z, HB.x1 - .07, 12, z, -Math.PI / 2, 9, 2.2, t, u, ACCH);
  b.box(M.iron, HB.x1 - HB.x0 - 1, 1.1, .9, 0, 20.4, -6).box(M.iron, HB.x1 - HB.x0 - 1, .2, 1.4, 0, 21.1, -6).box(L.hazard, 2.4, 1.2, 1.8, -9, 19.6, -6).cyl(M.iron, .03, 9, -9, 14.4, -6, { seg: 6 }).box(L.hazard, .6, .5, .5, -9, 9.8, -6);
  for (const s of [-1, 1]) b.box(M.iron, .6, .6, 104, s * (HB.x1 - 1.2), 20.9, -52);
  b.finish();
  departures(ctx, Z, 'w', HB, -16, 6, ACCH, { w: 7.2 });
  P.consoleStand(ctx, Z, 30.6, -14, -Math.PI / 2, ACCH, 'EVA', 'step outside the station', 'Go outside', () => { ctx.act.stop('ext'); });
  P.figure(ctx, Z.group, ...BAY.standIn.figure, .6, { vest: ACC });
  const k = (24 / 14) ** 2;
  Z.rig = {
    spots: [spot([-9, 23, -44], [0, 1, -66], 3400 * k, { c: 0xe6ecff, a: .62, pen: .7, d: 62 }), spot([24, 23, -88], [2, 1, -64], 2000 * k, { c: 0xcfd8ff, a: .58, d: 64 }), spot([0, 23, -30], [0, 0, -18], 1700 * k, { c: 0xf0f2ff, a: .9, d: 50 }), spot([0, 23, -96], [0, 0, -100], 1100 * k, { c: 0xffc0d8, a: 1, d: 46 })],
    points: [point([-34, 9, -50], 240, { c: 0xdfe6ff, d: 42 }), point([34, 9, -50], 240, { c: 0xdfe6ff, d: 42 }), point([0, 6.4, -2.4], 70, { c: ACC, d: 14 }), point([0, 18, -103], 480, { c: 0xff9ac0, d: 48 })],
  };
}

// ------------------------------------------------------------------ lobby
function buildLobby(ctx, M) {
  const { zones } = ctx, Z = zones.lobby, PM = P.mats(ctx), b = new Builder(Z.group);
  room(ctx, Z, M.lobby, LB, { open: { n: [hole(-2, 2, 3.6)], s: [door(-2, 2, 3.6)], e: [door(6.4, 8.6, 3)] }, cove: CONSOLE, coveIn: .5, coveI: 3.4, skirt: M.steel, frame: M.steel });
  P.rug(ctx, Z, M.rose, 0, 5.2, 2.2, 7.6);
  decal(Z, paintDecal(1024, 1024, (c, w) => { c.translate(w / 2, w / 2); c.strokeStyle = '#ff8fb8'; c.lineWidth = 8; for (const r of [470, 380, 290]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.lineWidth = 3; }
    for (let k = 0; k < 24; k++) { const a = k * TAU / 24; c.beginPath(); c.moveTo(Math.cos(a) * 300, Math.sin(a) * 300); c.lineTo(Math.cos(a) * 370, Math.sin(a) * 370); c.stroke(); }
    c.fillStyle = '#ff8fb8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 116px ${FONT_D}`; c.fillText('SAY HELLO', 0, -20); c.font = `500 40px ${FONT_M}`; c.fillText('GITHUB · LINKEDIN · THIS SITE', 0, 80); }, .25, 49), 3.4, 3.4, 0, 5.2, 0, .02, { rough: .3 });
  P.bench(ctx, Z, -5.1, 4.2, Math.PI / 2, { w: 1.8, mat: PM.black, base: M.dark, leg: M.steel }); P.floorLamp(ctx, Z, -5.2, 8.5, { c: 0xdfe6ff }); P.floorLamp(ctx, Z, 5.2, 1.9, { c: 0xdfe6ff });
  // a slim ring of antennas under the ceiling, lit at the tips
  b.geo(M.steel, new THREE.TorusGeometry(1.3, .04, 10, 64), 0, 4.4, 5.2, { rx: Math.PI / 2 }).geo(glow(ACC, 5), new THREE.TorusGeometry(1.3, .016, 6, 64), 0, 4.35, 5.2, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 12; k++) { const a = k * TAU / 12, h = .3 + (k % 3) * .15; b.cyl(M.steel, .012, h, Math.cos(a) * 1.3, 4.4 - h / 2, 5.2 + Math.sin(a) * 1.3, { seg: 6, cast: false }).geo(glow(k % 2 ? ACC : CONSOLE, 7), new THREE.SphereGeometry(.02, 8, 6), Math.cos(a) * 1.3, 4.4 - h, 5.2 + Math.sin(a) * 1.3, { cast: false }); }
  b.finish();
  const rooms = [['The control room', 'Five consoles, the array, the window', 'hall', 'straight on'], ['Embassy row', 'Thirteen booths, thirteen envoys', 'embassy', 'west of the control room'], ['The envoys’ lounge', 'Always open', 'lounge', 'west of here'],
    ['The post room', 'A tube a channel', 'post', 'east of here'], ['The listening post', 'A scope a world', 'listen', 'north-west'], ['The observation deck', 'The dish, the sun, the worlds', 'view', 'north-east'], ['The Contact screen', 'Say hello', 'screen', 'straight on, at the far end']];
  const dir = canvasTex(1024, 1180, (c, w) => {
    c.fillStyle = '#0a0c12'; c.fillRect(0, 0, w, 1180); c.fillStyle = ACCH; c.fillRect(0, 0, w, 12); c.font = `500 28px ${FONT_M}`; c.fillText('THE COMMS ARRAY', 56, 86); c.font = `700 92px ${FONT_D}`; c.fillStyle = '#eef0f4'; c.fillText('Directory', 54, 184);
    rooms.forEach((r, i) => { const y = 296 + i * 124; c.fillStyle = ACCH; c.fillRect(56, y - 56, 10, 88); c.font = `700 50px ${FONT_D}`; c.fillStyle = '#eef0f4'; c.fillText(r[0], 92, y - 8); c.font = `500 27px ${FONT_D}`; c.fillStyle = '#aab4c8'; c.fillText(r[1], 92, y + 32);
      c.textAlign = 'right'; c.font = `500 22px ${FONT_M}`; c.fillStyle = '#7fd4ff'; c.fillText(r[3].toUpperCase(), w - 56, y - 8); c.textAlign = 'left'; });
  });
  panel(ctx, Z, 'w', LB, 5.2, 2.55, 3.1, 3.57, { title: 'Directory', accent: ACCH }, { tex: dir, label: 'Read the directory', frame: M.dark, fn: () => ctx.act.card({ accent: ACCH, kicker: 'The comms array', title: 'Directory', sub: 'Every room of the array. Pick one to go to it.', stack: [], lines: [],
    pick: rooms.map(r => [r[0], r[1], () => ctx.act.stop(r[2]), ACCH, r[3]]) }) });
  panel(ctx, Z, 'e', LB, 3.4, 2.55, 3, 3.2, { kicker: 'On this station', title: 'Things to do', accent: ACCH, lines: TODO.map(t => t[1]), body: .04 }, { label: 'Read the board', frame: M.dark, fn: () => ctx.act.card({ accent: ACCH, kicker: 'On this station', title: 'Things to do', stack: [], lines: todoLines() }) });
  nameSign(ctx, Z, LB.x1 - .07, 3.6, 7.5, -Math.PI / 2, 2.2, .5, 'The post room', 'A tube a channel', ACCH);
  Z.rig = { spots: [spot([-1.2, 4.7, 5.2], [-6, 2.4, 5.2], 220, { a: .8, d: 9 }), spot([1.2, 4.7, 4], [6, 2.4, 3.4], 220, { a: .8, d: 9 }), spot([0, 4.8, 5.2], [0, 0, 5.2], 300, { c: 0xe6ecff, a: .8, d: 8 })], points: [point([0, 3.9, 5.2], 26, { c: ACC, d: 8 }), point([0, 2.6, 2], 12, { c: 0xdfe6ff, d: 6 }), point([0, 2.4, 8.4], 14, { c: CONSOLE, d: 6 })] };
}

// ------------------------------------------------------------------ the control room
/** An operator's console facing the glass (+x): a curved desk, three screens of live traces, a chair. */
function opConsole(ctx, Z, M, x, z, i, hello) {
  const L = ctx.L, g = P.grp(Z.group, x, 0, z, Math.PI / 2), b = new Builder(g), R = rng(70 + i);
  b.geo(M.dark, new THREE.CylinderGeometry(1.5, 1.5, .76, 40, 1, false, -.55, 1.1), 0, .38, -1.1).geo(M.iron, new THREE.CylinderGeometry(1.52, 1.52, .05, 40, 1, false, -.55, 1.1), 0, .78, -1.1);
  b.geo(M.steel, new THREE.CylinderGeometry(1.53, 1.53, .02, 40, 1, false, -.55, 1.1), 0, .81, -1.1).geo(glow(hello ? ACC : CONSOLE, 3), new THREE.CylinderGeometry(1.535, 1.535, .012, 40, 1, true, -.55, 1.1), 0, .7, -1.1, { cast: false });
  for (let k = 0; k < 18; k++) { const a = -.45 + k * .05; b.box(R() < .3 ? glow([CONSOLE, ACC, 0x9cffb0][k % 3], 3) : M.iron, .035, .012, .02, Math.sin(a) * 1.36, .825, -1.1 + Math.cos(a) * 1.36, { ry: a, cast: false }); }
  const scr = [], tex = [];
  for (let k = -1; k <= 1; k++) {
    const a = k * .36, sx = Math.sin(a) * 1.1, sz = -1.1 + Math.cos(a) * 1.1;
    b.box(M.iron, .06, .5, .06, sx * .98, 1.05, sz * .98 + .02, { ry: a }).box(M.iron, .72, .46, .05, sx, 1.42, sz, { ry: a, rx: -.12 });
    const t = canvasTex(256, 160, () => {}); tex.push(t); scr.push(mesh(g, new THREE.PlaneGeometry(.66, .4), screenMat(t, 1.6, { transparent: false, side: THREE.FrontSide }), sx - Math.sin(a) * .03, 1.42, sz - Math.cos(a) * .03, { ry: a + Math.PI, rx: .12, cast: false }));
  }
  scr.forEach(s => { s.material.depthWrite = true; });
  b.finish();
  // a swivel chair behind it
  const cb = new Builder(P.grp(g, 0, 0, .2, 0)); cb.cyl(M.iron, .3, .04, 0, .06, 0, { seg: 5 }).cyl(M.steel, .03, .36, 0, .26, 0, { seg: 8 }).box(M.leather, .5, .09, .48, 0, .48, 0, { round: .03 }).box(M.leather, .48, .56, .08, 0, .84, .22, { round: .04, rx: .12 }); cb.finish();
  ctx.blocks.push([x - .6, 0, z, .95], [x + .3, 0, z, .7]);
  // traces: a sweep, a spectrum, a list of channels, repainted a few times a second when near
  let last = 0; const hue = [hello ? '#ff8fb8' : '#7fd4ff', '#9cffb0', '#ffd27a'];
  Z.tick.push(t => { if (t - last < .2) return; last = t; tex.forEach((tx, k) => { const c = tx.image.getContext('2d'), w = 256, h = 160; c.fillStyle = '#04070b'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(127,212,255,.15)'; c.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 32) { c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, h); c.stroke(); } for (let gy = 0; gy < h; gy += 32) { c.beginPath(); c.moveTo(0, gy); c.lineTo(w, gy); c.stroke(); }
    c.strokeStyle = hue[k]; c.fillStyle = hue[k]; c.lineWidth = 2; c.beginPath();
    if (k === 0) for (let px = 0; px < w; px += 2) c.lineTo(px, h / 2 + Math.sin(px * .06 + t * 3 + i) * 30 * Math.sin(px * .01 + t));
    else if (k === 1) for (let px = 0; px < w; px += 8) { const v = Math.abs(Math.sin(px * .05 + i + t * .7) * Math.cos(px * .013 - t)) * 120 + 6; c.fillRect(px, h - v, 6, v); }
    else { c.font = '600 15px monospace'; CHANNELS.forEach((ch, q) => { c.fillStyle = ch.colour; c.fillText(`${ch.name.toUpperCase().padEnd(10)} ${(Math.sin(t * .4 + q + i) * .5 + .5 > .2) ? 'OPEN' : 'BUSY'}`, 12, 34 + q * 30); }); c.fillStyle = '#7fd4ff'; c.fillText(`DISH AZ ${(t * 7 % 360).toFixed(0).padStart(3, '0')}`, 12, 140); }
    c.stroke(); tx.needsUpdate = true; }); });
  if (hello) hot(ctx, 'hall', g, [2.6, 1.8, 1.6], [0, 1, -.6], 'Say hello', () => { mark(ctx, 'hello'); ctx.act.card(HELLO); }, 6, [0, 2.1, -.8]);
  else hot(ctx, 'hall', g, [2.6, 1.8, 1.6], [0, 1, -.6], 'Read the console', () => ctx.act.card({ accent: '#7fd4ff', kicker: `Console ${i + 1} of 5`, title: ['The sweep', 'The spectrum', 'The channels', 'The log'][i % 4], sub: 'What the dish is hearing', stack: [],
    lines: ['Every world on the map is a signal here; the listening post sorts them out.', 'The middle console has the quickest way to say hello.'] }), 6, [0, 2.1, -.8]);
}

/** The array in small on a dais: a dish on its yoke, slewing, and a world mote going round it. */
function dais(ctx, Z, M, x, z) {
  const g = P.grp(Z.group, x, 0, z, 0), b = new Builder(g);
  b.cyl(M.dark, 2.6, .3, 0, .15, 0, { seg: 64 }).cyl(M.steel, 2.62, .04, 0, .31, 0, { seg: 64 }).cyl(M.iron, 2.2, .02, 0, .33, 0, { seg: 64 });
  b.geo(glow(ACC, 3), new THREE.TorusGeometry(2.6, .015, 6, 96), 0, .2, 0, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .3; b.box(M.dark, .6, .3, .5, Math.cos(a) * 2.75, .15, Math.sin(a) * 2.75, { ry: -a }); }
  b.cyl(M.steel, .26, .9, 0, .78, 0, { seg: 24 }).cyl(M.dark, .34, .1, 0, 1.25, 0, { seg: 24 });
  b.finish();
  const head = P.grp(g, 0, 1.3, 0, 0), hb = new Builder(head); hb.box(M.steel, .1, .6, .14, -.32, .3, 0).box(M.steel, .1, .6, .14, .32, .3, 0).box(M.dark, .72, .1, .2, 0, .02, 0); hb.finish();
  const tilt = P.grp(head, 0, .5, 0, 0); dishMesh(new Builder(tilt), M, 1.1, .9).finish();
  const mote = new THREE.Mesh(new THREE.SphereGeometry(.09, 20, 14), new THREE.MeshStandardMaterial({ color: 0x5cb8ff, emissive: 0x5cb8ff, emissiveIntensity: 2.6, roughness: .3 })); g.add(mote); ctx.noAO.push(mote);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.7, .004, 4, 96), glow(0x5cb8ff, 2)); halo.position.y = 2; halo.rotation.x = Math.PI / 2 - .3; g.add(halo); ctx.noAO.push(halo);
  Z.tick.push(t => { head.rotation.y = Math.sin(t * .23) * 1.3; tilt.rotation.x = -.5 + Math.sin(t * .31) * .35; const a = t * .7; mote.position.set(Math.cos(a) * 1.7, 2 + Math.sin(a) * 1.7 * Math.sin(.3), Math.sin(a) * 1.7 * Math.cos(.3));
    mote.material.color.setHSL((t * .03) % 1, .7, .6); mote.material.emissive.copy(mote.material.color); });
  ctx.blocks.push([x, 0, z, 2.9]);
  hot(ctx, 'hall', g, [3, 3, 3], [0, 1.5, 0], 'Read: the array', () => ctx.act.card({ accent: ACCH, kicker: 'On the dais', title: 'The array', sub: 'One dish, three channels', stack: CHANNELS.map(c => c.name),
    lines: ['GitHub, LinkedIn and the site all reach the same person.', 'The quickest way is the middle console: the Contact page and its form.'], links: CHANNELS.map(c => c.link) }), 7, [0, 3.2, 0]);
}

const UP = new THREE.Vector3(0, 1, 0), QQ = new THREE.Quaternion();
/** A round bar from A to C on builder b. */
function strut(b, mat, A, C, r, seg = 8) {
  const a = new THREE.Vector3(...A), c = new THREE.Vector3(...C), d = c.clone().sub(a), l = d.length(); QQ.setFromUnitVectors(UP, d.normalize());
  const e = new THREE.Euler().setFromQuaternion(QQ, 'YXZ'), m = a.add(c).multiplyScalar(.5); b.cyl(mat, r, l, m.x, m.y, m.z, { rx: e.x, ry: e.y, rz: e.z, seg });
}
/** A parabolic dish of radius r and focal length f on builder b, opening along +y, with a feed on a quadpod. */
export function dishMesh(b, M, r, f, o = {}) {
  const pts = []; for (let k = 0; k <= 24; k++) { const q = r * k / 24; pts.push(new THREE.Vector2(Math.max(q, .001), q * q / (4 * f))); }
  const depth = r * r / (4 * f), seg = o.seg || 64;
  b.geo(o.mat || M.dish, new THREE.LatheGeometry(pts, seg), 0, 0, 0).geo(M.steel, new THREE.TorusGeometry(r, r * .018, 8, seg), 0, depth, 0, { rx: Math.PI / 2 });
  const yAt = q => q * q / (4 * f), ribs = o.ribs ?? 12;
  for (let k = 0; k < ribs; k++) { const a = k * TAU / ribs, c = Math.cos(a), s = Math.sin(a);
    for (let q = 0; q < 4; q++) { const r0 = r * (.12 + q * .22), r1 = r * (.12 + (q + 1) * .22); strut(b, M.dark, [c * r0, yAt(r0) - r * .03, s * r0], [c * Math.min(r1, r), yAt(Math.min(r1, r)) - r * .03, s * Math.min(r1, r)], r * .016, 4); } }
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + TAU / 8, q = r * .82; strut(b, M.steel, [Math.cos(a) * q, yAt(q) + r * .01, Math.sin(a) * q], [Math.cos(a) * r * .06, f - r * .05, Math.sin(a) * r * .06], r * .012, 6); }
  b.cyl(M.dark, r * .07, r * .16, 0, f, 0, { seg: 20 }).cyl(M.white, r * .12, r * .02, 0, f + r * .08, 0, { seg: 24 });
  b.cyl(M.dark, r * .14, r * .05, 0, .02, 0, { seg: 24 });
  return b;
}

async function buildHall(ctx, M) {
  const { L, zones } = ctx, Z = zones.hall, PM = P.mats(ctx), b = new Builder(Z.group), H = CB.h, R = rng(41);
  room(ctx, Z, M.hall, CB, { open: { n: [hole(-2, 2, 3.6), door(-14.5, -11.5, 3), door(11.5, 14.5, 3)], s: [door(-2.5, 2.5, 4), door(-14.5, -11.5, 3), door(11.5, 14.5, 3)], w: [door(16.4, 20.4, 4)], e: [{ a: 11, b: 25.8, y0: .5, y1: 9.3, kind: 'window', pitch: 3.7 }] },
    skirt: M.steel, frame: M.steel, ceil: false });
  // the ceiling: dark coffers, a lit slot running out to the glass, the roof's ribs
  for (let x = CB.x0; x < CB.x1 - .01; x += 4) b.bb(M.dark, x, x + .3, H - .9, H, CB.z0, CB.z1);
  b.bb(L.blackMetal, CB.x0 - WT, CB.x1 + WT, H, H + WT, CB.z0 - WT, CB.z1 + WT);
  for (const z of [14.4, 22.4]) b.bb(M.iron, CB.x0, CB.x1, H - .6, H - .3, z - .15, z + .15).bb(glow(NIGHT, 2.2), CB.x0 + 1, CB.x1 - 1, H - .62, H - .6, z - .05, z + .05, { cast: false });
  b.bb(glow(CONSOLE, 1.6), -2.5, -2.4, .002, .01, CB.z0 + .6, CB.z1 - .6, { cast: false }).bb(glow(CONSOLE, 1.6), 2.4, 2.5, .002, .01, CB.z0 + .6, CB.z1 - .6, { cast: false });   // the aisle, kept clear
  // a raised operators' floor by the glass, two steps up, with a brass rail
  b.bb(M.dark, 5, 19.95, 0, .3, 11.2, 25.6).bb(M.deck, 5.04, 19.95, .3, .31, 11.24, 25.56).bb(M.steel, 4.96, 5.06, .29, .32, 11.2, 25.6).bb(glow(CONSOLE, 2.4), 4.95, 4.97, .2, .24, 11.3, 25.5, { cast: false });
  b.bb(M.dark, 4.4, 5, 0, .15, 11.2, 25.6).bb(M.steel, 4.36, 4.44, .14, .16, 11.2, 25.6);
  void R;
  b.finish();
  // the glass: a sill of instruments, the sun in two shafts, the dish beyond
  const gb = new Builder(Z.group);
  gb.bb(M.dark, 19.3, 19.95, .3, .5, 11, 25.8).bb(M.steel, 19.25, 19.95, .5, .53, 11, 25.8);
  for (let k = 0; k < 14; k++) gb.box(glow([CONSOLE, ACC, 0x9cffb0][k % 3], 3), .02, .03, .08, 19.26, .52, 11.6 + k * 1.05, { cast: false });
  gb.finish();
  // the beam: a band of light crosses the floor as the dish comes round
  const band = new THREE.Mesh(new THREE.PlaneGeometry(1.4, CB.z1 - CB.z0 - 1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(ACC).multiplyScalar(.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  band.rotation.x = -Math.PI / 2; band.position.set(0, .015, (CB.z0 + CB.z1) / 2); Z.group.add(band); ctx.noAO.push(band); ctx.noProbe.push(band);
  Z.tick.push(t => { const p = (t / 14) % 1; band.position.x = 19 - p * 38; band.material.opacity = Math.sin(p * Math.PI) ** 2 * .9; });
  // five consoles facing the glass: three by it, two behind; the middle one says hello
  for (const [x, z, i] of [[12.5, 14.4, 0], [12.5, 18.4, 1], [12.5, 22.4, 2], [7, 16.4, 3], [7, 20.4, 4]]) opConsole(ctx, Z, M, x, z, i, i === 1);
  dais(ctx, Z, M, -10, 18.4);
  // the channels, on the walls either side
  const chan = (side, a, ch) => panel(ctx, Z, side, CB, a, 2.8, 2.8, 2, { kicker: 'Channel', title: ch.name, lines: [short(ch.link[1]), ch.line], accent: ch.colour, body: .06 },
    { label: `Open: ${ch.name}`, frame: M.dark, fn: () => ctx.act.card({ accent: ch.colour, kicker: 'A channel of the array', title: ch.name, sub: short(ch.link[1]), stack: [], lines: [ch.line, 'Every channel reaches the same person.'], links: [ch.link] }) });
  chan('s', 7.6, CHANNELS[0]); chan('n', 7, CHANNELS[1]); chan('n', -7, CHANNELS[2]);
  panel(ctx, Z, 's', CB, -7.6, 2.8, 2.8, 2, { kicker: 'The array', title: 'One dish, three channels', lines: ['GitHub, LinkedIn and this site', 'all reach the same person.'], accent: ACCH, body: .06 }, { frame: M.dark, card: false });
  nameSign(ctx, Z, CB.x0 + .07, 5, 18.4, Math.PI / 2, 4.4, .9, 'Embassy row', 'Thirteen worlds · thirteen envoys', ACCH);
  for (const [x, t, u] of [[-13, 'The listening post', 'A scope a world'], [13, 'The observation deck', 'The dish, the sun, the worlds'], [0, 'The Contact screen', 'Say hello']]) nameSign(ctx, Z, x, x ? 3.7 : 4.6, CB.z1 - .07, Math.PI, x ? 3 : 4, .6, t, u, ACCH);
  for (const [x, t, u] of [[-13, 'The envoys’ lounge', 'Always open'], [13, 'The post room', 'A tube a channel']]) nameSign(ctx, Z, x, 3.7, CB.z0 + .07, 0, 3, .6, t, u, ACCH);
  for (const s of [-1, 1]) { P.plant(ctx, Z, s * 4.2, 25.2, { s: 1.1 }); P.plant(ctx, Z, -18.6, s < 0 ? 11.6 : 25.2, { s: 1 }); }
  Z.rig = {
    spots: [spot([16, 9.6, 18.4], [12.5, .8, 18.4], 900, { c: 0xdfe6ff, a: .9, d: 14 }), spot([-10, 9.6, 18.4], [-10, 1, 18.4], 700, { c: 0xe8ecff, a: .6, d: 12 }), spot([34, 14, 18.4], [10, 0, 18.4], 4200, { c: SUN, a: .34, pen: .3, d: 40 }), spot([0, 9.6, 12], [0, 0, 18.4], 500, { c: NIGHT, a: 1, d: 14 })],
    points: [point([7, 1.6, 18.4], 18, { c: CONSOLE, d: 8 }), point([12.5, 1.6, 18.4], 22, { c: ACC, d: 8 }), point([-16, 5, 18.4], 70, { c: NIGHT, d: 16 }), point([0, 6, 24], 50, { c: 0xdfe6ff, d: 14 })],
  };
}

// ------------------------------------------------------------------ outside: the hull and the great dish on its arm
function buildDish(ctx, M) {
  const { zones } = ctx, G = zones.ext.group, b = new Builder(G), O = WT + CLAD, x0 = CB.x1 + O;
  // the arm: a box truss from under the glass out to the pedestal
  const ax0 = x0, ax1 = DISH.x, ay = -1.2, len = ax1 - ax0, mx = (ax0 + ax1) / 2;
  for (const [dy, dz] of [[0, -1.2], [0, 1.2], [1.8, -1.2], [1.8, 1.2]]) b.box(M.plateDark, len, .3, .3, mx, ay + dy, DISH.z + dz);
  for (let k = 0; k <= 10; k++) { const x = ax0 + len * k / 10; b.box(M.steel, .12, 1.8, .12, x, ay + .9, DISH.z - 1.2).box(M.steel, .12, 1.8, .12, x, ay + .9, DISH.z + 1.2).box(M.steel, .12, .12, 2.4, x, ay + 1.8, DISH.z);
    if (k < 10) for (const dz of [-1.2, 1.2]) b.box(M.steel, len / 10 * 1.12, .08, .08, x + len / 20, ay + .9, DISH.z + dz, { rz: k % 2 ? .62 : -.62 }); }
  b.box(M.plate, 2.4, 2.6, 3.6, x0 + 1.2, ay + .9, DISH.z);
  // the pedestal, the turntable, the yoke; the dish on its elevation axle
  b.cyl(M.plateDark, 2, 3.6, DISH.x, ay + 1.8 + 1.8, DISH.z, { seg: 32 }).cyl(M.plate, 2.6, .5, DISH.x, ay + 5.6, DISH.z, { seg: 40 });
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8; b.box(M.steel, .3, 3, .3, DISH.x + Math.cos(a) * 2.1, ay + 3.6, DISH.z + Math.sin(a) * 2.1); }
  b.finish();
  const az = new THREE.Group(); az.position.set(DISH.x, ay + 5.85, DISH.z); G.add(az);
  const ab = new Builder(az); ab.cyl(M.plateDark, 2.4, .5, 0, .25, 0, { seg: 40 }).box(M.plate, .8, DISH.y - ay - 6, 1.4, -2.6, (DISH.y - ay - 6) / 2 + .5, 0).box(M.plate, .8, DISH.y - ay - 6, 1.4, 2.6, (DISH.y - ay - 6) / 2 + .5, 0);
  ab.box(M.plateDark, 5.8, .9, 2.4, 0, .9, 0).box(glow(ACC, 5), .1, .1, 2.42, -2.6, DISH.y - ay - 6, 0, { cast: false }).box(glow(ACC, 5), .1, .1, 2.42, 2.6, DISH.y - ay - 6, 0, { cast: false }); ab.finish();
  const el = new THREE.Group(); el.position.set(0, DISH.y - ay - 5.85, 0); az.add(el);
  const eb = new Builder(el); eb.cyl(M.steel, .35, 5.8, 0, 0, 0, { rz: Math.PI / 2, seg: 20 }); eb.finish();
  const dish = new THREE.Group(); dish.position.y = .6; el.add(dish);
  dishMesh(new Builder(dish), M, DISH.r, DISH.r * .62, { ribs: 16, seg: 96 }).finish();
  // rim lamps and a beacon on the feed
  const depth = DISH.r * DISH.r / (4 * DISH.r * .62), lamps = [];
  for (let k = 0; k < 16; k++) { const a = k * TAU / 16, m = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), glow(ACC, 8)); m.position.set(Math.cos(a) * (DISH.r + .05), depth, Math.sin(a) * (DISH.r + .05)); dish.add(m); lamps.push(m); ctx.noAO.push(m); }
  const beacon = new THREE.Group(); beacon.position.y = DISH.r * .62 + DISH.r * .13; dish.add(beacon);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(.9, 6, 20, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(ACC).multiplyScalar(.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.rotation.z = -Math.PI / 2; beam.position.x = 3; beacon.add(beam); ctx.noAO.push(beam); ctx.noProbe.push(beam);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), glow(ACC, 12)); beacon.add(bulb); ctx.noAO.push(bulb);
  // it slews and nods; the beacon turns; the rim lamps chase. It moves wherever you can see it from: outside, the control room, the deck
  const move = t => { az.rotation.y = Math.PI / 2 + Math.sin(t * .045) * .9 + Math.sin(t * .013) * .4; el.rotation.z = .55 + Math.sin(t * .07) * .25; beacon.rotation.y = t * 1.6;
    lamps.forEach((m, k) => { m.visible = ((Math.floor(t * 6) - k) % 16 + 16) % 16 < 5; }); };
  for (const zn of ['ext', 'hall', 'view']) zones[zn].tick.push(move);
  move(0);
}

function buildExterior(ctx, M) {
  const { zones } = ctx, Z = zones.ext, G = Z.group, b = new Builder(G), O = WT + CLAD, R = rng(37);
  hull(ctx, { plate: M.plate, dark: M.plateDark, port: 0xdfe6ff, portP: .16, accent: ACC, seed: 83, greeble: .4, keepOff: (x, z) => CLEAR(x, z) && Math.abs(x) < 25 && z < -60 });
  // embassy row's long roof: a spine of thirteen lit masts, a mast a world
  for (let k = 0; k < 13; k++) { const z = EB.z0 + 2 + k * 3, x = (EB.x0 + EB.x1) / 2, top = EB.h + O; b.cyl(M.steel, .08, 3 + (k % 3), x, top + 1.5 + (k % 3) / 2, z, { seg: 8 }).geo(glow(ACC, 7), new THREE.SphereGeometry(.12, 10, 8), x, top + 3.1 + (k % 3), z, { cast: false }); }
  // the observation deck's glass shows outside as the room does inside; a whip aerial on the listening post; the post room's three tube vents
  for (const [x, z] of [[(QB.x0 + QB.x1) / 2, (QB.z0 + QB.z1) / 2]]) b.cyl(M.steel, .1, 8, x, QB.h + O + 4, z, { seg: 8 }).geo(glow(0xff4a6a, 8), new THREE.SphereGeometry(.14, 10, 8), x, QB.h + O + 8.1, z, { cast: false });
  for (let k = 0; k < 3; k++) { const x = 20 + k * 4; b.cyl(M.plateDark, .5, 1.6, x, PB.h + O + .8, 7.6, { seg: 18 }).cyl(M.steel, .6, .12, x, PB.h + O + 1.6, 7.6, { seg: 18 }).geo(glow(CHANNELS[k].hex, 4), new THREE.TorusGeometry(.5, .04, 6, 24), x, PB.h + O + 1.2, 7.6, { rx: Math.PI / 2, cast: false }); }
  // a ring of small dishes on the control room roof
  for (let k = 0; k < 5; k++) { const x = -14 + k * 6, y = CB.h + O, g = P.grp(G, x, y, 18.4 + (k % 2 ? 3 : -3), k * .7); const db = new Builder(g); db.cyl(M.plateDark, .3, 1.4, 0, .7, 0, { seg: 12 }); db.finish();
    const d = P.grp(g, 0, 1.5, 0, 0); d.rotation.x = -.8; dishMesh(new Builder(d), M, 1.3, .9, { ribs: 8, seg: 32 }).finish(); }
  b.finish(); void R; void OB; void VB; void SB;
  const st = canvasTex(2048, 320, (c, w, h) => { c.fillStyle = '#0a0c12'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 200px ${FONT_D}`; c.fillText('C O N T A C T', w / 2, h * .56 + 8, w - 120); c.font = `500 44px ${FONT_M}`; c.textAlign = 'left'; c.fillText('THE COMMS ARRAY', 60, 56); c.textAlign = 'right'; c.fillText('TP · STATION 05 OF 06', w - 60, 56); });
  mesh(G, new THREE.PlaneGeometry(30, 4.7), screenMat(st, 1.5, { transparent: false, side: THREE.FrontSide }), 0, BAY.mouth.y1 + 4.6, HB.z0 - O - .86, { ry: Math.PI, cast: false }).material.depthWrite = true;
  buildDish(ctx, M);
  Z.rig = { spots: zones.hangar.rig.spots.slice(), points: zones.hangar.rig.points.slice() };
}

export default {
  id: 'contact', name: 'Contact', title: 'Tilak Patel · Contact station', code: 'Contact station · the comms array',
  STOPS, ROLES: [], PROFILE: { links: PROFILE.links }, walk: [], hub: 'hangar', bay: BAY, floorY,
  preload: [
    ['Brushing steel and brass', ['brushed', 'paint', 'micro', 'fabric', 'cloth', 'planks']], ['Rolling hull plate', ['hull', 'plating', 'solar', 'foil']], ['Cladding the bay', ['cHull', 'cDeck']],
    ['Panelling the control room', ['cWall', 'cFloor']], ['Plastering embassy row', ['cPlaster', 'cRose']], ['Upholstering the lounge', ['cVelvet', 'cNavy']], ['Tiling the post room', ['cTile', 'cTileFloor']], ['Damping the listening post', ['cFelt', 'cScreen', 'ceil']], ['Crating the bay', ['crate', 'hazard']],
  ],
  zones(Zone) {
    const Z = {}, z = (k, B, probe, o, h) => { Z[k] = new Zone(k, [B.x0, 0, B.z0], [B.x1, h || B.h, B.z1], probe, o); };
    z('hangar', HB, [0, 9, -40], { exposure: 1.15 }); z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.15 }); z('hall', CB, [2, 3, 18.4], { exposure: 1.2, envIntensity: 1.4 });
    z('embassy', EB, [-27.2, 3, 22], { exposure: 1.2 }); z('lounge', OB, [-13.7, 2.4, 5.2], { exposure: 1.2 }); z('post', PB, [19.2, 2.8, 5.2], { exposure: 1 });
    z('listen', QB, [-13.2, 2.4, 33.6], { exposure: 1.35 }); z('view', VB, [13.2, 2.8, 33.6], { exposure: 1.1, envIntensity: 1.5 }); z('screen', SB, [0, 3.6, 33.6], { exposure: 1.25 });
    Z.ext = new Zone('ext', [-900, -900, -900], [900, 900, 900], [0, 90, -200], { exposure: .8, envIntensity: 2.4 }); Z.ext.contains = () => false;
    return Z;
  },
  zoneOrder: ['lobby', 'hall', 'embassy', 'lounge', 'post', 'listen', 'view', 'screen', 'hangar'],
  sun: { center: [4, 6, -30], bounds: [[-44, 56], [-6, 30], [-107, 46]] },
  orbit: { tgt: [6, 6, -24], az: 2.4, el: .3, r: 180, min: 130, max: 420, ell: [80, 44, 112] },
  outside: p => p.z < -106.5 || p.y > 40 || p.x < -44 || p.x > 56 || p.z > 46,
  door: [[0, 8, -60], [0, 8, -104], [0, 8, -150]],
  farZones: ['hangar', 'hall', 'view'],
  async build(ctx, step) {
    const M = surfaces(ctx);
    await step(.38, 'Opening the bay to true size');
    buildSky(ctx, { planetDir: [-.62, -.3, .72] }); buildHangar(ctx, M); buildLobby(ctx, M);
    await step(.42, 'Glazing the control room'); await buildHall(ctx, M); await tick();
    await step(.47, 'Opening thirteen embassies'); await buildEmbassy(ctx, M); await tick();
    await step(.51, 'Plumping the lounge'); buildLounge(ctx, M); await tick();
    await step(.53, 'Running the tubes'); await buildPost(ctx, M); await tick();
    await step(.55, 'Warming the scopes'); buildListen(ctx, M); await tick();
    await step(.56, 'Polishing the glass'); await buildView(ctx, M); buildScreen(ctx, M); await tick();
    await step(.58, 'Raising the dish'); buildExterior(ctx, M);
    const pad = BAY.pads[0], si = BAY.standIn;
    await ctx.loadShip({ zone: 'hangar', pos: [pad.centre[0], 0, pad.centre[1]], ry: si.ry, len: si.len }).catch(e => console.warn('ship model unavailable', e));
    if (ctx.ship) { const [cx, cz] = pad.centre, views = [[[-16, 3, -40], [0, 4, -64]], [[24, 5, -70], [0, 4, -66]], [[-6, 14, -100], [0, 3, -66]]]; let vi = 0;
      hot(ctx, 'hangar', ctx.zones.hangar.group, [27, 9, 36], [cx, 4.5, cz], 'Inspect the hull on pad 01', () => { const v = views[vi++ % views.length]; ctx.act.fly(v[0], v[1]); }, 40, [0, 9.4, 0]); }
    markers(ctx);
  },
};
