// Home station, "the concourse": bay, lift lobby, the atrium under its dome with the orrery, and four wings.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU } from '../kit.js';
import { canvasTex, paintDecal, FONT_D, FONT_M, rng } from '../tex.js';
import '../tex3.js';
import { buildSky } from '../world.js';
import { room, hull, field, bay, panel, nameSign, markers, spot, point, decal, T as WT, CLAD } from '../shell.js';
import * as P from '../props.js';
import { PROFILE, EDUCATION, FOCUS, PAGES, WORLDS } from '../content.js';
import { ACC, ACCH, HB, LB, AB, CB, GB, SB, OB, BAY, DOME, ORR, door, hole, surfaces, TODO, mark, todoLines, postcard } from './home_plan.js';
import { buildCantina, buildGarden, buildGallery, buildScreen } from './home_wings.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const X = [0, 1.75, 12.6], D1 = [0, 1.75, .6], D2 = [0, 1.75, 9.8];   // where the ways through the station meet
const STOPS = [
  { id: 'hangar', zone: 'hangar', label: 'Hangar', kicker: 'Home station · the concourse', title: 'Hangar bay', accent: ACCH,
    stack: ['Home', 'Experience', 'Projects', 'Résumé', 'Contact', 'Terminal'],
    lines: [`${PROFILE.name}: ${PROFILE.identity}.`, 'This is the hub every crew passes through. The lift lobby is straight ahead, then the atrium under its dome, then the Home screen at the far end.'],
    here: 'The departures board on the left wall lists the six stations, one for each page of the site.',
    p: [7.5, 2.2, -4.6], look: [-2, 3.2, -17], via: [[0, 1.9, -2.4], D1, [0, 1.75, 5.2], D2, X] },
  { id: 'lobby', zone: 'lobby', label: 'Lift lobby', kicker: 'Between the bay and the atrium', title: 'Lift lobby', accent: ACCH,
    stack: ['Directory', 'Things to do'], lines: ['The directory on the left names every page of the site and what it holds. The board on the right lists five things to do on this station.'],
    here: 'Two lifts, a compass in the floor, and the way straight on.', p: [2.2, 1.75, 2.6], look: [-6, 2.4, 5.6], via: [D2, X] },
  { id: 'atrium', zone: 'atrium', label: 'Atrium', kicker: 'The hall', title: 'The atrium', accent: ACCH,
    stack: ['Technical program management', 'Infrastructure tooling', 'AI pipelines', 'Systems software'], lines: [PROFILE.lead, PROFILE.focus],
    here: 'The orrery under the dome carries the six stations on one ring round the sun, and the thirteen worlds beyond on rings of their own.',
    p: [0, 1.9, 11.4], look: [0, 5.2, 18.4], via: [X] },
  { id: 'cantina', zone: 'cantina', label: 'Cantina', kicker: 'West wing · off the clock', title: 'The cantina', accent: '#ffae5c',
    stack: ['Game Boy emulators', 'Open source', 'Star Wars'], lines: [PROFILE.offClock], here: 'Order at the bar: something from every world, and the house’s own. Three postcards are lying on the tables.',
    p: [-26.6, 1.75, 17.4], look: [-39, 1.7, 17.4], via: [[-24.6, 1.75, 17.4], [-15, 1.75, 13.2], [-4, 1.75, 12.4], X] },
  { id: 'garden', zone: 'garden', label: 'Garden', kicker: 'East wing · languages, tools and platforms', title: 'The garden', accent: '#b9e28a',
    stack: ['Python', 'C/C++', 'Java', 'C#/.NET', 'SQL', 'Assembly (x86)', 'JavaScript'], lines: ['Skills are on the garden’s walls, three rows of them: languages, frameworks, and tools and platforms.'],
    here: 'A bronze holds up a ringed world over the pool. Four trees stand in raised beds under a glass roof.',
    p: [26.6, 1.75, 17.4], look: [34.2, 2.3, 17.4], via: [[24.6, 1.75, 17.4], [15, 1.75, 13.2], [4, 1.75, 12.4], X] },
  { id: 'gallery', zone: 'gallery', label: 'Gallery', kicker: 'South-east wing · the worlds, out of the windows', title: 'The observation gallery', accent: '#9fd0ff',
    stack: ['13 worlds beyond the home system'], lines: ['Two walls of glass onto the planet below. The panel by the door names the thirteen worlds that lie beyond the home system.'],
    here: 'Use the brass telescope in the corner. Two postcards are on the side tables.', p: [17, 1.75, 28.7], look: [21.5, 2.1, 38.6], via: [[17, 1.75, 27], [17, 1.75, 24], [15.4, 1.75, 13.6], [4, 1.75, 12.4], X] },
  { id: 'screen', zone: 'screen', label: 'Home screen', kicker: 'Straight ahead from the bay', title: 'The Home screen', accent: ACCH,
    stack: ['tilakpatell.com'], lines: ['The Home page plays on the wall: who Tilak is, what he works on, and where he has worked.'], here: 'Walk up to the screen and use it to open the page’s links.',
    p: [0, 1.75, 29.4], look: [0, 4.3, 39.6], via: [[0, 1.75, 27], X] },
  { id: 'ext', zone: 'ext', label: 'Exterior', kicker: 'Outside the hull', title: 'Home station, outside', accent: '#c9d4e0',
    stack: ['Bay', 'Atrium dome', 'Cantina', 'Garden', 'Gallery', 'Screen room'],
    lines: ['Cream plating round the same rooms you walk through. The brass dome sits over the atrium and the orrery; the glass roof is the garden’s; the two glazed walls at the back are the gallery’s.', 'Drag to orbit the station. Scroll, or push the stick, to move in or out.'],
    here: 'The bay mouth faces the sun. Swing round to the far side to see the gallery windows against the planet.', p: [-60, 40, -100], look: [0, 5, 6], via: [] },
];

