// Experience station, "the hall of roles": bay, lobby, the nave with an alcove for each of six roles, and three rooms off the crossing.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU, clamp } from '../kit.js';
import { canvasTex, paintDecal, FONT_D, FONT_M, rng } from '../tex.js';
import '../tex3.js';
import { buildSky } from '../world.js';
import { room, hull, field, bay, panel, nameSign, departures, markers, spot, point, decal, T as WT, CLAD } from '../shell.js';
import * as P from '../props.js';
import { PROFILE, ROLES as SITE_ROLES } from '../content.js';
import { ACC, ACCH, WARM, CASE, DAIS, HB, LB, NB, RB, IB, SB, BAY, MU, VAULT, RDOME, ROLES, YEAR, alcove, door, hole, surfaces, TODO, todoLines, stamp, stamped, stampCount, passportRing, roleCard, foot, cut } from './experience_plan.js';
import { DIORAMAS } from './experience_dioramas.js';
import { buildRotunda, buildInstruments, buildScreen, quiz } from './experience_wings.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const J = [0, 1.75, 12.6], C = [0, 1.75, 38.4], D1 = [0, 1.75, .6], D2 = [0, 1.75, 9.8];   // where the ways through the station meet
const HUD_ROLES = SITE_ROLES.map(r => ({ ...r, role: r.title, lines: [r.summary, ...r.bullets] }));
const STOPS = [
  { id: 'hangar', zone: 'hangar', label: 'Hangar', kicker: 'Experience station · the hall of roles', title: 'Hangar bay', accent: ACCH, stack: SITE_ROLES.map(r => r.short),
    lines: ['Six roles, AWS to SRC. Each has an alcove in the hall beyond the lobby, the oldest nearest the door.', 'Six pylons line the way from the pad: the same six, in the order you will meet them.'],
    here: 'The departures board on the left wall lists the six stations, one for each page of the site.', p: [8.6, 2.5, -1.7], look: [-4, 2.3, -12.5], via: [[5.6, 1.9, -1.4], [0, 1.9, -1.6], D1, [0, 1.75, 5.2], D2, J] },
  { id: 'lobby', zone: 'lobby', label: 'Lobby', kicker: 'Between the bay and the hall', title: 'Lobby', accent: ACCH, stack: ['Directory', 'Things to do'],
    lines: ['The directory on the left names the six roles and takes you to any of them. The board on the right lists five things to do on this station.'], here: 'Straight on for the hall.', p: [2.2, 1.75, 2.6], look: [-6, 2.4, 5.6], via: [D2, J] },
  { id: 'nave', zone: 'nave', label: 'Hall of roles', kicker: 'The nave · 32 m, six alcoves', title: 'The hall of roles', accent: ACCH, stack: ROLES.map(r => `${YEAR(r)} · ${r.short}`), roles: true,
    lines: ['Six alcoves, three a side, the oldest role by the lobby. Each has a case at its mouth, a working model on the dais and a plaque on the wall beyond.', 'The lights come up in each pair of alcoves as you reach them.'],
    here: 'Read the case at each alcove’s mouth to stamp the passport. The timeline runs down the floor.', p: [0, 1.9, 11.5], look: [0, 3.6, 30], via: [J] },
  { id: 'crossing', zone: 'nave', label: 'Crossing', kicker: 'The far end of the hall', title: 'The crossing', accent: ACCH, stack: ['Rotunda, east', 'Instrument room, west', 'Experience screen, ahead'],
    lines: ['The timeline turns east here, under a compass of light, and runs into the rotunda. The instrument room is opposite; the screen is straight on.'],
    here: 'Three questions wait at the lectern. Every answer is on the hall’s walls.', p: [-2.6, 1.75, 35.6], look: [4.6, 1.3, 40.9], via: [J] },
  { id: 'rotunda', zone: 'rotunda', label: 'Rotunda', kicker: 'East of the crossing · 2025 to 2026', title: 'The rotunda', accent: '#9fc4ff', stack: ROLES.map(r => r.short),
    lines: ['The timeline wound up: a ribbon of light round a column of light, a medallion for each role, the newest at the top.', 'Six panels on the walls carry one mark from each role.'],
    here: 'Use the lectern to wind the timeline up.', p: [19.3, 1.75, 38.4], look: [27.2, 5.4, 38.4], via: [[18.7, 1.75, 38.4], [14, 1.75, 38.4], C, J] },
  { id: 'instr', zone: 'instr', label: 'Instrument room', kicker: 'West of the crossing · each role’s tools', title: 'The instrument room', accent: '#6fe3ff', stack: ['Python', 'FastAPI', 'Qt/PySide6', 'LangGraph', 'Amazon Redshift', 'MCP'],
    lines: ['Six panels of tools, one for each role, and an armillary of six rings with a tile for every tool going round.'], here: 'Turn the armillary.', p: [-18.7, 1.75, 38.4], look: [-24.2, 1.9, 38.4], via: [[-18.7, 1.75, 38.4], [-14, 1.75, 38.4], C, J] },
  { id: 'screen', zone: 'screen', label: 'Experience screen', kicker: 'Straight ahead from the bay', title: 'The Experience screen', accent: ACCH, stack: ['tilakpatell.com/experience'],
    lines: ['The Experience page plays on the wall, a role at a time.'], here: 'Walk up to the screen and use it to pick a role.', p: [0, 1.75, 45.4], look: [0, 4.3, 55.6], via: [[0, 1.75, 43], C, J] },
  { id: 'ext', zone: 'ext', label: 'Exterior', kicker: 'Outside the hull', title: 'Experience station, outside', accent: '#c9d4e0', stack: ['Bay', 'Nave', 'Rotunda', 'Instrument room', 'Screen room'],
    lines: ['A long vaulted roof over the nave, braced by three fins a side: one for each alcove within. The dome with the lit eye is the rotunda’s. The mast behind carries six rings of light, a ring for each role.', 'Drag to orbit the station. Scroll, or push the stick, to move in or out.'],
    here: 'The bay mouth faces the sun.', p: [-60, 40, -100], look: [2, 5, 14], via: [] },
];

