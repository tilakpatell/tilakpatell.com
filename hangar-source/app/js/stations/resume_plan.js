// Résumé station, "the archive": the plan every Résumé file builds from. Metres, Y up. The bay mouth faces -z; you walk +z:
// bay, lobby, then 20 m straight up the nave of a reading room two decks tall, to the Résumé screen. The upper deck is 4.4 m up:
// galleries round the reading room, the stacks west of it (-x) with the vault beyond them, the print room east (+x).
import * as THREE from 'three';
import { register } from '../texreg.js';
import { texPanelled, texMarble, texParquet, texCarpet, texPadded, texGlazed, texBooks, texWainscot } from '../tex3.js';
import { PROFILE, EDUCATION, SKILLS, ROLES as SITE_ROLES, PROJECTS } from '../content.js';
import { wrapText, FONT_D, FONT_M } from '../tex.js';

export const ACC = 0xc7b8ff, ACCH = '#c7b8ff', LAMP = 0xffc98a, CANDLE = 0xffb862, GREEN = 0xc6f2a2, GOLD = '#e6c56a', BRASS = '#b78d45';
export const DECK = 4.4;
export const HB = { x0: -36, x1: 36, z0: -104, z1: 0, h: 24 }, LB = { x0: -6, x1: 6, z0: 1.2, z1: 9.2, h: 5 }, AB = { x0: -18, x1: 18, z0: 10.4, z1: 30.4, h: 11 }, SB = { x0: -8, x1: 8, z0: 31.6, z1: 43.6, h: 9 },
  KB = { x0: -41.2, x1: -19.2, z0: 10.4, z1: 30.4, h: 6.6, y: DECK }, PB = { x0: 19.2, x1: 33.2, z0: 14.4, z1: 26.4, h: 6.6, y: DECK }, VB = { x0: -36.3, x1: -24.3, z0: 31.6, z1: 43.6, h: 6.6, y: DECK };
export const ZM = 20.4, VAULT = { x: -30.3, z: 37.6, r: 5.7, door: 1.2 };
/**
 * The bay, at true size: it takes the owner's 35 m freighter (26 m beam, 8 m tall). Ships are never scaled to fit a bay; a hull
 * no pad holds stays outside. Pads by class, largest first: a pad takes a hull no longer than radius / 0.55. Each ship comes
 * straight in along its pad's line at half the mouth's height; nothing stands on a line from the mouth to the back wall less
 * half a hull and 4 m, nor within its slide (0.5 to 1.1 hull lengths past the pad, 0.28 of a length to the side).
 */
