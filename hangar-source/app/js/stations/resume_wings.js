// Résumé station: the rooms off the reading room. The stacks and the vault to the west and the print room to the east are on
// the upper deck (their groups stand at y = DECK, so everything here is placed in the room's own coordinates); the screen room
// is straight on, on the ground.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU, clamp } from '../kit.js';
import { canvasTex, FONT_D, FONT_M, rng } from '../tex.js';
import { room, nameSign, spot, point, decal } from '../shell.js';
import { paintDecal } from '../tex.js';
import * as P from '../props.js';
import { PROFILE, SKILLS, PROJECTS } from '../content.js';
import { ACC, ACCH, LAMP, CANDLE, GOLD, DECK, KB, PB, VB, SB, VAULT, ROWS, ROWZ, door, hole, SEALS, takeSeal, hasSeal, whenSeal, sealCount, mark, drawPage, ROLES, PDF, PAGE, COUNTS } from './resume_plan.js';

const E = DECK + 1.75;

// ------------------------------------------------------------------ the four seals
/** A gold seal, turning slowly where it waits; E takes it and its socket in the vault lights. */
export function seal(ctx, zone, parent, pos, id) {
  const S = SEALS.find(s => s.id === id), g = new THREE.Group(); g.position.set(...pos); parent.add(g);
  const face = canvasTex(256, 256, (c, w) => { c.fillStyle = '#7a5418'; c.fillRect(0, 0, w, w); c.strokeStyle = '#f2d27a'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(128, 128, 92, 0, 7); c.stroke();
    c.fillStyle = '#f2d27a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 92px ${FONT_D}`; c.fillText(S.name[0], 128, 120); c.font = `600 22px ${FONT_M}`; c.fillText(S.name.toUpperCase(), 128, 186); });
  const gold = ctx.L.gold, disc = mesh(g, new THREE.CylinderGeometry(.11, .11, .022, 40), [gold, new THREE.MeshStandardMaterial({ map: face, metalness: 1, roughness: .28, color: 0xffe2a0 }), gold], 0, 0, 0, { rx: Math.PI / 2 - .35, cast: false });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: 0xffc860, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(.55); g.add(halo); ctx.noAO.push(halo); ctx.noProbe.push(halo);
  ctx.zones[zone].tick.push(t => { disc.rotation.z = t * .8; g.position.y = pos[1] + .03 * Math.sin(t * 1.6); halo.material.opacity = .4 + .15 * Math.sin(t * 2.2); });
  hot(ctx, zone, g, [.5, .5, .5], [0, 0, 0], `Take the seal of ${S.name}`, () => {
    const first = takeSeal(ctx, id); g.visible = false;
    ctx.act.card({ accent: GOLD, kicker: `The four seals · ${sealCount()} of 4`, title: `The seal of ${S.name}`, sub: first ? 'Taken: its socket in the vault is lit' : 'Already in its socket', stack: [], lines: SEALS.map(s => (hasSeal(s.id) ? 'In · ' : 'Still out · ') + `${s.name}, ${s.where}`).concat(sealCount() === 4 ? ['The vault is open: up the stairs, through the stacks, the fourth aisle on the right.'] : []) });
  }, 4, [0, .45, 0]);
}
let HALO = null;
function haloTex() { return HALO || (HALO = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }, { mips: false })); }

// ------------------------------------------------------------------ the stacks
/** A run of shelves along z, books on both faces, walnut ends and cornice, a row number on the avenue end. */
function stackRow(ctx, b, M, x, z0, z1, k, side) {
  b.bb(M.books2, x - .45, x + .45, .1, 2.9, z0, z1).bb(M.woodDark, x - .48, x + .48, 0, .12, z0, z1).bb(M.woodDark, x - .5, x + .5, 2.9, 3.05, z0 - .03, z1 + .03).bb(M.brass, x - .51, x + .51, 2.94, 2.97, z0 - .04, z1 + .04);
  for (const z of [z0, z1]) b.bb(M.woodDark, x - .48, x + .48, 0, 3.05, z - .04, z + .04);
  b.bb(M.woodDark, x - .02, x + .02, .1, 2.9, z0, z1);
  for (let z = z0 + .1; z < z1; z += .9) ctx.blocks.push([x, 0, z, .56]);
  return [x, side < 0 ? z1 + .05 : z0 - .05, `${side < 0 ? 'S' : 'N'}${k + 1}`];
}