// ------------------------------------------------------------------ hangar bay
function buildHangar(ctx, M) {
  const { L, zones } = ctx, Z = zones.hangar, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(43);
  room(ctx, Z, M.hangar, HB, { open: { n: [BAY.mouth], s: [door(-2, 2, 3.6)] }, frame: M.bronze });
  field(ctx, Z, 'n', HB, BAY.mouth, [1, .6, .26]);
  bay(ctx, Z, HB, { mouth: 'n', way: 's', pad: BAY.pad, padR: BAY.padR, name: 'Experience', sub: 'The hall of roles · pad 01', accent: ACC, truss: M.steel, pier: M.hangar.wall, lamp: 0xffe9d0 });
  // the way in: a stone portal, the station's name over it
  b.box(M.stone, 1, 5.2, .7, -3, 2.6, -.36).box(M.stone, 1, 5.2, .7, 3, 2.6, -.36).box(M.block, 7.6, .7, .8, 0, 5.55, -.4).box(M.bronze, 7.8, .1, .9, 0, 5.95, -.4).box(M.bronze, 7.8, .08, .9, 0, 5.18, -.4).box(M.block, 8, .12, 1.6, 0, .06, -.8);
  nameSign(ctx, Z, 0, 7.4, -.07, Math.PI, 10.6, 2.0, 'Experience', 'Six roles, AWS to SRC', ACCH);
  for (const sx of [-1, 1]) ctx.blocks.push([sx * 3, 0, -.36, .6]);
  // six pylons along the way from the pad, the oldest role first
  ROLES.forEach((r, i) => {
    const s = i % 2 ? 1 : -1, k = Math.floor(i / 2), x = s * 3.4, z = -6.3 + k * 1.85, g = P.grp(Z.group, x, 0, z, Math.PI - s * .5), pb = new Builder(g);
    pb.box(M.block, .82, .16, .5, 0, .08, 0).box(M.stone, .7, 2.5, .38, 0, 1.41, 0).box(M.bronze, .78, .07, .46, 0, 2.7, 0).box(glow(new THREE.Color(r.accent).getHex(), 3), .7, .025, .02, 0, .19, .2, { cast: false }); pb.finish();
    const t = canvasTex(256, 880, (c, w, h) => { c.fillStyle = '#0b0d11'; c.fillRect(0, 0, w, h); c.fillStyle = r.accent; c.fillRect(0, 0, w, 8); c.textAlign = 'center'; c.fillStyle = ACCH; c.font = `500 30px ${FONT_M}`; c.fillText(`0${i + 1} / 06`, w / 2, 70);
      c.fillStyle = '#f2ede2'; c.font = `700 96px ${FONT_D}`; c.fillText(YEAR(r), w / 2, 190); c.save(); c.translate(w / 2 + 22, h - 60); c.rotate(-Math.PI / 2); c.textAlign = 'left'; c.fillStyle = r.accent; c.font = `700 84px ${FONT_D}`; c.fillText(r.short.toUpperCase(), 0, 0); c.restore(); });
    const pm = screenMat(t, 1.1, { transparent: false, side: THREE.FrontSide }); pm.depthWrite = true; mesh(g, new THREE.PlaneGeometry(.56, 1.93), pm, 0, 1.5, .192, { cast: false }); mesh(g, new THREE.PlaneGeometry(.56, 1.93), pm, 0, 1.5, -.192, { ry: Math.PI, cast: false }); ctx.blocks.push([x, 0, z, .52]);
  });
  // wall lights on the piers, a frieze down the east wall, benches
  for (const s of [-1, 1]) { for (const z of [-21, -14, -7]) P.sconce(ctx, b, s * 19.3, 4.4, z, -s * Math.PI / 2, { i: 6, cup: M.steel }); P.bench(ctx, Z, s * 18.6, -17.5, -s * Math.PI / 2, { w: 3, mat: PM.black, base: M.block, leg: M.bronze }); }
  for (const [z, t, u] of [[-17.5, '2025 — 2026', 'Apr 2025 to today'], [-10.5, 'The hall of roles', 'An alcove for each role'], [-3.5, 'Six roles', 'AWS to SRC']]) nameSign(ctx, Z, HB.x1 - .07, 6.9, z, -Math.PI / 2, 5, 1.5, t, u, ACCH);
  // exhibits in transit: crates by the walls
  for (const [x, z, n] of [[-15.5, -3.2, 2], [15.4, -3.4, 3], [-16.4, -24.2, 2], [16.2, -23.6, 1]]) { for (let k = 0; k < n; k++) { const s = 1.2 - k * .16; b.box([L.crateGrey, L.crateSand, L.crateOlive][(k + n) % 3], s * 1.3, s, s, x + (R() - .5) * .3, s / 2 + (k ? 1.2 + (k - 1) * 1.04 : 0), z + (R() - .5) * .3, { ry: (R() - .5) * .5 }); } ctx.blocks.push([x, 0, z, 1.3]); }
  b.finish();
  departures(ctx, Z, 'w', HB, -10.5, 5.6, ACCH);
  P.consoleStand(ctx, Z, 12.6, -25.3, .3, '#6fd6ff', 'EVA', 'step outside the station', 'Go outside', () => { ctx.act.stop('ext'); });
  Z.rig = {
    spots: [spot([7, 13.2, -8], [0, 1.2, -15], 3000, { c: 0xfff0de, a: .62, pen: .7, d: 44 }), spot([-11, 13.2, -19], [-1, 1, -14], 1700, { c: 0xcfe2ff, a: .6, d: 44 }), spot([0, 12.6, -8.5], [0, 0, -5], 1700, { c: WARM, a: .9, d: 36 }), spot([0, 13, -22], [0, 0, -24.5], 1100, { c: 0xffd9b0, a: 1, d: 36 })],
    points: [point([-18.2, 4.8, -14], 60, { c: WARM, d: 16 }), point([18.2, 4.8, -14], 60, { c: WARM, d: 16 }), point([0, 4.2, -1.8], 50, { c: WARM, d: 10 }), point([0, 9.5, -27.2], 170, { c: 0xffa860, d: 30 })],
  };
}

