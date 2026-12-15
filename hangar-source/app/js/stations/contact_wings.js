// Contact station: the rooms off the control room. Embassy row to the west; the envoys' lounge and the post room either side
// of the lobby; the listening post, the Contact screen and the observation deck along the north. No email anywhere here.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU } from '../kit.js';
import { canvasTex, FONT_D, FONT_M, rng } from '../tex.js';
import { room, panel, nameSign, spot, point } from '../shell.js';
import * as P from '../props.js';
import { PROFILE } from '../content.js';
import { ACC, ACCH, NIGHT, CONSOLE, BOOTH, SUN, EB, OB, PB, SB, QB, VB, BOOTHS, CHANNELS, short, coords, signal, clarity, LOCK, hole, mark, meetEnvoy, tuneWorld, isTuned } from './contact_plan.js';

const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
/** A point in a group's frame (lx, lz), turned by ry and moved to (x, z), in world terms. */
const W = (x, z, ry, lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];

// ------------------------------------------------------------------ embassy row
/** Each world's emblem, about half a metre across, built about the origin. */
function emblem(ctx, b, kind, M, acc) {
  const L = ctx.L, ac = L.plain({ color: acc, metalness: .6, roughness: .3 }, 1), gl = glow(acc, 4);
  if (kind === 'droid') { b.box(M.dark, .42, .2, .3, 0, .08, 0, { round: .06 }).box(M.steel, .34, .08, .24, 0, .22, 0, { round: .03 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(L.rubber, .05, .04, sx * .15, -.04, sz * .1, { rx: Math.PI / 2, seg: 12 }); b.box(gl, .1, .03, .02, 0, .1, .155, { cast: false }); }
  else if (kind === 'sitar') { b.geo(M.wood, new THREE.SphereGeometry(.16, 20, 14), 0, -.12, 0, { s: 1, sy: .8 }).box(M.walnut, .06, .62, .04, 0, .22, 0).geo(M.wood, new THREE.SphereGeometry(.08, 14, 10), 0, .5, 0); for (let k = 0; k < 6; k++) b.cyl(M.brass, .008, .05, .04, .05 + k * .08, .02, { rz: Math.PI / 2, seg: 6 }); }
  else if (kind === 'ring') b.geo(L.gold, new THREE.TorusGeometry(.16, .035, 16, 48), 0, 0, 0);
  else if (kind === 'matrix') { b.geo(gl, new THREE.OctahedronGeometry(.13, 0), 0, 0, 0, { cast: false }); for (let k = 0; k < 4; k++) { const a = k * TAU / 4; b.cyl(M.steel, .012, .42, Math.cos(a) * .17, 0, Math.sin(a) * .17, { seg: 6 }); } b.geo(M.steel, new THREE.TorusGeometry(.17, .015, 6, 32), 0, .21, 0, { rx: Math.PI / 2 }).geo(M.steel, new THREE.TorusGeometry(.17, .015, 6, 32), 0, -.21, 0, { rx: Math.PI / 2 }); }
  else if (kind === 'shield') { b.cyl(ac, .26, .04, 0, 0, 0, { rx: Math.PI / 2, seg: 48 }); for (const r of [.2, .13]) b.geo(r === .2 ? M.steel : ac, new THREE.TorusGeometry(r, .025, 8, 48), 0, 0, .02); b.cyl(M.steel, .07, .05, 0, 0, .02, { rx: Math.PI / 2, seg: 24 }); }
  else if (kind === 'rv') { b.box(L.plain({ color: 0xefe6cf, metalness: .2, roughness: .5 }, 1), .5, .2, .22, 0, .06, 0, { round: .03 }).box(ac, .5, .04, .222, 0, .02, 0).box(glow(0xbfe9ff, 1.5), .3, .06, .224, -.05, .12, 0, { cast: false }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(L.rubber, .045, .03, sx * .16, -.06, sz * .11, { rx: Math.PI / 2, seg: 12 }); }
  else if (kind === 'clock') { b.cyl(M.dark, .22, .05, 0, 0, 0, { rx: Math.PI / 2, seg: 40 }).cyl(M.paper, .19, .052, 0, 0, 0, { rx: Math.PI / 2, seg: 40 }); for (let k = 0; k < 12; k++) { const a = k * TAU / 12; b.box(M.dark, .012, .03, .01, Math.cos(a) * .16, Math.sin(a) * .16, .03, { rz: a + Math.PI / 2 }); } b.box(M.dark, .012, .12, .01, 0, .05, .032).box(M.dark, .01, .16, .01, .05, -.02, .034, { rz: 1.2 }); }
  else if (kind === 'gun') { b.geo(M.glass, new THREE.SphereGeometry(.14, 20, 14), 0, -.06, 0).cyl(M.glass, .045, .2, 0, .14, 0, { seg: 16 }).cyl(M.steel, .055, .04, 0, .25, 0, { seg: 16 }).geo(gl, new THREE.SphereGeometry(.12, 18, 12, 0, TAU, Math.PI * .35, Math.PI * .65), 0, -.06, 0, { cast: false }); }
  else if (kind === 'star') { const s = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k * TAU / 10 + Math.PI / 2, r = k % 2 ? .1 : .24; k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } b.geo(L.gold, new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 }).translate(0, 0, -.025), 0, 0, 0); }
  else if (kind === 'globe') { b.geo(L.pBlue, new THREE.SphereGeometry(.17, 32, 20), 0, 0, 0).geo(M.brass, new THREE.TorusGeometry(.2, .012, 6, 48), 0, 0, 0, { rz: .4 }).cyl(M.brass, .01, .1, 0, -.24, 0, { seg: 6 }).cyl(M.brass, .08, .02, 0, -.3, 0, { seg: 20 }); }
  else if (kind === 'coin') { b.cyl(L.gold, .17, .025, 0, 0, 0, { rx: Math.PI / 2, seg: 40 }); b.geo(L.gold, new THREE.TorusGeometry(.165, .012, 6, 40), 0, 0, 0).geo(L.gold, new THREE.TorusGeometry(.11, .008, 6, 40), 0, 0, .014); }
  else if (kind === 'goggles') { for (const sx of [-1, 1]) b.geo(M.dark, new THREE.TorusGeometry(.08, .025, 10, 28), sx * .1, 0, 0).geo(glow(acc, 2), new THREE.CircleGeometry(.07, 24), sx * .1, 0, .01, { cast: false }); b.box(ac, .56, .05, .02, 0, 0, -.03); }
  else if (kind === 'hat') { b.cyl(L.plain({ color: 0x4a3a28, metalness: 0, roughness: .9 }, 1), .3, .03, 0, -.12, 0, { seg: 40 }).geo(L.plain({ color: 0x4a3a28, metalness: 0, roughness: .9 }, 1), new THREE.ConeGeometry(.15, .46, 28), 0, .12, 0, { rz: .2 }); }
}