const PAD_LINE = (x, z) => [[x, 8, -194], [x, 8, -164], [x, 8, -134], [x, 8, -104], [x, 4, (z - 104) / 2], [x, 2.5, z]];
export const BAY = {
  mouth: { side: 'n', a: -25, b: 25, y1: 16, kind: 'mouth' },           // the door field: x -25..25, y 0..16, in the plane z = -104
  room: { w: 72, d: 104, h: 24 },                                         // the ship volume; the wall the station joins on (z = 0) stays put
  pads: [
    { id: '01', centre: [0, -66], radius: 21, takes: 'freighter, up to 38 m' },   // 38 m in from the mouth, on the middle line
    { id: '02', centre: [-15, -22], radius: 9, takes: 'fighter or saucer, up to 16 m' },
    { id: '03', centre: [15, -22], radius: 9, takes: 'fighter or saucer, up to 16 m' },
  ],
  approach: { '01': PAD_LINE(0, -66), '02': PAD_LINE(-15, -22), '03': PAD_LINE(15, -22) },   // from 90 m out, three reaches of 30 m, through the mouth
  standIn: { pad: '01', len: 34.75, ry: Math.PI, figure: [9.6, -50.4] },   // the showing copy stands a 35 m hull on pad 01 and a 1.8 m figure by it
};
/** What must stay clear in the bay: |x| < 24 from the mouth to 21.4 m short of the back wall (pad 01's line and slide), and x = ±15 ± 9 to 10.7 m short. */
export const CLEAR = (x, z) => (Math.abs(x) < 24 && z < -21.4) || (Math.abs(Math.abs(x) - 15) < 9 && z < -10.7);
/** The reading room's galleries: side galleries beyond |x| = side, returns before z = ret0 and after ret1 (bridging the nave), stairs along the entrance return. */
export const GAL = { side: 13, ret0: 14.4, ret1: 26.4, nave: 4, sx0: 5, sx1: 12.2, sz1: 16, risers: 12, slab: .3 };
/** Height of the floor at (x, z). Where a gallery bridges the nave, `feet` (your height now) says which deck you are on. */
export function floorY(x, z, feet = 0) {
  if (x < AB.x0 - .3 || x > AB.x1 + .3) return DECK;                                   // stacks, vault, print room
  if (z < AB.z0 - .3 || z > AB.z1 + .3) return 0;                                      // bay, lobby, screen room
  const ax = Math.abs(x);
  if (ax >= GAL.side) return DECK;
  if (z <= GAL.ret0 || z >= GAL.ret1) return ax < GAL.nave ? (feet > 2.2 ? DECK : 0) : DECK;
  if (z < GAL.sz1 && ax > GAL.sx0) return Math.min(1, (ax - GAL.sx0) / (GAL.sx1 - GAL.sx0)) * DECK;   // the stairs
  return 0;
}
export const door = (a, b, y1, accent = ACC) => ({ a, b, y1, kind: 'door', accent }), hole = (a, b, y1, y0 = 0) => ({ a, b, y0, y1, kind: 'hole' });
/** Rows of the stacks: eight a side of the avenue, back to back. */
export const ROWS = Array.from({ length: 8 }, (_, k) => -21.9 - 2.4 * k), ROWZ = [[12.6, 18.6], [22.2, 28.2]];

register({
  rHull: S => texPanelled(S, { base: '#c9c5d8', cols: 2, rows: 2, trim: BRASS, trimAt: [.5], rough: .44, seed: 501 }),
  rSlate: S => texMarble(S, { base: '#2a2736', vein: '#8f8aa8', slabs: 2, inlay: BRASS, polish: .16, veins: 6, seed: 502, normal: .7 }),
  rWalnut: S => texWainscot(S, { base: '#4a2c17', cols: 2, rows: 2, trim: BRASS, trimAt: [.5], seed: 503 }),
  rCoffer: S => texWainscot(S, { base: '#3a2214', cols: 2, rows: 2, stile: 70, rough: .5, seed: 504, normal: 3.4 }),
  rParquet: S => texParquet(S, { base: '#7a4d28', n: 4, strips: 5, rough: .22, seed: 505 }),
  rBooks: S => texBooks(S, { rows: 4, seed: 506 }), rBooks2: S => texBooks(S, { rows: 4, seed: 516, cols: ['#2a2422', '#3b2f25', '#4a3a2a', '#1d2c4a', '#5c1a1a', '#c9b896', '#6b4a2a'] }),
  rRunner: S => texCarpet(S, { base: '#5c1218', motif: '#b08a3c', n: 4, seed: 507 }),
  rStack: S => texPanelled(S, { base: '#24332d', cols: 2, rows: 2, trim: BRASS, trimAt: [.5], rough: .4, stain: 8, scratch: 16, seed: 508 }),
  rVault: S => texPanelled(S, { base: '#3a3550', cols: 2, rows: 2, rough: .34, metal: .75, stain: 6, scratch: 22, seed: 509, normal: 3 }),
  rTile: S => texGlazed(S, { base: '#e4dccb', n: 8, brick: true, band: BRASS, grout: '#3a332c', rough: .14, seed: 510 }),
  rPad: S => texPadded(S, { base: '#4a1820', cols: 2, rows: 2, band: BRASS, seed: 511 }),
  rStone: S => texMarble(S, { base: '#e6e1d6', vein: '#a39a8a', slabs: 1, polish: .3, veins: 7, dir: .4, seed: 512 }),
});