export function buildStacks(ctx, M) {
  const Z = ctx.zones.stacks, R = rng(61);
  room(ctx, Z, M.stacks, KB, { open: { e: [door(18.9, 21.9, 3, ACC)], s: [door(VAULT.x - 1.2, VAULT.x + 1.2, 2.6, 0xffc860)] }, skirt: M.brass, frame: M.brass });
  const G = KB.group, b = new Builder(G), ZL = { name: 'stacks', group: G };
  const labels = [];
  for (let k = 0; k < ROWS.length; k++) for (const [i, [z0, z1]] of ROWZ.entries()) labels.push(stackRow(ctx, b, M, ROWS[k], z0, z1, k, i ? 1 : -1));
  const lt = canvasTex(512, 128 * 8, (c, w) => { labels.slice(0, 16).forEach((l, i) => { const y = i * 64; c.fillStyle = '#efe6cf'; c.fillRect(0, y, w, 64); c.fillStyle = '#2a2420'; c.font = `700 40px ${FONT_D}`; c.fillText(l[2], 18, y + 46); c.font = `500 22px ${FONT_M}`; c.fillStyle = '#6b5026'; c.fillText(i % 2 ? 'NORTH' : 'SOUTH', 130, y + 42); }); }, { mips: false });
  labels.forEach((l, i) => { const m = new THREE.MeshStandardMaterial({ map: lt, roughness: .6 }), g = new THREE.PlaneGeometry(.42, .1), uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setY(q, 1 - (i % 16 + 1 - uv.getY(q)) / 16); mesh(G, g, m, l[0], 1.75, l[1] + (l[1] > 20.4 ? -.01 : .01), { ry: l[1] > 20.4 ? Math.PI : 0, cast: false }); b.box(M.brass, .48, .14, .02, l[0], 1.75, l[1] + (l[1] > 20.4 ? .01 : -.01)); });
  // the avenue: a runner, pendants every three metres, a desk across the far end with the seal of Experience on it
  P.rug(ctx, ZL, M.runner, -30.5, 20.4, 19, 1.8, Math.PI / 2);
  for (let x = -22.5; x > -41; x -= 3) P.pendant(ctx, ZL, x, 4.6, 20.4, KB.h, { c: LAMP, i: 8 });
  for (const z of [11.4, 29.4]) for (let x = -24; x > -40; x -= 5) P.pendant(ctx, ZL, x, 4.2, z, KB.h, { c: LAMP, i: 6, r: .16 });
  const dg = P.grp(G, -40.1, 0, 20.4, Math.PI / 2), db = new Builder(dg);
  db.box(M.wood, 2, .07, .9, 0, .78, 0).box(M.woodDark, 1.9, .7, .8, 0, .4, 0).box(M.leather, 1.3, .005, .55, 0, .815, 0).box(M.paper, .5, .02, .36, -.45, .83, .05, { ry: .1 }).box(M.woodDark, .3, .5, .2, .7, 1.05, -.3);
  for (let k = 0; k < 8; k++) db.box(M.paper, .22, .3, .006, .7, 1.25, -.38 + k * .02);
  db.cyl(M.brass, .08, .02, -.75, .8, -.25, { seg: 16 }).cyl(M.brass, .01, .36, -.75, .98, -.25, { seg: 6 }).cyl(M.wax, .03, .12, -.75, 1.2, -.25, { seg: 10 }).geo(glow(CANDLE, 8), new THREE.SphereGeometry(.025, 8, 6), -.75, 1.29, -.25, { cast: false });
  db.finish(); ctx.blocks.push([-40.1, 0, 19.7, .7], [-40.1, 0, 21.1, .7]);
  seal(ctx, 'stacks', dg, [.1, .9, .1], 'roles');
  chairAt(ctx, ZL, M, -39.1, 20.4, -Math.PI / 2);
  // two carts run the avenue, and stop for you
  const carts = [];
  for (const [z, x0, sp] of [[19.4, -26, .9], [21.4, -34, -.7]]) {
    const g = P.grp(G, x0, 0, z), cb = new Builder(g);
    cb.box(M.wood, 1.1, .05, .5, 0, .3, 0).box(M.wood, 1.1, .05, .5, 0, .75, 0).box(M.woodDark, 1.12, .02, .52, 0, 1, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cb.box(M.brass, .03, .95, .03, sx * .52, .5, sz * .22).cyl(M.iron, .06, .03, sx * .46, .06, sz * .22, { rx: Math.PI / 2, seg: 14 }); }
    for (let k = 0; k < 2; k++) P.books(ctx, cb, R, -.3 + k * .5, .33 + .45 * k, 0, 2);
    for (let k = 0; k < 9; k++) cb.box([M.leather, ctx.L.pBlue, ctx.L.pRed, ctx.L.pOlive][k % 4], .07, .26 + R() * .06, .2, -.45 + k * .1, .93, 0);
    cb.finish(); const blk = [x0, 0, z, .7]; ctx.blocks.push(blk); carts.push({ g, z, x: x0, sp, blk });
  }
  const cam = new THREE.Vector3();
  Z.tick.push((t, dt = .016) => { ctx.camera.getWorldPosition(cam);
    for (const c of carts) { const ahead = c.x + Math.sign(c.sp) * 1.6, stop = cam.y > DECK + .9 && Math.hypot(cam.x - ahead, cam.z - c.z) < 1.8;
      if (!stop) c.x += c.sp * Math.min(dt, .05); if (c.x < -38.4 || c.x > -22.4) { c.sp = -c.sp; c.x = clamp(c.x, -38.4, -22.4); } c.g.position.x = c.x; c.blk[0] = c.x; } });
  b.finish();
  nameSign(ctx, ZL, VAULT.x, 3.35, KB.z1 - .08, Math.PI, 2.6, .55, 'The vault', 'Opens to the four seals', GOLD);
  decal({ group: G }, paintDecal(512, 128, (c, w, h) => { c.fillStyle = '#c9a14a'; c.font = `600 40px ${FONT_M}`; c.textAlign = 'center'; c.fillText('VAULT  ▲', w / 2, 80); }, .2, 3), 1.6, .4, VAULT.x, 28.6, 0, .012, { rough: .4 });
  Z.rig = {
    spots: [spot([-24, DECK + 6.3, 20.4], [-31, DECK, 20.4], 700, { c: LAMP, a: .9, pen: .8, d: 20 }), spot([-37, DECK + 6.3, 20.4], [-40.6, DECK, 20.4], 420, { c: LAMP, a: .8, d: 12 }), spot([-30.3, DECK + 6.3, 26.6], [-30.3, DECK, 30], 300, { c: 0xffd8a0, a: .8, d: 12 }), spot([-30, DECK + 6.3, 14.4], [-30, DECK, 11.4], 300, { c: LAMP, a: 1, d: 12 })],
    points: [point([-25, DECK + 4.4, 20.4], 36, { c: LAMP, d: 9 }), point([-32, DECK + 4.4, 20.4], 36, { c: LAMP, d: 9 }), point([-39.5, DECK + 1.6, 20.4], 16, { c: CANDLE, d: 6 }), point([-30.3, DECK + 3.6, 29.2], 18, { c: 0xffc860, d: 7 })],
  };
}
function chairAt(ctx, Z, M, x, z, ry) {
  const g = P.grp(Z.group, x, 0, z, ry), b = new Builder(g);
  b.box(M.leather, .46, .07, .44, 0, .46, 0, { round: .02 }).box(M.woodDark, .46, .5, .05, 0, .78, -.22, { rx: -.08 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(M.woodDark, .022, .44, sx * .19, .22, sz * .18, { seg: 8 });
  b.finish();
}

// ------------------------------------------------------------------ the vault
export function buildVault(ctx, M) {
  const Z = ctx.zones.vault, R = VAULT.r, cx = VAULT.x, cz = VAULT.z, H = VB.h;
  room(ctx, Z, { wall: M.vaultSteel, floor: M.vaultFloor, ceil: M.coffer }, VB, { open: { n: [hole(cx - 1.2, cx + 1.2, 2.6)] }, walk: false });
  const G = VB.group, b = new Builder(G), ZL = { name: 'vault', group: G };
  // the round room inside the square: a steel drum, ribs, a coffered ring and a lit oculus
  const gap = Math.asin(1.3 / R); b.geo(M.vaultWall, new THREE.CylinderGeometry(R, R, H, 64, 1, true, Math.PI + gap, TAU - 2 * gap), cx, H / 2, cz);
  for (let k = 0; k < 16; k++) { const a = Math.PI + gap + (k + .5) * (TAU - 2 * gap) / 16; b.box(M.brassDark, .14, H, .1, cx + Math.sin(a) * (R - .06), H / 2, cz + Math.cos(a) * (R - .06), { ry: a }); }
  for (const y of [.12, 2.7, H - .2]) b.geo(M.brassDark, new THREE.TorusGeometry(R - .04, .05, 6, 96), cx, y, cz, { rx: Math.PI / 2 });
  b.geo(M.brass, new THREE.TorusGeometry(1.6, .08, 8, 64), cx, H - .12, cz, { rx: Math.PI / 2 }).geo(glow(0xffe9c8, 4), new THREE.CircleGeometry(1.55, 48), cx, H - .1, cz, { rx: Math.PI / 2, cast: false });
  for (const s of [-1, 1]) b.bb(M.vaultSteel, cx + s * 1.3 - .25, cx + s * 1.3 + .25, 0, 2.8, VB.z0, VB.z0 + .5);
  decal(ZL, paintDecal(1024, 1024, (c, w) => { c.translate(w / 2, w / 2); c.strokeStyle = '#c9a14a'; for (const [r, lw] of [[480, 10], [440, 3], [250, 6]]) { c.lineWidth = lw; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } c.lineWidth = 3; for (let k = 0; k < 24; k++) { c.save(); c.rotate(k * TAU / 24); c.beginPath(); c.moveTo(0, 250); c.lineTo(0, 440); c.stroke(); c.restore(); } }, .15, 77), 10.4, 10.4, cx, cz, 0, .008, { rough: .25 });
  ctx.station.walk.push([cx - 4, cx + 4, cz - 4, cz + 4], [cx - .7, cx + .7, VB.z0 - 1.2, cz - 3.5]);
  // the door: a round steel door on a hinge, its locking bars; it swings open to the four seals
  const hinge = new THREE.Group(); hinge.position.set(cx - 1.2, 0, VB.z0 - .6); G.add(hinge);
  const dg = new THREE.Group(); dg.position.set(1.2, 1.3, 0); hinge.add(dg); const vb = new Builder(dg);
  vb.box(M.vaultSteel, 2.38, 2.58, .4, 0, 0, 0);
  const disc = ctx.L.plain({ color: 0x7a7e84, metalness: 1, roughness: .36 });   // the door's face: one piece of brushed steel, no panel seams
  for (const f of [-1, 1]) { const z = f * .21; vb.geo(disc, new THREE.CylinderGeometry(1.05, 1.05, .08, 64), 0, 0, z, { rx: Math.PI / 2 }).geo(M.brass, new THREE.TorusGeometry(1.05, .045, 8, 64), 0, 0, z + f * .04).geo(M.brass, new THREE.TorusGeometry(.42, .035, 8, 40), 0, 0, z + f * .05).cyl(M.brass, .09, .12, 0, 0, z + f * .08, { rx: Math.PI / 2, seg: 20 });
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; vb.box(M.brass, .6, .05, .05, Math.cos(a) * .21, Math.sin(a) * .21, z + f * .09, { rz: a }); vb.cyl(M.brassDark, .07, .1, Math.cos(a) * .8, Math.sin(a) * .8, z + f * .05, { rx: Math.PI / 2, seg: 14 }); } }
  for (const y of [-.9, 0, .9]) vb.box(M.brassDark, .2, .14, .5, 1.12, y, 0);
  vb.finish();
  const doorBlk = [cx, 0, VB.z0 - .6, 1.1]; ctx.blocks.push(doorBlk);
  // the floor sockets for the seals, and the ring they light
  const sockets = {}, ring = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc860).multiplyScalar(.15) });
  mesh(G, new THREE.TorusGeometry(2.3, .03, 6, 96), ring, cx, .02, cz, { rx: Math.PI / 2, cast: false });
  SEALS.forEach((s, i) => { const a = Math.PI / 4 + i * Math.PI / 2, x = cx + Math.cos(a) * 2.3, z = cz + Math.sin(a) * 2.3, m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc860).multiplyScalar(.12) });
    b.cyl(M.brass, .2, .03, x, .015, z, { seg: 32 }).cyl(M.ink, .14, .032, x, .016, z, { seg: 32, cast: false }); mesh(G, new THREE.CylinderGeometry(.12, .12, .01, 32), m, x, .036, z, { cast: false }); sockets[s.id] = m; });
  let opening = -1;
  whenSeal((id, n) => { sockets[id].color.setRGB(4, 2.6, .9); if (n === 4) { ring.color.setRGB(5, 3.2, 1.1); opening = 0; const k = ctx.blocks.indexOf(doorBlk); if (k >= 0) ctx.blocks.splice(k, 1); } });
  Z.tick.push((t, dt = .016) => { if (opening >= 0 && opening < 1) { opening = Math.min(1, opening + dt / 2.4); hinge.rotation.y = -1.75 * opening * opening * (3 - 2 * opening); } });
  // the reliquary: 2.3 m, glass from 55.5 % of its height, the page on a stand; the glass lifts once the vault is open
  const cg = P.grp(G, cx, 0, cz), rb = new Builder(cg), CHt = 2.3, gy = CHt * .555;
  rb.box(M.stone, 1.3, .12, 1.3, 0, .06, 0).box(M.woodDark, 1.1, gy - .2, 1.1, 0, .12 + (gy - .2) / 2, 0).box(M.brass, 1.18, .08, 1.18, 0, gy - .04, 0).box(M.leather, .96, .02, .96, 0, gy + .01, 0).box(M.brass, 1.14, .1, 1.14, 0, CHt - .05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb.box(M.brass, .04, CHt - gy, .04, sx * .55, (gy + CHt) / 2, sz * .55);
  rb.box(M.brass, .5, .04, .04, 0, gy + .35, -.1, { rx: -.35 }).box(M.brass, .03, .32, .03, 0, gy + .16, -.18); rb.finish();
  const page = canvasTex(1024, 1325, (c, w, h) => drawPage(c, w, h));
  mesh(cg, new THREE.PlaneGeometry(.44, .57), new THREE.MeshStandardMaterial({ map: page, roughness: .85, emissive: 0xffffff, emissiveMap: page, emissiveIntensity: .12 }), 0, gy + .38, -.02, { rx: -.45, cast: false });
  const glassG = new THREE.Group(); cg.add(glassG); const gl = mesh(glassG, new THREE.BoxGeometry(1.06, CHt - gy - .1, 1.06), M.glass, 0, (gy + CHt - .1) / 2, 0, { cast: false, recv: false }); ctx.noAO.push(gl);
  ctx.blocks.push([cx, 0, cz, .95]);
  let lift = 0, lifting = false;
  Z.tick.push((t, dt = .016) => { if (lifting && lift < 1) { lift = Math.min(1, lift + dt / 1.6); glassG.position.y = .9 * lift * lift * (3 - 2 * lift); } });
  hot(ctx, 'vault', cg, [1.3, 2.4, 1.3], [0, 1.2, 0], 'Lift the glass', () => {
    if (sealCount() < 4) { ctx.act.card({ accent: GOLD, kicker: 'The vault', title: 'Sealed', sub: `${sealCount()} of 4 seals are in`, stack: [], lines: ['The glass lifts, and the door opens, to the four seals: one for each section of the résumé.', ...SEALS.filter(s => !hasSeal(s.id)).map(s => `Still out · ${s.name}, ${s.where}`)] }); return; }
    lifting = true; mark(ctx, 'vault');
    ctx.act.card({ accent: GOLD, kicker: 'The résumé, under glass', title: PROFILE.name, sub: COUNTS, stack: [], lines: ['The whole of it, as the page has it: education, experience, projects and skills.', ...PROFILE.links.map(l => l[1].replace(/^https?:\/\/(www\.)?/, ''))], links: [PDF, PAGE] });
  }, 7, [0, 2.6, 0]);
  // four catalogue cabinets round the wall: the résumé, by skill
  const cat = canvasTex(512, 512, (c, w) => { c.fillStyle = '#3a2214'; c.fillRect(0, 0, w, w); for (let r = 0; r < 6; r++) for (let q = 0; q < 4; q++) { const x = 12 + q * 125, y = 12 + r * 83; c.fillStyle = '#5a3720'; c.fillRect(x, y, 115, 73); c.strokeStyle = '#1e120a'; c.lineWidth = 3; c.strokeRect(x, y, 115, 73); c.fillStyle = '#efe6cf'; c.fillRect(x + 32, y + 14, 52, 20); c.fillStyle = '#b78d45'; c.fillRect(x + 46, y + 44, 24, 10); } });
  const cm = new THREE.MeshStandardMaterial({ map: cat, roughness: .5 });
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, x = cx + Math.sin(a) * (R - .55), z = cz + Math.cos(a) * (R - .55);
    const g = P.grp(G, x, 0, z, a + Math.PI), cb = new Builder(g); cb.box(M.woodDark, 1.2, 1.3, .6, 0, .75, 0).box(M.woodDark, 1.28, .06, .66, 0, 1.43, 0); for (const sx of [-1, 1]) cb.box(M.woodDark, .08, .1, .5, sx * .5, .05, 0); cb.finish();
    mesh(g, new THREE.PlaneGeometry(1.12, 1.2), cm, 0, .76, .302, { cast: false }); ctx.blocks.push([x, 0, z, .7]);
    hot(ctx, 'vault', g, [1.3, 1.5, .8], [0, .75, .2], 'Read the catalogue', () => ctx.act.card({ accent: GOLD, kicker: 'The catalogue', title: 'The résumé, by skill', sub: `${SKILLS.reduce((n, s) => n + s.items.length, 0)} entries in ${SKILLS.length} drawers`, stack: [], lines: SKILLS.map(s => `${s.label}: ${s.items.length} entries · ${s.items.join(', ')}`) }), 5, [0, 1.75, 0]);
  }
  b.finish();
  Z.rig = {
    spots: [spot([cx, DECK + 6.4, cz - 2.4], [cx, DECK + 1.6, cz], 420, { c: 0xfff0d8, a: .42, pen: .6, d: 10 }), spot([cx + 4.2, DECK + 6.2, cz], [cx - 4.6, DECK + .8, cz], 200, { c: 0xffd8a0, a: .9, d: 11 }), spot([cx - 4.2, DECK + 6.2, cz], [cx + 4.6, DECK + .8, cz], 200, { c: 0xffd8a0, a: .9, d: 11 }), spot([cx, DECK + 6.3, cz + 3.6], [cx, DECK + 1.4, VB.z0], 260, { c: 0xffe4c0, a: .7, d: 12 })],
    points: [point([cx, DECK + 5.8, cz], 50, { c: 0xffe9c8, d: 10 }), point([cx, DECK + .5, cz], 16, { c: 0xffc860, d: 5 }), point([cx, DECK + 2.2, VB.z0 + 1], 14, { c: LAMP, d: 6 }), point([cx, DECK + 1.6, cz], 8, { c: 0xfff0d8, d: 3 })],
  };
}

