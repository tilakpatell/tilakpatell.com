// Experience station, "the hall of roles": the plan every Experience file builds from. Metres, Y up. The bay mouth faces -z;
// you walk +z: bay, lobby, then 32 m straight up the nave between six alcoves, oldest role by the lobby. The far 8 m is the
// crossing: the rotunda is east of it (+x), the instrument room west (-x), the Experience screen straight on.
import * as THREE from 'three';
import { register } from '../texreg.js';
import { texPanelled, texMarble, texPlaster, texCarpet, texPadded, texParquet } from '../tex3.js';
import { ROLES as SITE_ROLES } from '../content.js';

export const ACC = 0xffa94d, ACCH = '#ffa94d', WARM = 0xffd9a0, CASE = 0xffd2a0, DAIS = 0xffe2bd;
export const HB = { x0: -20, x1: 20, z0: -28, z1: 0, h: 14 }, LB = { x0: -6, x1: 6, z0: 1.2, z1: 9.2, h: 5 }, NB = { x0: -16, x1: 16, z0: 10.4, z1: 42.4, h: 10 },
  RB = { x0: 17.2, x1: 37.2, z0: 28.4, z1: 48.4, h: 9 }, IB = { x0: -31.2, x1: -17.2, z0: 32.4, z1: 44.4, h: 6 }, SB = { x0: -8, x1: 8, z0: 43.6, z1: 55.6, h: 9 };
/** The bay: where a visiting ship comes in, sets down and leaves. The runner parks the visitor's ship on the pad; the station stands none of its own. */
export const BAY = {
  mouth: { side: 'n', a: -16, b: 16, y1: 11, kind: 'mouth' },           // the door field: x -16..16, y 0..11, in the plane z = -28
  pad: [0, -15], padR: 7.5,                                               // pad centre (x, z) and radius; clear floor to 9 m for a hard landing
  approach: [[0, 7, -120], [0, 6, -60], [0, 5, -30], [0, 2.5, -15]],      // straight in along -z to +z, level with the middle of the mouth
  ship: { pos: [0, 0, -15], ry: 2.62, len: 16 },
};
/** The museum's measures. */
export const MU = { col: 6, colR: .55, len: 8, part: .5, partH: 7, dais: 11, daisR: 2.4, daisH: .32, cross: 34.4, beam: 8.3 };
export const VAULT = { half: 6, rise: 3, R: 7.5, cy: 5.5, th: Math.asin(6 / 7.5) };          // the barrel over the middle of the nave
export const RDOME = { x: 27.2, z: 38.4, a: 8, rise: 5, ring: 8.4, plinth: 1.5 };
export const ICEN = [-24.2, 38.4];
/** Oldest first: alcove i holds role i. */
export const ROLES = SITE_ROLES.slice().reverse();
export const YEAR = r => r.when.match(/\d{4}/)[0];
export const RING = ['#58f29a', '#ffd9a0', '#ff5a4f', '#ffb347', '#6fe3ff', '#b79cff'];
/** Alcove i: west (-x) if i is even; row = floor(i / 2) from the lobby end. */
export function alcove(i) { const s = i % 2 === 0 ? -1 : 1, row = Math.floor(i / 2), z0 = NB.z0 + row * MU.len; return { i, s, row, z0, z1: z0 + MU.len, zc: z0 + MU.len / 2, cx: s * MU.dais, side: s < 0 ? 'west' : 'east' }; }
export const door = (a, b, y1, accent = ACC) => ({ a, b, y1, kind: 'door', accent }), hole = (a, b, y1) => ({ a, b, y1, kind: 'hole' });

register({
  xWall: S => texPanelled(S, { base: '#4c515b', cols: 2, rows: 2, trim: '#7a5d3c', trimAt: [.5], rough: .42, stain: 8, scratch: 14, seed: 401 }),
  xFloor: S => texMarble(S, { base: '#1d2026', vein: '#7b828c', slabs: 2, inlay: '#6b5236', polish: .1, veins: 7, seed: 402, normal: .6 }),
  xStone: S => texMarble(S, { base: '#c9ccd3', vein: '#8d949c', slabs: 1, polish: .34, veins: 8, dir: .3, seed: 403 }),
  xCoffer: S => texPanelled(S, { base: '#262b35', cols: 2, rows: 2, gap: 24, fix: false, stain: 5, scratch: 0, rough: .6, trim: '#6b5236', trimAt: [.5], seed: 404, normal: 3.2 }),
  xSteel: S => texPanelled(S, { base: '#a2a8b0', cols: 2, rows: 2, trim: '#6b5236', trimAt: [.5], rough: .44, metal: .15, seed: 405 }),
  xNight: S => texPlaster(S, { base: '#27304a', band: '#7a5d3c', rough: .7, seed: 406 }),
  xInstr: S => texPanelled(S, { base: '#2f3d44', cols: 1, rows: 2, trim: '#7a5d3c', trimAt: [.5], rough: .3, fix: false, stain: 4, scratch: 10, seed: 407, normal: 1.4 }),
  xBlock: S => texMarble(S, { base: '#4a4f58', vein: '#9aa1ab', slabs: 2, polish: .2, veins: 6, seed: 408 }),
  xCarpet: S => texCarpet(S, { base: '#20232a', motif: '#3c4048', n: 4, seed: 409 }),
  xParquet: S => texParquet(S, { base: '#4d443b', n: 4, strips: 4, rough: .3, seed: 411 }),
  xPad: S => texPadded(S, { base: '#3a2f26', cols: 2, rows: 2, band: '#7a5d3c', seed: 410 }),
});

