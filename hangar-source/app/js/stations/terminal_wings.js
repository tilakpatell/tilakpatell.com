// Terminal station: the core chamber (west), the operator's den and the cooling plant (east) and the Terminal screen.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU } from '../kit.js';
import { canvasTex, FONT_D, rng } from '../tex.js';
import { room, panel, nameSign, spot, point } from '../shell.js';
import * as P from '../props.js';
import { PROFILE } from '../content.js';
import { ACC, ACCH, RED, LAMP, PLANT, KB, DB, PB, SB, CORE, CROSS, SHELL, COUNTS, hole, mark, readLog, coreUp, whenCore } from './terminal_plan.js';

const MONO = 'ui-monospace, Menlo, Consolas, monospace';
// the core's state: down at a sixth until the three breakers are in, then up over 3.2 s
const ST = { level: 0, up: false, t0: -1 };
export const coreState = () => ST;
const DIM = .08, UP_TIME = 3.2;
const crtLines = (c, w, h, lines, o = {}) => { c.fillStyle = '#020a05'; c.fillRect(0, 0, w, h); c.fillStyle = o.c || '#7dff9a'; c.font = `500 ${o.size || 26}px ${MONO}`; lines.forEach((l, i) => c.fillText(l.slice(0, o.cols || 60), 26, 46 + i * (o.lh || 36))); for (let y = 0; y < h; y += 4) { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, y, w, 2); } };