// ------------------------------------------------------------------ the print room
export async function buildPrint(ctx, M) {
  const Z = ctx.zones.print, R = rng(53);
  room(ctx, Z, M.print, PB, { open: { w: [door(18.9, 21.9, 3, ACC)] }, skirt: M.brass, frame: M.brass });
  const G = PB.group, b = new Builder(G), ZL = { name: 'print', group: G }, PM = P.mats(ctx);
  // the press, facing the door, and the sheet it prints
  const pg = P.grp(G, 29.6, 0, 20.4, -Math.PI / 2);
  await ctx.loadModel('press', { parent: pg, h: 2.2, envI: 1.3 }).catch(() => { const fb = new Builder(pg); fb.box(M.iron, 1.2, 1.6, .9, 0, .8, 0).box(M.wood, 1.6, .1, 1.1, 0, .9, .1); fb.finish(); });
  ctx.blocks.push([29.6, 0, 20.4, 1.3], [29.6, 0, 19.3, .9], [29.6, 0, 21.5, .9]);
  const sheet = mesh(G, new THREE.PlaneGeometry(.42, .55), new THREE.MeshStandardMaterial({ map: canvasTex(512, 662, (c, w, h) => drawPage(c, w, h)), roughness: .8 }), 27.9, .94, 20.4, { rx: -Math.PI / 2, rz: Math.PI / 2, cast: false }); sheet.visible = false;
  let printT = -1; Z.tick.push((t, dt = .016) => { if (printT >= 0 && printT < 1) { printT = Math.min(1, printT + dt / 1.4); sheet.visible = true; sheet.position.x = 28.6 - 1.1 * printT; sheet.position.y = .94 + .06 * Math.sin(printT * Math.PI); } });
  hot(ctx, 'print', pg, [2, 2.4, 2], [0, 1.1, 0], 'Print the résumé', () => { printT = 0; mark(ctx, 'print');
    ctx.act.card({ accent: ACCH, kicker: 'Warm off the press', title: 'The résumé, printed', sub: `${PROFILE.name}: one page`, stack: [], lines: [...ROLES.map(r => `${r.org}: ${r.title}, ${r.when}`), ...PROJECTS.map(p => p.title), 'Northeastern University, B.S. Computer Science', 'Set from the same data as the rest of the site, so the page and the site never drift apart.'], links: [['Take the PDF', PDF[1]], PAGE] }); }, 7, [0, 2.5, 0]);
  // two print tables with type cases and stacks of paper, a cart with the seal of Projects, a scroll rack, an armchair
  for (const z of [16.1, 24.7]) {
    const g = P.grp(G, 25.4, 0, z), tb = new Builder(g);
    tb.box(M.wood, 2.4, .08, 1.1, 0, .9, 0).box(M.woodDark, 2.3, .5, 1, 0, .55, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) tb.box(M.woodDark, .08, .3, .08, sx * 1.1, .15, sz * .45);
    for (let k = 0; k < 2; k++) { tb.box(M.woodDark, .7, .06, .45, -.6 + k * .7, .97, -.2, { rx: -.25 }); for (let q = 0; q < 24; q++) tb.box(M.brassDark, .025, .02, .025, -.85 + k * .7 + (q % 6) * .1, 1.0, -.35 + Math.floor(q / 6) * .09, { rx: -.25 }); }
    for (let k = 0; k < 4; k++) tb.box(M.paper, .44, .006, .58, .7, .95 + k * .006, .2, { ry: (R() - .5) * .1 });
    tb.cyl(M.iron, .06, .3, .2, 1.05, .3, { rz: Math.PI / 2, seg: 14 }).cyl(M.wood, .02, .5, .2, 1.05, .3, { rz: Math.PI / 2, seg: 8 });
    tb.finish(); P.block(ctx, 25.4, z, 0, 2.4, .7);
  }
  const cg = P.grp(G, 31.8, 0, 15.8, .2), cb = new Builder(cg);
  cb.box(M.wood, 1.2, .05, .6, 0, .82, 0).box(M.wood, 1.2, .05, .6, 0, .35, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.box(M.brass, .03, .85, .03, sx * .57, .45, sz * .27).cyl(M.iron, .06, .03, sx * .5, .06, sz * .27, { rx: Math.PI / 2, seg: 14 });
  for (let k = 0; k < 5; k++) cb.box(M.paper, .44, .05, .58, -.3, .4 + k * .05, 0, { ry: (R() - .5) * .2 }); cb.finish(); ctx.blocks.push([31.8, 0, 15.8, .75]);
  seal(ctx, 'print', cg, [.3, .95, 0], 'work');
  P.armchair(ctx, ZL, 31.6, 25.2, -Math.PI * .8, { mat: PM.oxblood, base: M.woodDark });
  const rk = P.grp(G, PB.x1 - .3, 0, 21.8, -Math.PI / 2), rb = new Builder(rk); rb.box(M.woodDark, 1.5, 2.1, .5, 0, 1.05, 0);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { rb.cyl(M.ink, .1, .02, -.6 + c * .24, .32 + r * .3, .25, { rx: Math.PI / 2, seg: 12, cast: false }); if (R() < .75) rb.cyl(M.paper, .075, .46, -.6 + c * .24, .32 + r * .3, .22, { rx: Math.PI / 2, seg: 10 }); }
  rb.finish(); ctx.blocks.push([PB.x1 - .3, 0, 21.8, .8]);
  // the lectern by the door holds the page you read on the screen
  const lg = P.grp(G, 21.4, 0, 25, Math.PI * .8), lb = new Builder(lg);
  lb.box(M.brass, .5, .04, .4, 0, .02, 0).cyl(M.woodDark, .06, 1.05, 0, .55, 0, { seg: 12 }).box(M.woodDark, .62, .05, .46, 0, 1.12, .03, { rx: .45 }); lb.finish();
  mesh(lg, new THREE.PlaneGeometry(.4, .52), new THREE.MeshStandardMaterial({ map: canvasTex(512, 662, (c, w, h) => drawPage(c, w, h)), roughness: .8 }), 0, 1.15, .045, { rx: -Math.PI / 2 + .45, cast: false });
  ctx.blocks.push([21.4, 0, 25, .5]);
  hot(ctx, 'print', lg, [.9, 1.5, .8], [0, .8, 0], 'Read the page on the lectern', () => ctx.act.card({ accent: ACCH, kicker: 'The lectern', title: PROFILE.name, sub: 'The résumé, one page', stack: [], lines: ['One page, as a PDF.', COUNTS.replace(', on one page.', ' · Northeastern University')], links: [PDF, PAGE] }), 5, [0, 1.6, 0]);
  // the drying line overhead: a loop of cord on brass pulleys, pages going round
  const lc = [26.2, 3.9, 20.4], rx = 3.6, rz = 3.8, cord = new THREE.EllipseCurve(0, 0, rx, rz), pts = cord.getPoints(96).map(p => new THREE.Vector3(lc[0] + p.x, lc[1], lc[2] + p.y));
  mesh(G, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .008, 5, true), M.ink, 0, 0, 0, { cast: false });
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + .4, x = lc[0] + Math.cos(a) * rx, z = lc[2] + Math.sin(a) * rz; b.cyl(M.brass, .07, .03, x, lc[1], z, { rx: Math.PI / 2, ry: -a, seg: 16 }).cyl(M.iron, .012, PB.h - lc[1], x, (PB.h + lc[1]) / 2, z, { seg: 6, cast: false }); }
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xf1e8d2, roughness: .9, side: THREE.DoubleSide }), pages = [];
  for (let k = 0; k < 14; k++) { const pg2 = new THREE.Group(); mesh(pg2, new THREE.PlaneGeometry(.42, .55), pageMat, 0, -.3, 0, { cast: true }); mesh(pg2, new THREE.BoxGeometry(.04, .05, .02), M.wood, 0, -.02, 0, { cast: false }); G.add(pg2); pages.push(pg2); }
  Z.tick.push(t => { pages.forEach((p, k) => { const a = k * TAU / pages.length + t * .07, x = Math.cos(a) * rx, z = Math.sin(a) * rz; p.position.set(lc[0] + x, lc[1], lc[2] + z); p.rotation.set(.05 * Math.sin(t * 1.3 + k), Math.PI / 2 - a, 0); }); });
  b.finish();
  Z.rig = {
    spots: [spot([26, DECK + 6.3, 18], [29.6, DECK, 20.4], 600, { c: 0xfff0dc, a: .7, d: 14 }), spot([24.4, DECK + 6.3, 20.4], [25.4, DECK + .8, 16.1], 300, { c: LAMP, a: .8, d: 10 }), spot([24.4, DECK + 6.3, 20.4], [25.4, DECK + .8, 24.7], 300, { c: LAMP, a: .8, d: 10 }), spot([22, DECK + 6.2, 22.6], [21.4, DECK + 1, 25], 160, { c: LAMP, a: .5, d: 8 })],
    points: [point([26.2, DECK + 4.8, 20.4], 70, { c: 0xffe8c8, d: 12 }), point([31.8, DECK + 2.4, 16], 16, { c: LAMP, d: 6 }), point([21.4, DECK + 2.4, 24.6], 10, { c: LAMP, d: 5 }), point([32, DECK + 3, 24.6], 14, { c: LAMP, d: 6 })],
  };
}