/** The station's surfaces: one set per room, and the finishes the rooms share. */
export function surfaces(ctx) {
  const { L, T } = ctx, rs = L.roomSet, mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(.5, .5) };
  const up = (wall, floor, ceil, o = {}) => ({ wall: L.wuv(L.std(T[wall], {}, o.wallTile || 3)), floor: L.wuv(L.std(T[floor], o.floor || {}, o.floorTile || 2.4)), ceil: L.wuv(L.std(T[ceil], { color: o.ceilColor ?? 0xffffff }, o.ceilTile || 3)) });
  const M = {
    hangar: rs('rHull', 'rSlate', 0x8d8aa0, { wallTile: 4, floorTile: 4 }),
    lobby: rs('rWalnut', 'rParquet', 0xffffff, { wallTile: 2.5, floorTile: 2.4, ceil: 'rCoffer' }),
    hall: rs('rWalnut', 'rParquet', 0xffffff, { wallTile: 3.3, floorTile: 2.4, ceil: 'rCoffer' }),
    screen: rs('rPad', 'rRunner', 0x2a1a1c, { wallTile: 2.4, floorTile: 2 }),
    stacks: up('rStack', 'rParquet', 'rCoffer', { floor: { color: 0x9a8f86 }, ceilColor: 0x8a8f8a }), print: up('rTile', 'planks', 'rCoffer', { wallTile: 2.4, floor: { color: 0xb99a78 }, floorTile: 1.6 }),
    vaultWall: L.std(T.rVault, { side: THREE.BackSide }, 0), vaultFloor: L.wuv(L.std(T.rSlate, {}, 3)), vaultSteel: L.std(T.rVault, {}, 2),
    walnut: L.wuv(L.std(T.rWalnut, {}, 3.3)), coffer: L.wuv(L.std(T.rCoffer, {}, 3)), deckFloor: L.wuv(L.std(T.rParquet, { color: 0xe2d2c2 }, 2.4)),
    books: L.wuv(L.std(T.rBooks, {}, 1.6)), books2: L.wuv(L.std(T.rBooks2, {}, 1.6)),
    wood: L.std(T.planks, { color: 0x7a4f30 }, 1.2), woodDark: L.std(T.planks, { color: 0x4a2c1a }, 1.2), stone: L.std(T.rStone, {}, 2.4), runner: L.std(T.rRunner, {}, 2),
    brass: L.plain({ color: 0xb78d45, metalness: 1, roughness: .28, ...mr }, 1), brassDark: L.plain({ color: 0x6b5026, metalness: 1, roughness: .42, ...mr }, 1), iron: L.plain({ color: 0x1b1c20, metalness: .9, roughness: .5, ...mr }, 1),
    ink: L.plain({ color: 0x0d0a0c, metalness: .3, roughness: .5, ...mr }, 1), paper: L.plain({ color: 0xefe6cf, metalness: 0, roughness: .8 }, 1), wax: L.plain({ color: 0xf1e7cf, metalness: 0, roughness: .5, emissive: 0xffb060, emissiveIntensity: .25 }, 1),
    leather: L.plain({ color: 0x4a2318, metalness: 0, roughness: .46, ...mr }, 1), green: L.phys({ color: 0x1f6a3a, metalness: 0, roughness: .12, clearcoat: 1, clearcoatRoughness: .05, emissive: 0x3ea05a, emissiveIntensity: .9 }, 0),
    glass: L.phys({ color: 0xa9b6c6, metalness: 0, roughness: .02, transparent: true, opacity: .12, depthWrite: false, side: THREE.DoubleSide }, 0),
    roofGlass: L.phys({ color: 0x0c1018, metalness: 0, roughness: .03, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide }, 0),
    plate: L.std(T.plating, { color: 0xd4cfe6, metalness: .35 }, 12), plateDark: L.std(T.plating, { color: 0x3a3550, metalness: .6 }, 12), plateBrass: L.std(T.plating, { color: 0xb78d45, metalness: .9, roughness: .8 }, 6),
  };
  M.hall.floor.userData.envI = 1.15; M.hall.wall.userData.envI = 1.5; M.walnut.userData.envI = 1.5; M.lobby.wall.userData.envI = 1.5; M.books.userData.envI = 1.3; M.books2.userData.envI = 1.3; M.coffer.userData.envI = 1.2;
  M.stacks.wall.userData.envI = 1.5; M.print.wall.userData.envI = 1.4; M.vaultWall.userData.envI = 1.5; M.screen.wall.userData.envI = 1.6; M.glass.userData.envI = 1.6; M.roofGlass.userData.envI = 1.4;
  for (const k of ['plate', 'plateDark', 'plateBrass']) M[k].shadowSide = THREE.DoubleSide;
  return M;
}

