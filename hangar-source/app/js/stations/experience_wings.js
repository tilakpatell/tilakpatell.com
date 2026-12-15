// Experience station: the rooms off the crossing (rotunda, instrument room, screen room) and the lectern with its three questions.
import * as THREE from 'three';
import { Builder, mesh, glow, hot, TAU } from '../kit.js';
import { canvasTex, paintDecal, wrapText, FONT_D, FONT_M, rng } from '../tex.js';
import { room, panel, spot, point, decal, T as WT } from '../shell.js';
import * as P from '../props.js';
import { ACC, ACCH, WARM, NB, RB, IB, SB, RDOME, ICEN, ROLES, YEAR, RING, hole, mark, roleCard } from './experience_plan.js';

const soft = (c, op, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);

// ------------------------------------------------------------------ the rotunda: the timeline, wound up
export function buildRotunda(ctx, M) {
  const { zones } = ctx, Z = zones.rotunda, PM = P.mats(ctx), b = new Builder(Z.group), H = RB.h, { x: X, z: ZC, a: A, rise } = RDOME, top = H + rise;
  room(ctx, Z, M.rotunda, RB, { open: { w: [hole(36.4, 40.4, 3.8)] }, ceil: false, roof: false, skirt: M.bronze, frame: M.bronze });
  // the soffit with the dome let into it: night blue, twelve meridians of light, an eye at the crown
  const sh = new THREE.Shape(); sh.moveTo(RB.x0 - WT, -(RB.z0 - WT)); sh.lineTo(RB.x1 + WT, -(RB.z0 - WT)); sh.lineTo(RB.x1 + WT, -(RB.z1 + WT)); sh.lineTo(RB.x0 - WT, -(RB.z1 + WT)); sh.closePath();
  const hp = new THREE.Path(); hp.absarc(X, -ZC, A, 0, TAU, true); sh.holes.push(hp);
  const cg = new THREE.ExtrudeGeometry(sh, { depth: WT, bevelEnabled: false, curveSegments: 72 }); cg.rotateX(-Math.PI / 2); b.geo(M.rotunda.ceil, cg, 0, H, 0);
  const DR = (A * A + rise * rise) / (2 * rise), yc = top - DR, th = Math.asin(A / DR);
  mesh(Z.group, new THREE.SphereGeometry(DR, 72, 24, 0, TAU, 0, th), M.dome, X, yc, ZC, { cast: false });
  for (let k = 0; k < 12; k++) b.geo(glow(0x9fc4ff, 2.2), new THREE.TorusGeometry(DR - .03, .016, 6, 28, th - .16).rotateZ(Math.PI / 2 - th), X, yc, ZC, { ry: k * TAU / 12 + TAU / 24, cast: false });
  for (const [f, i] of [[.45, 1.2], [.75, .9]]) { const a = th * f; b.geo(glow(0x9fc4ff, i), new THREE.TorusGeometry(DR * Math.sin(a) - .02, .012, 6, 96), X, yc + DR * Math.cos(a), ZC, { rx: Math.PI / 2, cast: false }); }
  b.cyl(glow(0xdfeaff, 5), 1.15, .04, X, top - .1, ZC, { seg: 48, cast: false }).geo(M.bronze, new THREE.TorusGeometry(1.2, .08, 8, 48), X, top - .12, ZC, { rx: Math.PI / 2, cast: false });
  b.geo(M.bronze, new THREE.TorusGeometry(A, .14, 10, 96), X, H, ZC, { rx: Math.PI / 2, cast: false }).geo(glow(WARM, 3.5), new THREE.TorusGeometry(A - .1, .04, 6, 96), X, H + .18, ZC, { rx: Math.PI / 2, cast: false });
  // twelve columns in a ring under an entablature
  b.geo(M.block, lathe([[RDOME.ring - .5, H - .7], [RDOME.ring + .5, H - .7], [RDOME.ring + .5, H], [RDOME.ring - .5, H], [RDOME.ring - .5, H - .7]], 96), X, 0, ZC).geo(M.bronze, new THREE.TorusGeometry(RDOME.ring - .5, .04, 6, 96), X, H - .7, ZC, { rx: Math.PI / 2 }).geo(M.bronze, new THREE.TorusGeometry(RDOME.ring + .5, .04, 6, 96), X, H - .7, ZC, { rx: Math.PI / 2 });
  for (let k = 0; k < 12; k++) { const a = (k + .5) * TAU / 12; P.column(ctx, b, X + Math.cos(a) * RDOME.ring, ZC + Math.sin(a) * RDOME.ring, H - .7, { r: .42, shaft: M.stone, metal: M.bronze }); }
  // the floor: rings, a mark for each role, the timeline running in from the door
  decal(Z, paintDecal(2048, 2048, (c, w) => { const u = w / 19; c.translate(w / 2, w / 2); c.strokeStyle = '#8a6a45'; c.fillStyle = '#8a6a45';
    for (const [r, lw] of [[9.2, 6], [RDOME.ring, 3], [6.2, 8], [5.9, 2], [3.4, 5], [1.9, 2]]) { c.lineWidth = lw; c.beginPath(); c.arc(0, 0, r * u, 0, 7); c.stroke(); }
    for (let k = 0; k < 72; k++) { c.save(); c.rotate(k * TAU / 72); c.fillRect(-1.5, -6.2 * u, 3, k % 6 ? 16 : 44); c.restore(); }
    ROLES.forEach((r, i) => { const a = Math.PI + (i + .5) * TAU / 6; c.save(); c.rotate(a); c.translate(4.7 * u, 0); c.rotate(Math.PI / 2); c.fillStyle = r.accent; c.beginPath(); c.arc(0, 70, 14, 0, 7); c.fill(); c.fillStyle = '#b7926a'; c.textAlign = 'center'; c.font = `700 74px ${FONT_D}`; c.fillText(r.short.toUpperCase(), 0, 0, 2.6 * u); c.font = `500 40px ${FONT_M}`; c.fillText(YEAR(r), 0, 50); c.restore(); });
  }, .14, 91), 19, 19, X, ZC, 0, .007, { rough: .3 });
  for (const s of [-1, 1]) b.box(glow(ACC, 2.4), X - RDOME.plinth - RB.x0 - .2, .012, .035, (RB.x0 + X - RDOME.plinth) / 2 - .1, .009, ZC + s * .7, { cast: false });
  // the middle: a plinth, a column of light, the ribbon round it, a medallion for each role with the newest at the top
  b.cyl(M.block, RDOME.plinth, .46, X, .23, ZC, { seg: 64 }).geo(M.bronze, new THREE.TorusGeometry(RDOME.plinth, .04, 8, 96), X, .46, ZC, { rx: Math.PI / 2 }).cyl(M.bronze, .5, .1, X, .51, ZC, { seg: 40 }).cyl(glow(0xfff0dc, 5), .34, .012, X, .566, ZC, { seg: 32, cast: false });
  ctx.blocks.push([X, 0, ZC, RDOME.plinth + .15]);
  const y0 = .57, y1 = top - .5, shaft = mesh(Z.group, new THREE.CylinderGeometry(.3, .3, y1 - y0, 32, 1, true), soft(0xffe2bd, .2), X, (y0 + y1) / 2, ZC, { cast: false }), core = mesh(Z.group, new THREE.CylinderGeometry(.035, .035, y1 - y0, 10, 1, true), glow(0xfff0dc, 4), X, (y0 + y1) / 2, ZC, { cast: false }); ctx.noAO.push(shaft, core);
  const wind = P.grp(Z.group, X, 0, ZC), turns = 3, hy0 = 1.5, hy1 = 10.7, RR = 1.15, at = u => new THREE.Vector3(Math.cos(u * turns * TAU) * RR, hy0 + (hy1 - hy0) * u, Math.sin(u * turns * TAU) * RR);
  class Helix extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { return o.copy(at(u)); } }
  const rib = mesh(wind, new THREE.TubeGeometry(new Helix(), 260, .022, 6), glow(ACC, 2.6), 0, 0, 0, { cast: false }); ctx.noAO.push(rib);
  const wb = new Builder(wind);
  ROLES.forEach((r, i) => { const u = (i + .5) / 6, p = at(u), a = Math.atan2(p.x, p.z), t = canvasTex(256, 256, (c, w) => { c.clearRect(0, 0, w, w); c.fillStyle = '#0c0e12'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.strokeStyle = r.accent; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 114, 0, 7); c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f2ede2'; let fs = 66; c.font = `700 ${fs}px ${FONT_D}`; while (c.measureText(r.short).width > 176 && fs > 20) { fs -= 2; c.font = `700 ${fs}px ${FONT_D}`; } c.fillText(r.short, 128, 122); c.fillStyle = r.accent; c.font = `500 24px ${FONT_M}`; c.fillText(YEAR(r), 128, 178); c.fillText(`0${i + 1}`, 128, 70); });
    wb.cyl(M.bronze, .44, .035, p.x * 1.1, p.y, p.z * 1.1, { rx: Math.PI / 2, ry: a, seg: 48 }).cyl(M.bronze, .012, RR * 1.1, p.x * .55, p.y, p.z * .55, { rx: Math.PI / 2, ry: a, seg: 6 });
    mesh(wind, new THREE.CircleGeometry(.4, 48), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.15, 1.15, 1.15), transparent: true }), p.x * 1.1 + Math.sin(a) * .02, p.y, p.z * 1.1 + Math.cos(a) * .02, { ry: a, cast: false }); });
  wb.finish();
  const NBD = 36, bp = new Float32Array(NBD * 3), bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  const beads = new THREE.Points(bg, new THREE.PointsMaterial({ color: new THREE.Color(ACC).multiplyScalar(3), size: .09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); beads.frustumCulled = false; wind.add(beads); ctx.noAO.push(beads);
  const ND = 220, dp = new Float32Array(ND * 3), dR = rng(93), ds = Array.from({ length: ND }, () => [dR() * TAU, Math.sqrt(dR()) * .27, dR(), .05 + dR() * .12]), dgm = new THREE.BufferGeometry(); dgm.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dgm, new THREE.PointsMaterial({ color: 0xfff0dc, size: .028, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; dust.position.set(X, 0, ZC); Z.group.add(dust); ctx.noAO.push(dust);
  let boost = 0; const v = new THREE.Vector3();
  Z.tick.push((t, dt) => { boost = Math.max(0, boost - dt * .22); wind.rotation.y -= dt * (.12 + boost * 2.6);
    for (let k = 0; k < NBD; k++) { v.copy(at((t * (.035 + boost * .1) + k / NBD) % 1)); bp[k * 3] = v.x; bp[k * 3 + 1] = v.y; bp[k * 3 + 2] = v.z; } bg.attributes.position.needsUpdate = true;
    for (let k = 0; k < ND; k++) { const d = ds[k], u = (d[2] + t * d[3] * .12) % 1; dp[k * 3] = Math.cos(d[0] + t * .2) * d[1]; dp[k * 3 + 1] = y0 + u * (y1 - y0); dp[k * 3 + 2] = Math.sin(d[0] + t * .2) * d[1]; } dgm.attributes.position.needsUpdate = true;
    shaft.material.opacity = .17 + .04 * Math.sin(t * 1.7) + boost * .2; });
  const card = () => ({ accent: ACCH, kicker: 'The rotunda · the timeline', title: 'The timeline', sub: '2025 to 2026', stack: ROLES.map(r => r.short), lines: ROLES.map(r => `${r.when} · ${r.org} · ${r.shortTitle}`).concat(['The medallions go up in order: the newest is at the top.']) });
  P.consoleStand(ctx, Z, X - 4.6, ZC + 1.7, -Math.PI / 2 - .3, ACCH, 'THE TIMELINE', '2025 to 2026', 'Wind up the timeline', () => { boost = 1; mark(ctx, 'rotunda'); ctx.act.card(card()); }, { body: M.bronzeDark, trim: M.ink });
  // six marks on the walls, one from each role, going round from the door
  const spots = [['n', 22.7], ['n', 31.7], ['e', 33.9], ['e', 42.9], ['s', 31.7], ['s', 22.7]];
  ROLES.forEach((r, i) => panel(ctx, Z, spots[i][0], RB, spots[i][1], 3.1, 3.2, 2.5, { kicker: `${r.org} · ${r.when}`, title: r.result ? r.result[0] : r.short, sub: r.result ? r.result[1] : r.shortTitle, accent: r.accent, big: .17, card: roleCard(r, `A mark from ${r.short}`) }, { frame: M.bronzeDark, range: 9, label: `Read the mark: ${r.short}` }));
  for (const [x, z, ry] of [[X + 9.2, ZC - 2.6, -Math.PI / 2], [X + 9.2, ZC + 2.6, -Math.PI / 2]]) P.bench(ctx, Z, x, z, ry, { w: 2.2, mat: PM.black, base: M.block, leg: M.bronze });
  b.finish();
  Z.rig = {
    spots: [spot([X, top - .5, ZC], [X, 0, ZC], 2100, { c: 0xdfe8ff, a: .5, pen: .6, d: 16 }), spot([X - 2, 8, ZC - 4], [27.2, 3.1, RB.z0], 700, { c: WARM, a: 1.05, d: 13 }), spot([X + 4, 8, ZC], [RB.x1, 3.1, ZC], 700, { c: WARM, a: 1.05, d: 13 }), spot([X - 2, 8, ZC + 4], [27.2, 3.1, RB.z1], 700, { c: WARM, a: 1.05, d: 13 })],
    points: [point([X + 1.3, 3, ZC + .6], 60, { c: 0xffc98a, d: 11 }), point([X - 1.1, 7, ZC - .8], 70, { c: 0xffc98a, d: 12 }), point([X, 11, ZC], 60, { c: 0xbcd2ff, d: 12 }), point([RB.x0 + 1.4, 3, ZC], 22, { c: WARM, d: 7 })],
  };
}

// ------------------------------------------------------------------ the instrument room: each role's tools
export function buildInstruments(ctx, M) {
  const { L, zones } = ctx, Z = zones.instr, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(97), [X, ZC] = ICEN, H = IB.h;
  room(ctx, Z, M.instr, IB, { open: { e: [hole(36.4, 40.4, 3.8)] }, cove: 0xffd9a0, coveI: 2.6, coveIn: .6, skirt: M.bronze, frame: M.bronze });
  // six panels of tools, three a wall
  ROLES.forEach((r, i) => panel(ctx, Z, i < 3 ? 'n' : 's', IB, [-28.5, -24.2, -19.9][i % 3], 2.75, 3.5, 2.3, { kicker: `${r.field} · ${YEAR(r)}`, title: r.short, sub: r.shortTitle, chips: r.stack, chip: .04, accent: RING[i], card: { kicker: `Tools · ${r.when}`, title: r.org, sub: r.shortTitle, stack: r.stack, lines: ['Stack: ' + r.stack.join(', '), r.summary] } }, { frame: M.bronzeDark, label: `Read the tools: ${r.short}` }));
  // three plinths down the west wall: an astrolabe, a tool chest, a microscope
  const px = IB.x0 + 1.15;
  for (const z of [34.6, ZC, 42.2]) { b.box(M.block, .9, .95, .9, px, .475, z).box(M.bronze, .96, .04, .96, px, .97, z).box(M.bronze, .96, .05, .96, px, .025, z); ctx.blocks.push([px, 0, z, .72]); }
  { const z = 34.6, y = .99; b.geo(M.bronze, lathe([[.16, 0], [.16, .02], [.03, .06], [.022, .2]], 20), px, y, z).cyl(M.bronze, .3, .016, px, y + .52, z, { rz: Math.PI / 2, seg: 48 }).geo(L.brass, new THREE.TorusGeometry(.3, .02, 8, 48), px, y + .52, z, { ry: Math.PI / 2 }).geo(L.brass, new THREE.TorusGeometry(.2, .008, 6, 40), px + .01, y + .52, z, { ry: Math.PI / 2 }).box(L.brass, .012, .03, .56, px + .014, y + .52, z, { rx: .7 }).geo(L.brass, new THREE.TorusGeometry(.05, .01, 6, 20), px, y + .87, z, { ry: Math.PI / 2 });
    for (let k = 0; k < 24; k++) { const a = k * TAU / 24; b.box(M.ink, .004, k % 6 ? .02 : .04, .006, px + .011, y + .52 + Math.cos(a) * .27, z + Math.sin(a) * .27, { rx: a }); } }
  { const z = ZC, y = .99; b.box(L.redGloss, .62, .34, .34, px, y + .17, z, { round: .012 }).box(L.redGloss, .62, .03, .34, px - .16, y + .5, z, { rz: 1.2 }).box(M.ink, .56, .012, .3, px, y + .345, z);
    for (let k = 0; k < 3; k++) b.box(M.ink, .004, .003, .3, px + .312, y + .09 + k * .09, z).box(L.chrome, .012, .014, .2, px + .32, y + .055 + k * .09, z);
    for (let k = 0; k < 5; k++) b.cyl(L.chrome, .011, .26, px - .02 + (R() - .5) * .1, y + .37, z - .1 + k * .05, { rz: Math.PI / 2 + (R() - .5) * .3, seg: 8 }); }
  { const z = 42.2, y = .99; b.box(M.ink, .22, .03, .3, px, y + .015, z).box(M.ink, .05, .36, .06, px - .06, y + .2, z - .1, { rz: -.25 }).box(M.ink, .16, .012, .16, px + .02, y + .16, z + .02).cyl(L.chrome, .028, .22, px + .035, y + .4, z + .01, { seg: 16, rz: -.25 }).cyl(M.ink, .034, .07, px + .005, y + .285, z + .01, { seg: 16, rz: -.25 }).cyl(L.chrome, .022, .05, px + .075, y + .53, z + .01, { seg: 12, rz: -.25 }).cyl(M.steel, .03, .03, px - .1, y + .22, z - .15, { rx: Math.PI / 2, seg: 12 }).cyl(glow(0xfff4e0, 3), .03, .006, px + .02, y + .05, z + .02, { seg: 12, cast: false }); }
  // a long bench under the south panels, with what gets left on a bench
  b.box(PM.darkwood, 4.2, .06, .62, -21.4, .87, IB.z0 + .5).box(M.ink, 4.1, .5, .04, -21.4, .58, IB.z0 + .25); for (const x of [-23.4, -19.4]) b.box(M.steel, .05, .84, .56, x, .42, IB.z0 + .5);
  P.books(ctx, b, R, -22.6, .9, IB.z0 + .5, 4); P.books(ctx, b, R, -20.1, .9, IB.z0 + .45, 2); P.urn(b, L.brass, -21.2, .9, IB.z0 + .46, .55); b.box(M.ink, .5, .02, .34, -19.4, .91, IB.z0 + .5, { ry: .2 }); P.block(ctx, -21.4, IB.z0 + .5, 0, 4.2, .45);
  b.finish();
  // the armillary: six rings, one for each role, a tile for each tool going round it
  const g = P.grp(Z.group, X, 0, ZC), gb = new Builder(g), cy = 1.95;
  gb.geo(M.bronze, lathe([[.62, 0], [.66, .05], [.6, .1], [.2, .18], [.07, .3], [.05, .86], [.12, .92], [.03, 1.0]], 40)).cyl(M.block, .78, .06, 0, .03, 0, { seg: 48 }).cyl(M.bronze, .012, 2.9, 0, cy, 0, { seg: 8 }).geo(glow(0xffe2bd, 4), new THREE.SphereGeometry(.09, 20, 14), 0, cy, 0, { cast: false }); gb.finish();
  ctx.blocks.push([X, 0, ZC, 1.0]);
  const rings = ROLES.map((r, i) => { const h = P.grp(g, 0, cy, 0), rr = .62 + i * .17, col = new THREE.Color(RING[i]); h.rotation.set(.35 + i * .52, i * 1.05, .2 * i);
    mesh(h, new THREE.TorusGeometry(rr, .016, 8, 96), M.bronze, 0, 0, 0, { rx: Math.PI / 2 }); const gl = mesh(h, new THREE.TorusGeometry(rr, .007, 6, 96), glow(col.getHex(), 3), 0, 0, 0, { rx: Math.PI / 2, cast: false }); gl.scale.set(1.012, 1.012, 4); ctx.noAO.push(gl);
    const tiles = r.stack.map((s, k) => { const t = canvasTex(256, 64, (c, w, hh) => { c.fillStyle = '#0c0e12'; c.fillRect(0, 0, w, hh); c.strokeStyle = RING[i]; c.lineWidth = 5; c.strokeRect(3, 3, w - 6, hh - 6); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f2ede2'; let fs = 30; c.font = `600 ${fs}px ${FONT_M}`; while (c.measureText(s).width > w - 26 && fs > 12) { fs -= 1; c.font = `600 ${fs}px ${FONT_M}`; } c.fillText(s, w / 2, hh / 2 + 1); });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); sp.scale.set(.42, .105, 1); h.add(sp); ctx.noAO.push(sp); return { sp, a: k * TAU / r.stack.length }; });
    return { h, rr, tiles, sp: .16 - i * .017 }; });
  let boost = 0;
  Z.tick.push((t, dt) => { boost = Math.max(0, boost - dt * .25); const k = 1 + boost * 9; rings.forEach((q, i) => { q.h.rotation.y += dt * q.sp * k * (i % 2 ? -1 : 1); q.h.rotation.x += dt * .03 * (i - 2.5) * k; q.tiles.forEach(o => { const a = o.a + t * .22 * (i % 2 ? 1 : -1); o.sp.position.set(Math.cos(a) * q.rr, 0, Math.sin(a) * q.rr); }); }); });
  const py = ROLES.filter(r => r.stack.includes('Python')).length;
  hot(ctx, 'instr', g, [3.6, 3.2, 3.6], [0, cy, 0], 'Turn the armillary', () => { boost = 1; mark(ctx, 'tools');
    ctx.act.card({ accent: '#6fe3ff', kicker: 'The instrument room', title: 'Each role’s tools', sub: `${py} of the ${ROLES.length} roles list Python`, stack: [], lines: ROLES.map(r => `${r.short}: ${r.stack.join(', ')}`) }); }, 9, [0, -1.2, 0]);
  Z.rig = {
    spots: [spot([X + .8, H - .2, ZC + .6], [X, 1.2, ZC], 620, { c: 0xffe2bd, a: .7, pen: .7, d: 9 }), spot([px + 2.2, H - .3, ZC], [px, 1.1, ZC], 300, { c: WARM, a: 1.1, d: 8 }), spot([X, H - .3, ZC - 2.6], [X, 2.7, IB.z0], 260, { c: WARM, a: 1.15, d: 8 }), spot([X, H - .3, ZC + 2.6], [X, 2.7, IB.z1], 260, { c: WARM, a: 1.15, d: 8 })],
    points: [point([X, cy, ZC], 34, { c: 0xffd9a0, d: 9 }), point([-19, 2.6, ZC], 22, { c: WARM, d: 7 }), point([-21.4, 2.2, IB.z0 + 1.2], 16, { c: WARM, d: 6 }), point([px + .8, 2.6, ZC], 16, { c: WARM, d: 6 })],
  };
}

// ------------------------------------------------------------------ the screen room
export function buildScreen(ctx, M) {
  const { zones } = ctx, Z = zones.screen, PM = P.mats(ctx), b = new Builder(Z.group), SW = 10, SH = 6.25, sy = 4.45, zs = SB.z1 - .12;
  room(ctx, Z, M.screen, SB, { open: { n: [hole(-2.5, 2.5, 4.2)] }, skirt: M.bronze, frame: M.bronze });
  b.box(M.ink, SW + .5, SH + .5, .1, 0, sy, SB.z1 - .06).box(M.bronze, SW + .7, .12, .16, 0, sy + SH / 2 + .3, zs).box(M.bronze, SW + .7, .12, .16, 0, sy - SH / 2 - .3, zs).box(M.bronze, .12, SH + .7, .16, -SW / 2 - .3, sy, zs).box(M.bronze, .12, SH + .7, .16, SW / 2 + .3, sy, zs);
  for (const s of [-1, 1]) { for (let k = 0; k < 11; k++) b.cyl(PM.charcoal, .14, 8.2, s * (5.75 + k * .2), 4.1, SB.z1 - .22 - (k % 2) * .1, { seg: 10, tile: .5 }); b.cyl(M.bronze, .03, 2.6, s * 6.8, 8.3, SB.z1 - .3, { rz: Math.PI / 2, seg: 8 }); }
  b.box(M.block, SW + 3.6, .5, 1.5, 0, .25, SB.z1 - .75).box(M.bronze, SW + 3.6, .03, .04, 0, .5, SB.z1 - 1.5);
  for (const s of [-1, 1]) { b.box(glow(ACC, 2.2), .03, .02, 10.6, s * (SB.x1 - .04), .2, (SB.z0 + SB.z1) / 2, { cast: false }); for (const z of [45.6, 49.2, 52.4]) P.sconce(ctx, b, s * (SB.x1 - .02), 3.2, z, -s * Math.PI / 2, { i: 3.2, cup: M.bronze }); }
  for (let x = -6; x <= 6; x += 4) for (const z of [46, 50]) b.cyl(M.ink, .16, .04, x, SB.h - .02, z, { seg: 16, cast: false }).cyl(glow(0xffd9a8, 2.4), .1, .012, x, SB.h - .045, z, { seg: 16, cast: false });
  b.finish();
  P.sofa(ctx, Z, -3.5, 48.3, 0, { w: 3, mat: PM.charcoal, base: M.block, pillow: PM.sand }); P.sofa(ctx, Z, 3.5, 48.3, 0, { w: 3, mat: PM.charcoal, base: M.block, pillow: PM.sand });
  for (const s of [-1, 1]) P.roundTable(ctx, Z, s * 5.7, 48.5, { r: .28, h: .5, top: M.bronze, stem: M.bronze });
  // what plays: the Experience page, a role at a time
  const W = 1600, Hh = 1000, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const head = (k, t, acc = ACCH) => { const g = c.createLinearGradient(0, 0, W, Hh); g.addColorStop(0, '#12151b'); g.addColorStop(1, '#06070a'); c.fillStyle = g; c.fillRect(0, 0, W, Hh); c.fillStyle = acc; c.fillRect(0, 0, W, 10); c.textAlign = 'left'; c.font = `500 34px ${FONT_M}`; c.fillText(k.toUpperCase(), 90, 130); c.fillStyle = '#fff6e0'; c.font = `700 112px ${FONT_D}`; c.fillText(t, 86, 262, W - 180); c.fillStyle = '#7d8794'; c.font = `500 26px ${FONT_M}`; c.fillText('TILAKPATELL.COM / EXPERIENCE', 90, Hh - 56); };
  const newest = ROLES.slice().reverse(), slides = [
    () => { head('Experience', 'Six roles, AWS to SRC'); newest.forEach((r, i) => { const y = 380 + i * 92; c.fillStyle = r.accent; c.fillRect(90, y - 46, 10, 70); c.fillStyle = '#fff6e0'; c.font = `700 46px ${FONT_D}`; c.fillText(r.org, 130, y); c.fillStyle = '#b9c2cc'; c.font = `500 28px ${FONT_D}`; c.fillText(r.shortTitle, 720, y - 4); c.textAlign = 'right'; c.fillStyle = '#8f9aa6'; c.font = `500 24px ${FONT_M}`; c.fillText(r.when.toUpperCase(), W - 90, y - 4); c.textAlign = 'left'; }); },
    ...newest.map(r => () => { head(`${r.when} · ${r.where}`, r.org, r.accent); c.fillStyle = r.accent; c.font = `600 50px ${FONT_D}`; c.fillText(r.title, 90, 340, W - 180); c.fillStyle = '#d6dde6'; c.font = `500 38px ${FONT_D}`; let y = wrapText(c, r.summary, 90, 420, W - 180, 52) + 26;
      c.font = `500 30px ${FONT_D}`; for (const bl of r.bullets) { c.fillStyle = r.accent; c.fillRect(90, y - 20, 12, 12); c.fillStyle = '#aab4c0'; y = wrapText(c, bl, 124, y, W - 230, 40) + 14; }
      c.font = `500 24px ${FONT_M}`; let x = 90; y = Math.min(y + 30, Hh - 130); for (const s of r.stack) { const tw = c.measureText(s).width + 28; if (x + tw > W - 90) break; c.strokeStyle = r.accent; c.lineWidth = 2; c.strokeRect(x, y - 30, tw, 42); c.fillStyle = '#d6dde6'; c.fillText(s, x + 14, y); x += tw + 12; } }),
  ];
  let cur = -1; const show = k => { cur = k; slides[k](); tex.needsUpdate = true; }; show(0);
  mesh(Z.group, new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25), side: THREE.FrontSide }), 0, sy, SB.z1 - .13, { ry: Math.PI, cast: false });
  let hold = 0; Z.tick.push(t => { const k = Math.floor((t + hold) / 8) % slides.length; if (k !== cur) show(k); });
  hot(ctx, 'screen', Z.group, [SW, SH, .6], [0, sy, SB.z1 - .4], 'Open the Experience page', () => { mark(ctx, 'screen'); hold += 8;
    ctx.act.card({ accent: ACCH, kicker: 'The Experience screen', title: 'Experience', sub: 'Six roles, AWS to SRC', stack: [], lines: ['Pick a role to go to its alcove in the hall.'], pick: newest.map(r => [r.org, r.shortTitle, () => ctx.act.role(r.id), r.accent, r.when]), links: [['The Experience page', 'https://tilakpatell.com/experience']] }); }, 14, [0, -SH / 2 - .5, .4]);
  Z.rig = {
    spots: [spot([-3.5, 8.7, 47.6], [-3.5, 0, 48.4], 260, { c: 0xffd9a8, a: .62, d: 11 }), spot([3.5, 8.7, 47.6], [3.5, 0, 48.4], 260, { c: 0xffd9a8, a: .62, d: 11 }), spot([0, 8.6, 50.6], [0, 0, 53.6], 200, { c: 0xcfd8ff, a: .9, d: 12 })],
    points: [point([0, sy, SB.z1 - 2.2], 160, { c: 0xd8dcff, d: 16 }), point([-6.6, 3.6, 49.2], 60, { c: 0xffd9a8, d: 10 }), point([6.6, 3.6, 49.2], 60, { c: 0xffd9a8, d: 10 }), point([0, 5, 45], 50, { c: 0xffd9a8, d: 10 })],
  };
}

// ------------------------------------------------------------------ three questions at the lectern
/** The lectern in the crossing. Each question is answered from something on the hall's walls; the choices are made from the roles' own data. */
export function quiz(ctx, Z, M, x, z, ry) {
  const oldest = ROLES[0], longest = ROLES.slice().sort((a, b) => b.summary.length - a.summary.length)[0], whose = ROLES.find(r => r.id === 'bose') || longest, at = ROLES.find(r => r.id === 'rtx') || ROLES[4];
  const others = ROLES.filter(r => r !== at).flatMap(r => r.stack).filter(s => !at.stack.includes(s));
  const Q = [
    { q: 'Which of these roles came first?', hint: 'The timeline down the nave’s floor, the oldest by the lobby', right: oldest.org, opts: [ROLES[5].org, oldest.org, ROLES[3].org, ROLES[2].org] },
    { q: `Whose work was this? “${whose.summary}”`, hint: 'The plaques in the alcoves, a role each', right: whose.org, opts: [ROLES[1].org, ROLES[4].org, whose.org, ROLES[0].org] },
    { q: `Which of these was used at ${at.org}?`, hint: 'The instrument room’s wall of tools, west of the crossing', right: at.stack[0], opts: [others.find(s => s.includes('Redshift')) || others[0], others.find(s => s === 'FastAPI') || others[1], others.find(s => s.includes('Qt')) || others[2], at.stack[0]] },
  ];
  const got = [false, false, false], wrong = [new Set(), new Set(), new Set()];
  const show = () => { const k = got.indexOf(false);
    if (k < 0) { mark(ctx, 'quiz'); ctx.act.card({ accent: ACCH, kicker: 'Three questions', title: 'All three answered.', stack: [], lines: ['Each one is on the walls here, and on the Experience page.'], links: [['The Experience page', 'https://tilakpatell.com/experience']] }); return; }
    const q = Q[k]; ctx.act.card({ accent: ACCH, kicker: `Three questions · ${k + 1} of 3`, title: q.q, sub: 'Answered from the hall’s walls', stack: [], lines: wrong[k].size ? [`Not that one. It is on the walls: ${q.hint.charAt(0).toLowerCase() + q.hint.slice(1)}.`] : [`Where to look: ${q.hint.charAt(0).toLowerCase() + q.hint.slice(1)}.`],
      pick: q.opts.map(o => [o, wrong[k].has(o) ? 'Not that one' : '', wrong[k].has(o) ? null : () => { if (o === q.right) got[k] = true; else wrong[k].add(o); show(); }, ACCH, '']) }); };
  const g = P.grp(Z.group, x, 0, z, ry), b = new Builder(g);
  b.box(M.bronze, .6, .05, .5, 0, .025, 0).box(M.block, .16, 1.0, .16, 0, .55, 0).box(M.bronzeDark, .78, .05, .56, 0, 1.12, .03, { rx: .5 }).box(M.bronze, .8, .03, .04, 0, .985, .27); b.finish();
  const t = canvasTex(512, 360, (c, w, h) => { c.fillStyle = '#efe6d2'; c.fillRect(0, 0, w, h); c.fillStyle = '#20242c'; c.font = `700 58px ${FONT_D}`; c.fillText('Three questions', 30, 84); c.fillStyle = '#7a5d3c'; c.font = `500 24px ${FONT_M}`; c.fillText('ANSWERED FROM THE HALL’S WALLS', 32, 126); c.fillStyle = '#3a3f48'; c.font = `500 26px ${FONT_D}`; Q.forEach((q, i) => { wrapText(c, `${i + 1}. ${q.q.length > 44 ? q.q.slice(0, 42) + '…' : q.q}`, 32, 186 + i * 56, w - 60, 30); }); });
  mesh(g, new THREE.PlaneGeometry(.7, .49), new THREE.MeshStandardMaterial({ map: t, roughness: .8, metalness: 0 }), 0, 1.152, .045, { rx: -Math.PI / 2 + .5, cast: false });
  ctx.blocks.push([x, 0, z, .55]);
  hot(ctx, Z.name, g, [1, 1.5, .9], [0, .8, 0], 'Answer the three questions', show, 7, [0, 1.75, 0]);
}
void NB;