/** The station's surfaces: one set per room, and the finishes the rooms share. */
export function surfaces(ctx) {
  const { L, T } = ctx, rs = L.roomSet, mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(.5, .5) };
  const M = {
    hangar: rs('xSteel', 'xFloor', 0x6c727b, { wallTile: 4, floorTile: 4 }),
    lobby: rs('xWall', 'xFloor', 0xffffff, { wallTile: 3, floorTile: 3, ceil: 'xCoffer' }),
    nave: rs('xWall', 'xFloor', 0xffffff, { wallTile: 4, floorTile: 4, ceil: 'xCoffer' }),
    rotunda: rs('xNight', 'xFloor', 0x1a2236, { wallTile: 4.5, floorTile: 4 }),
    instr: rs('xInstr', 'xParquet', 0x2c3038, { wallTile: 3, floorTile: 2.4 }),
    screen: rs('xPad', 'xCarpet', 0x22201f, { wallTile: 2.4, floorTile: 2 }),
    stone: L.std(T.xStone, {}, 2.4), block: L.std(T.xBlock, {}, 2), part: L.wuv(L.std(T.xWall, { color: 0xd8dce4 }, 3)), coffer: L.std(T.xCoffer, { side: THREE.DoubleSide }, 0),
    bronze: L.plain({ color: 0x8a6a45, metalness: 1, roughness: .34, ...mr }, 1), bronzeDark: L.plain({ color: 0x4a3a2a, metalness: 1, roughness: .46, ...mr }, 1),
    steel: L.plain({ color: 0x8d949c, metalness: 1, roughness: .38, ...mr }, 1), ink: L.plain({ color: 0x0c0e12, metalness: .3, roughness: .5, ...mr }, 1),
    felt: L.std(T.cloth, { color: 0x23262d }, .5), carpet: L.std(T.xCarpet, {}, 2),
    dome: L.plain({ color: 0x1a2236, metalness: 0, roughness: .8, emissive: 0x0c1830, emissiveIntensity: 1, side: THREE.BackSide }, 0),
    caseGlass: L.phys({ color: 0x9fb0c0, metalness: 0, roughness: .02, transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide }, 0),
    plate: L.std(T.plating, { color: 0x77808c, metalness: .55 }, 14), plateDark: L.std(T.plating, { color: 0x33373f, metalness: .6 }, 12), plateBronze: L.std(T.plating, { color: 0xb5854c, metalness: .9, roughness: .8 }, 6),
  };
  M.nave.floor.userData.envI = 1.2; M.nave.wall.userData.envI = 1.5; M.part.userData.envI = 1.5; M.lobby.wall.userData.envI = 1.5; M.rotunda.wall.userData.envI = 1.4; M.instr.wall.userData.envI = 1.7; M.screen.wall.userData.envI = 1.6;
  M.caseGlass.userData.envI = 1.6; M.coffer.userData.envI = .8; M.dome.userData.envI = .3;
  for (const k of ['plate', 'plateDark', 'plateBronze', 'coffer']) M[k].shadowSide = THREE.DoubleSide;
  return M;
}

// ------------------------------------------------------------------ the passport, and things to do
export const TODO = [
  ['passport', 'Stamp the passport: read the case at each alcove’s mouth'], ['quiz', 'Answer the three questions at the lectern in the crossing'], ['rotunda', 'Wind up the timeline in the rotunda'],
  ['tools', 'Turn the armillary in the instrument room'], ['screen', 'Watch the Experience screen at the far end'],
];
const done = new Set(), stamps = new Set(), rings = [];
export function mark(ctx, id) { if (done.has(id)) return; done.add(id); ctx.act.toast(`Done: ${TODO.find(t => t[0] === id)[1].split(':')[0].toLowerCase()} (${done.size} of ${TODO.length})`); }
export const todoLines = () => TODO.map(([id, text]) => (done.has(id) ? 'Done · ' : 'To do · ') + text + (id === 'passport' && !done.has(id) ? ` (${stamps.size} of 6 stamped)` : ''));
export const stamped = i => stamps.has(i), stampCount = () => stamps.size;
/** The ring of light over a case: dim until its card is read. */
export function passportRing(i, mat) { rings[i] = mat; }
export function stamp(ctx, i) {
  if (stamps.has(i)) return false; stamps.add(i);
  if (rings[i]) rings[i].color.copy(new THREE.Color(ROLES[i].accent).multiplyScalar(5));
  if (stamps.size === 6) mark(ctx, 'passport'); else ctx.act.toast(`Passport: ${ROLES[i].short} stamped (${stamps.size} of 6)`);
  return true;
}

/** The card for a role, as the Experience page has it. */
export function roleCard(r, kicker) {
  return { accent: r.accent, kicker: kicker || `${r.when} · ${r.where}`, title: r.org, sub: r.title, stack: r.stack, lines: [r.summary, ...r.bullets.map(b => '• ' + b), 'Stack: ' + r.stack.join(', ')],
    links: [[`${r.short} on the Experience page`, `https://tilakpatell.com/experience/${r.id}`]] };
}
export const foot = r => r.result ? `${r.result[0]} · ${r.result[1]}` : r.field;
export const cut = (s, n = 120) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)) + '…';