// ------------------------------------------------------------------ the résumé's own words, from the site's data
/** The one page carries five roles: the part-time one is on the site, not on the page. */
export const ROLES = SITE_ROLES.filter(r => r.id !== 'empowerreg');
export const NSKILL = SKILLS.reduce((n, s) => n + s.items.length, 0);
export const COUNTS = `${ROLES.length} roles, ${PROJECTS.length} projects and ${NSKILL} skills, on one page.`;
export const PDF = ['The résumé as a PDF', 'https://tilakpatell.com/Resume.pdf'], PAGE = ['The interactive résumé', 'https://tilakpatell.com/resume'];
export const SECTIONS = [
  { id: 'roles', title: 'Experience', accent: '#ffb36b', lines: ROLES.map(r => `${r.org} · ${r.when}`), card: ROLES.map(r => `${r.org} · ${r.title} · ${r.when}`), at: [-4.75, 18.2] },
  { id: 'work', title: 'Projects', accent: '#9bd36a', lines: PROJECTS.map(p => p.title + (p.note ? ' · ' + p.note : '')), card: PROJECTS.map(p => `${p.title}${p.note ? ' · ' + p.note : ''}: ${p.stack.join(', ')}`), at: [4.75, 18.2] },
  { id: 'school', title: 'Education', accent: '#8fc4ff', lines: [EDUCATION.school, `${EDUCATION.degree} · ${EDUCATION.grad}`, EDUCATION.gpa], card: [EDUCATION.school + ', ' + EDUCATION.where, `${EDUCATION.degree} · ${EDUCATION.grad}`, EDUCATION.gpa, 'Coursework: ' + EDUCATION.coursework.join(', ')], at: [-4.75, 22.6] },
  { id: 'skills', title: 'Skills', accent: ACCH, lines: SKILLS.map(s => `${s.label}: ${s.items.slice(0, 4).join(', ')}…`), card: SKILLS.map(s => `${s.label}: ${s.items.join(', ')}`), at: [4.75, 22.6] },
];
export const sectionCard = (s, i) => ({ accent: s.accent, kicker: `The résumé · section ${i + 1} of 4`, title: s.title, sub: PROFILE.name, stack: [], lines: s.card, links: [PDF, PAGE] });
const short = u => u.replace(/^https?:\/\/(www\.)?/, '');
/** Draw the one page, as the site's résumé has it. No phone number or email address is drawn. */
export function drawPage(c, w, h) {
  const m = w * .07, ink = '#1c1a17', soft = '#4a453c', rule = '#8a7a52'; c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, h); c.textBaseline = 'alphabetic';
  let y = m + w * .05; c.textAlign = 'center'; c.fillStyle = ink; c.font = `700 ${w * .062}px ${FONT_D}`; c.fillText(PROFILE.name, w / 2, y); y += w * .034;
  c.font = `500 ${w * .02}px ${FONT_M}`; c.fillStyle = soft; c.fillText(PROFILE.links.map(l => short(l[1])).join('   ·   '), w / 2, y); y += w * .02; c.textAlign = 'left';
  const head = t => { y += w * .028; c.fillStyle = ink; c.font = `700 ${w * .024}px ${FONT_D}`; c.fillText(t.toUpperCase(), m, y); c.fillStyle = rule; c.fillRect(m, y + w * .008, w - 2 * m, 2); y += w * .034; };
  const row = (a, b2) => { c.fillStyle = ink; c.font = `700 ${w * .0205}px ${FONT_D}`; c.fillText(a, m, y, w * .62); c.textAlign = 'right'; c.font = `500 ${w * .017}px ${FONT_M}`; c.fillStyle = soft; c.fillText(b2, w - m, y); c.textAlign = 'left'; y += w * .024; };
  const body = (t, bullet) => { c.fillStyle = soft; c.font = `500 ${w * .0168}px ${FONT_D}`; if (bullet) c.fillText('•', m + w * .008, y); y = wrapText(c, t, m + (bullet ? w * .028 : 0), y, w - 2 * m - (bullet ? w * .028 : 0), w * .0215) + w * .004; };
  head('Education'); row(`${EDUCATION.school} · ${EDUCATION.degree}`, EDUCATION.grad); body(`${EDUCATION.gpa} · Coursework: ${EDUCATION.coursework.join(', ')}`);
  head('Experience'); for (const r of ROLES) { row(`${r.org} · ${r.title}`, r.when); for (const bl of r.bullets) body(bl, true); y += w * .004; }
  head('Projects'); for (const p of PROJECTS) { row(p.title + (p.note ? ` · ${p.note}` : ''), p.stack.join(', ')); for (const bl of p.bullets) body(bl, true); y += w * .004; }
  head('Skills'); for (const s of SKILLS) body(`${s.label}: ${s.items.join(', ')}`);
  return y;
}