// ------------------------------------------------------------------ lobby
function buildLobby(ctx, M) {
  const { zones } = ctx, Z = zones.lobby, PM = P.mats(ctx), b = new Builder(Z.group);
  room(ctx, Z, M.lobby, LB, { open: { n: [hole(-2, 2, 3.6)], s: [door(-2, 2, 3.6)] }, cove: WARM, coveIn: .5, coveI: 3.5, skirt: M.bronze, frame: M.bronze });
  // six bronze rings in the floor, a stone bench either side, two torchères
  decal(Z, paintDecal(1024, 1024, (c, w) => { c.translate(w / 2, w / 2); c.lineWidth = 9; for (let k = 0; k < 6; k++) { c.strokeStyle = k === 5 ? '#c98a3c' : '#7a5d3c'; c.beginPath(); c.arc(0, 0, 70 + k * 76, 0, 7); c.stroke(); const a = k * 1.05 - 1.6; c.fillStyle = ROLES[k].accent; c.beginPath(); c.arc(Math.cos(a) * (70 + k * 76), Math.sin(a) * (70 + k * 76), 15, 0, 7); c.fill(); } }, .2, 33), 3.6, 3.6, 0, 5.2, 0, .007, { rough: .3 });
  for (const s of [-1, 1]) { P.bench(ctx, Z, s * 5.1, 2.9, -s * Math.PI / 2, { w: 1.8, mat: PM.black, base: M.block, leg: M.bronze });
    b.geo(M.bronze, new THREE.LatheGeometry([[.2, 0], [.2, .03], [.04, .08], [.03, 1.7], [.1, 1.76], [.17, 1.95]].map(p => new THREE.Vector2(p[0], p[1])), 20), s * 5.3, 0, 8.5).cyl(glow(WARM, 6), .15, .01, s * 5.3, 1.94, 8.5, { seg: 20, cast: false }); ctx.blocks.push([s * 5.3, 0, 8.5, .3]); }
  b.geo(M.bronze, new THREE.TorusGeometry(1.5, .05, 10, 64), 0, 4.2, 5.2, { rx: Math.PI / 2 }).geo(glow(WARM, 5), new THREE.TorusGeometry(1.5, .022, 6, 64), 0, 4.145, 5.2, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 3; k++) b.cyl(M.ink, .008, .8, Math.cos(k * TAU / 3) * 1.5, 4.6, 5.2 + Math.sin(k * TAU / 3) * 1.5, { seg: 6, cast: false });
  b.finish();
  const dir = canvasTex(1024, 1100, (c, w, h) => {
    c.fillStyle = '#07090c'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.fillRect(0, 0, w, 12); c.font = `500 28px ${FONT_M}`; c.fillText('THE HALL OF ROLES', 56, 86); c.font = `700 92px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText('Directory', 54, 184);
    ROLES.forEach((r, i) => { const a = alcove(i), y = 300 + i * 132; c.fillStyle = r.accent; c.fillRect(56, y - 58, 12, 92); c.font = `700 54px ${FONT_D}`; c.fillStyle = '#f4efe2'; c.fillText(r.org, 96, y - 8); c.font = `500 28px ${FONT_D}`; c.fillStyle = '#b9c2cc'; c.fillText(`${r.shortTitle} · ${r.when}`, 96, y + 34);
      c.textAlign = 'right'; c.font = `500 24px ${FONT_M}`; c.fillStyle = ACCH; c.fillText(`ALCOVE ${i + 1} · ${a.side.toUpperCase()}`, w - 56, y - 14); c.textAlign = 'left'; });
  });
  panel(ctx, Z, 'w', LB, 5.2, 2.55, 3.1, 3.33, { title: 'Directory', accent: ACCH }, { tex: dir, label: 'Read the directory', frame: M.bronzeDark, fn: () => ctx.act.card({ accent: ACCH, kicker: 'The hall of roles', title: 'Directory', sub: 'Six alcoves, the oldest role by the lobby. Pick one to go to it.', stack: [], lines: ['The alcoves alternate west and east as you walk up the nave.'],
    pick: ROLES.map((r, i) => [r.org, r.shortTitle, () => ctx.act.role(r.id), r.accent, `${YEAR(r)} · alcove ${i + 1}`]) }) });
  panel(ctx, Z, 'e', LB, 5.2, 2.55, 3.1, 3.33, { kicker: 'On this station', title: 'Things to do', accent: ACCH, lines: TODO.map(t => t[1]), body: .04 }, { label: 'Read the board', frame: M.bronzeDark, fn: () => ctx.act.card({ accent: ACCH, kicker: 'On this station', title: 'Things to do', stack: [], lines: todoLines() }) });
  Z.rig = { spots: [spot([-1.2, 4.7, 5.2], [-6, 2.4, 5.2], 240, { a: .8, d: 9 }), spot([1.2, 4.7, 5.2], [6, 2.4, 5.2], 240, { a: .8, d: 9 }), spot([0, 4.8, 5.2], [0, 0, 5.2], 380, { c: WARM, a: .8, d: 8 })], points: [point([0, 3.6, 5.2], 30, { c: WARM, d: 9 }), point([0, 2.6, 2], 12, { c: WARM, d: 6 }), point([0, 2.4, 8.4], 16, { c: WARM, d: 7 })] };
}

// ------------------------------------------------------------------ the nave
async function buildNave(ctx, M) {
  const { zones } = ctx, Z = zones.nave, PM = P.mats(ctx), b = new Builder(Z.group), H = NB.h, zm = (NB.z0 + NB.z1) / 2, len = NB.z1 - NB.z0, th = VAULT.th;
  room(ctx, Z, M.nave, NB, { open: { n: [hole(-2, 2, 3.6)], e: [door(36.4, 40.4, 3.8, 0x9fc4ff)], w: [door(36.4, 40.4, 3.8, 0x6fe3ff)], s: [door(-2.5, 2.5, 4.2)] }, ceil: false, roof: false, skirt: M.bronze, frame: M.bronze });
  // flat ceilings over the aisles, a coffered barrel over the middle, a rib and a ring lamp at every bay
  for (const s of [-1, 1]) b.bb(M.nave.ceil, s < 0 ? NB.x0 - WT : MU.col + .45, s < 0 ? -MU.col - .45 : NB.x1 + WT, H, H + WT, NB.z0 - WT, NB.z1 + WT);
  const vg = new THREE.CylinderGeometry(VAULT.R, VAULT.R, len, 48, 1, true, Math.PI - th, 2 * th), uv = vg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 7); vg.rotateX(Math.PI / 2);
  mesh(Z.group, vg, M.coffer, 0, VAULT.cy, zm, { cast: false });
  const seg = new THREE.Shape(); seg.moveTo(-VAULT.half, H); seg.absarc(0, VAULT.cy, VAULT.R, Math.PI / 2 + th, Math.PI / 2 - th, true); seg.closePath();
  b.geo(M.nave.wall, new THREE.ShapeGeometry(seg, 32), 0, 0, NB.z0 + .002).geo(M.nave.wall, new THREE.ShapeGeometry(seg, 32), 0, 0, NB.z1 - .002, { ry: Math.PI });
  for (let k = 0; k <= 4; k++) { const z = clamp(NB.z0 + k * MU.len, NB.z0 + .2, NB.z1 - .2); b.geo(M.bronze, new THREE.TorusGeometry(VAULT.R - .06, .11, 8, 40, 2 * th).rotateZ(Math.PI / 2 - th), 0, VAULT.cy, z, { cast: false }); }
  b.box(glow(WARM, 2.2), .1, .03, len - .6, 0, VAULT.cy + VAULT.R - .05, zm, { cast: false }).box(M.bronze, .34, .06, len - .4, 0, VAULT.cy + VAULT.R - .03, zm, { cast: false });
  for (let k = 0; k < 4; k++) { const z = NB.z0 + (k + .5) * MU.len, y = 8.7;
    b.geo(M.bronze, new THREE.TorusGeometry(2.1, .06, 10, 80), 0, y, z, { rx: Math.PI / 2 }).geo(glow(WARM, 4), new THREE.TorusGeometry(2.1, .026, 6, 80), 0, y - .064, z, { rx: Math.PI / 2, cast: false });
    for (let q = 0; q < 4; q++) { const a = q * TAU / 4 + .78, x = Math.cos(a) * 2.1, top = VAULT.cy + Math.sqrt(VAULT.R ** 2 - x * x); b.cyl(M.ink, .008, top - y, x, (top + y) / 2, z + Math.sin(a) * 2.1, { seg: 6, cast: false }); } }
  // the colonnade: a beam on five columns either side, the role's year and name on it in light
  for (const s of [-1, 1]) {
    b.bb(M.block, s * MU.col - .45, s * MU.col + .45, MU.beam, H, NB.z0, NB.z1).bb(M.bronze, s * MU.col - .5, s * MU.col + .5, MU.beam - .08, MU.beam, NB.z0, NB.z1).bb(M.bronze, s * MU.col - .5, s * MU.col + .5, H - .16, H - .1, NB.z0, NB.z1);
    for (const z of [NB.z0 + .56, 18.4, 26.4, 34.4, NB.z1 - .56]) P.column(ctx, b, s * MU.col, z, MU.beam - .08, { r: MU.colR, shaft: M.stone, metal: M.bronze });
    // partitions between the alcoves
    for (const z of [18.4, 26.4, 34.4]) { const xa = s * (MU.col + .62), xb = s * NB.x1; b.bb(M.part, Math.min(xa, xb), Math.max(xa, xb), 0, MU.partH, z - MU.part / 2, z + MU.part / 2).bb(M.bronze, Math.min(xa, xb), Math.max(xa, xb), MU.partH, MU.partH + .07, z - MU.part / 2 - .04, z + MU.part / 2 + .04).bb(M.bronze, xa - .05, xa + .05, 0, MU.partH, z - MU.part / 2 - .03, z + MU.part / 2 + .03);
      P.block(ctx, s * (MU.col + .62 + NB.x1) / 2, z, 0, NB.x1 - MU.col - .2, .36); }
  }
  ROLES.forEach((r, i) => {
    const a = alcove(i), t = canvasTex(1024, 150, (c, w, h) => { c.fillStyle = '#0c0e12'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ACCH; c.font = `700 96px ${FONT_D}`; c.fillText(`${YEAR(r)}  ·  ${r.short.toUpperCase()}`, w / 2, h / 2 + 6); c.fillStyle = r.accent; c.fillRect(40, h / 2 - 4, 70, 8); c.fillRect(w - 110, h / 2 - 4, 70, 8); });
    mesh(Z.group, new THREE.PlaneGeometry(5.6, .82), screenMat(t, 1.15, { transparent: false, side: THREE.FrontSide }), a.s * (MU.col - .47), 9.16, a.zc, { ry: -a.s * Math.PI / 2, cast: false }).material.depthWrite = true;
    b.box(M.bronze, .02, .94, 5.74, a.s * (MU.col - .458), 9.16, a.zc, { cast: false });
  });
  // the timeline down the floor: two lines of light 1.4 m apart, a tick a metre, the year and the names at each pair of alcoves
  const z0 = NB.z0 + .3, z1 = C[2] - 2.1, line = glow(ACC, 2.4);
  for (const s of [-1, 1]) b.box(line, .035, .012, z1 - z0, s * .7, .008, (z0 + z1) / 2, { cast: false }).box(line, NB.x1 - 2.1, .012, .035, (NB.x1 + 2.1) / 2, .008, C[2] + s * .7, { cast: false });
  for (let z = Math.ceil(z0); z < z1; z++) b.box(M.bronze, (z - NB.z0 | 0) % 8 === 4 ? 1.2 : .34, .006, .03, 0, .004, z + .4, { cast: false });
  for (let x = 3; x < NB.x1; x++) b.box(M.bronze, .03, .006, .34, x, .004, C[2], { cast: false });
  for (let k = 0; k < 3; k++) { const w = ROLES[2 * k], e = ROLES[2 * k + 1];
    decal(Z, paintDecal(1024, 512, (c, cw, ch) => { c.textAlign = 'center'; c.fillStyle = '#c98a3c'; c.font = `700 150px ${FONT_D}`; c.fillText(YEAR(w) === YEAR(e) ? YEAR(w) : `${YEAR(w)} / ${YEAR(e)}`.slice(0, 11), cw / 2, 190, cw - 80); c.font = `600 74px ${FONT_D}`; c.fillStyle = '#a8adb6';
      c.textAlign = 'left'; c.fillText('◄ ' + e.short, 40, 380, cw / 2 - 60); c.textAlign = 'right'; c.fillText(w.short + ' ►', cw - 40, 380, cw / 2 - 60); }, .12, 60 + k), 1.3, .65, 0, NB.z0 + k * 8 + 2.6, Math.PI, .007, { rough: .3 }); }
  decal(Z, paintDecal(1024, 1024, (c, w) => { c.translate(w / 2, w / 2); c.strokeStyle = '#c98a3c'; c.fillStyle = '#c98a3c'; c.lineWidth = 8; c.beginPath(); c.arc(0, 0, 480, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 440, 0, 7); c.stroke();
    for (let k = 0; k < 16; k++) { c.save(); c.rotate(k * TAU / 16); const l = k % 4 === 0 ? 430 : k % 2 === 0 ? 290 : 170; c.globalAlpha = k % 2 ? .5 : .9; c.beginPath(); c.moveTo(0, -l); c.lineTo(l * .08, 0); c.lineTo(-l * .08, 0); c.closePath(); c.fill(); c.restore(); } c.globalAlpha = 1; c.fillStyle = '#16181d'; c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fill(); }, .15, 64), 4, 4, C[0], C[2], 0, .0075, { rough: .28 });
  b.geo(line, new THREE.TorusGeometry(2.05, .02, 6, 96), C[0], .012, C[2], { rx: Math.PI / 2, cast: false });
  // the crossing: signs over the three doors, the hall's name high on the far wall, two sofas, the lectern
  nameSign(ctx, Z, NB.x1 - .07, 4.9, 38.4, -Math.PI / 2, 5.2, 1.05, 'The rotunda', 'The timeline, wound up', '#9fc4ff');
  nameSign(ctx, Z, NB.x0 + .07, 4.9, 38.4, Math.PI / 2, 5.2, 1.05, 'The instrument room', 'Each role’s tools', '#6fe3ff');
  nameSign(ctx, Z, 0, 5.35, NB.z1 - .07, Math.PI, 5.4, 1.05, 'The Experience screen', 'Straight ahead', ACCH);
  nameSign(ctx, Z, 0, 8.3, NB.z1 - .07, Math.PI, 9.4, 1.5, 'The hall of roles', 'Six roles · the oldest by the lobby', ACCH);
  for (const s of [-1, 1]) { P.sofa(ctx, Z, s * 10.4, 41.5, Math.PI, { w: 2.8, mat: PM.charcoal, base: M.block, pillow: PM.sand }); P.rug(ctx, Z, M.carpet, s * 10.4, 40.6, 4.4, 2.8); }
  quiz(ctx, Z, M, 4.9, 41, Math.PI);
  b.finish();
  await Promise.all(ROLES.map((r, i) => buildAlcove(ctx, M, r, i)));
  // light: the base rig is what the reflection probe sees; walking the nave brings up the pair of alcoves you stand between
  const rowRig = k => { const zc = NB.z0 + k * 8 + 4, w = ROLES[2 * k], e = ROLES[2 * k + 1], col = r => new THREE.Color(r.accent).lerp(new THREE.Color(0xffffff), .35).getHex(); return {
    spots: [spot([-MU.dais + 1.6, 9.3, zc], [-MU.dais, .6, zc], 1150, { c: DAIS, a: .52, pen: .6, d: 14 }), spot([MU.dais - 1.6, 9.3, zc], [MU.dais, .6, zc], 1150, { c: DAIS, a: .52, pen: .6, d: 14 }),
      spot([-MU.dais, 6.6, zc - .4], [-MU.dais, 3.2, zc + 3.75], 430, { c: WARM, a: .66, d: 9 }), spot([MU.dais, 6.6, zc - .4], [MU.dais, 3.2, zc + 3.75], 430, { c: WARM, a: .66, d: 9 })],
    points: [point([0, 8.2, zc], 110, { c: WARM, d: 15 }), point([0, 2.6, zc - 1.9], 26, { c: CASE, d: 10 }), point([-MU.dais, 2.9, zc], 30, { c: col(w), d: 8 }), point([MU.dais, 2.9, zc], 30, { c: col(e), d: 8 })] }; };
  const rows = [0, 1, 2].map(rowRig), cross = {
    spots: [spot([4.9, 8.6, 38.6], [4.9, 1, 41], 420, { c: WARM, a: .55, d: 11 }), spot([0, 9.4, 38.4], [0, 0, 38.4], 760, { c: WARM, a: .6, d: 12 }), spot([-10.4, 8.8, 38.6], [-10.4, .5, 41.4], 380, { c: WARM, a: .6, d: 11 }), spot([10.4, 8.8, 38.6], [10.4, .5, 41.4], 380, { c: WARM, a: .6, d: 11 })],
    points: [point([13.6, 3.2, 38.4], 26, { c: 0x9fc4ff, d: 8 }), point([-13.6, 3.2, 38.4], 26, { c: 0x6fe3ff, d: 8 }), point([0, 3.6, 40.8], 26, { c: WARM, d: 8 }), point([0, 6.4, 34.4], 30, { c: WARM, d: 10 })] };
  Z.rig = { spots: [spot([-9, 9.4, 14.4], [-11, 2, 22.4], 2600, { c: DAIS, a: 1.2, pen: 1, d: 26 }), spot([9, 9.4, 14.4], [11, 2, 22.4], 2600, { c: DAIS, a: 1.2, pen: 1, d: 26 }), spot([-9, 9.4, 38.4], [-11, 2, 30.4], 2600, { c: DAIS, a: 1.2, pen: 1, d: 26 }), spot([9, 9.4, 38.4], [11, 2, 30.4], 2600, { c: DAIS, a: 1.2, pen: 1, d: 26 })],
    points: [point([0, 8, 14.4], 260, { c: WARM, d: 22 }), point([0, 8, 22.4], 260, { c: WARM, d: 22 }), point([0, 8, 30.4], 260, { c: WARM, d: 22 }), point([0, 8, 38.4], 260, { c: WARM, d: 22 })] };
  let cur = rows[0]; Z.rigAt = p => { const k = p.z > MU.cross ? 3 : clamp(Math.floor((p.z - NB.z0) / 8), 0, 2), want = k === 3 ? cross : rows[k], ck = cur === cross ? 3 : rows.indexOf(cur);
    if (want !== cur && Math.abs(p.z - (NB.z0 + Math.max(k, ck) * 8)) > .7) cur = want; return cur; };
}

/** One alcove: the case at its mouth, the dais and its lamp, the working model, the plaque on the partition beyond, the year on the back wall. */
async function buildAlcove(ctx, M, r, i) {
  const { zones } = ctx, Z = zones.nave, a = alcove(i), s = a.s, b = new Builder(Z.group), acc = new THREE.Color(r.accent), hx = r.accent;
  // the dais and the lamp over it
  b.cyl(M.block, MU.daisR, MU.daisH, a.cx, MU.daisH / 2, a.zc, { seg: 64 }).geo(M.bronze, new THREE.TorusGeometry(MU.daisR, .035, 8, 96), a.cx, MU.daisH, a.zc, { rx: Math.PI / 2 }).geo(glow(acc.getHex(), 2.2), new THREE.TorusGeometry(MU.daisR + .05, .018, 6, 96), a.cx, .02, a.zc, { rx: Math.PI / 2, cast: false });
  b.cyl(M.ink, .3, .5, a.cx - s * 1.6, 9.55, a.zc, { seg: 20, r2: .2 }).cyl(M.ink, .02, .3, a.cx - s * 1.6, 9.9, a.zc, { seg: 8 }).cyl(glow(DAIS, 7), .24, .012, a.cx - s * 1.6, 9.294, a.zc, { seg: 20, cast: false });
  ctx.blocks.push([a.cx, 0, a.zc, MU.daisR + .15]);
  // the back wall: the year, tall, between two bronze fins
  const back = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#101319'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = hx; c.globalAlpha = .9; c.lineWidth = 5; c.font = `700 330px ${FONT_D}`; c.strokeText(YEAR(r), w / 2, h * .46); c.globalAlpha = 1; c.fillStyle = '#9aa1ab'; c.font = `500 40px ${FONT_M}`; c.fillText(`${r.field.toUpperCase()} · ${r.where.toUpperCase()}`, w / 2, h - 52); });
  mesh(Z.group, new THREE.PlaneGeometry(6.4, 3.2), screenMat(back, .55, { transparent: false, side: THREE.FrontSide }), s * (NB.x1 - .04), 5.6, a.zc, { ry: -s * Math.PI / 2, cast: false }).material.depthWrite = true;
  for (const dz of [-3.45, 3.45]) b.box(M.bronze, .12, 7.6, .1, s * (NB.x1 - .06), 3.8, a.zc + dz);
  b.finish();
  // the case at the mouth, on the lobby side, with the role's badge in it
  const cx = s * 7.5, cz = a.z0 + 1.9, g = P.grp(Z.group, cx, 0, cz, -s * Math.PI / 2), cb = new Builder(g);
  cb.box(M.bronze, .92, .08, .92, 0, .04, 0).box(M.block, .82, .94, .82, 0, .55, 0).box(M.bronze, .9, .06, .9, 0, 1.05, 0).box(M.felt, .74, .02, .74, 0, 1.09, 0).box(M.bronze, .86, .05, .86, 0, 1.925, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.cyl(M.bronze, .012, .84, sx * .4, 1.5, sz * .4, { seg: 8 });
  cb.cyl(glow(CASE, 6), .1, .008, 0, 1.895, 0, { seg: 16, cast: false }).cyl(M.bronze, .022, .2, 0, 1.2, -.06, { seg: 10 }).cyl(M.bronze, .3, .03, 0, 1.42, -.03, { rx: Math.PI / 2 - .3, seg: 48 });
  for (let k = 0; k < 3; k++) cb.cyl(M.bronze, .006, .46, Math.cos(k * TAU / 3 + .5) * .44, 2.17, Math.sin(k * TAU / 3 + .5) * .44, { seg: 6, cast: false });
  cb.finish();
  const glass = mesh(g, new THREE.BoxGeometry(.8, .8, .8), M.caseGlass, 0, 1.5, 0, { cast: false, recv: false }); ctx.noAO.push(glass);
  const badge = canvasTex(256, 256, (c, w) => { c.clearRect(0, 0, w, w); c.fillStyle = '#0c0e12'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.strokeStyle = hx; c.lineWidth = 9; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(128, 128, 96, 0, 7); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f2ede2'; let fs = 70; c.font = `700 ${fs}px ${FONT_D}`; while (c.measureText(r.short).width > 170 && fs > 20) { fs -= 2; c.font = `700 ${fs}px ${FONT_D}`; } c.fillText(r.short, 128, 124); c.fillStyle = hx; c.font = `500 20px ${FONT_M}`; c.fillText(YEAR(r), 128, 176); c.fillText(`0${i + 1}`, 128, 76); });
  mesh(g, new THREE.CircleGeometry(.28, 48), screenMat(badge, 1.1, { side: THREE.FrontSide }), 0, 1.425, -.013, { rx: -.3, cast: false });
  const rm = new THREE.MeshBasicMaterial({ color: acc.clone().multiplyScalar(.3) }); passportRing(i, rm); mesh(g, new THREE.TorusGeometry(.46, .022, 8, 64), rm, 0, 2.4, 0, { rx: Math.PI / 2, cast: false });
  ctx.blocks.push([cx, 0, cz, .68]);
  hot(ctx, 'nave', g, [1.1, 2.1, 1.1], [0, 1.1, 0], `Read the case: ${r.short}`, () => { const first = stamp(ctx, i); ctx.act.card(roleCard(r, `Case ${i + 1} of 6 · ${first ? 'stamped' : 'already stamped'} · ${stampCount()} of 6`)); }, 6, [0, 2.75, 0]);
  // the plaque on the partition beyond
  panel(ctx, Z, 's', { x0: 0, x1: 0, z0: 0, z1: a.z1 - MU.part / 2 }, a.cx + s * .4, 3.35, 4.8, 2.5, { kicker: `${r.short} · role ${i + 1} of 6`, title: r.org, sub: r.shortTitle, lines: [`${r.when} · ${r.where}`, cut(r.summary)], foot: foot(r), accent: hx, bullets: false, body: .036, card: roleCard(r) }, { frame: M.bronzeDark, range: 9 });
  // the working model on the dais, half as large again
  const dg = P.grp(Z.group, a.cx, MU.daisH, a.zc, -s * Math.PI / 2); dg.scale.setScalar(1.3);
  await DIORAMAS[i](ctx, Z, dg, M, r).catch(e => console.warn('diorama', r.id, e));
}

// ------------------------------------------------------------------ outside
function buildExterior(ctx, M) {
  const { L, zones } = ctx, Z = zones.ext, G = Z.group, b = new Builder(G), O = WT + CLAD, H = NB.h, zm = (NB.z0 + NB.z1) / 2, len = NB.z1 - NB.z0 + 2 * O;
  hull(ctx, { plate: M.plate, dark: M.plateDark, port: 0xffc98a, portP: .17, accent: ACC, seed: 71, greeble: .6 });
  // the nave's roof: one great plated barrel from wall to wall, a bronze rib at every bay, a lit spine, and a row of lights at the springing
  const hw = NB.x1 + O, rise2 = 7.2, R2 = (hw * hw + rise2 * rise2) / (2 * rise2), cy2 = H + O + rise2 - R2, th2 = Math.asin(hw / R2), arcAt = (f, dr = 0) => [(R2 + dr) * Math.sin(f), cy2 + (R2 + dr) * Math.cos(f)];
  b.bb(M.plateDark, NB.x0 - O, NB.x1 + O, H + WT, H + O, NB.z0 - O, NB.z1 + O);
  const vg = new THREE.CylinderGeometry(R2, R2, len, 72, 1, true, Math.PI - th2, 2 * th2), uv = vg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.8, uv.getY(i) * 2.4); vg.rotateX(Math.PI / 2); b.geo(M.plate, vg, 0, cy2, zm);
  const seg = new THREE.Shape(); seg.moveTo(-hw, H + O); seg.absarc(0, cy2, R2, Math.PI / 2 + th2, Math.PI / 2 - th2, true); seg.closePath();
  b.geo(M.plateDark, new THREE.ShapeGeometry(seg, 40), 0, 0, NB.z1 + O).geo(M.plateDark, new THREE.ShapeGeometry(seg, 40), 0, 0, NB.z0 - O, { ry: Math.PI });
  for (let k = 0; k <= 4; k++) b.geo(M.plateBronze, new THREE.TorusGeometry(R2 + .05, .36, 8, 48, 2 * th2).rotateZ(Math.PI / 2 - th2), 0, cy2, clamp(NB.z0 + k * MU.len, NB.z0 - O + .36, NB.z1 + O - .36));
  b.box(M.plateDark, 1.4, .6, len, 0, cy2 + R2 + .16, zm).box(glow(WARM, 3), .24, .06, len - 2, 0, cy2 + R2 + .5, zm, { cast: false });
  for (const s of [-1, 1]) { for (const f of [.28, .52]) { const [x, y] = arcAt(s * f, .08); b.box(M.plateDark, .5, .22, len, x, y, zm, { rz: -s * f }); }
    for (let z = NB.z0 + 1.4; z < NB.z1; z += 2) { const [x, y] = arcAt(s * (th2 - .1), .03); b.box(glow(0xffc98a, 2.8), .9, .5, .04, x, y, z, { rz: -s * (th2 - .1), cast: false }); }
    for (let z = NB.z0 + 4; z < NB.z1; z += 8) { const [x, y] = arcAt(s * .4, .03); b.box(glow(0xffe2bd, 2.4), 2.6, .05, 1.2, x, y, z, { rz: -s * .4, cast: false }); } }
  // three fins a side, one at each alcove wall, a pinnacle on each, carrying a long solar strip
  const fin = new THREE.Shape(); fin.moveTo(0, -1.4); fin.lineTo(10.4, -1.4); fin.lineTo(10.4, 1.2); fin.lineTo(1.3, H + .9); fin.lineTo(0, H + .9); fin.closePath();
  const fh = new THREE.Path(); fh.moveTo(1.3, .2); fh.lineTo(7.8, .2); fh.lineTo(1.3, 7.2); fh.closePath(); fin.holes.push(fh);
  for (const s of [-1, 1]) {
    for (const z of [NB.z0, 18.4, 26.4]) { const fg = new THREE.ExtrudeGeometry(fin, { depth: .8, bevelEnabled: false }), fx = s * (hw - .05); b.geo(M.plateDark, fg, fx, 0, z + (s > 0 ? -.4 : .4), { ry: s > 0 ? 0 : Math.PI });
      b.geo(M.plateBronze, new THREE.LatheGeometry([[.75, 0], [.8, .5], [.5, .9], [.42, 5.2], [.55, 5.5], [.2, 6.2], [.08, 9.4], [0, 9.5]].map(q => new THREE.Vector2(q[0], q[1])), 16), fx + s * .7, H + .9, z).box(glow(0xff5a30, 4), .3, .3, .3, s * (hw + 10.4), 1.35, z, { cast: false }).geo(glow(0xffe2bd, 5), new THREE.SphereGeometry(.14, 10, 8), fx + s * .7, H + 10.5, z, { cast: false }); }
    b.box(L.solar, 6.2, .12, 18, s * (hw + 7.6), 2.6, 17.9, { rz: s * .3 }).box(M.plateDark, 6.5, .2, .3, s * (hw + 7.6), 2.54, 17.9, { rz: s * .3 }).box(M.plateDark, .3, .3, 18.5, s * (hw + 7.6), 2.4, 17.9, { rz: s * .3 });
  }
  // the rotunda: a flat roof with the drum let into it, a plated dome with bronze ribs, and the eye at its crown
  const a2 = RDOME.a + 1.7, top = RB.h + O, sh = new THREE.Shape(); sh.moveTo(RB.x0 - O, -(RB.z0 - O)); sh.lineTo(RB.x1 + O, -(RB.z0 - O)); sh.lineTo(RB.x1 + O, -(RB.z1 + O)); sh.lineTo(RB.x0 - O, -(RB.z1 + O)); sh.closePath();
  const hp = new THREE.Path(); hp.absarc(RDOME.x, -RDOME.z, a2 - .5, 0, TAU, true); sh.holes.push(hp);
  const rg = new THREE.ExtrudeGeometry(sh, { depth: CLAD, bevelEnabled: false, curveSegments: 64 }); rg.rotateX(-Math.PI / 2); b.geo(M.plate, rg, 0, RB.h + WT, 0);
  const drum = 1.5, rise = 5.4, DR = (a2 * a2 + rise * rise) / (2 * rise), yc = top + drum + rise - DR, thd = Math.asin(a2 / DR), eye = .16;
  b.cyl(M.plateDark, a2 + .1, drum, RDOME.x, top + drum / 2, RDOME.z, { seg: 72, open: true }).geo(M.plateBronze, new THREE.TorusGeometry(a2 + .1, .26, 8, 96), RDOME.x, top + drum, RDOME.z, { rx: Math.PI / 2 }).geo(M.plateBronze, new THREE.TorusGeometry(a2 + .1, .2, 8, 96), RDOME.x, top + .1, RDOME.z, { rx: Math.PI / 2 });
  for (let k = 0; k < 24; k++) { const a = k * TAU / 24; b.box(glow(0xffc98a, 2.6), .7, .5, .04, RDOME.x + Math.cos(a) * (a2 + .13), top + drum * .5, RDOME.z + Math.sin(a) * (a2 + .13), { ry: Math.PI / 2 - a, cast: false }); }
  const dg = new THREE.SphereGeometry(DR, 72, 20, 0, TAU, eye, thd - eye), duv = dg.attributes.uv; for (let i = 0; i < duv.count; i++) duv.setXY(i, duv.getX(i) * 8, duv.getY(i) * 1.5); b.geo(M.plate, dg, RDOME.x, yc, RDOME.z);
  for (let k = 0; k < 12; k++) b.geo(M.plateBronze, new THREE.TorusGeometry(DR + .02, .15, 6, 24, thd - eye).rotateZ(Math.PI / 2 - thd), RDOME.x, yc, RDOME.z, { ry: k * TAU / 12 });
  const er = DR * Math.sin(eye), ey = yc + DR * Math.cos(eye); b.geo(M.plateBronze, new THREE.TorusGeometry(er, .22, 8, 48), RDOME.x, ey, RDOME.z, { rx: Math.PI / 2 }).cyl(glow(0xdfeaff, 5), er, .08, RDOME.x, ey - .05, RDOME.z, { seg: 40, cast: false });
  // the mast behind: six rings of light, a ring for each role, the oldest lowest
  const mx = 0, mz = SB.z1 - 3.4, my = SB.h + O; b.cyl(M.plateDark, .9, 1.2, mx, my + .6, mz, { seg: 16 }).cyl(M.plateDark, .22, 15, mx, my + 8.5, mz, { seg: 10, r2: .1 });
  ROLES.forEach((r, i) => { const y = my + 3 + i * 2, rr = 2.3 - i * .25; b.geo(M.plateDark, new THREE.TorusGeometry(rr, .1, 6, 48), mx, y, mz, { rx: Math.PI / 2 }).geo(glow(new THREE.Color(r.accent).getHex(), 3.4), new THREE.TorusGeometry(rr + .12, .05, 5, 48), mx, y, mz, { rx: Math.PI / 2, cast: false });
    for (let q = 0; q < 3; q++) b.cyl(M.plateDark, .04, rr, mx + Math.cos(q * TAU / 3) * rr / 2, y, mz + Math.sin(q * TAU / 3) * rr / 2, { rz: Math.PI / 2, ry: -q * TAU / 3, seg: 6 }); });
  const bl = mesh(G, new THREE.SphereGeometry(.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }), mx, my + 16.1, mz, { cast: false });
  Z.tick.push(t => { const k = Math.max(0, Math.sin(t * 2.2)) ** 6; bl.material.color.setRGB(.4 + 9 * k, .08 + 1.2 * k, .05); });
  // dishes on the instrument room, engines behind the screen room, tanks along the keel
  for (const [x, z, r] of [[-27.6, 35.6, 1.7], [-21.4, 41.4, 1.2]]) { const y = IB.h + O; b.cyl(M.plateDark, .16, 1.5, x, y + .75, z, { seg: 8 }).geo(L.pWhite, new THREE.SphereGeometry(r * 1.6, 28, 10, 0, TAU, 0, .68), x, y + 1.5 + r * 1.6 + .2, z, { rx: Math.PI, order: 'YXZ' }).cyl(M.plateDark, .04, r, x, y + 2 + r * .3, z, { seg: 6 }); }
  for (const x of [-4.6, 0, 4.6]) { b.geo(M.plateDark, new THREE.LatheGeometry([[.6, 0], [.75, .4], [1.25, 2.2], [1.33, 2.4], [1.2, 2.4], [.66, .5], [.4, .1]].map(p => new THREE.Vector2(p[0], p[1])), 28), x, 4.2, SB.z1 + O - .1, { rx: Math.PI / 2 }); b.cyl(glow(0x8fc8ff, 3), .6, .05, x, 4.2, SB.z1 + O + .5, { rx: Math.PI / 2, seg: 24, cast: false }); }
  b.box(M.plateDark, 1.2, 1.2, 30, 0, -2.3, zm); for (const z of [14.4, 22.4, 30.4, 38.4]) for (const s of [-1, 1]) b.geo(L.foil, new THREE.SphereGeometry(1.7, 24, 14), s * 2.6, -3.1, z);
  b.finish();
  const st = canvasTex(2048, 320, (c, w, h) => { c.fillStyle = '#0a0c10'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 196px ${FONT_D}`; c.fillText('E X P E R I E N C E', w / 2, h * .56 + 8, w - 120); c.font = `500 44px ${FONT_M}`; c.textAlign = 'left'; c.fillText('THE HALL OF ROLES', 60, 56); c.textAlign = 'right'; c.fillText('TP · STATION 02 OF 06', w - 60, 56); });
  mesh(G, new THREE.PlaneGeometry(22, 3.44), screenMat(st, 1.5, { transparent: false, side: THREE.FrontSide }), 0, 12.95, HB.z0 - O - .86, { ry: Math.PI, cast: false }).material.depthWrite = true;
  Z.rig = { spots: [zones.hangar.rig.spots[0], zones.hangar.rig.spots[1], zones.hangar.rig.spots[2], zones.hangar.rig.spots[3]], points: [zones.hangar.rig.points[3], zones.hangar.rig.points[0], zones.hangar.rig.points[1], zones.hangar.rig.points[2]] };
}