// ------------------------------------------------------------------ hangar bay
function buildHangar(ctx, M) {
  const { L, zones } = ctx, Z = zones.hangar, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(41);
  room(ctx, Z, M.hangar, HB, { open: { n: [BAY.mouth], s: [door(-2, 2, 3.6)] }, frame: L.brass });
  field(ctx, Z, 'n', HB, BAY.mouth, [1, .72, .34]);
  const fit = bay(ctx, Z, HB, { mouth: 'n', way: 's', pad: BAY.pad, padR: BAY.padR, name: 'Home', sub: 'The concourse · pad 01', accent: ACC, truss: M.trim, pier: M.hangar.wall, lamp: 0xfff0dc });
  // the way in: a brass portal round the lobby door, the station's name over it
  b.box(L.brass, .5, 4.6, .3, -2.75, 2.3, -.15).box(L.brass, .5, 4.6, .3, 2.75, 2.3, -.15).box(L.brass, 6.6, .5, .36, 0, 4.6, -.18).box(M.slate, 7.4, .12, 1.4, 0, .06, -.7);
  nameSign(ctx, Z, 0, 6.3, -.07, Math.PI, 9.6, 2.0, 'Home', 'Who I am, and what I do', ACCH);
  for (const s of [-1, 1]) P.plant(ctx, Z, s * 4.3, -1.3, { kind: 'palm', trunk: 2.3, len: 1.5, r: .46, h: .62, pot: L.brass, seed: 11 + s });
  // brass posts and a rope either side of the way from the pad to the door
  for (const s of [-1, 1]) { const zs = [-6.2, -4.5, -2.8];
    for (const z of zs) b.geo(L.brass, new THREE.LatheGeometry([[.15, 0], [.15, .02], [.03, .05], [.022, .9], [.04, .93], [.045, .98], [0, 1.0]].map(p => new THREE.Vector2(p[0], p[1])), 18), s * 1.7, 0, z);
    for (let k = 0; k < 2; k++) for (let q = 0; q < 6; q++) { const t0 = q / 6, t1 = (q + 1) / 6, y = t => .9 - Math.sin(t * Math.PI) * .2, za = zs[k] + (zs[k + 1] - zs[k]) * t0, zb = zs[k] + (zs[k + 1] - zs[k]) * t1; b.cyl(PM.wine, .017, Math.hypot(zb - za, y(t1) - y(t0)) + .01, s * 1.7, (y(t0) + y(t1)) / 2, (za + zb) / 2, { rx: Math.PI / 2 - Math.atan2(y(t1) - y(t0), zb - za), seg: 8 }); } }
  // wall lights on the piers, long cloth banners between them
  const ban = canvasTex(256, 1024, (c, w, h) => {
    c.fillStyle = '#b8862e'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(0,0,0,${.04 + (y % 9) * .008})`; c.fillRect(0, y, w, 1); }
    c.strokeStyle = '#f1e6c8'; c.lineWidth = 6; c.strokeRect(16, 16, w - 32, h - 32); c.lineWidth = 2; c.strokeRect(28, 28, w - 56, h - 56);
    c.translate(w / 2, h * .36); c.strokeStyle = '#f6ecd2'; c.fillStyle = '#f6ecd2'; c.beginPath(); c.arc(0, 0, 26, 0, 7); c.fill(); for (const r of [58, 84]) { c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, r, r * .36, -.35, 0, 7); c.stroke(); }
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + .3; c.beginPath(); c.arc(Math.cos(a) * 84, Math.sin(a) * 84 * .36 - Math.cos(a) * 84 * .12, 6, 0, 7); c.fill(); }
    c.font = `700 54px ${FONT_D}`; c.textAlign = 'center'; c.fillText('HOME', 0, 190); c.font = `500 17px ${FONT_M}`; c.fillText('THE CONCOURSE', 0, 226);
  });
  const banM = L.plain({ map: ban, roughness: .86, metalness: 0, side: THREE.DoubleSide }, 0);
  for (const s of [-1, 1]) {
    for (const z of [-21, -14, -7]) P.sconce(ctx, b, s * 19.3, 4.4, z, -s * Math.PI / 2, { i: 7 });
    for (const z of [-24.5, -17.5, -10.5, -3.5]) { if (s < 0 && z === -10.5) continue; mesh(Z.group, new THREE.PlaneGeometry(2.3, 7.6), banM, s * 19.86, 7.4, z, { ry: -s * Math.PI / 2, cast: false }); b.cyl(L.brass, .035, 2.7, s * 19.82, 11.25, z, { rx: Math.PI / 2, seg: 10 }); }
    P.bench(ctx, Z, s * 18.6, -14, -s * Math.PI / 2, { w: 3, mat: PM.oxblood });
  }
  // freight waiting by the walls
  for (const [x, z, n] of [[-15.5, -3.2, 3], [15.2, -3.6, 2], [-16.4, -24.2, 2]]) for (let k = 0; k < n; k++) { const s = 1.1 - k * .12; b.box([L.crateSand, L.crateOlive, L.crateGrey][(k + n) % 3], s * 1.3, s, s, x + (R() - .5) * .3, s / 2 + (k ? 1.1 + (k - 1) * .98 : 0) * 1, z + (R() - .5) * .3, { ry: (R() - .5) * .5 }); }
  for (const [x, z] of [[-15.5, -3.2], [15.2, -3.6], [-16.4, -24.2]]) ctx.blocks.push([x, 0, z, 1.25]);
  b.finish();
  // the departures board: the six stations, and the way to them
  const rows = ctx.stations.map(s => [s.name, s.what.split(':')[0], s.id === 'home' ? 'DOCKED HERE' : s.built ? 'OPEN' : 'BEING BUILT', s.accent]);
  const board = canvasTex(1280, 720, (c, w, h) => {
    c.fillStyle = '#07090c'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.fillRect(0, 0, w, 10); c.font = `700 62px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText('DEPARTURES', 50, 96);
    c.font = `500 24px ${FONT_M}`; c.fillStyle = ACCH; c.fillText('THE HOME SYSTEM · SIX STATIONS, ONE FOR EACH PAGE', 52, 138);
    rows.forEach((r, i) => { const y = 214 + i * 82; c.fillStyle = i % 2 ? '#0d1116' : '#11161d'; c.fillRect(40, y - 52, w - 80, 72); c.fillStyle = r[3]; c.fillRect(40, y - 52, 10, 72);
      c.font = `700 46px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText(r[0].toUpperCase(), 76, y); c.font = `500 24px ${FONT_M}`; c.fillStyle = '#aab4c0'; c.fillText(r[1].toUpperCase(), 470, y - 6);
      c.textAlign = 'right'; c.fillStyle = r[2] === 'BEING BUILT' ? '#7d8794' : r[3]; c.fillText(r[2], w - 64, y - 6); c.textAlign = 'left'; });
  });
  panel(ctx, Z, 'w', HB, -10.5, 5.6, 6.6, 3.7, { title: 'Departures', accent: ACCH }, { tex: board, label: 'Pick a station', fn: () => ctx.act.stations(), range: 22, res: 1280 });
  // step outside
  P.consoleStand(ctx, Z, 12.6, -25.3, .3, '#6fd6ff', 'EVA', 'step outside the station', 'Go outside', () => { ctx.act.stop('ext'); });
  Z.rig = {
    spots: [spot([7, 13.2, -8], [0, 1.2, -15], 3200, { a: .62, pen: .7, d: 44 }), spot([-11, 13.2, -19], [-1, 1, -14], 1600, { c: 0xcfe2ff, a: .6, d: 44 }), spot([0, 12.6, -6.5], [0, 0, -1.6], 1500, { a: .95, d: 36 }), spot([0, 13, -22], [0, 0, -24.5], 1200, { c: 0xffe6c2, a: 1, d: 36 })],
    points: [point([-18.2, 4.8, -14], 70, { c: 0xffd9a8, d: 16 }), point([18.2, 4.8, -14], 70, { c: 0xffd9a8, d: 16 }), point([0, 4.2, -1.6], 46, { c: 0xffd9a8, d: 10 }), point([0, 9.5, -27.2], 170, { c: 0xffc070, d: 30 })],
  };
  void fit;
}

// ------------------------------------------------------------------ lift lobby
function buildLobby(ctx, M) {
  const { L, zones } = ctx, Z = zones.lobby, b = new Builder(Z.group);
  room(ctx, Z, M.lobby, LB, { open: { n: [hole(-2, 2, 3.6)], s: [door(-2, 2, 3.6)] }, cove: 0xffe2b0, coveIn: .5, skirt: L.brass, frame: L.brass });
  // two lifts either side of the way in
  for (const s of [-1, 1]) { const x = s * 4.05, z = LB.z0;
    b.box(L.brass, 2.1, 2.9, .12, x, 1.45, z + .06).box(L.brushedDark, .86, 2.5, .05, x - .44, 1.27, z + .14).box(L.brushedDark, .86, 2.5, .05, x + .44, 1.27, z + .14).box(L.blackMetal, .03, 2.5, .06, x, 1.27, z + .15);
    b.box(L.blackMetal, .9, .22, .04, x, 3.12, z + .1).box(glow(ACC, 3), .16, .1, .02, x - .22, 3.12, z + .125, { cast: false }).box(glow(0x7d8794, 1), .16, .1, .02, x + .22, 3.12, z + .125, { cast: false });
    b.box(L.brass, .12, .2, .03, x + s * -1.25, 1.2, z + .03).cyl(glow(ACC, 4), .022, .012, x + s * -1.25, 1.24, z + .05, { rx: Math.PI / 2, seg: 10, cast: false });
  }
  // a brass ring of light overhead, a compass let into the floor
  b.geo(L.brass, new THREE.TorusGeometry(1.5, .05, 10, 64), 0, 4.1, 5.2, { rx: Math.PI / 2 }).geo(glow(0xffe2b0, 5), new THREE.TorusGeometry(1.5, .022, 6, 64), 0, 4.045, 5.2, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 3; k++) b.cyl(L.blackMetal, .008, .9, Math.cos(k * TAU / 3) * 1.5, 4.55, 5.2 + Math.sin(k * TAU / 3) * 1.5, { seg: 6, cast: false });
  for (const [x, z] of [[-5.2, 8.4], [5.2, 8.4]]) P.plant(ctx, Z, x, z, { kind: 'fern', r: .36, h: .62, len: .9, pot: L.brass });
  for (const s of [-1, 1]) for (const z of [2.9, 7.5]) P.sconce(ctx, b, s * LB.x1 - s * .02, 2.7, z, -s * Math.PI / 2);
  b.finish();
  decal(Z, paintDecal(1024, 1024, (c, w) => {
    c.translate(w / 2, w / 2); c.strokeStyle = '#b08d57'; c.fillStyle = '#b08d57'; c.lineWidth = 10; c.beginPath(); c.arc(0, 0, 470, 0, 7); c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 430, 0, 7); c.stroke();
    for (let k = 0; k < 16; k++) { c.save(); c.rotate(k * TAU / 16); const l = k % 4 === 0 ? 420 : k % 2 === 0 ? 300 : 190; c.beginPath(); c.moveTo(0, -l); c.lineTo(l * .085, 0); c.lineTo(-l * .085, 0); c.closePath(); c.globalAlpha = k % 2 ? .55 : .9; c.fill(); c.restore(); }
    c.globalAlpha = 1; c.fillStyle = '#3a3128'; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill();
  }, .25, 31), 3.4, 3.4, 0, 5.2, 0, .007, { rough: .3 });
  // the directory, and the board of things to do
  const dir = canvasTex(1024, 1100, (c, w, h) => {
    c.fillStyle = '#07090c'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.fillRect(0, 0, w, 12); c.font = `500 28px ${FONT_M}`; c.fillText('LIFT LOBBY', 56, 86); c.font = `700 92px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText('Directory', 54, 184);
    PAGES.forEach((p, i) => { const y = 300 + i * 132; c.fillStyle = p.accent; c.fillRect(56, y - 58, 12, 92); c.font = `700 56px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText(p.label, 96, y - 8); c.font = `500 30px ${FONT_D}`; c.fillStyle = '#b9c2cc'; c.fillText(p.line, 96, y + 34); });
  });
  panel(ctx, Z, 'w', LB, 5.2, 2.55, 3.1, 3.33, { title: 'Directory', accent: ACCH }, { tex: dir, label: 'Read the directory', fn: () => ctx.act.stations({ kicker: 'Lift lobby', title: 'Directory', sub: 'Every page of the site, and the station that holds it', lines: PAGES.map(p => `${p.label} · ${p.line}`) }) });
  panel(ctx, Z, 'e', LB, 5.2, 2.55, 3.1, 3.33, { kicker: 'On this station', title: 'Things to do', accent: ACCH, lines: TODO.map(t => t[1]), body: .042 },
    { label: 'Read the board', fn: () => ctx.act.card({ accent: ACCH, kicker: 'On this station', title: 'Things to do', stack: [], lines: todoLines() }) });
  Z.rig = { spots: [spot([-1.2, 4.7, 5.2], [-6, 2.4, 5.2], 240, { a: .8, d: 9 }), spot([1.2, 4.7, 5.2], [6, 2.4, 5.2], 240, { a: .8, d: 9 }), spot([0, 4.8, 5.2], [0, 0, 5.2], 420, { a: .8, d: 8 })], points: [point([0, 3.6, 5.2], 34, { c: 0xffe2b0, d: 9 }), point([0, 2.6, 2], 14, { c: 0xffd9a8, d: 6 })] };
}

// ------------------------------------------------------------------ atrium
function buildAtrium(ctx, M) {
  const { L, zones } = ctx, Z = zones.atrium, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(52), H = AB.h;
  room(ctx, Z, M.atrium, AB, { open: { n: [hole(-2, 2, 3.6)], w: [door(15.4, 19.4, 3.8, 0xffae5c)], e: [door(15.4, 19.4, 3.8, 0xb9e28a)], s: [door(-2.5, 2.5, 4.2), door(15, 19, 3.6, 0x9fd0ff)] }, ceil: false, roof: false, skirt: L.brass, frame: L.brass });
  // the soffit, with the dome let into it
  const sh = new THREE.Shape(); sh.moveTo(AB.x0 - WT, -(AB.z0 - WT)); sh.lineTo(AB.x1 + WT, -(AB.z0 - WT)); sh.lineTo(AB.x1 + WT, -(AB.z1 + WT)); sh.lineTo(AB.x0 - WT, -(AB.z1 + WT)); sh.closePath();
  const hp = new THREE.Path(); hp.absarc(DOME.x, -DOME.z, DOME.a, 0, TAU, true); sh.holes.push(hp);
  const cg = new THREE.ExtrudeGeometry(sh, { depth: WT, bevelEnabled: false, curveSegments: 72 }); cg.rotateX(-Math.PI / 2); b.geo(M.atrium.ceil, cg, 0, H, 0);
  const DR = (DOME.a ** 2 + DOME.rise ** 2) / (2 * DOME.rise), yc = H + DOME.rise - DR, th = Math.asin(DOME.a / DR);
  const dg = new THREE.SphereGeometry(DR, 72, 18, 0, TAU, 0, th), uv = dg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 3);
  mesh(Z.group, dg, M.dome, DOME.x, yc, DOME.z, { cast: false });
  for (let k = 0; k < 12; k++) b.geo(L.brass, new THREE.TorusGeometry(DR - .04, .06, 8, 24, th).rotateZ(Math.PI / 2 - th), DOME.x, yc, DOME.z, { ry: k * TAU / 12, cast: false });
  b.geo(L.brass, new THREE.TorusGeometry(DOME.a, .16, 12, 96), DOME.x, H, DOME.z, { rx: Math.PI / 2, cast: false }).geo(glow(0xffd9a0, 4.5), new THREE.TorusGeometry(DOME.a - .08, .05, 6, 96), DOME.x, H + .2, DOME.z, { rx: Math.PI / 2, cast: false });
  b.cyl(glow(0xffc98a, 6), 1.1, .04, DOME.x, H + DOME.rise - .09, DOME.z, { seg: 40, cast: false }).geo(L.brass, new THREE.TorusGeometry(1.14, .07, 8, 48), DOME.x, H + DOME.rise - .1, DOME.z, { rx: Math.PI / 2, cast: false });
  // travertine columns down both long walls, lights in the soffit
  for (const x of [-21.4, -12, -5.4, 5.4, 12, 21.4]) for (const z of [AB.z0 + .95, AB.z1 - .95]) P.column(ctx, b, x, z, H, { r: .36, shaft: M.stone });
  for (let x = -21; x <= 21; x += 6) for (const z of [12.6, 24.2]) if (Math.hypot(x - DOME.x, z - DOME.z) > DOME.a + .6) b.cyl(L.brass, .2, .03, x, H - .015, z, { seg: 20, cast: false }).cyl(glow(0xffe6c2, 5), .14, .012, x, H - .034, z, { seg: 20, cast: false });
  // ring lights over the two lounges
  for (const x of [-11, 11]) { b.geo(L.brass, new THREE.TorusGeometry(2, .06, 10, 72), x, 6.3, 18.4, { rx: Math.PI / 2 }).geo(glow(0xffd9a0, 5), new THREE.TorusGeometry(2, .026, 6, 72), x, 6.236, 18.4, { rx: Math.PI / 2, cast: false }); for (let k = 0; k < 4; k++) b.cyl(L.blackMetal, .008, H - 6.3, x + Math.cos(k * TAU / 4 + .78) * 2, (H + 6.3) / 2, 18.4 + Math.sin(k * TAU / 4 + .78) * 2, { seg: 6, cast: false }); }
  // palms by every door, signs over the wings
  for (const [x, z] of [[-23.1, 14.4], [-23.1, 20.4], [23.1, 14.4], [23.1, 20.4], [-3.2, 11.2], [3.2, 11.2], [-3.7, 25.6], [3.7, 25.6], [14, 25.6], [20, 25.6]]) P.plant(ctx, Z, x, z, { kind: 'palm', trunk: 1.5 + R() * .5, r: .36, h: .56, pot: L.brass, seed: (x * 7 + z) | 0 });
  nameSign(ctx, Z, AB.x0 + .07, 4.9, 17.4, Math.PI / 2, 4.6, 1.05, 'The cantina', 'Off the clock', '#ffae5c');
  nameSign(ctx, Z, AB.x1 - .07, 4.9, 17.4, -Math.PI / 2, 4.6, 1.05, 'The garden', 'Languages, tools and platforms', '#b9e28a');
  nameSign(ctx, Z, 17, 4.7, AB.z1 - .07, Math.PI, 5.6, 1.05, 'The observation gallery', 'The worlds, out of the windows', '#9fd0ff');
  nameSign(ctx, Z, 0, 5.4, AB.z1 - .07, Math.PI, 5.2, 1.05, 'The Home screen', 'Straight ahead', ACCH);
  // west lounge: the holotable between two sofas
  P.rug(ctx, Z, M.carpetRug, -11, 18.4, 6.4, 6.6); P.sofa(ctx, Z, -11, 15.9, 0, { w: 2.8, mat: PM.cream, pillow: PM.navy }); P.sofa(ctx, Z, -11, 20.9, Math.PI, { w: 2.8, mat: PM.cream, pillow: PM.navy });
  const hg = P.grp(Z.group, -11, 0, 18.4), hb = new Builder(hg);
  hb.geo(L.walnut, new THREE.LatheGeometry([[.5, 0], [.56, .04], [.56, .1], [.44, .16], [.4, .6], [.95, .7], [.98, .76]].map(p => new THREE.Vector2(p[0], p[1])), 40)).cyl(L.blackGloss, .98, .03, 0, .775, 0, { seg: 48 }).geo(L.brass, new THREE.TorusGeometry(.98, .022, 8, 64), 0, .78, 0, { rx: Math.PI / 2 });
  hb.geo(glow(ACC, 4), new THREE.TorusGeometry(.6, .012, 6, 64), 0, .795, 0, { rx: Math.PI / 2, cast: false }); hb.finish(); ctx.blocks.push([-11, 0, 18.4, 1.15]);
  const cone = mesh(hg, new THREE.CylinderGeometry(.85, .5, 1.5, 40, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(ACC).multiplyScalar(.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 1.55, 0); ctx.noAO.push(cone);
  const holoT = canvasTex(1024, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(255,210,122,.07)'; c.fillRect(0, 0, w, h); c.strokeStyle = ACCH; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = ACCH; c.font = `500 34px ${FONT_M}`; c.fillText('HOME STATION · THE CONCOURSE', 54, 96);
    c.fillStyle = '#fff6e0'; c.font = `700 150px ${FONT_D}`; c.fillText(PROFILE.name, 50, 268); c.fillStyle = ACCH; c.font = `600 46px ${FONT_D}`; c.fillText(PROFILE.identity, 54, 356); c.fillStyle = '#e8dcc0'; c.font = `500 30px ${FONT_M}`; c.fillText('B.S. Computer Science · Northeastern University · May 2027', 54, 432); });
  const holo = P.grp(hg, 0, 1.75, 0); for (const ry of [0, Math.PI]) { const m = mesh(holo, new THREE.PlaneGeometry(2.3, 1.15), screenMat(holoT, 1.5, { additive: true, side: THREE.FrontSide }), 0, 0, ry ? -.01 : .01, { ry }); ctx.noAO.push(m); }
  Z.tick.push(t => { holo.rotation.y = Math.sin(t * .25) * .5 + Math.PI / 2; holo.position.y = 1.75 + Math.sin(t * .9) * .03; });
  // east lounge: four chairs round a table, a postcard on it
  P.rug(ctx, Z, M.wineRug, 11, 18.4, 6.2, 6.2);
  for (const [dx, dz, ry] of [[-1.9, 0, Math.PI / 2], [1.9, 0, -Math.PI / 2], [0, -1.9, 0], [0, 1.9, Math.PI]]) P.armchair(ctx, Z, 11 + dx, 18.4 + dz, ry, { mat: PM.tan });
  P.roundTable(ctx, Z, 11, 18.4, { r: .62, h: .46, top: M.slate }); { const tb = new Builder(Z.group); P.books(ctx, tb, R, 11.22, .46, 18.2, 3); P.urn(tb, L.brass, 10.78, .46, 18.62, .5); tb.finish(); }
  postcard(ctx, Z, 0, 10.9, .462, 18.2, .4);
  for (const [x, z] of [[-14.2, 18.4], [14.2, 15.6]]) P.floorLamp(ctx, Z, x, z);
  b.finish();
  buildOrrery(ctx, M);
  // the walls: who, now, the home system; study and focus opposite
  const mono = canvasTex(760, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#141a24'); g.addColorStop(1, '#07090c'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.fillRect(0, 0, w, 10);
    c.strokeStyle = ACCH; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, 330, 200, 0, 7); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(w / 2, 330, 226, 0, 7); c.stroke(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 - .5; c.fillStyle = PAGES[k].accent; c.beginPath(); c.arc(w / 2 + Math.cos(a) * 226, 330 + Math.sin(a) * 226, 11, 0, 7); c.fill(); }
    c.fillStyle = '#fff6e0'; c.textAlign = 'center'; c.font = `700 210px ${FONT_D}`; c.fillText('TP', w / 2, 404); c.font = `700 84px ${FONT_D}`; c.fillText(PROFILE.name, w / 2, 700);
    c.fillStyle = ACCH; c.font = `600 33px ${FONT_D}`; c.fillText('Technical Program Manager', w / 2, 772); c.fillText('& Software Engineer', w / 2, 816); c.fillStyle = '#aab4c0'; c.font = `500 24px ${FONT_M}`; c.fillText('GITHUB · LINKEDIN · TILAKPATELL.COM', w / 2, 930);
  });
  panel(ctx, Z, 'n', AB, -16.5, 3.3, 3.4, 4.58, { title: PROFILE.name, accent: ACCH, card: { kicker: 'Who', title: PROFILE.name, sub: PROFILE.identity, stack: [], lines: [PROFILE.lead, PROFILE.focus, PROFILE.offClock], links: PROFILE.links } }, { tex: mono, res: 760, range: 10 });
  panel(ctx, Z, 'n', AB, -8.7, 2.9, 3.2, 3.5, { kicker: 'About', title: 'Now', accent: ACCH, lines: [PROFILE.lead], bullets: false, body: .056, card: { kicker: 'About', title: 'Now', stack: [], lines: [PROFILE.lead, PROFILE.focus], links: [['The Home page', 'https://tilakpatell.com/home']] } });
  panel(ctx, Z, 'n', AB, 8.7, 2.9, 3.2, 3.5, { kicker: 'The orrery overhead', title: 'The home system', accent: ACCH, bullets: false, body: .054, lines: ['Home · Experience · Projects · Résumé · Contact · Terminal: the site’s 6 pages, 6 stations on one ring round the sun.'], foot: 'Going round as they do on the map, 2026' });
  panel(ctx, Z, 's', AB, -8.7, 2.9, 3.2, 3.5, { kicker: `${EDUCATION.where} · ${EDUCATION.gpa}`, title: EDUCATION.school, sub: `${EDUCATION.degree} · ${EDUCATION.grad}`, accent: '#e0584f', bullets: false, body: .05, lines: [EDUCATION.coursework.join(' · ')],
    card: { kicker: 'Study', title: EDUCATION.school, sub: EDUCATION.degree, stack: EDUCATION.coursework, lines: [EDUCATION.where, `Graduating ${EDUCATION.grad}`, EDUCATION.gpa] } });
  panel(ctx, Z, 's', AB, 8.7, 2.9, 3.2, 3.5, { kicker: 'Focus', title: 'What I work on', accent: ACCH, lines: FOCUS.map(f => f.title), body: .062, card: { kicker: 'Focus', title: 'What I work on', stack: [], lines: FOCUS.map(f => `${f.title}: ${f.body}`) } });
  // a chart of the home system on the east end of the north wall
  const chart = canvasTex(760, 1024, (c, w, h) => {
    c.fillStyle = '#080b10'; c.fillRect(0, 0, w, h); const Rr = rng(8); for (let k = 0; k < 500; k++) { c.fillStyle = `rgba(255,${220 + Rr() * 35 | 0},${180 + Rr() * 70 | 0},${Rr() * .7})`; c.fillRect(Rr() * w, Rr() * h, 1.6, 1.6); }
    c.translate(w / 2, 470); c.fillStyle = '#ffb45e'; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill(); c.strokeStyle = 'rgba(201,162,74,.9)'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 0, 150, 150 * .5, -.2, 0, 7); c.stroke();
    PAGES.forEach((p, k) => { const a = k * TAU / 6 + .4, x = Math.cos(a) * 150, y = Math.sin(a) * 75; c.save(); c.rotate(-.2); c.fillStyle = p.accent; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.restore(); });
    WORLDS.forEach((wd, k) => { const r = 190 + k * 14; c.strokeStyle = 'rgba(201,162,74,.28)'; c.lineWidth = 1; c.beginPath(); c.ellipse(0, 0, r, r * .5, -.2, 0, 7); c.stroke(); const a = k * 2.4; c.save(); c.rotate(-.2); c.fillStyle = wd[2]; c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r * .5, 5, 0, 7); c.fill(); c.restore(); });
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = ACCH; c.fillRect(0, 0, w, 10); c.font = `500 24px ${FONT_M}`; c.fillText('CHART', 44, 70); c.fillStyle = '#fff6e0'; c.font = `700 62px ${FONT_D}`; c.fillText('The home system', 42, 140); c.font = `500 24px ${FONT_M}`; c.fillStyle = '#aab4c0'; c.fillText('6 STATIONS · 13 WORLDS BEYOND', 44, h - 50);
  });
  panel(ctx, Z, 'n', AB, 16.5, 3.3, 3.4, 4.58, { title: 'Chart of the home system', accent: ACCH, card: { kicker: 'Chart', title: 'The home system', stack: [], lines: ['Six stations on one ring round the sun: ' + PAGES.map(p => p.label).join(', ') + '.', 'Thirteen worlds on rings beyond: ' + WORLDS.map(w => w[0]).join(', ') + '.'] } }, { tex: chart, res: 760, range: 10 });
  // the course console, turned to the orrery
  P.consoleStand(ctx, Z, 5.4, 13.9, 2.3, ACCH, 'SET A COURSE', 'the console by the orrery', 'Set a course', () => {
    const pods = ctx.orrery.bearings(), w0 = ctx.orrery.world(0); mark(ctx, 'course');
    ctx.act.stations({ kicker: 'The console by the orrery', title: 'Set a course', sub: 'Pick a station: the console gives its bearing from the sun, as the orrery hangs it now.',
      lines: [...pods.map(p => `${p.label}: bearing ${String(p.deg).padStart(3, '0')}°, ${p.out.toLocaleString('en-US')} out from the sun`), `${WORLDS.length} worlds ride the outer rings. Nearest: ${WORLDS[0][1]}, bearing ${String(w0.deg).padStart(3, '0')}°, ${w0.out.toLocaleString('en-US')} out.`] });
  }, { body: L.brass });
  Z.rig = {
    spots: [spot([0, H + DOME.rise - .4, DOME.z], [0, 0, DOME.z], 1700, { c: 0xffc98a, a: .62, pen: .5, d: 15 }), spot([-11, 8.2, 18.4], [-11, 0, 18.4], 760, { a: .62, d: 11 }), spot([11, 8.2, 18.4], [11, 0, 18.4], 760, { a: .62, d: 11 }), spot([-13.6, 7.6, 15.2], [-16.5, 3.2, AB.z0], 520, { c: 0xffe2bd, a: .6, d: 11 })],
    points: [point([0, ORR.y, DOME.z], 110, { c: 0xffb45e, d: 15 }), point([-11, 5.6, 18.4], 60, { c: 0xffd9a0, d: 12 }), point([11, 5.6, 18.4], 60, { c: 0xffd9a0, d: 12 }), point([0, H + 1.4, DOME.z], 90, { c: 0xffd9a0, d: 11 })],
  };
}

/** The orrery under the dome: the home sun, three armillary rings, six station pods on one ring, thirteen worlds on rings beyond. */
function buildOrrery(ctx) {
  const { L, zones } = ctx, Z = zones.atrium, g = P.grp(Z.group, DOME.x, ORR.y, DOME.z), top = AB.h + DOME.rise - .1 - ORR.y, fx = new Builder(g);
  mesh(g, new THREE.SphereGeometry(ORR.sun, 40, 24), glow(0xffb45e, 5), 0, 0, 0, { cast: false });
  fx.cyl(L.brass, .03, top - ORR.sun, 0, (top + ORR.sun) / 2, 0, { seg: 10 }).geo(L.brass, new THREE.TorusGeometry(.5, .035, 8, 48), 0, ORR.sun + .3, 0, { rx: Math.PI / 2 }).geo(L.brass, new THREE.TorusGeometry(.42, .02, 8, 48), 0, ORR.sun + .42, 0, { rx: Math.PI / 2 });
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8; fx.geo(L.brass, new THREE.ConeGeometry(.05, .3, 8), Math.cos(a) * .46, ORR.sun + .5, Math.sin(a) * .46); fx.cyl(L.brass, .012, .5, Math.cos(a) * .25, ORR.sun + .36, Math.sin(a) * .25, { rz: Math.PI / 2 - .5, ry: -a, seg: 6 }); }
  fx.finish();
  const arms = [1.2, 1.5, 1.8].map((r, i) => { const h = P.grp(g, 0, 0, 0); h.rotation.set(.5 + i * .7, i * 1.1, .3 * i); mesh(h, new THREE.TorusGeometry(r, .03, 10, 96), L.brass); mesh(h, new THREE.TorusGeometry(r, .012, 6, 96), L.gold, 0, 0, 0, { rx: 0 }).scale.set(1.02, 1.02, 3.2); return h; });
  // the six stations on one ring
  const ring = P.grp(g, 0, 0, 0), rb = new Builder(ring), pods = [];
  rb.geo(L.brass, new THREE.TorusGeometry(ORR.ring, .022, 8, 128), 0, 0, 0, { rx: Math.PI / 2 });
  PAGES.forEach((pg, i) => { const a = i * TAU / 6 + .4, x = Math.cos(a) * ORR.ring, z = Math.sin(a) * ORR.ring, col = new THREE.Color(pg.accent);
    rb.cyl(L.brass, .008, ORR.ring - .9, Math.cos(a) * (ORR.ring + .9) / 2, 0, Math.sin(a) * (ORR.ring + .9) / 2, { rz: Math.PI / 2, ry: -a, seg: 6 });
    rb.cyl(L.pWhite, .1, .34, x, 0, z, { rx: Math.PI / 2, ry: -a, seg: 20 }).geo(glow(col.getHex(), 4), new THREE.TorusGeometry(.104, .016, 6, 24), x, 0, z, { ry: -a + Math.PI / 2, cast: false });
    for (const s of [-1, 1]) rb.box(L.solar, .3, .012, .16, x + Math.cos(a) * s * .28, 0, z + Math.sin(a) * s * .28, { ry: -a });
    rb.geo(glow(col.getHex(), 6), new THREE.SphereGeometry(.03, 8, 6), x, .13, z, { cast: false }); pods.push({ a, label: pg.label }); });
  rb.cyl(L.brass, .9, .03, 0, 0, 0, { seg: 40, open: true }); rb.finish();
  // the worlds beyond, each on a ring of its own
  const worlds = WORLDS.map((w, i) => { const r = ORR.ring + .55 + i * .25, h = P.grp(g, 0, 0, 0), wb = new Builder(h), a0 = i * 2.4, s = .075 + (i * 7 % 5) * .016;
    h.rotation.set((i % 2 ? 1 : -1) * .035 * (1 + i % 3), 0, (i % 3 - 1) * .03); wb.geo(L.brass, new THREE.TorusGeometry(r, .006, 5, 160), 0, 0, 0, { rx: Math.PI / 2, cast: false });
    wb.geo(L.plain({ color: w[2], metalness: .2, roughness: .45, emissive: w[2], emissiveIntensity: .35 }), new THREE.SphereGeometry(s, 20, 14), Math.cos(a0) * r, 0, Math.sin(a0) * r);
    if (i % 4 === 0) wb.geo(L.brass, new THREE.TorusGeometry(s * 1.7, .008, 5, 32), Math.cos(a0) * r, 0, Math.sin(a0) * r, { rx: Math.PI / 2 - .4 });
    wb.finish(); return { h, r, a0, sp: .05 / (1 + i * .22) }; });
  let boost = 0;
  Z.tick.push((t, dt) => { boost = Math.max(0, boost - dt * .25); const k = 1 + boost * 14; ring.rotation.y -= dt * .035 * k; arms.forEach((h, i) => { h.rotation.y += dt * (.22 - i * .06) * k; h.rotation.x += dt * .05 * (i - 1) * k; }); worlds.forEach(w => { w.h.rotation.y -= dt * w.sp * k; }); });
  const deg = a => ((Math.round(a * 180 / Math.PI) % 360) + 360) % 360;
  ctx.orrery = { bearings: () => pods.map(p => ({ label: p.label, deg: deg(p.a - ring.rotation.y + Math.PI / 2), out: Math.round(ORR.ring * 1000) })), world: i => ({ deg: deg(worlds[i].a0 - worlds[i].h.rotation.y + Math.PI / 2), out: Math.round(worlds[i].r * 1000) }) };
  hot(ctx, 'atrium', Z.group, [5, 2.2, 5], [DOME.x, ORR.y, DOME.z], 'Turn the orrery', () => { boost = 1; ctx.act.card({ accent: ACCH, kicker: 'The orrery overhead', title: 'The home system', stack: PAGES.map(p => p.label), lines: ['The site’s 6 pages are 6 stations on one ring round the sun.', `Beyond them, ${WORLDS.length} worlds ride rings of their own: ${WORLDS.map(w => w[1]).join(', ')}.`] }); }, 16, [0, -2.3, 0]);
  // the same system drawn on the floor beneath
  decal(Z, paintDecal(1536, 1536, (c, w) => {
    c.translate(w / 2, w / 2); const u = w / 13.4; c.strokeStyle = '#6e5226'; c.fillStyle = '#6e5226'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 6.5 * u, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 6.2 * u, 0, 7); c.stroke();
    for (let k = 0; k < 72; k++) { c.save(); c.rotate(k * TAU / 72); c.fillRect(-1.5, -6.2 * u, 3, k % 6 ? 12 : 30); c.restore(); }
    c.lineWidth = 5; c.beginPath(); c.arc(0, 0, ORR.ring * u, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, ORR.sun * 1.4 * u, 0, 7); c.fill(); for (let k = 0; k < 16; k++) { c.save(); c.rotate(k * TAU / 16); c.beginPath(); c.moveTo(0, -1.9 * u); c.lineTo(.12 * u, -1.0 * u); c.lineTo(-.12 * u, -1.0 * u); c.fill(); c.restore(); }
    c.lineWidth = 1.5; WORLDS.forEach((_, i) => { c.globalAlpha = .5; c.beginPath(); c.arc(0, 0, (ORR.ring + .55 + i * .25) * u * .9 + 30, 0, 7); c.stroke(); }); c.globalAlpha = 1;
    PAGES.forEach((p, i) => { const a = i * TAU / 6 + .4; c.save(); c.rotate(a + Math.PI / 2); c.fillStyle = p.accent; c.beginPath(); c.arc(0, -ORR.ring * u, 15, 0, 7); c.fill(); c.fillStyle = '#3d2f16'; c.font = `700 44px ${FONT_D}`; c.textAlign = 'center'; c.fillText(p.label.toUpperCase(), 0, -ORR.ring * u + 70); c.restore(); });
  }, .2, 53), 13.4, 13.4, DOME.x, DOME.z, 0, .007, { rough: .28 });
}

// ------------------------------------------------------------------ outside
function buildExterior(ctx, M) {
  const { L, zones } = ctx, Z = zones.ext, G = Z.group, b = new Builder(G), O = WT + CLAD;
  hull(ctx, { plate: M.plate, dark: M.plateDark, port: 0xffe1b0, portP: .13, accent: ACC, seed: 61, greeble: .7 });
  // atrium roof with the dome's seat cut out of it, and the brass dome over it
  const a2 = DOME.a + 1, top = AB.h + O, sh = new THREE.Shape(); sh.moveTo(AB.x0 - O, -(AB.z0 - O)); sh.lineTo(AB.x1 + O, -(AB.z0 - O)); sh.lineTo(AB.x1 + O, -(AB.z1 + O)); sh.lineTo(AB.x0 - O, -(AB.z1 + O)); sh.closePath();
  const hp = new THREE.Path(); hp.absarc(DOME.x, -DOME.z, a2 - .5, 0, TAU, true); sh.holes.push(hp);
  const rg = new THREE.ExtrudeGeometry(sh, { depth: CLAD, bevelEnabled: false, curveSegments: 64 }); rg.rotateX(-Math.PI / 2); b.geo(M.plate, rg, 0, AB.h + WT, 0);
  const rise = 6.4, DR = (a2 * a2 + rise * rise) / (2 * rise), yc = top + rise - DR, th = Math.asin(a2 / DR);
  const dg = new THREE.SphereGeometry(DR, 72, 20, 0, TAU, 0, th), uv = dg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 1.6);
  b.geo(M.plateBrass, dg, DOME.x, yc, DOME.z);
  for (let k = 0; k < 16; k++) b.geo(M.plateDark, new THREE.TorusGeometry(DR + .02, .13, 6, 24, th).rotateZ(Math.PI / 2 - th), DOME.x, yc, DOME.z, { ry: k * TAU / 16 });
  b.geo(M.plateDark, new THREE.TorusGeometry(a2, .32, 10, 96), DOME.x, top + .1, DOME.z, { rx: Math.PI / 2 });
  b.geo(L.brass, new THREE.LatheGeometry([[1.3, 0], [1.1, .3], [.5, .5], [.3, 1.4], [.42, 1.6], [.2, 1.9], [.07, 4.6], [0, 4.7]].map(p => new THREE.Vector2(p[0], p[1])), 28), DOME.x, top + rise - .12, DOME.z);
  const bl = mesh(G, new THREE.SphereGeometry(.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }), DOME.x, top + rise + 4.7, DOME.z, { cast: false });
  Z.tick.push(t => { const k = Math.max(0, Math.sin(t * 2.2)) ** 6; bl.material.color.setRGB(.4 + 9 * k, .08 + 1.2 * k, .05); });
  for (let x = -21; x <= 21; x += 6) for (const z of [12.4, 24.4]) if (Math.hypot(x, z - DOME.z) > a2 + 2) b.box(M.plateDark, 2.6, .5, 2.2, x, top + .25, z);
  // the halo: a ring carried on eight spokes from the crown of the dome, lit along its rim
  const HR = 30, HY = 23, sy0 = top + rise - 1.2;
  b.geo(M.plate, new THREE.TorusGeometry(HR, 1.5, 14, 160), DOME.x, HY, DOME.z, { rx: Math.PI / 2, sz: .62 }).geo(M.plateDark, new THREE.TorusGeometry(HR - 1.56, .22, 6, 160), DOME.x, HY, DOME.z, { rx: Math.PI / 2 }).geo(M.plateDark, new THREE.TorusGeometry(HR + 1.56, .22, 6, 160), DOME.x, HY, DOME.z, { rx: Math.PI / 2 });
  b.geo(glow(0xffe1b0, 3), new THREE.TorusGeometry(HR, .12, 5, 160), DOME.x, HY - .95, DOME.z, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + TAU / 16, r0 = 2.2, r1 = HR - 1.4, len = Math.hypot(r1 - r0, HY - sy0), rm = (r0 + r1) / 2;
    b.cyl(M.plateDark, .2, len, DOME.x + Math.cos(a) * rm, (HY + sy0) / 2, DOME.z + Math.sin(a) * rm, { rz: -(Math.PI / 2 - Math.atan2(HY - sy0, r1 - r0)), ry: -a, seg: 10, r2: .14 });
    for (let q = 0; q < 3; q++) { const aa = a + (q - 1) * TAU / 24; b.box(M.plateDark, 2.2, 1.1, 3.6, DOME.x + Math.cos(aa) * HR, HY + (q === 1 ? .9 : -.1), DOME.z + Math.sin(aa) * HR, { ry: -aa }); } }
  // the garden's glass roof sits in a curb
  for (const [x0, x1, z0, z1] of [[GB.x0 - O, GB.x1 + O, GB.z0 - O, GB.z0], [GB.x0 - O, GB.x1 + O, GB.z1, GB.z1 + O], [GB.x0 - O, GB.x0, GB.z0, GB.z1], [GB.x1, GB.x1 + O, GB.z0, GB.z1]]) b.bb(M.plate, x0, x1, GB.h, GB.h + O + .3, z0, z1);
  // solar wings off the bay's flanks
  for (const s of [-1, 1]) { const x0 = s * (HB.x1 + O);
    b.cyl(M.plateDark, .5, 9, x0 + s * 4.5, 8.5, -14, { rz: Math.PI / 2, seg: 16 }).cyl(L.foil, .9, 2.2, x0 + s * 1.2, 8.5, -14, { rz: Math.PI / 2, seg: 20 });
    for (const dz of [-6.3, 6.3]) { b.box(L.solar, 22, .12, 11, x0 + s * 20, 8.5, -14 + dz, { rx: -.42 }); b.box(M.plateDark, 22.4, .2, .3, x0 + s * 20, 8.5, -14 + dz, { rx: -.42 }); }
    b.cyl(M.plateDark, .28, 24, x0 + s * 20, 8.5, -14, { rz: Math.PI / 2, seg: 12 }).box(M.plateDark, .5, .5, 13.5, x0 + s * 9, 8.5, -14).box(M.plateDark, .5, .5, 13.5, x0 + s * 31, 8.5, -14);
  }
  // mast on the bay roof, thrusters behind the screen room, tanks under the hall
  const ht = HB.h + O; b.cyl(M.plateDark, .5, 1.2, -13, ht + .6, -5, { seg: 12 }).cyl(M.plateDark, .16, 13, -13, ht + 7, -5, { seg: 8 });
  for (const y of [4, 8, 11.5]) b.box(M.plateDark, 3.4 - y * .2, .1, .1, -13, ht + y, -5).box(M.plateDark, .1, .1, 3.4 - y * .2, -13, ht + y, -5);
  b.geo(L.pWhite, new THREE.SphereGeometry(1.5, 24, 10, 0, TAU, 0, 1.2), 9, ht + .2, -8, { rx: Math.PI, sy: .5 }).cyl(M.plateDark, .12, 1.6, 9, ht + .8, -8, { seg: 8 });
  for (const s of [-1, 1]) { b.geo(M.plateDark, new THREE.LatheGeometry([[.7, 0], [.9, .4], [1.5, 2.4], [1.6, 2.6], [1.45, 2.6], [.8, .5], [.5, .1]].map(p => new THREE.Vector2(p[0], p[1])), 28), s * 4, 4.5, SB.z1 + O - .1, { rx: Math.PI / 2 }); b.cyl(glow(0x8fc8ff, 3), .75, .05, s * 4, 4.5, SB.z1 + O + .5, { rx: Math.PI / 2, seg: 24, cast: false }); }
  for (const x of [-12, 12]) b.cyl(L.foil, 1.5, 11, x, -2.9, 18.4, { rz: Math.PI / 2, seg: 24 }).geo(L.foil, new THREE.SphereGeometry(1.5, 20, 10), x - 5.5, -2.9, 18.4).geo(L.foil, new THREE.SphereGeometry(1.5, 20, 10), x + 5.5, -2.9, 18.4);
  b.finish();
  // the station's name over the mouth
  const st = canvasTex(2048, 320, (c, w, h) => { c.fillStyle = '#0a0c10'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 250px ${FONT_D}`; c.fillText('H O M E', w / 2, h * .5 + 8); c.font = `500 46px ${FONT_M}`; c.textAlign = 'left'; c.fillText('THE CONCOURSE', 60, 70); c.textAlign = 'right'; c.fillText('TP · STATION 01 OF 06', w - 60, 70); });
  mesh(G, new THREE.PlaneGeometry(22, 3.44), screenMat(st, 1.5, { transparent: false, side: THREE.FrontSide }), 0, 12.95, HB.z0 - O - .86, { ry: Math.PI, cast: false }).material.depthWrite = true;
  Z.rig = { spots: [zones.hangar.rig.spots[0], zones.garden.rig.spots[0], zones.atrium.rig.spots[0], zones.gallery.rig.spots[0]], points: [zones.hangar.rig.points[3], zones.garden.rig.points[0], zones.gallery.rig.points[0], zones.atrium.rig.points[0]] };
}

export default {
  id: 'home', name: 'Home', title: 'Tilak Patel · Home station', code: 'Home station · the concourse',
  STOPS, ROLES: [], PROFILE: { links: PROFILE.links }, walk: [], hub: 'hangar', bay: BAY,
  preload: [
    ['Brushing brass and steel', ['brushed', 'paint', 'micro', 'fabric']], ['Rolling hull plate', ['hull', 'plating', 'solar', 'foil']], ['Casting cream panels and honing slate', ['hCream', 'hSlate']],
    ['Cutting travertine and trowelling plaster', ['hTravertine', 'hPlaster', 'hCoffer']], ['Glazing brick and laying parquet', ['hGlaze', 'hParquet', 'planks']],
    ['Setting pavers and planting the wall', ['hPavers', 'hAshlar', 'hLeaves']], ['Weaving carpet and padding the screen room', ['hCarpet', 'hWine', 'hPadded', 'hLacquer', 'ceil']], ['Packing freight', ['crate']],
  ],
  zones(Zone) {
    const Z = {}, z = (k, B, probe, o) => { Z[k] = new Zone(k, [B.x0, 0, B.z0], [B.x1, B.h, B.z1], probe, o); };
    z('hangar', HB, [0, 6, -12], { exposure: 1.0 }); z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.0 }); z('atrium', AB, [-4, 3.6, 15], { exposure: 1.0 });
    z('cantina', CB, [-33, 2.6, 17.4], { exposure: 1.4 }); z('garden', GB, [31, 4.6, 14], { exposure: 1.0 }); z('gallery', OB, [16, 3.4, 32], { exposure: 1.3 }); z('screen', SB, [0, 4.2, 32], { exposure: 1.25 });
    Z.ext = new Zone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: .8, envIntensity: 2.4 }); Z.ext.contains = () => false;
    Z.atrium.sunDyn = false;
    return Z;
  },
  zoneOrder: ['lobby', 'atrium', 'cantina', 'garden', 'gallery', 'screen', 'hangar'],
  sun: { center: [0, 6, 6], bounds: [[-46, 46], [-4, 27], [-31, 51]] },
  orbit: { tgt: [0, 7, 8], az: -.62, el: .3, r: 116, min: 70, max: 280, ell: [72, 46, 66] },
  outside: p => p.z < -30.5 || p.y > 27 || p.x < -46 || p.x > 46 || p.z > 51,
  door: [[0, 4, -10], [0, 5, -25], [0, 6, -48]],
  farZones: ['hangar', 'garden', 'gallery', 'atrium'],
  async build(ctx, step) {
    const M = surfaces(ctx);
    await step(.38, 'Assembling the bay');
    buildSky(ctx, { planetDir: [.55, -.5, .67] }); buildHangar(ctx, M); buildLobby(ctx, M);
    await step(.42, 'Raising the dome and hanging the orrery'); buildAtrium(ctx, M); await tick();
    await step(.46, 'Stocking the cantina'); buildCantina(ctx, M); await tick();
    await step(.5, 'Planting the garden'); await buildGarden(ctx, M); await tick();
    await step(.54, 'Glazing the gallery and hanging the screen'); buildGallery(ctx, M); buildScreen(ctx, M); await tick();
    await step(.58, 'Plating the hull'); buildExterior(ctx, M);
    await ctx.loadShip(BAY.ship).catch(e => console.warn('ship model unavailable', e));
    if (ctx.ship) { const [cx, , cz] = BAY.ship.pos, ry = BAY.ship.ry, d = [Math.sin(ry), Math.cos(ry)], s = [Math.cos(ry), -Math.sin(ry)], at = (a, c, y) => [cx + d[0] * a + s[0] * c, y, cz + d[1] * a + s[1] * c];
      const views = [[at(11.5, 4, 2), at(2, 0, 2.4)], [at(1, -9.5, 3), at(0, 0, 2)], [at(-11, 3.5, 4.2), at(-2, 0, 2.2)]]; let vi = 0;
      hot(ctx, 'hangar', ctx.zones.hangar.group, [7, 4.4, 16], [cx, 2.2, cz], 'Inspect the ship on the pad', () => { const v = views[vi++ % views.length]; ctx.act.fly(v[0], v[1]); }, 26, [0, 4.6, 0]).rotation.y = ry; }
    markers(ctx);
  },
};