// ------------------------------------------------------------------ things to do, and the four seals
export const TODO = [
  ['ask', 'Ask the archivist’s desk, and follow the lamps to the answer'], ['seals', 'Find the four seals: one for each section of the résumé'], ['vault', 'Open the vault and lift the glass'],
  ['print', 'Print the résumé on the press'], ['screen', 'Watch the Résumé screen at the far end'],
];
const done = new Set(), seals = new Set(), onSeal = [];
export function mark(ctx, id) { if (done.has(id)) return; done.add(id); ctx.act.toast(`Done: ${TODO.find(t => t[0] === id)[1].split(':')[0].split(',')[0].toLowerCase()} (${done.size} of ${TODO.length})`); }
export const todoLines = () => TODO.map(([id, text]) => (done.has(id) ? 'Done · ' : 'To do · ') + text + (id === 'seals' && !done.has(id) ? ` (${seals.size} of 4 found)` : ''));
export const SEALS = [
  { id: 'roles', name: 'Experience', where: 'on the desk at the far end of the stacks' }, { id: 'work', name: 'Projects', where: 'on the cart in the print room' },
  { id: 'school', name: 'Education', where: 'on the armchair in the west gallery' }, { id: 'skills', name: 'Skills', where: 'on the armchair in the east gallery' },
];
export const sealCount = () => seals.size, hasSeal = id => seals.has(id), whenSeal = fn => onSeal.push(fn);
export function takeSeal(ctx, id) {
  if (seals.has(id)) return false; seals.add(id); for (const f of onSeal) f(id, seals.size);
  if (seals.size === 4) { mark(ctx, 'seals'); ctx.act.toast('All four seals are in. The vault is open: up the stairs, through the stacks.'); } else ctx.act.toast(`The seal of ${SEALS.find(s => s.id === id).name} is in its socket (${seals.size} of 4)`);
  return true;
}

/** Runs a builder whose furniture stands on the upper deck: the blocks it adds are raised to the deck, so they stop a walker
 * up there and leave the ground floor under them free. */
export async function onDeck(ctx, fn) { const n = ctx.blocks.length; await fn(); for (let i = n; i < ctx.blocks.length; i++) ctx.blocks[i][1] = DECK; }