// ------------------------------------------------------------------ the screen room
export function buildScreen(ctx, M) {
  const Z = ctx.zones.screen, PM = P.mats(ctx), b = new Builder(Z.group), SW = 10, SH = 6.25, sy = 4.45, zs = SB.z1 - .12;
  room(ctx, Z, M.screen, SB, { open: { n: [hole(-2.5, 2.5, 3.6)] }, skirt: M.brass, frame: M.brass });
  b.box(M.ink, SW + .5, SH + .5, .1, 0, sy, SB.z1 - .06).box(M.brass, SW + .7, .12, .16, 0, sy + SH / 2 + .3, zs).box(M.brass, SW + .7, .12, .16, 0, sy - SH / 2 - .3, zs).box(M.brass, .12, SH + .7, .16, -SW / 2 - .3, sy, zs).box(M.brass, .12, SH + .7, .16, SW / 2 + .3, sy, zs);
  for (const s of [-1, 1]) { for (let k = 0; k < 11; k++) b.cyl(PM.wine, .14, 8.2, s * (5.75 + k * .2), 4.1, SB.z1 - .22 - (k % 2) * .1, { seg: 10, tile: .5 }); b.cyl(M.brass, .03, 2.6, s * 6.8, 8.3, SB.z1 - .3, { rz: Math.PI / 2, seg: 8 }); }
  b.box(M.woodDark, SW + 3.6, .5, 1.5, 0, .25, SB.z1 - .75).box(M.brass, SW + 3.6, .03, .04, 0, .5, SB.z1 - 1.5);
  for (const s of [-1, 1]) for (const z of [33.6, 37.2, 40.4]) P.sconce(ctx, b, s * (SB.x1 - .02), 3.2, z, -s * Math.PI / 2, { i: 3.2, c: LAMP, cup: M.brass });
  for (let x = -6; x <= 6; x += 4) for (const z of [34, 38]) b.cyl(M.ink, .16, .04, x, SB.h - .02, z, { seg: 16, cast: false }).cyl(glow(0xffd9a8, 2.4), .1, .012, x, SB.h - .045, z, { seg: 16, cast: false });
  b.finish();
  for (const s of [-1, 1]) { P.sofa(ctx, Z, s * 3.5, 36.3, 0, { w: 3, mat: PM.oxblood, base: M.woodDark, pillow: PM.sand }); P.roundTable(ctx, Z, s * 5.7, 36.5, { r: .28, h: .5, top: M.wood, stem: M.brass }); }
  // the page on the wall, read top to bottom
  const pw = 1100, ph = 1424, pc = document.createElement('canvas'); pc.width = pw; pc.height = ph; drawPage(pc.getContext('2d'), pw, ph);
  const W = 1600, Hh = 1000, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const draw = f => { const g = c.createLinearGradient(0, 0, W, Hh); g.addColorStop(0, '#16121f'); g.addColorStop(1, '#07060a'); c.fillStyle = g; c.fillRect(0, 0, W, Hh); c.fillStyle = ACCH; c.fillRect(0, 0, W, 10);
    c.fillStyle = ACCH; c.font = `500 30px ${FONT_M}`; c.fillText('RÉSUMÉ', 70, 110); c.fillStyle = '#fff6e0'; c.font = `700 84px ${FONT_D}`; c.fillText('One page,', 66, 220); c.fillText('as a PDF', 66, 310); c.fillStyle = '#bdb6cc'; c.font = `500 30px ${FONT_D}`;
    const words = COUNTS.split(' '); let line = '', y = 400; for (const w of words) { if (c.measureText(line + w).width > 520) { c.fillText(line, 70, y); y += 42; line = ''; } line += w + ' '; } c.fillText(line, 70, y);
    c.fillStyle = '#7d8794'; c.font = `500 24px ${FONT_M}`; c.fillText('TILAKPATELL.COM / RESUME', 70, Hh - 60);
    const src = f * Math.max(0, ph - 940 * pw / 820);
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 40; c.fillStyle = '#f4ecd8'; c.fillRect(700, 40, 820, 940); c.restore(); c.drawImage(pc, 0, src, pw, 940 * pw / 820, 700, 40, 820, 940); };
  let last = -1; draw(0);
  mesh(Z.group, new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25), side: THREE.FrontSide }), 0, sy, SB.z1 - .13, { ry: Math.PI, cast: false });
  const cam = new THREE.Vector3();
  Z.tick.push(t => { ctx.camera.getWorldPosition(cam); if (cam.z < SB.z0 - 24) return; const k = Math.floor(t * 8); if (k === last) return; last = k; const cyc = (t % 40) / 40, f = cyc < .12 ? 0 : cyc > .82 ? 1 : (cyc - .12) / .7; draw(f * f * (3 - 2 * f)); tex.needsUpdate = true; });
  hot(ctx, 'screen', Z.group, [SW, SH, .6], [0, sy, SB.z1 - .4], 'Open the résumé', () => { mark(ctx, 'screen');
    ctx.act.card({ accent: ACCH, kicker: 'The Résumé screen', title: 'Résumé', sub: 'One page, as a PDF', stack: [], lines: [COUNTS, 'The page here is drawn from the same data as the site’s own résumé.'], links: [PDF, PAGE] }); }, 14, [0, -SH / 2 - .5, .4]);
  Z.rig = {
    spots: [spot([-3.5, 8.7, 35.6], [-3.5, 0, 36.4], 260, { c: 0xffd9a8, a: .62, d: 11 }), spot([3.5, 8.7, 35.6], [3.5, 0, 36.4], 260, { c: 0xffd9a8, a: .62, d: 11 }), spot([0, 8.6, 38.6], [0, 0, 41.6], 200, { c: 0xdcd4ff, a: .9, d: 12 })],
    points: [point([0, sy, SB.z1 - 2.2], 160, { c: 0xe0d8ff, d: 16 }), point([-6.6, 3.6, 37.2], 60, { c: 0xffd9a8, d: 10 }), point([6.6, 3.6, 37.2], 60, { c: 0xffd9a8, d: 10 }), point([0, 5, 33], 50, { c: 0xffd9a8, d: 10 })],
  };
}
void E;