function booth(ctx, Z, M, bo, R) {
  const L = ctx.L, g = P.grp(Z.group, bo.x, 0, bo.z, bo.ry), b = new Builder(g), acc = new THREE.Color(bo.accent), lac = L.phys({ color: acc.clone().lerp(new THREE.Color(0x101218), .35), metalness: .1, roughness: .18, clearcoat: 1, clearcoatRoughness: .08 }, 1);
  // shell: back and sides in walnut, a canopy in the world's colour, a counter in lacquer and stone
  b.box(M.walnut, 3.2, 2.6, .08, 0, 1.3, -1.52).box(M.walnut, .08, 2.6, 2.1, -1.6, 1.3, -.5).box(M.walnut, .08, 2.6, 2.1, 1.6, 1.3, -.5);
  b.box(lac, 3.36, .42, 2.3, 0, 2.81, -.45).box(M.brass, 3.38, .03, 2.32, 0, 2.6, -.45).box(M.brass, 3.38, .03, 2.32, 0, 3.02, -.45);
  b.box(lac, 2.4, .98, .5, 0, .49, .2).box(M.white, 2.5, .05, .62, 0, 1.005, .2).box(M.brass, 2.42, .03, .02, 0, .08, .46).box(glow(bo.accent, 2.4), 2.3, .015, .015, 0, .92, .46, { cast: false });
  // the mail tube: down from the ceiling run to a brass receiver on the counter's end
  b.cyl(M.tube, .09, EB.h - .6 - 1.1, 1.05, (EB.h - .6 + 1.1) / 2, -.1, { seg: 16, cast: false }).cyl(M.brass, .12, .3, 1.05, 1.18, -.1, { seg: 16 }).cyl(M.brass, .12, .06, 1.05, 2.4, -.1, { seg: 16 }).cyl(M.brass, .12, .06, 1.05, 4.6, -.1, { seg: 16 });
  // two banners on the back wall
  for (const sx of [-.85, .85]) { b.box(L.plain({ color: acc, metalness: 0, roughness: .8 }, 1), .7, 1.5, .02, sx, 1.7, -1.46).box(M.brass, .8, .03, .03, sx, 2.47, -1.45); }
  b.finish();
  const cap = mesh(g, new THREE.CylinderGeometry(.075, .075, .2, 14), L.plain({ color: acc, metalness: .5, roughness: .3, emissive: acc, emissiveIntensity: .3 }, 1), 1.05, 3, -.1, { cast: false });
  // the sign on the canopy, and the world's initial on each banner
  const sg = canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#0c0b10'; c.fillRect(0, 0, w, h); c.fillStyle = bo.accent; c.fillRect(0, h - 8, w, 8); c.textBaseline = 'middle'; c.font = `700 56px ${FONT_D}`; c.fillText(bo.label.toUpperCase(), 28, h / 2 - 2, w * .62); c.textAlign = 'right'; c.fillStyle = '#d6dde6'; c.font = `500 30px ${FONT_M}`; c.fillText(bo.world, w - 28, h / 2, w * .34); });
  mesh(g, new THREE.PlaneGeometry(3.2, .4), screenMat(sg, 1.3, { transparent: false, side: THREE.FrontSide }), 0, 2.81, .705, { cast: false }).material.depthWrite = true;
  const ban = canvasTex(256, 512, (c, w, h) => { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, w, h); c.strokeStyle = '#f4efe2'; c.lineWidth = 6; c.strokeRect(18, 18, w - 36, h - 36); c.fillStyle = '#f4efe2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 180px ${FONT_D}`; c.fillText(bo.world[0], w / 2, h * .42); c.font = `500 26px ${FONT_M}`; c.fillText(String(bo.i + 1).padStart(2, '0') + ' / 13', w / 2, h * .8); });
  for (const sx of [-.85, .85]) mesh(g, new THREE.PlaneGeometry(.7, 1.4), new THREE.MeshStandardMaterial({ map: ban, transparent: true, roughness: .8, depthWrite: false }), sx, 1.72, -1.445, { cast: false });
  // the emblem turns over the counter
  const eg = new THREE.Group(); eg.position.set(0, 3.55, .1); g.add(eg); const eb = new Builder(eg); emblem(ctx, eb, bo.emblem, M, bo.accent); eb.finish();
  // the envoy, behind the counter
  const [fx, fz] = W(bo.x, bo.z, bo.ry, -.3, -.75); P.figure(ctx, Z.group, fx, fz, bo.ry + (R() - .5) * .4, { vest: bo.accent });
  const [cx, cz] = W(bo.x, bo.z, bo.ry, 0, -.1); P.block(ctx, cx, cz, bo.ry, 3.2, .75);
  const ph = R() * 9;
  Z.tick.push(t => { eg.rotation.y = t * .6 + ph; eg.position.y = 3.55 + .05 * Math.sin(t * 1.3 + ph); const q = ((t + ph) % 9) / 9; cap.position.y = q < .5 ? 5.9 - q * 2 * 4.7 : 1.2; cap.visible = q < .5; });
  const { bearing, mark: mk, range } = coords(bo.world);
  hot(ctx, 'embassy', g, [2.6, 2, 1.4], [0, 1, .2], `Ask the envoy of ${bo.world}`, () => {
    const { first, n } = meetEnvoy(ctx, bo.i);
    ctx.act.card({ accent: bo.accent, kicker: `Embassy row · booth ${bo.i + 1} of 13`, title: bo.label, sub: `The envoy of ${bo.world}`, stack: [`Bearing ${bearing}`, `Mark ${mk}`, `Range ${range}`],
      lines: [`${bo.world} sends its regards. Our coordinates from the home sun: bearing ${bearing}, mark ${mk}, range ${range}.`, `Every booth on this row is a world on the map, in the map’s order. Ours is the ${bo.label} one.`, 'Its mail goes by the tube over the counter.', `${n} of 5 envoys’ coordinates taken${first ? '' : ' (you had these)'}.`],
      links: [[`${bo.world} on the universe map`, bo.page]] });
  }, 5, [0, 3.2, .2]);
}

export async function buildEmbassy(ctx, M) {
  const { L, zones } = ctx, Z = zones.embassy, b = new Builder(Z.group), R = rng(53), cx = (EB.x0 + EB.x1) / 2, H = EB.h;
  room(ctx, Z, M.embassy, EB, { open: { e: [hole(16.4, 20.4, 4)] }, skirt: M.brass, frame: M.brass, ceil: false });
  // a barrel-vaulted plaster ceiling on brass ribs, a lit spine
  const vault = new THREE.CylinderGeometry(6, 6, EB.z1 - EB.z0, 48, 1, true, 0, Math.PI);   // the top half, once turned to run along z
  vault.rotateX(Math.PI / 2); vault.rotateZ(Math.PI / 2); vault.scale(1, .44, 1);
  mesh(Z.group, vault, L.std(ctx.T.cPlaster, { color: 0xf4efe6, side: THREE.BackSide }, 3), cx, H - 2.6, (EB.z0 + EB.z1) / 2, { cast: false });
  b.bb(M.embassy.wall, EB.x0, EB.x1, H - .02, H + .6, EB.z0, EB.z1);
  for (let z = EB.z0 + 2; z < EB.z1; z += 4) b.geo(M.brass, new THREE.TorusGeometry(6, .05, 6, 48, Math.PI), cx, H - 2.6, z, { sy: .44, cast: false });
  b.bb(glow(BOOTH, 2.2), cx - .1, cx + .1, H - .02, H, EB.z0 + 1, EB.z1 - 1, { cast: false });
  // the runner, the ceiling tubes either side, a brass rail for the queue
  P.rug(ctx, Z, M.rose, cx, (EB.z0 + EB.z1) / 2, 2.6, EB.z1 - EB.z0 - 2);
  for (const x of [EB.x0 + .9, EB.x1 - .9]) b.cyl(M.tube, .1, EB.z1 - EB.z0 - .4, x, H - .6, (EB.z0 + EB.z1) / 2, { rx: Math.PI / 2, seg: 16, cast: false });
  for (const x of [EB.x0 + .9, EB.x1 - .9]) for (let z = EB.z0 + 1; z < EB.z1; z += 3) b.cyl(M.brass, .13, .1, x, H - .6, z, { rx: Math.PI / 2, seg: 16 }).cyl(M.brass, .02, .6, x, H - .3, z, { seg: 6 });
  b.finish();
  for (const bo of BOOTHS) booth(ctx, Z, M, bo, R);
  // capsules running the ceiling tubes
  const caps = []; for (let k = 0; k < 6; k++) { const m = mesh(Z.group, new THREE.CylinderGeometry(.07, .07, .22, 12), L.plain({ color: BOOTHS[k * 2].accent, metalness: .5, roughness: .3, emissive: BOOTHS[k * 2].accent, emissiveIntensity: .25 }, 1), 0, H - .6, 0, { rx: Math.PI / 2, cast: false }); caps.push(m); }
  Z.tick.push(t => caps.forEach((m, k) => { const q = ((t * .09 + k / 6) % 1); m.position.x = k % 2 ? EB.x0 + .9 : EB.x1 - .9; m.position.z = k % 2 ? EB.z0 + .5 + q * (EB.z1 - EB.z0 - 1) : EB.z1 - .5 - q * (EB.z1 - EB.z0 - 1); }));
  for (let z = EB.z0 + 5; z < EB.z1 - 2; z += 8) P.pendant(ctx, Z, cx, 4.6, z, H - .3, { c: BOOTH, r: .3, i: 8 });
  nameSign(ctx, Z, cx, 4.4, EB.z0 + .07, 0, 6, 1.1, 'Embassy row', 'Booths 01 to 13, in the map’s order', ACCH);
  nameSign(ctx, Z, cx, 4.4, EB.z1 - .07, Math.PI, 6, 1.1, 'Embassy row', 'Ask five envoys for their coordinates', ACCH);
  nameSign(ctx, Z, EB.x1 - .07, 4.9, 18.4, -Math.PI / 2, 3.6, .7, 'The control room', 'And the window on the dish', ACCH);
  for (const z of [EB.z0 + 1.4, EB.z1 - 1.4]) for (const s of [-1, 1]) P.plant(ctx, Z, cx + s * 2.4, z, { s: 1 });
  Z.rig = {
    spots: [spot([cx, H - .4, 10], [EB.x0 + 1.6, 1, 9.4], 520, { c: BOOTH, a: .95, d: 14 }), spot([cx, H - .4, 28], [EB.x1 - 1.6, 1, 29], 520, { c: BOOTH, a: .95, d: 14 }), spot([cx, H - .4, 22], [EB.x0 + 1.6, 1, 22.6], 520, { c: BOOTH, a: .95, d: 14 }), spot([cx, H - .4, 36], [EB.x0 + 1.6, 1, 38], 480, { c: BOOTH, a: .95, d: 14 })],
    points: [point([cx, 4.2, 8], 70, { c: BOOTH, d: 16 }), point([cx, 4.2, 22], 70, { c: BOOTH, d: 16 }), point([cx, 4.2, 36], 70, { c: BOOTH, d: 16 }), point([EB.x1 - 1.6, 3.4, 8], 18, { c: ACC, d: 8 })],
  };
}

// ------------------------------------------------------------------ the envoys' lounge
export function buildLounge(ctx, M) {
  const { L, zones } = ctx, Z = zones.lounge, PM = P.mats(ctx), b = new Builder(Z.group), cx = -13.7, cz = 5.2;
  room(ctx, Z, M.lounge, OB, { open: { s: [hole(-14.5, -11.5, 3)] }, cove: 0xffc0d8, coveIn: .4, coveI: 2.6, skirt: M.brass, frame: M.brass });
  P.rug(ctx, Z, M.rose, cx, cz, 5.4, 4.4);
  // the holotable: a brass drum, a glass top, a world turning in light over it
  b.cyl(M.dark, .55, .7, cx, .35, cz, { seg: 40 }).cyl(M.brass, .95, .06, cx, .73, cz, { seg: 48 }).cyl(M.glass, .9, .02, cx, .77, cz, { seg: 48 }).geo(glow(ACC, 2.2), new THREE.TorusGeometry(.92, .012, 6, 64), cx, .78, cz, { rx: Math.PI / 2, cast: false });
  b.finish(); ctx.blocks.push([cx, 0, cz, 1.2]);
  const holo = new THREE.Group(); holo.position.set(cx, 1.45, cz); Z.group.add(holo);
  const hm = new THREE.MeshBasicMaterial({ color: C(0x7fd4ff, .5), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(.38, 24, 16), hm); holo.add(planet);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .008, 4, 96), new THREE.MeshBasicMaterial({ color: C(ACC, .8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = Math.PI / 2 - .4; holo.add(ring);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 8), new THREE.MeshBasicMaterial({ color: C(ACC, 1.4) })); holo.add(moon);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(.5, .85, .6, 32, 1, true), new THREE.MeshBasicMaterial({ color: C(0x7fd4ff, .12), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); cone.position.y = -.38; holo.add(cone);
  for (const o of [planet, ring, moon, cone]) { ctx.noAO.push(o); ctx.noProbe.push(o); }
  Z.tick.push(t => { planet.rotation.y = t * .3; const a = t * .8; moon.position.set(Math.cos(a) * .6, Math.sin(a) * .6 * Math.sin(.4), Math.sin(a) * .6 * Math.cos(.4)); });
  P.sofa(ctx, Z, cx - 2.6, cz, Math.PI / 2, { mat: M.velvet, base: M.walnut, pillow: PM.cream }); P.sofa(ctx, Z, cx + 2.6, cz, -Math.PI / 2, { mat: M.velvet, base: M.walnut, pillow: PM.cream });
  // the shelf on the south wall: walnut, a few books and keepsakes
  const sb = new Builder(Z.group), R = rng(57);
  for (const y of [.9, 1.5, 2.1]) { sb.box(M.walnut, 4.4, .05, .34, cx, y, OB.z0 + .2).box(M.brass, 4.4, .02, .02, cx, y + .03, OB.z0 + .38); P.books(ctx, sb, R, cx - 1.6 + R() * .4, y + .03, OB.z0 + .2, 4); P.books(ctx, sb, R, cx + .9, y + .03, OB.z0 + .2, 3); }
  for (const s of [-1, 1]) sb.box(M.walnut, .06, 1.8, .36, cx + s * 2.2, 1.5, OB.z0 + .2);
  P.urn(sb, M.brass, cx - .2, 1.53, OB.z0 + .2, .7);
  sb.finish();
  panel(ctx, Z, 'w', OB, 5.2, 2.3, 2.6, 1.6, { kicker: 'The envoys’ lounge', title: 'Always open', lines: ['Open to roles, projects and a chat.', 'GitHub, LinkedIn or the site’s Contact page: all three reach the same person.'], accent: ACCH, body: .055 },
    { frame: M.walnut, fn: () => ctx.act.card({ accent: ACCH, kicker: 'The envoys’ lounge', title: 'Always open', sub: PROFILE.identity, stack: [], lines: ['Open to roles, projects and a chat.', 'The quickest way is the Contact page: it has a form.'], links: CHANNELS.map(c => c.link) }) });
  P.floorLamp(ctx, Z, OB.x0 + .6, OB.z1 - .6, { c: 0xffc0a0 }); P.plant(ctx, Z, OB.x1 - .7, OB.z0 + .7, { s: .9 });
  Z.rig = { spots: [spot([cx, 4.8, cz], [cx, .8, cz], 260, { c: 0xffd2b8, a: .9, d: 8 }), spot([cx, 4.6, 3], [cx, 1.4, OB.z0], 200, { c: 0xffe2bd, a: .8, d: 7 }), spot([OB.x1 - 1, 4.6, cz], [OB.x0, 2.3, cz], 200, { c: 0xffe2bd, a: .8, d: 9 })],
    points: [point([cx, 1.6, cz], 16, { c: 0x7fd4ff, d: 5 }), point([OB.x0 + .6, 1.6, OB.z1 - .6], 14, { c: 0xffc0a0, d: 6 }), point([cx, 3.8, cz], 20, { c: 0xffc0d8, d: 9 })] };
}

// ------------------------------------------------------------------ the post room
export async function buildPost(ctx, M) {
  const { L, zones } = ctx, Z = zones.post, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(61), H = PB.h;
  room(ctx, Z, M.post, PB, { open: { s: [hole(11.5, 14.5, 3)], w: [hole(6.4, 8.6, 3)] }, cove: 0xe6ecff, coveIn: .5, coveI: 3, skirt: M.brass, frame: M.brass });
  // three tube heads against the north wall: a glass tube up through the ceiling, a brass head, the channel's lamp
  const caps = [];
  CHANNELS.forEach((ch, k) => {
    const x = 20 + k * 4, z = PB.z1 - .55, g = P.grp(Z.group, x, 0, z, Math.PI), tb = new Builder(g);
    tb.cyl(M.tube, .2, H - 1.7, 0, (H + 1.7) / 2, 0, { seg: 24, cast: false }).cyl(M.brass, .26, .1, 0, 1.75, 0, { seg: 24 }).cyl(M.brass, .26, .1, 0, H - .05, 0, { seg: 24 }).cyl(M.brass, .26, .08, 0, 3.6, 0, { seg: 24 });
    tb.box(M.dark, .9, 1.1, .7, 0, .55, 0, { round: .05 }).box(M.brass, .7, .5, .06, 0, 1.25, -.33, { round: .03 }).cyl(M.brass, .24, .5, 0, 1.45, 0, { seg: 24 }).box(M.dark, .96, .06, .76, 0, 1.13, 0);
    tb.geo(glow(ch.hex, 5), new THREE.TorusGeometry(.27, .02, 8, 40), 0, 1.72, 0, { rx: Math.PI / 2, cast: false }).box(glow(ch.hex, 3), .5, .04, .02, 0, .95, -.36, { cast: false });
    tb.finish(); ctx.blocks.push([x, 0, z, .7]);
    const lab = canvasTex(512, 160, (c, w, h) => { c.fillStyle = '#0a0c12'; c.fillRect(0, 0, w, h); c.fillStyle = ch.colour; c.fillRect(0, 0, 12, h); c.textBaseline = 'middle'; c.font = `700 64px ${FONT_D}`; c.fillText(ch.name.toUpperCase(), 36, 64, w - 60); c.fillStyle = '#aab4c8'; c.font = `500 26px ${FONT_M}`; c.fillText(short(ch.link[1]), 38, 124, w - 60); });
    mesh(g, new THREE.PlaneGeometry(.66, .2), screenMat(lab, 1.3, { transparent: false, side: THREE.FrontSide }), 0, 1.25, -.365, { ry: Math.PI, cast: false }).material.depthWrite = true;
    const cap = mesh(Z.group, new THREE.CylinderGeometry(.15, .15, .4, 18), L.plain({ color: ch.hex, metalness: .6, roughness: .25, emissive: ch.hex, emissiveIntensity: .25 }, 1), x, 2, z, { cast: false }); caps.push({ cap, t0: -9, idle: k * 2.7 });
    hot(ctx, 'post', g, [1, 1.8, 1], [0, .9, 0], `Send · ${ch.name}`, () => {
      ctx.act.card({ accent: ch.colour, kicker: 'The post room · a tube a channel', title: 'Send word', sub: `By ${ch.name}`, stack: [], lines: ['Pick a channel. Its link opens as your word leaves, and nothing is sent until you send it there.', `Sent by ${ch.name}: shut this and watch it go up the tube.`],
        links: [[`Send by ${ch.name}`, ch.link[1]]], pick: CHANNELS.filter(c => c !== ch).map(c => [`By ${c.name} instead`, short(c.link[1]), () => ctx.act.stop('post'), c.colour, '']) });
      caps[k].t0 = ctx.time ?? performance.now() / 1000; caps[k].fire = true; mark(ctx, 'send');
    }, 5, [0, 2.1, 0]);
  });
  // a capsule waits in each head and every so often goes up; one you send goes up fast and out
  Z.tick.push(t => caps.forEach(c => { if (c.fire) { c.t0 = t; c.fire = false; } const q = t - c.t0; if (q < 1.6) { c.cap.position.y = 1.9 + q * q * 2.2; c.cap.visible = c.cap.position.y < H + .2; return; }
    const p = ((t + c.idle) % 8) / 8; c.cap.visible = true; c.cap.position.y = p < .7 ? 1.9 : 1.9 + (p - .7) / .3 * (H - 1.9); }));
  // pigeonholes: three cabinets on the south wall, letters in the cubbies, an owl on the middle one
  const cb = new Builder(Z.group);
  for (const x of [14.6, 19.2, 23.8]) {
    cb.box(M.walnut, 3.4, 2.4, .5, x, 1.2, PB.z0 + .27).box(M.brass, 3.44, .04, .52, x, 2.42, PB.z0 + .27);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { const px = x - 1.5 + i * .43 + .2, py = .3 + j * .42 + .2; cb.box(M.dark, .38, .36, .05, px, py, PB.z0 + .04); if (R() < .7) cb.box(M.paper, .3, .16 + R() * .1, .02, px + (R() - .5) * .05, py - .1, PB.z0 + .1 + R() * .2, { rz: (R() - .5) * .3 }); }
    for (let i = 0; i <= 8; i++) cb.box(M.walnut, .03, 2.1, .48, x - 1.7 + i * .425, 1.2, PB.z0 + .28);
    ctx.blocks.push([x - 1, 0, PB.z0 + .5, .6], [x + 1, 0, PB.z0 + .5, .6]);
  }
  // the sorting bench and its parcels and postcards
  cb.box(M.wood, 5.2, .06, 1.2, 20.4, .92, 4.6).box(M.walnut, 5, .86, .05, 20.4, .45, 4.04).box(M.walnut, 5, .86, .05, 20.4, .45, 5.16);
  for (let k = 0; k < 9; k++) { const s = .2 + R() * .26; cb.box(R() < .5 ? PM.cream : M.paper, s * 1.4, s * .7, s, 18.3 + k * .5, .95 + s * .35, 4.4 + (R() - .5) * .5, { ry: (R() - .5) * .6 }); }
  for (let k = 0; k < 14; k++) cb.box(M.paper, .15, .004, .1, 21.6 + R() * 2, .955, 4.2 + R() * .8, { ry: R() * 3 });
  cb.finish(); P.block(ctx, 20.4, 4.6, 0, 5.2, .7);
  // the case of keepsakes by the east wall
  const kb = new Builder(Z.group); kb.box(M.walnut, 1.4, .9, .7, PB.x1 - .5, .45, 3.4).box(M.glass, 1.3, .6, .6, PB.x1 - .5, 1.2, 3.4).box(M.brass, 1.42, .03, .72, PB.x1 - .5, 1.51, 3.4); for (let k = 0; k < 3; k++) kb.box(M.paper, .3, .2, .01, PB.x1 - .9 + k * .4, 1.05, 3.4, { rx: -.3 }); kb.finish(); ctx.blocks.push([PB.x1 - .5, 0, 3.4, .8]);
  panel(ctx, Z, 'e', PB, 6.4, 2.6, 2.6, 1.7, { kicker: 'Word goes out by tube', title: 'The post room', lines: CHANNELS.map(c => `${c.name}: ${short(c.link[1])}`), accent: ACCH, body: .05 },
    { frame: M.walnut, fn: () => ctx.act.card({ accent: ACCH, kicker: 'The post room', title: 'A tube a channel', sub: 'Pick a channel and your word is on its way.', stack: CHANNELS.map(c => c.name), lines: ['GitHub, LinkedIn and the site’s Contact page each have a tube against the north wall.', 'Every channel reaches the same person.'] }) });
  // the owl on the pigeonholes; two drones carry parcels round under the ceiling
  ctx.loadModel('owl', { parent: Z.group, h: .5, pos: [19.2, 2.44, PB.z0 + .3], ry: .3, envI: 1.2 }).catch(() => {});
  const drones = [];
  for (const k of [0, 1]) { const g = new THREE.Group(); Z.group.add(g); drones.push(g); ctx.loadModel('drone', { parent: g, h: .55, pos: [0, 0, 0], envI: 1.3 }).catch(() => { const fb = new Builder(g); fb.geo(M.white, new THREE.SphereGeometry(.22, 20, 14), 0, 0, 0); fb.finish(); }); }
  Z.tick.push(t => drones.forEach((g, k) => { const a = t * .35 + k * Math.PI, x = 21 + Math.cos(a) * 7.5, z = 5.2 + Math.sin(a) * 2.2; g.position.set(x, 4.3 + .15 * Math.sin(t * 2 + k), z); g.rotation.y = -a + (k ? 0 : 0); g.rotation.z = .12 * Math.sin(t + k); }));
  Z.rig = { spots: [spot([20, H - .3, 7], [24, 1.2, 8.6], 420, { c: 0xe6ecff, a: .9, d: 9 }), spot([19.2, H - .3, 4], [19.2, 1.2, PB.z0], 380, { c: 0xfff1de, a: .9, d: 8 }), spot([20.4, H - .3, 4.6], [20.4, .9, 4.6], 360, { c: 0xfff1de, a: .7, d: 8 }), spot([10, H - .3, 5.2], [PB.x1, 2, 5.2], 300, { c: 0xe6ecff, a: .5, d: 24 })],
    points: CHANNELS.map((c, k) => point([20 + k * 4, 1.8, PB.z1 - .9], 10, { c: c.hex, d: 4 })).concat([point([12, 4, 5.2], 30, { c: 0xe6ecff, d: 10 })]) };
}

// ------------------------------------------------------------------ the listening post
export function buildListen(ctx, M) {
  const { L, zones } = ctx, Z = zones.listen, b = new Builder(Z.group), R = rng(67), cz = (QB.z0 + QB.z1) / 2;
  room(ctx, Z, M.listen, QB, { open: { n: [hole(-14.5, -11.5, 3)] }, skirt: M.iron, frame: M.iron });
  // the bank of thirteen round scopes on the west wall, 3.4 m across, one canvas drawn for all
  const S = 1024, cv = canvasTex(S, S / 2, () => {}), cols = 5, rows = 3;
  b.box(M.dark, 3.6, 2.4, .5, QB.x0 + .27, 1.75, cz, { ry: Math.PI / 2 }).box(M.iron, 3.7, .12, .56, QB.x0 + .3, .5, cz, { ry: Math.PI / 2 }).box(M.iron, 3.7, .12, .56, QB.x0 + .3, 3, cz, { ry: Math.PI / 2 });
  const scopes = [];
  for (let i = 0; i < 13; i++) {
    const c = i % cols, r = Math.floor(i / cols), za = cz - 1.4 + c * .7 + (r === 2 ? .35 : 0), y = 2.55 - r * .66, t = cv.clone(); t.repeat.set(1 / cols / 1.0, 1 / rows); t.offset.set(c / cols, 1 - (r + 1) / rows); t.needsUpdate = true;
    b.geo(M.brass, new THREE.TorusGeometry(.27, .035, 10, 40), QB.x0 + .55, y, za, { ry: Math.PI / 2 }).cyl(M.iron, .29, .06, QB.x0 + .53, y, za, { rz: Math.PI / 2, seg: 32 });
    const s = mesh(Z.group, new THREE.CircleGeometry(.25, 40), screenMat(t, 1.6, { transparent: false, side: THREE.FrontSide }), QB.x0 + .57, y, za, { ry: Math.PI / 2, cast: false }); s.material.depthWrite = true; scopes.push(t);
    b.geo(glow(i % 2 ? ACC : 0x9cffb0, 3), new THREE.SphereGeometry(.018, 8, 6), QB.x0 + .55, y - .32, za, { cast: false });
  }
  ctx.blocks.push([QB.x0 + .5, 0, cz - 1, .6], [QB.x0 + .5, 0, cz + 1, .6]);
  // the wall of traces on the north wall: one a world, one for all
  const wt = canvasTex(1536, 640, () => {}); const wall = mesh(Z.group, new THREE.PlaneGeometry(6, 2.5), screenMat(wt, 1.3, { transparent: false, side: THREE.FrontSide }), -13.2, 2.4, QB.z1 - .06, { ry: Math.PI, cast: false }); wall.material.depthWrite = true;
  b.box(M.iron, 6.2, 2.7, .06, -13.2, 2.4, QB.z1 - .03);
  // the console with the dial, a CRT, a desk with a radio, a lamp and postcards
  const g = P.grp(Z.group, -15.4, 0, cz, -Math.PI / 2), cb = new Builder(g);
  cb.box(M.dark, 1.8, .82, .8, 0, .41, 0, { round: .02 }).box(M.iron, 1.9, .05, .9, 0, .845, 0).box(M.dark, 1.8, .3, .1, 0, 1.0, -.36, { rx: .3 });
  cb.cyl(M.brass, .2, .08, 0, .9, .05, { seg: 40 }).cyl(M.iron, .17, .1, 0, .92, .05, { seg: 40 }).box(M.brass, .02, .02, .16, 0, .98, -.02);
  for (let k = 0; k < 6; k++) cb.cyl(M.steel, .03, .04, -.7 + k * .12, .89, .25, { seg: 12 }).geo(glow(k % 2 ? ACC : 0x9cffb0, 4), new THREE.SphereGeometry(.012, 8, 6), .5 + (k % 3) * .1, .88, .3 - Math.floor(k / 3) * .1, { cast: false });
  cb.box(L.plain({ color: 0xcfc6ae, metalness: .1, roughness: .6 }, 1), .5, .42, .44, .6, 1.08, -.1, { round: .04 }); cb.finish();
  const dialG = g.children[g.children.length - 1];
  const crt = canvasTex(256, 192, () => {}); mesh(g, new THREE.PlaneGeometry(.36, .27), screenMat(crt, 1.8, { transparent: false, side: THREE.FrontSide }), .6, 1.09, .125, { cast: false }).material.depthWrite = true;
  P.block(ctx, -15.4, cz, -Math.PI / 2, 1.8, .55);
  const db = new Builder(Z.group); db.box(M.walnut, 1.6, .05, .7, QB.x1 - .5, .76, QB.z0 + 1.6, { ry: Math.PI / 2 }).box(M.walnut, .05, .74, .64, QB.x1 - .5, .37, QB.z0 + .86, { ry: 0 }).box(M.walnut, .05, .74, .64, QB.x1 - .5, .37, QB.z0 + 2.34);
  db.box(L.plain({ color: 0x5a3a24, metalness: .1, roughness: .5 }, 1), .3, .22, .5, QB.x1 - .5, .9, QB.z0 + 1.2, { round: .03 }).cyl(M.brass, .04, .03, QB.x1 - .66, .9, QB.z0 + 1.1, { rz: Math.PI / 2, seg: 12 });
  for (let k = 0; k < 5; k++) db.box(M.paper, .15, .003, .1, QB.x1 - .5 + (R() - .5) * .3, .787, QB.z0 + 1.9 + (R() - .5) * .4, { ry: R() * 3 });
  db.finish(); P.floorLamp(ctx, Z, QB.x1 - .5, QB.z0 + 2.9, { c: 0xffc98a, h: 1.5 }); ctx.blocks.push([QB.x1 - .5, 0, QB.z0 + 1.6, .6]);
  panel(ctx, Z, 'e', QB, 35.4, 2.4, 2.4, 1.5, { kicker: 'A scope a world', title: 'The listening post', lines: ['13 signals, sorted out of one dish.', 'Tune three and they stay locked.'], accent: ACCH, body: .055 }, { frame: M.iron, fn: () => ctx.act.card({ accent: ACCH, kicker: 'The listening post', title: 'A scope a world: 13 signals', stack: [], lines: BOOTHS.map(bo => `• ${bo.label}: ${bo.world}`) }) });
  // the dial: a card you turn
  let f = 98, wi = 0;
  const read = () => { const bo = BOOTHS[wi], d = signal(bo.world), cl = clarity(d, f), lock = Math.abs(d - f) < LOCK;
    if (lock) { const { first, n } = tuneWorld(ctx, wi); if (first) ctx.act.toast(`Locked on ${bo.world} (${n} of 3)`); }
    const n = BOOTHS.filter(x => isTuned(x.i)).length;
    return { accent: ACCH, kicker: 'The listening post’s dial', title: 'Tune the dish', sub: `${f.toFixed(2)} MHz`, stack: [bo.label],
      lines: [isTuned(wi) ? `Locked on ${bo.world}.` : cl > .05 ? `${bo.world}, coming in · ${Math.round(cl * 100)}% clear` : `Listening for ${bo.world}`, `${n} of 13 tuned. Pick a world, then turn till its trace is clean. The band runs 88 to 108 MHz.`],
      pick: [['« Down 1 MHz', '', () => turn(-1), ACCH, ''], ['‹ Down 0.2', '', () => turn(-.2), ACCH, ''], ['‹ Down 0.02', 'fine', () => turn(-.02), ACCH, ''], ['› Up 0.02', 'fine', () => turn(.02), ACCH, ''], ['› Up 0.2', '', () => turn(.2), ACCH, ''], ['» Up 1 MHz', '', () => turn(1), ACCH, ''],
        ['Next world', BOOTHS[(wi + 1) % 13].world, () => { wi = (wi + 1) % 13; ctx.act.card(read()); }, BOOTHS[(wi + 1) % 13].accent, ''], ['Previous world', BOOTHS[(wi + 12) % 13].world, () => { wi = (wi + 12) % 13; ctx.act.card(read()); }, BOOTHS[(wi + 12) % 13].accent, '']] }; };
  const turn = d => { f = Math.min(108, Math.max(88, Math.round((f + d) * 100) / 100)); ctx.act.card(read()); };
  hot(ctx, 'listen', g, [1.9, 1.4, 1], [0, .9, 0], 'Tune the dish', () => { while (isTuned(wi) && BOOTHS.some(x => !isTuned(x.i))) wi = (wi + 1) % 13; ctx.act.card(read()); }, 5, [0, 1.8, 0]);
  // painting: the scopes, the wall and the CRT, a few times a second
  let last = 0;
  Z.tick.push(t => { if (t - last < .25) return; last = t; void dialG;
    const c = cv.image.getContext('2d'), cw = S / cols, ch = S / 2 / rows; c.fillStyle = '#020604'; c.fillRect(0, 0, S, S / 2);
    for (let i = 0; i < 13; i++) { const x0 = (i % cols) * cw, y0 = Math.floor(i / cols) * ch, bo = BOOTHS[i], cl = isTuned(i) ? 1 : clarity(signal(bo.world), f) * (i === wi ? 1 : .2);
      c.strokeStyle = 'rgba(120,255,160,.18)'; c.lineWidth = 1; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(x0 + cw * k / 4, y0); c.lineTo(x0 + cw * k / 4, y0 + ch); c.stroke(); c.beginPath(); c.moveTo(x0, y0 + ch * k / 4); c.lineTo(x0 + cw, y0 + ch * k / 4); c.stroke(); }
      c.strokeStyle = bo.accent; c.lineWidth = 3; c.beginPath();
      for (let px = 0; px <= cw; px += 3) { const s = Math.sin(px * .05 * (1 + i * .13) + t * 3) * ch * .28, nz = (Math.random() - .5) * ch * .7 * (1 - cl); c.lineTo(x0 + px, y0 + ch / 2 + s * cl + nz); } c.stroke();
      if (isTuned(i)) { c.fillStyle = bo.accent; c.font = '700 22px monospace'; c.fillText('LOCK', x0 + cw * .36, y0 + ch * .86); } }
    cv.needsUpdate = true; for (const tx of scopes) tx.needsUpdate = true;   // each scope's clone keeps its own version
    const w = wt.image.getContext('2d'), rh = 640 / 14; w.fillStyle = '#04070a'; w.fillRect(0, 0, 1536, 640);
    for (let i = 0; i < 14; i++) { const y = i * rh + rh / 2, all = i === 13, bo = BOOTHS[i] || null; w.fillStyle = all ? ACCH : bo.accent; w.font = '600 20px monospace'; w.fillText(all ? 'ALL WORLDS' : bo.label.toUpperCase().slice(0, 18), 16, y + 7);
      w.strokeStyle = all ? ACCH : bo.accent; w.lineWidth = 2; w.beginPath(); const cl = all ? .5 : isTuned(i) ? 1 : .15;
      for (let px = 260; px < 1520; px += 4) { const v = all ? Math.sin(px * .02 + t * 2) * Math.sin(px * .0037 - t) : Math.sin(px * .04 * (1 + i * .11) + t * 2.4); w.lineTo(px, y + v * rh * .32 * cl + (Math.random() - .5) * rh * .5 * (1 - cl)); } w.stroke(); }
    wt.needsUpdate = true;
    const k = crt.image.getContext('2d'); k.fillStyle = '#031006'; k.fillRect(0, 0, 256, 192); k.fillStyle = '#9cffb0'; k.font = '700 34px monospace'; k.fillText(f.toFixed(2), 30, 70); k.font = '500 16px monospace'; k.fillText('MHZ', 180, 70); k.fillText(BOOTHS[wi].world.toUpperCase().slice(0, 22), 18, 120); k.fillRect(18, 150, 220 * (f - 88) / 20, 10); crt.needsUpdate = true;
  });
  Z.rig = { spots: [spot([-12.6, 4.8, cz], [QB.x0, 1.8, cz], 260, { c: 0x9cffb0, a: .9, d: 10 }), spot([-12, 4.8, cz], [-15.4, .8, cz], 200, { c: 0xffc98a, a: .6, d: 7 }), spot([-13.2, 4.8, 30], [-13.2, 2.4, QB.z1], 220, { c: 0xdfe6ff, a: .7, d: 12 })],
    points: [point([QB.x0 + 1.4, 1.8, cz], 30, { c: 0x9cffb0, d: 6 }), point([-13.2, 2.4, QB.z1 - 1], 30, { c: ACC, d: 7 }), point([QB.x1 - .6, 1.6, QB.z0 + 2.8], 16, { c: 0xffc98a, d: 5 }), point([-13.2, 4.2, cz], 16, { c: NIGHT, d: 10 })] };
}

// ------------------------------------------------------------------ the observation deck
export async function buildView(ctx, M) {
  const { L, zones } = ctx, Z = zones.view, PM = P.mats(ctx), b = new Builder(Z.group);
  room(ctx, Z, M.view, VB, { open: { n: [hole(11.5, 14.5, 3)], s: [{ a: 7.8, b: 18.6, y0: .45, y1: 5.5, kind: 'window', pitch: 3.6 }], e: [{ a: 28.2, b: 39, y0: .45, y1: 5.5, kind: 'window', pitch: 3.6 }] }, skirt: M.brass, frame: M.steel });
  // a brass rail along both glass walls, binoculars on a post
  for (const [x0, z0, x1, z1] of [[VB.x0 + .6, VB.z1 - .5, VB.x1 - .5, VB.z1 - .5], [VB.x1 - .5, VB.z0 + .6, VB.x1 - .5, VB.z1 - .5]]) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
    b.box(M.brass, .06, .06, l, (x0 + x1) / 2, 1.05, (z0 + z1) / 2, { ry }); for (let q = 0; q <= l; q += 1.5) b.cyl(M.steel, .025, 1.05, x0 + dx * q / l, .52, z0 + dz * q / l, { seg: 8 }); }
  b.cyl(M.steel, .04, 1.2, VB.x1 - .6, .6, 31.4, { seg: 10 }).box(M.dark, .1, .1, .2, VB.x1 - .6, 1.26, 31.4).cyl(M.dark, .045, .22, VB.x1 - .52, 1.32, 31.34, { rz: Math.PI / 2, seg: 14 }).cyl(M.dark, .045, .22, VB.x1 - .52, 1.32, 31.46, { rz: Math.PI / 2, seg: 14 });
  b.finish();
  P.rug(ctx, Z, M.rose, 13.2, 33.6, 4, 3);
  P.sofa(ctx, Z, 12, 33.6, Math.PI / 2, { mat: M.velvet, base: M.walnut, pillow: PM.cream }); P.roundTable(ctx, Z, 13.8, 31.6, {});
  // the telescope by the corner of the glass, tracking
  const tg = new THREE.Group(); tg.position.set(VB.x1 - 1.6, 0, VB.z1 - 1.6); Z.group.add(tg); ctx.blocks.push([VB.x1 - 1.6, 0, VB.z1 - 1.6, .7]);
  await ctx.loadModel('telescope', { parent: tg, h: 1.9, pos: [0, 0, 0], ry: 0, envI: 1.3 }).catch(() => P.telescope(ctx, { group: tg, name: 'view' }, 0, 0, 0));
  Z.tick.push(t => { tg.rotation.y = .6 + Math.sin(t * .05) * .5; });
  panel(ctx, Z, 'w', VB, 33.6, 2.4, 2.6, 1.5, { kicker: 'The observation deck', title: 'The dish, the sun and the worlds beyond', lines: ['The dish out of the east glass carries every channel on this station.'], accent: ACCH, body: .055 }, { frame: M.steel });
  Z.rig = { spots: [spot([28, 10, 22], [13, 0, 34], 1600, { c: SUN, a: .35, pen: .4, d: 30 }), spot([13.2, 5.8, 33.6], [12, .5, 33.6], 200, { c: 0xffe2bd, a: .8, d: 8 }), spot([10, 5.8, 30], [VB.x0, 2.4, 33.6], 160, { c: 0xe6ecff, a: .8, d: 8 })],
    points: [point([13.2, 4.4, 33.6], 30, { c: 0xdfe6ff, d: 10 }), point([18, 2, 38], 16, { c: NIGHT, d: 8 })] };
}

// ------------------------------------------------------------------ the Contact screen
export function buildScreen(ctx, M) {
  const { L, zones } = ctx, Z = zones.screen, PM = P.mats(ctx), b = new Builder(Z.group), H = SB.h;
  room(ctx, Z, M.screen, SB, { open: { n: [hole(-2.5, 2.5, 4)] }, cove: ACC, coveIn: .4, coveI: 2.4, skirt: M.brass, frame: M.brass });
  b.box(M.dark, 10.6, 6.2, .2, 0, 3.9, SB.z1 - .12).box(M.brass, 10.7, .06, .24, 0, 7.02, SB.z1 - .12).box(M.brass, 10.7, .06, .24, 0, .78, SB.z1 - .12);
  b.finish();
  for (const z of [33, 35.2]) P.bench(ctx, Z, 0, z, 0, { w: 6, mat: M.velvet, base: M.walnut, leg: M.brass });
  const tex = canvasTex(1600, 900, () => {}), scr = mesh(Z.group, new THREE.PlaneGeometry(10, 5.625), screenMat(tex, 1.4, { transparent: false, side: THREE.FrontSide }), 0, 3.9, SB.z1 - .23, { ry: Math.PI, cast: false }); scr.material.depthWrite = true;
  const LOG = ['DISH AZ 091 · EL 32 · ALL CHANNELS OPEN', 'GITHUB · github.com/tilakpatell', 'LINKEDIN · linkedin.com/in/tilakpatell', 'SITE · tilakpatell.com/contact', 'EMBASSY ROW · 13 ENVOYS ON DUTY', 'POST ROOM · 3 TUBES CLEAR', 'LISTENING POST · 13 SIGNALS'];
  let last = 0; const near = new THREE.Vector3();
  Z.tick.push(t => { if (t - last < .16) return; last = t; ctx.camera.getWorldPosition(near); if (near.z < SB.z0 - 18) return;
    const c = tex.image.getContext('2d'), w = 1600, h = 900; c.fillStyle = '#0b0a10'; c.fillRect(0, 0, w, h); c.fillStyle = ACCH; c.fillRect(0, 0, w, 10);
    c.font = `500 30px ${FONT_M}`; c.fillText('TILAKPATELL.COM / CONTACT', 70, 84); c.fillStyle = '#eef0f4'; c.font = `700 150px ${FONT_D}`; c.fillText('Say hello', 64, 250);
    c.font = `500 36px ${FONT_D}`; c.fillStyle = '#c9cfdb'; c.fillText('Open to roles, projects and a chat.', 70, 320);
    const typed = 'Hello, I came by way of the comms array…', n = Math.floor((t * 9) % (typed.length + 30));
    c.strokeStyle = '#3a3f4c'; c.lineWidth = 3; c.strokeRect(70, 370, 860, 190); c.fillStyle = '#eef0f4'; c.font = `500 34px ${FONT_D}`; c.fillText(typed.slice(0, n) + (Math.floor(t * 3) % 2 ? '▌' : ''), 96, 430);
    c.fillStyle = ACCH; c.fillRect(70, 590, 260, 74); c.fillStyle = '#0b0a10'; c.font = `700 34px ${FONT_M}`; c.fillText('SEND', 150, 640);
    CHANNELS.forEach((ch, k) => { const y = 720 + k * 52; c.fillStyle = ch.colour; c.fillRect(70, y - 30, 8, 36); c.fillStyle = '#eef0f4'; c.font = `600 30px ${FONT_D}`; c.fillText(ch.name, 96, y); c.fillStyle = '#8e97a8'; c.font = `500 26px ${FONT_M}`; c.fillText(short(ch.link[1]), 330, y); });
    c.fillStyle = '#11141b'; c.fillRect(1000, 120, 540, 720); c.fillStyle = '#7fd4ff'; c.font = `600 24px ${FONT_M}`; c.fillText('THE DISH · LIVE', 1030, 170);
    for (let k = 0; k < 14; k++) { const line = LOG[(Math.floor(t * .8) + k) % LOG.length]; c.fillStyle = k === 13 ? ACCH : 'rgba(200,215,235,' + (.25 + k * .05) + ')'; c.font = `500 19px ${FONT_M}`; c.fillText(line.slice(0, 40), 1030, 220 + k * 44); }
    tex.needsUpdate = true; });
  hot(ctx, 'screen', Z.group, [10, 5.6, 1], [0, 3.9, SB.z1 - .6], 'Watch the Contact screen', () => { mark(ctx, 'screen'); ctx.act.card({ accent: ACCH, kicker: 'The Contact screen', title: 'Say hello', sub: PROFILE.identity, stack: [], lines: ['The site’s Contact page has a form; GitHub and LinkedIn reach the same person.'], links: CHANNELS.map(c => c.link) }); }, 12, [0, 7.4, SB.z1 - .6]);
  Z.rig = { spots: [spot([0, H - .3, 31], [0, 3.9, SB.z1], 260, { c: 0xe6ecff, a: .6, d: 12 }), spot([-4, H - .3, 34], [0, .4, 34], 140, { c: ACC, a: .9, d: 10 }), spot([4, H - .3, 34], [0, .4, 34], 140, { c: ACC, a: .9, d: 10 })],
    points: [point([0, 3.9, SB.z1 - 1.2], 60, { c: 0xdfe6ff, d: 9 }), point([0, 5, SB.z0 + 2], 20, { c: ACC, d: 8 })] };
  void L;
}