// ------------------------------------------------------------------ the core chamber
export function buildCore(ctx, M) {
  const { L, zones } = ctx, Z = zones.core, G = Z.group, b = new Builder(G), R = rng(91), { x: cx, z: cz, r: rr, well: wl, depth: D, col } = CORE, H = KB.h;
  // the room for the hull: a box round the round chamber, its door at the middle cross aisle
  const open = { e: [hole(CROSS[1] - 1.5, CROSS[1] + 1.5, 3.2)] }; (ctx.rooms || (ctx.rooms = [])).push({ Z, B: KB, open, roof: true }); KB.open = open; KB.group = G;
  ctx.station.walk.push([KB.x0, KB.x1 + .1, KB.z0, KB.z1]);
  // the round wall, cut for the door; ribs and conduits; the roof
  const gap = Math.asin(1.9 / rr), wall = new THREE.CylinderGeometry(rr, rr, H, 96, 1, true, Math.PI / 2 + gap, TAU - 2 * gap);
  const wm = L.wuv(L.std(ctx.T.tCore, { side: THREE.BackSide }, 4)); wm.userData.envI = 1.5; mesh(G, wall, wm, cx, H / 2, cz, { cast: true });
  const ceil = new THREE.CircleGeometry(rr + .1, 96); ceil.rotateX(Math.PI / 2); mesh(G, ceil, L.std(ctx.T.tCore, { color: 0x6a7078 }, 4), cx, H, cz, { cast: false });
  b.cyl(M.iron, rr + .3, .4, cx, H + .2, cz, { seg: 96 });
  for (let k = 0; k < 24; k++) { const a = k * TAU / 24; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < gap + .08) continue; b.box(M.dark, .4, H, .5, cx + Math.cos(a) * (rr - .25), H / 2, cz + Math.sin(a) * (rr - .25), { ry: -a + Math.PI / 2 }); }
  for (const y of [3.4, 9.6]) b.geo(M.mesh, new THREE.TorusGeometry(rr - .3, .12, 6, 96), cx, y, cz, { rx: Math.PI / 2 });
  // the deck: a ring with a square well cut out, a lit lip round the well, rails
  const sh = new THREE.Shape(); sh.absarc(0, 0, rr, 0, TAU, false); const hl = new THREE.Path(); hl.moveTo(-wl, -wl); hl.lineTo(wl, -wl); hl.lineTo(wl, wl); hl.lineTo(-wl, wl); hl.lineTo(-wl, -wl); sh.holes.push(hl);
  const dg = new THREE.ShapeGeometry(sh, 64); dg.rotateX(-Math.PI / 2); const dm = M.core.floor; ctx.floors.push(mesh(G, dg, dm, cx, 0, cz, { cast: false }));   // floors join the planar reflection's list, so it never samples itself
  b.bb(M.iron, cx - wl - .3, cx + wl + .3, -.4, 0, cz - wl - .3, cz - wl).bb(M.iron, cx - wl - .3, cx + wl + .3, -.4, 0, cz + wl, cz + wl + .3).bb(M.iron, cx - wl - .3, cx - wl, -.4, 0, cz - wl, cz + wl).bb(M.iron, cx + wl, cx + wl + .3, -.4, 0, cz - wl, cz + wl);
  const lip = glow(ACC, 2.6); for (const [x0, x1, z0, z1] of [[-wl, wl, -wl - .32, -wl - .3], [-wl, wl, wl + .3, wl + .32], [-wl - .32, -wl - .3, -wl, wl], [wl + .3, wl + .32, -wl, wl]]) b.bb(lip, cx + x0, cx + x1, .005, .02, cz + z0, cz + z1, { cast: false });
  const rail = (x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), ry = Math.atan2(dx, dz); b.box(M.steel, .06, .06, l, (x0 + x1) / 2, 1.08, (z0 + z1) / 2, { ry }).box(M.steel, .03, .03, l, (x0 + x1) / 2, .55, (z0 + z1) / 2, { ry }); for (let q = 0; q <= l + .01; q += 1.6) b.cyl(M.steel, .03, 1.08, x0 + dx * q / l, .54, z0 + dz * q / l, { seg: 8 }); };
  const e = wl + .5, bw = CORE.bridge; rail(cx - e, cz - e, cx + e, cz - e); rail(cx - e, cz + e, cx + e, cz + e); rail(cx - e, cz - e, cx - e, cz + e); rail(cx + e, cz - e, cx + e, cz - bw - .2); rail(cx + e, cz + bw + .2, cx + e, cz + e);
  // the bridge and the platform, with rails
  const pl = CORE.plat; ctx.floors.push(mesh(G, new THREE.PlaneGeometry(wl + .3 - pl, 2 * bw), dm, cx + (pl + wl + .3) / 2, 0, cz, { rx: -Math.PI / 2, cast: false })); b.bb(M.iron, cx + pl, cx + wl + .3, -.5, -.02, cz - bw, cz + bw).bb(glow(ACC, 2.4), cx + pl, cx + wl, .002, .012, cz - .03, cz + .03, { cast: false });
  for (const s of [-1, 1]) rail(cx + pl, cz + s * (bw - .05), cx + wl + .3, cz + s * (bw - .05));
  const ps = new THREE.Shape(); ps.moveTo(-pl, -pl); ps.lineTo(pl, -pl); ps.lineTo(pl, pl); ps.lineTo(-pl, pl); ps.lineTo(-pl, -pl); const ph = new THREE.Path(); ph.absarc(0, 0, col + .25, 0, TAU, true); ps.holes.push(ph);
  const pg = new THREE.ShapeGeometry(ps, 48); pg.rotateX(-Math.PI / 2); ctx.floors.push(mesh(G, pg, dm, cx, 0, cz, { cast: false })); b.bb(M.iron, cx - pl, cx + pl, -.6, -.01, cz - pl, cz + pl);
  rail(cx - pl + .05, cz - pl + .05, cx + pl - .05, cz - pl + .05); rail(cx - pl + .05, cz + pl - .05, cx + pl - .05, cz + pl - .05); rail(cx - pl + .05, cz - pl + .05, cx - pl + .05, cz + pl - .05); rail(cx + pl - .05, cz - pl + .05, cx + pl - .05, cz - bw - .1); rail(cx + pl - .05, cz + bw + .1, cx + pl - .05, cz + pl - .05);
  // the well: four walls 26 m down, lit bands, the bottom glowing
  const wm2 = L.std(ctx.T.tCore, { side: THREE.BackSide, color: 0x9aa0a8 }, 4); mesh(G, new THREE.BoxGeometry(2 * wl, D, 2 * wl), wm2, cx, -D / 2, cz, { cast: false });   // seen from inside only: open at the top
  const bands = []; for (let y = -2; y > -D; y -= 2.6) { const m = glow(ACC, 1.4); bands.push(m); for (const [w, d, dx, dz] of [[2 * wl, .04, 0, -wl + .05], [2 * wl, .04, 0, wl - .05], [.04, 2 * wl, -wl + .05, 0], [.04, 2 * wl, wl - .05, 0]]) b.box(m, w, .05, d, cx + dx, y, cz + dz, { cast: false }); }
  // consoles and pipe columns round the wall
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + TAU / 16, x = cx + Math.cos(a) * (rr - 1.4), z = cz + Math.sin(a) * (rr - 1.4); if (Math.abs(Math.sin(a)) < .25 && Math.cos(a) > 0) continue;
    const g = P.grp(G, x, 0, z, -a - Math.PI / 2), cb = new Builder(g); cb.box(M.dark, 1.4, .9, .7, 0, .45, 0, { round: .03 }).box(M.iron, 1.5, .05, .8, 0, .92, .05).box(M.dark, 1.3, .6, .08, 0, 1.3, -.28, { rx: -.2 }).box(glow(k % 2 ? ACC : 0xbfe9ff, 2.2), 1.2, .5, .01, 0, 1.3, -.235, { rx: -.2, cast: false }); cb.finish();
    ctx.blocks.push([x, 0, z, .8]);
    const px = cx + Math.cos(a + .2) * (rr - .7), pz = cz + Math.sin(a + .2) * (rr - .7); b.cyl(k % 2 ? M.pipeBlue : M.steel, .22, H, px, H / 2, pz, { seg: 16 }); for (const y of [1, 5, 9]) b.cyl(M.iron, .28, .12, px, y, pz, { seg: 16 }); ctx.blocks.push([px, 0, pz, .4]); }
  b.finish();
  // the core: an inner light that scrolls, a glass sheath, five tilted rings turning, a pulse falling into the well
  const glyph = canvasTex(256, 1024, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.font = `600 22px ${MONO}`; const GL = '0123456789ABCDEF$~/|<>=+*:{}[]#'; for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(255,255,255,${.2 + Math.random() * .8})`; c.fillText(GL[Math.floor(Math.random() * GL.length)], Math.floor(Math.random() * 16) * 16, Math.floor(Math.random() * 46) * 22 + 20); } }, { mips: true });
  glyph.wrapS = glyph.wrapT = THREE.RepeatWrapping; glyph.repeat.set(3, 8);
  const inner = new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(DIM * 4), map: glyph });
  const span = H + D, core = mesh(G, new THREE.CylinderGeometry(col * .7, col * .7, span, 32, 1, true), inner, cx, (H - D) / 2, cz, { cast: false }); ctx.noAO.push(core);
  const sheath = L.phys({ color: 0x9fe8bf, metalness: 0, roughness: .05, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 }, 0); mesh(G, new THREE.CylinderGeometry(col, col, span, 48, 1, true), sheath, cx, (H - D) / 2, cz, { cast: false });
  const sb = new Builder(G); for (let y = -D + 1; y < H; y += 2) sb.geo(M.steel, new THREE.TorusGeometry(col + .02, .05, 6, 40), cx, y, cz, { rx: Math.PI / 2 }); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; sb.box(M.iron, .08, span, .08, cx + Math.cos(a) * (col + .05), (H - D) / 2, cz + Math.sin(a) * (col + .05)); }
  // the housing at its foot: an eight-sided plinth with vents
  sb.cyl(M.dark, 2.3, 1.1, cx, .55, cz, { seg: 8 }).cyl(M.steel, 2.36, .08, cx, 1.12, cz, { seg: 8 }); for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + TAU / 16; sb.box(M.mesh, 1.2, .5, .04, cx + Math.cos(a) * 2.14, .55, cz + Math.sin(a) * 2.14, { ry: -a + Math.PI / 2 }); }
  sb.finish(); ctx.blocks.push([cx, 0, cz, 2.6]);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(.6) }), rings = [];
  for (let k = 0; k < 5; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.2 + k * .45, .05, 8, 96), ringMat); r.position.set(cx, 3 + k * 1.8, cz); G.add(r); rings.push(r); ctx.noAO.push(r); }
  const pulse = new THREE.Mesh(new THREE.TorusGeometry(col + .15, .08, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(ACC).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pulse.rotation.x = Math.PI / 2; G.add(pulse); ctx.noAO.push(pulse); ctx.noProbe.push(pulse);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: RED, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.set(cx, 4, cz); halo.scale.set(9, 16, 1); G.add(halo); ctx.noAO.push(halo); ctx.noProbe.push(halo);
  // motes rising out of the well
  const NM = 220, mp = new Float32Array(NM * 3), mv = []; for (let i = 0; i < NM; i++) { mv.push([cx + (R() - .5) * 2 * wl * .9, -D + R() * (D + H), cz + (R() - .5) * 2 * wl * .9, .3 + R() * 1.2]); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); const motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: new THREE.Color(ACC), size: .06, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); G.add(motes); ctx.noAO.push(motes); ctx.noProbe.push(motes);
  // the camera's distance makes it run faster the nearer you stand
  const cam = new THREE.Vector3(), cRed = new THREE.Color(RED), cGreen = new THREE.Color(0x4dff86), tmp = new THREE.Color();
  whenCore((id, n) => { if (n === 3) { ST.up = true; ST.t0 = -1; } });
  Z.tick.push((t, dt) => {
    if (ST.up && ST.t0 < 0) ST.t0 = t; const target = ST.up ? Math.min(1, (t - ST.t0) / UP_TIME) : 0; ST.level = target;
    ctx.camera.getWorldPosition(cam); const near = 1 + Math.max(0, 1 - Math.hypot(cam.x - cx, cam.z - cz) / rr) * 1.5, br = .5 + .5 * Math.sin(t * TAU / 3.7), lvl = DIM + (1 - DIM) * target;
    tmp.copy(cRed).lerp(cGreen, target); inner.color.copy(tmp).multiplyScalar(lvl * (2.2 + br * 1.2)); glyph.offset.y = (glyph.offset.y + dt * (.1 + .9 * target) * .25 * near) % 1;
    ringMat.color.copy(tmp).multiplyScalar(.4 + .85 * lvl); rings.forEach((r, k) => { r.rotation.x = Math.PI / 2 + .35 * Math.sin(k * 1.3); r.rotation.z = t * (.1 + .9 * target) * (k % 2 ? 1 : -1) * (.3 + k * .1) * near; });
    halo.material.color.copy(tmp); halo.material.opacity = .25 + .35 * lvl * br;
    pulse.visible = target > .5; if (pulse.visible) { const q = (t * .35 * near) % 1; pulse.position.set(cx, H - q * (H + D), cz); pulse.material.opacity = 1 - q; }
    bands.forEach((m, i) => m.color.copy(tmp).multiplyScalar(.6 + 1.4 * lvl * (.6 + .4 * Math.sin(t * 2 - i * .5))));
    for (let i = 0; i < NM; i++) { const v = mv[i]; v[1] += dt * v[3] * (.2 + .8 * target); if (v[1] > H) v[1] = -D; mp[i * 3] = v[0]; mp[i * 3 + 1] = v[1]; mp[i * 3 + 2] = v[2]; } mg.attributes.position.needsUpdate = true; motes.material.color.copy(tmp);
    lip.color.copy(tmp).multiplyScalar(2.6);
  });
  // the plaque at the bridge end, and "~$ ls /core" on the far wall
  const pq = P.grp(G, cx + wl + 1.2, 0, cz - bw - .8, -Math.PI / 2), pb = new Builder(pq); pb.box(M.dark, .9, 1.1, .3, 0, .55, 0).box(M.steel, .96, .04, .36, 0, 1.12, 0); pb.finish(); ctx.blocks.push([cx + wl + 1.2, 0, cz - bw - .8, .5]);
  const pt = canvasTex(512, 320, (c, w, h) => { c.fillStyle = '#0b0d10'; c.fillRect(0, 0, w, h); c.strokeStyle = ACCH; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#e8fff0'; c.font = `700 58px ${FONT_D}`; c.fillText('The data core', 36, 110); c.fillStyle = ACCH; c.font = `500 28px ${MONO}`; c.fillText('Every page reads from here', 36, 180); c.fillText(`${COUNTS.roles} roles · ${COUNTS.projects} projects · ${COUNTS.skills} skills`, 36, 240); });
  mesh(pq, new THREE.PlaneGeometry(.8, .5), screenMat(pt, 1.2, { transparent: false, side: THREE.FrontSide }), 0, 1.16, .05, { rx: -1.1, cast: false });
  hot(ctx, 'core', pq, [1, 1.4, 1], [0, .7, .2], 'Read: the data core', () => ctx.act.card({ accent: ACCH, kicker: coreUp() ? 'The core is up' : 'The core is down: three breakers in the hall', title: 'The data core', sub: 'Every page reads from here', stack: [], lines: ['Every fact on this site lives once, as data: the profile, the roles, the projects, the résumé.', 'The pages and these stations read the same files, so one never says other than another.'] }), 5, [0, 1.6, 0]);
  const ls = canvasTex(768, 432, (c, w, h) => crtLines(c, w, h, ['~$ ls /core', '', `roles      ${COUNTS.roles}`, `projects   ${COUNTS.projects}`, `skills     ${COUNTS.skills}`, `focus      ${COUNTS.focus}`, 'profile    1'], { size: 34, lh: 50 }));
  const lg = P.grp(G, cx, 6.2, cz + rr - .5, Math.PI), lb = new Builder(lg); lb.box(M.dark, 3.4, 2.1, .3, 0, 0, -.1, { round: .08 }); lb.finish();
  mesh(lg, new THREE.PlaneGeometry(3, 1.69), screenMat(ls, 1.5, { transparent: false, side: THREE.FrontSide }), 0, 0, .06, { cast: false });
  hot(ctx, 'core', lg, [3.2, 2, .6], [0, 0, .3], 'Read: ~$ ls /core', () => ctx.act.card({ accent: ACCH, kicker: '~$ ls /core', title: 'What the core holds', stack: [], lines: [`${COUNTS.roles} roles`, `${COUNTS.projects} projects, and more besides`, `${COUNTS.skills} skills in ${COUNTS.groups} groups`, `${COUNTS.focus} focus areas`] }), 22, [0, 1.4, .2]);
  Z.rig = {
    spots: [spot([cx + 9, H - .4, cz], [cx, 0, cz], 900, { c: 0xd8ffe0, a: .6, d: 22 }), spot([cx - 9, H - .4, cz - 6], [cx - 8, 0, cz + 8], 500, { c: 0xbfe9ff, a: .8, d: 22 }), spot([cx + 4, H - .4, cz + 10], [cx + 9, 0, cz - 8], 500, { c: 0xbfe9ff, a: .8, d: 22 }), spot([cx, H - .4, cz + 6], [cx, -10, cz], 600, { c: ACC, a: .5, d: 40 })],
    points: [point([cx, 3, cz], 140, { c: ACC, d: 16 }), point([cx, 10, cz], 120, { c: ACC, d: 16 }), point([cx + 10, 3, cz], 30, { c: 0xbfe9ff, d: 10 }), point([cx, -12, cz], 200, { c: ACC, d: 20 })],
  };
}
let HALO = null;
function haloTex() { return HALO || (HALO = canvasTex(64, 128, (c, w, h) => { const g = c.createRadialGradient(32, 64, 0, 32, 64, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.save(); c.scale(1, 2); c.fillRect(0, 0, w, h); c.restore(); }, { mips: false })); }

// ------------------------------------------------------------------ the operator's den
export async function buildDen(ctx, M) {
  const { L, zones } = ctx, Z = zones.den, b = new Builder(Z.group), R = rng(97), H = DB.h;
  room(ctx, Z, M.den, DB, { open: { w: [hole(CROSS[2] - 1.5, CROSS[2] + 1.5, 3)] }, cove: LAMP, coveIn: .5, coveI: 4.5, skirt: M.steel, frame: M.steel });
  P.rug(ctx, Z, ctx.L.std(ctx.T.tCarpet, { color: 0x6a8a74 }, 2), 25.2, 28.4, 4.4, 5);
  // three CRT desks on the east wall; the first is the shell
  const desks = [24.6, 28.4, 32.2].map(z => Math.min(z, DB.z1 - 1.2));
  for (const [i, z] of desks.entries()) { const x = DB.x1 - .55; b.box(M.wood, 1.1, .05, 1.6, x, .76, z).box(M.dark, 1, .72, .05, x, .38, z - .76).box(M.dark, 1, .72, .05, x, .38, z + .76).box(M.dark, .05, .72, 1.5, x + .5, .38, z); ctx.blocks.push([x, 0, z, .9]);
    const cg = P.grp(Z.group, x - 1.1, 0, z, Math.PI / 2), cb = new Builder(cg); cb.cyl(M.iron, .28, .04, 0, .05, 0, { seg: 5 }).cyl(M.steel, .03, .38, 0, .25, 0, { seg: 8 }).box(L.leather, .48, .08, .46, 0, .48, 0, { round: .03 }).box(L.leather, .46, .52, .08, 0, .82, -.22, { round: .04, rx: .1 }); cb.finish(); void i; }
  b.finish();
  const crtG = [];
  for (const [i, z] of desks.entries()) { const g = new THREE.Group(); g.position.set(DB.x1 - .62, .785, z); g.rotation.y = -Math.PI / 2; Z.group.add(g); crtG.push(g);
    await ctx.loadModel('crt', { parent: g, h: .62, pos: [0, 0, 0], ry: 0, envI: 1.2 }).catch(() => { const fb = new Builder(g); fb.box(M.beige, .5, .42, .44, 0, .3, 0, { round: .04 }); fb.finish(); });
    const t = canvasTex(320, 240, (c, w, h) => crtLines(c, w, h, i === 0 ? ['tty1 · the shell', '', '~$ _'] : i === 1 ? ['~$ logs', ...SHELL.logs.slice(1, 6)] : ['~$ neofetch', ...SHELL.neofetch], { size: 17, lh: 24, cols: 32 }));
    mesh(g, new THREE.PlaneGeometry(.3, .22), screenMat(t, 1.8, { transparent: false, side: THREE.FrontSide }), 0, .36, .14, { cast: false }); }
  // the shell itself: E at the first terminal; quick buttons run the site's commands
  let out = ['CORE TERMINAL · tty1 · the Terminal station', `Core ${coreUp() ? 'up' : 'down'}. Clearance: visitor.`, 'Type help, or press a command below.'];
  const CMDS = ['help', 'about', 'whoami', 'experience', 'projects', 'skills', 'education', 'contact', 'logs', 'core', 'neofetch', 'ls'];
  const run = cmd => { const body = cmd === 'core' ? [`core      ${coreUp() ? 'UP' : 'DOWN'}`, 'breakers  three, on the hall’s walls: A west, B east, C west', coreUp() ? 'All three are in. Every page reads from here.' : 'Throw all three and the core comes up.'] : SHELL[cmd];
    out = [`tilakpatell@tilakpatell.com:~$ ${cmd}`, ...body]; mark(ctx, 'shell'); if (cmd === 'help' || cmd === 'logs') readLog(ctx, cmd === 'help' ? 'help' : 'crt'); show(); };
  const show = () => ctx.act.card({ accent: ACCH, kicker: 'The site’s own, on the old terminal', title: 'The shell', sub: PROFILE.name, stack: [], lines: out, pick: CMDS.map(c => [c, '', () => run(c), ACCH, '']) });
  hot(ctx, 'den', crtG[0], [.8, 1, .8], [0, .3, 0], 'Ask the shell', () => { out = ['CORE TERMINAL · tty1 · the Terminal station', `Core ${coreUp() ? 'up' : 'down'}. Clearance: visitor.`, 'Type help, or press a command below.']; show(); }, 5, [0, .9, 0]);
  // the big north screen types the session; twelve small scopes on the west wall
  const big = canvasTex(1280, 640, () => {}), bm = mesh(Z.group, new THREE.PlaneGeometry(5.2, 2.6), screenMat(big, 1.4, { transparent: false, side: THREE.FrontSide }), 25.2, 2.6, DB.z1 - .08, { ry: Math.PI, cast: false }); bm.material.depthWrite = true;
  const SESSION = ['~$ whoami', ...SHELL.whoami, '~$ experience', ...SHELL.experience, '~$ projects', ...SHELL.projects, '~$ contact', ...SHELL.contact, '~$ clear'];
  const scopes = canvasTex(768, 512, () => {}), sm = mesh(Z.group, new THREE.PlaneGeometry(3.6, 2.4), screenMat(scopes, 1.4, { transparent: false, side: THREE.FrontSide }), DB.x0 + .55, 2.4, 25.2, { ry: Math.PI / 2, cast: false }); sm.material.depthWrite = true;
  const fb = new Builder(Z.group); fb.box(M.dark, 5.5, 2.9, .1, 25.2, 2.6, DB.z1 - .04).box(M.dark, .1, 2.7, 3.9, DB.x0 + .52, 2.4, 25.2); fb.finish();
  let last = 0, chars = 0;
  Z.tick.push(t => { if (t - last < .2) return; last = t; chars += 5;
    const all = SESSION.join('\n'), shown = all.slice(0, chars % (all.length + 60)).split('\n').slice(-14), c = big.image.getContext('2d'); crtLines(c, 1280, 640, shown.map((l, i, a) => i === a.length - 1 ? l + (Math.floor(t * 3) % 2 ? '█' : '') : l), { size: 30, lh: 42, cols: 74 }); big.needsUpdate = true;
    const s = scopes.image.getContext('2d'); s.fillStyle = '#020604'; s.fillRect(0, 0, 768, 512); for (let i = 0; i < 12; i++) { const x0 = (i % 4) * 192, y0 = Math.floor(i / 4) * 170; s.strokeStyle = 'rgba(125,255,154,.2)'; s.strokeRect(x0 + 6, y0 + 6, 180, 158); s.strokeStyle = i % 5 === 2 ? '#ffb347' : '#7dff9a'; s.lineWidth = 2; s.beginPath();
      for (let px = 0; px < 176; px += 3) s.lineTo(x0 + 8 + px, y0 + 85 + Math.sin(px * (.05 + i * .01) + t * (1 + i * .2)) * 40 * Math.sin(t * .3 + i)); s.stroke(); } scopes.needsUpdate = true; });
  // two operator's desks with lamps, mid-room; panels: help and neofetch
  for (const [x, z] of [[23.6, 25.2], [23.6, 31.4]]) { const db = new Builder(Z.group); db.box(M.wood, 1.8, .05, .9, x, .76, z).box(M.dark, .05, .74, .8, x - .85, .37, z).box(M.dark, .05, .74, .8, x + .85, .37, z).box(M.paper, .3, .004, .22, x + .2, .787, z, { ry: R() }); db.finish(); ctx.blocks.push([x - .5, 0, z, .6], [x + .5, 0, z, .6]);
    const lb = new Builder(Z.group); lb.cyl(M.brass, .08, .02, x - .6, .79, z - .2, { seg: 14 }).cyl(M.brass, .012, .36, x - .6, .97, z - .2, { seg: 6 }).geo(M.brass, new THREE.ConeGeometry(.12, .14, 18, 1, true), x - .6, 1.18, z - .2, { cast: false }).geo(glow(LAMP, 6), new THREE.SphereGeometry(.035, 10, 8), x - .6, 1.13, z - .2, { cast: false }); lb.finish(); }
  const help = canvasTex(768, 512, (c, w, h) => crtLines(c, w, h, ['~$ help', ...SHELL.help.slice(0, 6), 'fly <place>  the universe map there'], { size: 26, lh: 46 }));
  panel(ctx, Z, 's', DB, 29.6, 2.5, 2.4, 1.6, { title: '~$ help', accent: ACCH }, { tex: help, label: 'Read: ~$ help', frame: M.dark, fn: () => { readLog(ctx, 'help'); ctx.act.card({ accent: ACCH, kicker: '~$ help', title: 'Every command', stack: [], lines: ['about, experience, projects, open <project>, skills, education, contact, resume, places, universe, fly <place>, github, achievements, clear', 'Also: whoami, date, ls, cat, echo, history, neofetch'], links: [['The Terminal page', 'https://tilakpatell.com/terminal']] }); } });
  const nf = canvasTex(768, 512, (c, w, h) => crtLines(c, w, h, ['~$ neofetch', '', ...SHELL.neofetch], { size: 28, lh: 48 }));
  panel(ctx, Z, 's', DB, 21.4, 2.5, 2.4, 1.6, { title: '~$ neofetch', accent: ACCH }, { tex: nf, label: 'Read: ~$ neofetch', frame: M.dark, fn: () => ctx.act.card({ accent: ACCH, kicker: '~$ neofetch', title: PROFILE.name, sub: PROFILE.identity, stack: [], lines: SHELL.neofetch.slice(1) }) });
  Z.rig = { spots: [spot([27.4, H - .3, 28.4], [DB.x1, .8, 28.4], 520, { c: LAMP, a: .85, d: 10 }), spot([23.6, H - .3, 28.4], [23.6, .2, 28.4], 380, { c: LAMP, a: 1, d: 8 }), spot([26, H - .3, 25], [25.2, 2.6, DB.z1], 300, { c: 0xd8ffe0, a: .7, d: 11 }), spot([24, H - .3, 30], [DB.x0, 2.2, 25.2], 220, { c: 0xffe2b8, a: .7, d: 9 })],
    points: [point([23, 1.2, 25.2], 22, { c: LAMP, d: 5 }), point([23, 1.2, 31.4], 22, { c: LAMP, d: 5 }), point([DB.x1 - 1.1, 1.3, 26.5], 30, { c: ACC, d: 6 }), point([25.2, 2.6, DB.z1 - 1], 30, { c: ACC, d: 7 })] };
}

// ------------------------------------------------------------------ the cooling plant
export async function buildPlant(ctx, M) {
  const { L, zones } = ctx, Z = zones.plant, b = new Builder(Z.group), H = PB.h;
  room(ctx, Z, M.plant, PB, { open: { w: [hole(CROSS[0] - 1.5, CROSS[0] + 1.5, 3)] }, skirt: M.steel, frame: M.steel });
  // six chillers in two rows, fans turning on their tops
  const fans = [], spots6 = [[23, 11.6], [27, 11.6], [31, 11.6], [27, 19], [31, 19], [23, 19]];
  for (const [x, z] of spots6) { const g = new THREE.Group(); g.position.set(x, 0, z); Z.group.add(g); ctx.blocks.push([x - .6, 0, z, 1], [x + .6, 0, z, 1]);
    await ctx.loadModel('chiller', { parent: g, size: 2.6, pos: [0, 0, 0], ry: z < 15 ? 0 : Math.PI, envI: 1.2 }).catch(() => { const fb = new Builder(g); fb.box(M.steel, 2.4, 1.6, 1.4, 0, .8, 0); fb.finish(); });
    for (const dx of [-.6, .6]) { const f = new THREE.Group(); f.position.set(dx, 1.9, 0); g.add(f); const fb = new Builder(f); for (let k = 0; k < 5; k++) fb.box(M.iron, .5, .02, .12, Math.cos(k * TAU / 5) * .25, 0, Math.sin(k * TAU / 5) * .25, { ry: -k * TAU / 5, rx: .3 }); fb.cyl(M.dark, .08, .08, 0, 0, 0, { seg: 12 }); fb.finish(); fans.push(f); } }
  // four wall fans in the east wall
  for (const z of [11, 14.2, 16.4 + 1.8, 19.6]) { const g = P.grp(Z.group, PB.x1 - .12, 4.6, Math.min(z, PB.z1 - 1.3), -Math.PI / 2), fb = new Builder(g); fb.geo(M.steel, new THREE.TorusGeometry(.9, .1, 10, 40), 0, 0, 0).cyl(M.dark, .9, .1, 0, 0, -.06, { rx: Math.PI / 2, seg: 40 }); for (let k = 0; k < 8; k++) fb.box(M.iron, .02, 1.8, .02, 0, 0, .1, { rz: k * Math.PI / 8 }); fb.finish();
    const f = new THREE.Group(); f.position.z = .02; g.add(f); const bb = new Builder(f); for (let k = 0; k < 4; k++) bb.box(M.steel, .25, .8, .03, Math.cos(k * TAU / 4 + Math.PI / 2) * .42, Math.sin(k * TAU / 4 + Math.PI / 2) * .42, 0, { rz: k * TAU / 4, ry: .4 }); bb.finish(); f.userData.wall = true; fans.push(f); }
  // pipe runs overhead, blue cold and red warm, drums by the door
  for (const [y, z, m] of [[5.6, PB.z0 + .5, M.pipeBlue], [5.9, PB.z0 + .9, M.pipeRed], [5.6, PB.z1 - .5, M.pipeBlue], [5.9, PB.z1 - .9, M.pipeRed]]) { b.cyl(m, .14, PB.x1 - PB.x0 - .4, (PB.x0 + PB.x1) / 2, y, z, { rz: Math.PI / 2, seg: 16 }); for (let x = PB.x0 + 1; x < PB.x1; x += 2.4) b.cyl(M.steel, .17, .08, x, y, z, { rz: Math.PI / 2, seg: 16 }).cyl(M.steel, .02, H - y, x, (H + y) / 2, z, { seg: 6 }); }
  for (const [x, z] of spots6) b.cyl(M.pipeBlue, .1, 5.5 - 1.6, x + 1, (5.5 + 1.6) / 2, z + (z < 15 ? -.6 : .6), { seg: 12 });
  b.finish();
  for (const [x, z] of [[20.2, 10.2], [20.9, 10.3], [20.4, 20.3]]) P.barrel(ctx, Z, x, z, {});
  // cold air rising off the chillers
  const NA = 160, ap = new Float32Array(NA * 3), av = []; for (let i = 0; i < NA; i++) { const s = spots6[i % 6]; av.push([s[0] + (Math.random() - .5) * 2.2, 2 + Math.random() * 4, s[1] + (Math.random() - .5) * 1.2, .3 + Math.random() * .6]); }
  const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.BufferAttribute(ap, 3)); const air = new THREE.Points(ag, new THREE.PointsMaterial({ color: 0xbfe9ff, size: .05, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false })); Z.group.add(air); ctx.noAO.push(air); ctx.noProbe.push(air);
  Z.tick.push((t, dt) => { fans.forEach((f, i) => { if (f.userData.wall) f.rotation.z += dt * 3; else f.rotation.y += dt * (6 + i % 3); });
    for (let i = 0; i < NA; i++) { const v = av[i]; v[1] += dt * v[3]; if (v[1] > H - .5) v[1] = 2; ap[i * 3] = v[0] + Math.sin(t + i) * .05; ap[i * 3 + 1] = v[1]; ap[i * 3 + 2] = v[2]; } ag.attributes.position.needsUpdate = true; });
  const sens = canvasTex(768, 512, (c, w, h) => crtLines(c, w, h, ['~$ sensors', '', 'loop A   6.0 °C   ok', 'loop B   6.4 °C   ok', 'fans     6 / 6', 'load     static'], { size: 32, lh: 54 }));
  panel(ctx, Z, 'n', PB, 26.2, 2.8, 2.6, 1.7, { title: '~$ sensors', accent: ACCH }, { tex: sens, label: 'Read: ~$ sensors', frame: M.dark, fn: () => { mark(ctx, 'plant'); ctx.act.card({ accent: '#9fd4ff', kicker: '~$ sensors', title: 'Six chillers for a site with nothing to cool', stack: ['loop A 6.0 °C', 'loop B 6.4 °C', 'fans 6 / 6'], lines: ['This site is static: built once and served as files, with no server of its own running hot.', 'The plant is here because a mainframe should have one.'] }); } });
  Z.rig = { spots: [spot([27, H - .3, 15.2], [27, 0, 11.6], 380, { c: PLANT, a: .9, d: 10 }), spot([27, H - .3, 15.2], [27, 0, 19], 380, { c: PLANT, a: .9, d: 10 }), spot([21, H - .3, 15.2], [26.2, 2.8, PB.z0], 200, { c: 0xe8f4ff, a: .7, d: 9 })],
    points: [point([22, 3, 15.2], 30, { c: PLANT, d: 9 }), point([31, 3, 15.2], 30, { c: PLANT, d: 9 })] };
}

// ------------------------------------------------------------------ the Terminal screen
export function buildScreen(ctx, M) {
  const { zones } = ctx, Z = zones.screen, b = new Builder(Z.group), H = SB.h;
  room(ctx, Z, M.screen, SB, { open: { n: [hole(-2.75, 2.75, 4)] }, cove: ACC, coveIn: .4, coveI: 1.8, skirt: M.steel, frame: M.steel });
  b.box(M.dark, 10.6, 6.2, .2, 0, 3.9, SB.z1 - .12).box(M.steel, 10.7, .05, .24, 0, 7.02, SB.z1 - .12); b.finish();
  for (const z of [41, 43.2]) P.bench(ctx, Z, 0, z, 0, { w: 6, mat: M.den.wall, base: M.dark, leg: M.steel });
  const tex = canvasTex(1600, 900, () => {}), scr = mesh(Z.group, new THREE.PlaneGeometry(10, 5.625), screenMat(tex, 1.4, { transparent: false, side: THREE.FrontSide }), 0, 3.9, SB.z1 - .23, { ry: Math.PI, cast: false }); scr.material.depthWrite = true;
  const LINES = ['tilakpatell@tilakpatell.com:~$ help', ...SHELL.help.map(l => '  ' + l), 'tilakpatell@tilakpatell.com:~$ about', ...SHELL.about.map(l => '  ' + l), 'tilakpatell@tilakpatell.com:~$ skills', ...SHELL.skills.map(l => '  ' + l)];
  let last = 0, n = 27; const near = new THREE.Vector3();
  Z.tick.push(t => { if (t - last < .12) return; last = t; ctx.camera.getWorldPosition(near); if (near.z < SB.z0 - 26) return; n += 2;
    const c = tex.image.getContext('2d'), w = 1600, h = 900; c.fillStyle = '#020a05'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.fillRect(0, 0, w, 8);
    c.font = `500 26px ${MONO}`; c.fillText('TILAKPATELL.COM / TERMINAL', 60, 60); c.fillStyle = '#e8fff0'; c.font = `700 72px ${FONT_D}`; c.fillText('The whole site as a shell', 56, 150);
    const shown = LINES.slice(0, Math.min(LINES.length, Math.floor(n / 3) + 1)).slice(-17); c.font = `500 28px ${MONO}`;
    shown.forEach((l, i) => { c.fillStyle = l.startsWith('tilak') ? ACCH : '#bfe9cf'; c.fillText(l.slice(0, 96), 60, 220 + i * 38); });
    if (Math.floor(n / 3) > LINES.length + 20) n = 27; tex.needsUpdate = true; });
  hot(ctx, 'screen', Z.group, [10, 5.6, 1], [0, 3.9, SB.z1 - .6], 'Watch the Terminal screen', () => { mark(ctx, 'screen'); ctx.act.card({ accent: ACCH, kicker: 'The Terminal screen', title: 'The whole site as a shell', sub: 'Type help on the Terminal page', stack: [], lines: ['The site’s own pages, as commands: about, experience, projects, skills, education, contact.'], links: [['The Terminal page', 'https://tilakpatell.com/terminal']] }); }, 12, [0, 7.4, SB.z1 - .6]);
  Z.rig = { spots: [spot([0, H - .3, 39], [0, 3.9, SB.z1], 240, { c: 0xd8ffe0, a: .6, d: 12 }), spot([-4, H - .3, 42], [0, .4, 42], 260, { c: 0xd8ffe0, a: .9, d: 10 }), spot([4, H - .3, 42], [0, .4, 42], 260, { c: ACC, a: .9, d: 10 })],
    points: [point([0, 3.9, SB.z1 - 1.2], 50, { c: ACC, d: 9 }), point([0, 5, SB.z0 + 2], 16, { c: 0xd8ffe0, d: 8 })] };
}