export default {
  id: 'experience', name: 'Experience', title: 'Tilak Patel · Experience station', code: 'Experience station · the hall of roles',
  STOPS, ROLES: HUD_ROLES, PROFILE: { links: PROFILE.links }, walk: [], hub: 'hangar', bay: BAY,
  preload: [
    ['Brushing bronze and steel', ['brushed', 'paint', 'micro', 'fabric', 'cloth']], ['Rolling hull plate', ['hull', 'plating', 'solar', 'foil']], ['Panelling the hall in charcoal', ['xWall', 'xSteel', 'xCoffer']],
    ['Polishing black marble', ['xFloor', 'xBlock']], ['Cutting pale stone for the columns', ['xStone']], ['Plastering the rotunda', ['xNight', 'xInstr', 'xParquet', 'planks']], ['Padding the screen room', ['xPad', 'xCarpet', 'ceil']], ['Crating the exhibits', ['crate']],
  ],
  zones(Zone) {
    const Z = {}, z = (k, B, probe, o, h) => { Z[k] = new Zone(k, [B.x0, 0, B.z0], [B.x1, h || B.h, B.z1], probe, o); };
    z('hangar', HB, [0, 6, -12], { exposure: 1.12 }); z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.15 }); z('nave', NB, [0, 4.4, 26.4], { exposure: 1.3, envIntensity: 1.5 }, 13);
    z('rotunda', RB, [RDOME.x - 3.5, 4.4, RDOME.z + 3], { exposure: 1.3 }, 14); z('instr', IB, [-22, 3, 40.6], { exposure: 1.3 }); z('screen', SB, [0, 4.2, 48], { exposure: 1.25 });
    Z.ext = new Zone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: .8, envIntensity: 2.4 }); Z.ext.contains = () => false;
    return Z;
  },
  zoneOrder: ['lobby', 'nave', 'rotunda', 'instr', 'screen', 'hangar'],
  sun: { center: [2, 6, 14], bounds: [[-36, 42], [-6, 32], [-31, 59]] },
  orbit: { tgt: [2, 7, 14], az: -.74, el: .36, r: 112, min: 74, max: 290, ell: [66, 46, 72] },
  outside: p => p.z < -30.5 || p.y > 32 || p.x < -36 || p.x > 42 || p.z > 59,
  door: [[0, 4, -10], [0, 5, -25], [0, 6, -48]],
  farZones: ['hangar', 'nave', 'rotunda'],
  roleStop(r, ZVIA) { const i = ROLES.findIndex(q => q.id === r.id), a = alcove(i); return { id: r.id, zone: 'nave', parent: 'nave', role: r, p: [a.s * 2.6, 1.75, a.zc + 1.2], look: [a.cx, 1.7, a.zc + .3], via: ZVIA.nave }; },
  async build(ctx, step) {
    const M = surfaces(ctx);
    await step(.38, 'Assembling the bay');
    buildSky(ctx, { planetDir: [-.62, -.42, .66] }); buildHangar(ctx, M); buildLobby(ctx, M);
    await step(.42, 'Raising the nave and setting the six alcoves'); await buildNave(ctx, M); await tick();
    await step(.48, 'Winding the timeline up in the rotunda'); buildRotunda(ctx, M); await tick();
    await step(.52, 'Hanging the armillary'); buildInstruments(ctx, M); await tick();
    await step(.55, 'Hanging the screen'); buildScreen(ctx, M); await tick();
    await step(.58, 'Plating the hull'); buildExterior(ctx, M);
    await ctx.loadShip(BAY.ship).catch(e => console.warn('ship model unavailable', e));
    if (ctx.ship) { const [cx, , cz] = BAY.ship.pos, ry = BAY.ship.ry, d = [Math.sin(ry), Math.cos(ry)], s = [Math.cos(ry), -Math.sin(ry)], at = (a, c, y) => [cx + d[0] * a + s[0] * c, y, cz + d[1] * a + s[1] * c];
      const views = [[at(11.5, 4, 2), at(2, 0, 2.4)], [at(1, -9.5, 3), at(0, 0, 2)], [at(-11, 3.5, 4.2), at(-2, 0, 2.2)]]; let vi = 0;
      hot(ctx, 'hangar', ctx.zones.hangar.group, [7, 4.4, 16], [cx, 2.2, cz], 'Inspect the ship on the pad', () => { const v = views[vi++ % views.length]; ctx.act.fly(v[0], v[1]); }, 26, [0, 4.6, 0]).rotation.y = ry; }
    markers(ctx);
  },
};
void stamped;
