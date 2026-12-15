// Contact station, "the comms array": an embassy and a post office round one great window on the dish. Metres, Y up. The bay
// mouth faces -z; you walk +z: bay, lobby, then across the control room (40 m wide, 16 m deep) to the Contact screen. The
// control room's east wall is the station's one window: the great dish stands on its arm 20 m out from it.
// West of the control room, embassy row: thirteen booths, one a world. West of the lobby, the envoys' lounge; east of it, the
// post room, where word goes out by tube. Either side of the screen room, the listening post (west) and the observation deck (east).
// No email address is drawn or linked anywhere on this station: the channels are GitHub, LinkedIn and the site itself.
import * as THREE from 'three';
import { register } from '../texreg.js';
import { texPanelled, texMarble, texCarpet, texPadded, texGlazed, texPlaster } from '../tex3.js';
import { PROFILE, WORLDS } from '../content.js';

export const ACC = 0xff8fb8, ACCH = '#ff8fb8', NIGHT = 0xb9caff, CONSOLE = 0x7fd4ff, BOOTH = 0xffe2bd, SUN = 0xffd9a0, BRASS = '#b98a3c';
export const HB = { x0: -36, x1: 36, z0: -104, z1: 0, h: 24 }, LB = { x0: -6, x1: 6, z0: 1.2, z1: 9.2, h: 5 },
  CB = { x0: -20, x1: 20, z0: 10.4, z1: 26.4, h: 10 },          // the control room: the aisle is x = ±2.5, the east wall (x = 20) is glass
  EB = { x0: -33.2, x1: -21.2, z0: 2.4, z1: 42.4, h: 7 },        // embassy row: 8 m past the control room's south wall, 16 m past its north
  OB = { x0: -20.2, x1: -7.2, z0: 1.2, z1: 9.2, h: 5 },          // the envoys' lounge, west of the lobby
  PB = { x0: 7.2, x1: 31.2, z0: 1.2, z1: 9.2, h: 6 },            // the post room, east of the lobby
  SB = { x0: -6, x1: 6, z0: 27.6, z1: 39.6, h: 8 },              // the Contact screen
  QB = { x0: -19.2, x1: -7.2, z0: 27.6, z1: 39.6, h: 5 },        // the listening post, west of the screen room
  VB = { x0: 7.2, x1: 19.2, z0: 27.6, z1: 39.6, h: 6 };          // the observation deck, east of it: glass north and east
/** The great dish, 20 m out of the east glass, on an arm from the hull. */
export const DISH = { x: 40, z: 18.4, y: 7, r: 9 };
const PAD_LINE = (x, z) => [[x, 8, -194], [x, 8, -164], [x, 8, -134], [x, 8, -104], [x, 4, (z - 104) / 2], [x, 2.5, z]];
/** The bay at true size, as every new station has it: 50 by 16 m mouth, 72 by 104 by 24 m, pads by class, largest first. */
export const BAY = {
  mouth: { side: 'n', a: -25, b: 25, y1: 16, kind: 'mouth' },
  room: { w: 72, d: 104, h: 24 },
  pads: [
    { id: '01', centre: [0, -66], radius: 21, takes: 'freighter, up to 38 m' },
    { id: '02', centre: [-15, -22], radius: 9, takes: 'fighter or saucer, up to 16 m' },
    { id: '03', centre: [15, -22], radius: 9, takes: 'fighter or saucer, up to 16 m' },
  ],
  approach: { '01': PAD_LINE(0, -66), '02': PAD_LINE(-15, -22), '03': PAD_LINE(15, -22) },
  standIn: { pad: '01', len: 34.75, ry: Math.PI, figure: [-9.6, -50.4] },
};
export const CLEAR = (x, z) => (Math.abs(x) < 24 && z < -21.4) || (Math.abs(Math.abs(x) - 15) < 9 && z < -10.7);
export const door = (a, b, y1, accent = ACC) => ({ a, b, y1, kind: 'door', accent }), hole = (a, b, y1, y0 = 0) => ({ a, b, y0, y1, kind: 'hole' });

// ------------------------------------------------------------------ the channels: no email, by the owner's rule
const link = k => PROFILE.links.find(l => l[0].toLowerCase().includes(k));
export const CHANNELS = [
  { id: 'github', name: 'GitHub', colour: '#e9eef5', hex: 0xe9eef5, link: link('github') || ['GitHub', 'https://github.com/tilakpatell'], line: 'The code behind this site and more' },
  { id: 'linkedin', name: 'LinkedIn', colour: '#5cb8ff', hex: 0x5cb8ff, link: link('linkedin') || ['LinkedIn', 'https://www.linkedin.com/in/tilakpatell'], line: 'Roles, posts and people' },
  { id: 'site', name: 'This site', colour: ACCH, hex: ACC, link: ['The Contact page', 'https://tilakpatell.com/contact'], line: 'The Contact page has a form: you are in the site already' },
];
export const short = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

// ------------------------------------------------------------------ the thirteen worlds, in the map's order
const PAGES = ['/galaxy', '/music', '/middle-earth', '/cybertron', '/avengers/citadel', '/albuquerque', '/scranton', '/c-137', '/dot-matrix', '/earth', '/caribbean', '/invincible', '/hogwarts'];
export const EMBLEMS = ['droid', 'sitar', 'ring', 'matrix', 'shield', 'rv', 'clock', 'gun', 'star', 'globe', 'coin', 'goggles', 'hat'];
const EAST = [6.2, 11.4, 24.6, 29.8, 35, 40.2];
/** Seven booths on the west wall, six on the east, in map order from the south. */
export const BOOTHS = WORLDS.map(([label, world, accent], i) => {
  const west = i < 7, k = west ? i : i - 7, z = west ? EB.z0 + 3.8 + k * 5.4 : EAST[k];   // the east wall keeps clear of the control room's door
  return { i, label, world, accent, page: 'https://tilakpatell.com' + PAGES[i], emblem: EMBLEMS[i], west, x: west ? EB.x0 + 1.6 : EB.x1 - 1.6, z, ry: west ? Math.PI / 2 : -Math.PI / 2 };
});
/** Each envoy's coordinates from the home sun: a bearing, a mark and a range, from its world's name, so they never change. */
export function coords(world) {
  let h = 2166136261; for (const ch of world) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const b = h % 360, m = ((h >>> 9) % 61) - 30, r = 4 + ((h >>> 17) % 90);
  return { bearing: String(b).padStart(3, '0'), mark: (m < 0 ? '−' : '+') + String(Math.abs(m)).padStart(2, '0'), range: r + 'k' };
}
/** Where each world's signal sits on the dial, 88 to 108 MHz, by the same hash. */
export function signal(world) { let h = 5381; for (const ch of world) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return 88.6 + (h % 18800) / 1000; }
export const clarity = (d, f) => Math.max(0, 1 - Math.abs(d - f) / .6) ** 2, LOCK = .05;   // MHz: a trace starts to show 0.6 away and locks within 0.05

register({
  cHull: S => texPanelled(S, { base: '#c4cad6', cols: 2, rows: 2, trim: '#8e96a8', trimAt: [.5], rough: .4, metal: .2, seed: 601 }),
  cDeck: S => texPanelled(S, { base: '#3a404c', cols: 2, rows: 2, rough: .36, metal: .55, stain: 10, scratch: 40, seed: 602, normal: 2.8 }),
  cWall: S => texPanelled(S, { base: '#2a2e37', cols: 1, rows: 2, trim: '#b98a3c', trimAt: [.5], rough: .34, metal: .3, seed: 603 }),
  cFloor: S => texMarble(S, { base: '#161a22', vein: '#4f5f80', slabs: 2, inlay: '#b98a3c', polish: .1, veins: 5, seed: 604, normal: .6 }),
  cPlaster: S => texPlaster(S, { base: '#e6dfd2', band: '#b98a3c', rough: .7, seed: 605 }),
  cRose: S => texCarpet(S, { base: '#4a1c2c', motif: '#c79a50', n: 3, seed: 606 }),
  cNavy: S => texCarpet(S, { base: '#161c30', motif: '#3a4a78', n: 4, seed: 607 }),
  cVelvet: S => texPadded(S, { base: '#5a2a3e', cols: 3, rows: 2, band: '#b98a3c', seed: 608 }),
  cTile: S => texGlazed(S, { base: '#aeb8c6', n: 8, brick: true, grout: '#5a6070', rough: .1, seed: 609 }),
  cTileFloor: S => texGlazed(S, { base: '#2a303c', n: 6, grout: '#14171d', rough: .2, seed: 610, normal: 1.6 }),
  cFelt: S => texPadded(S, { base: '#1a2030', cols: 4, rows: 3, seed: 611, normal: 3 }),
  cScreen: S => texPadded(S, { base: '#2a1622', cols: 2, rows: 2, band: '#ff8fb8', seed: 613 }),
});

/** The station's surfaces: a set per room, and the finishes they share. */
export function surfaces(ctx) {
  const { L, T } = ctx, rs = L.roomSet, mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(.5, .5) };
  const M = {
    hangar: rs('cHull', 'cDeck', 0x8a90a0, { wallTile: 4, floorTile: 4 }),
    lobby: rs('cWall', 'cFloor', 0xffffff, { wallTile: 2.5, floorTile: 3 }),
    hall: rs('cWall', 'cFloor', 0x9aa4b8, { wallTile: 3.3, floorTile: 4 }),
    embassy: rs('cPlaster', 'cRose', 0xf4efe6, { wallTile: 3.5, floorTile: 3 }),
    lounge: rs('cVelvet', 'cNavy', 0x2a2030, { wallTile: 2.4, floorTile: 2.4 }),
    post: rs('cTile', 'cTileFloor', 0x9aa2ae, { wallTile: 2.4, floorTile: 2.4 }),
    listen: rs('cFelt', 'cNavy', 0x14181f, { wallTile: 2, floorTile: 2.4 }),
    view: rs('cHull', 'planks', 0xdde2ea, { wallTile: 3, floorTile: 1.6 }),
    screen: rs('cScreen', 'cNavy', 0x1a1018, { wallTile: 2.4, floorTile: 2 }),
    brass: L.plain({ color: 0xb98a3c, metalness: 1, roughness: .26, ...mr }, 1), brassDark: L.plain({ color: 0x6b4f22, metalness: 1, roughness: .4, ...mr }, 1),
    steel: L.plain({ color: 0xb4bac4, metalness: 1, roughness: .3, ...mr }, 1), iron: L.plain({ color: 0x1c1f25, metalness: .9, roughness: .48, ...mr }, 1),
    white: L.plain({ color: 0xe8ecf2, metalness: .1, roughness: .36, ...mr }, 1), dark: L.plain({ color: 0x2a2e37, metalness: .5, roughness: .4, ...mr }, 1),
    walnut: L.std(T.planks, { color: 0x4a2c1a }, 1.2), wood: L.std(T.planks, { color: 0x7a5030 }, 1.2), paper: L.plain({ color: 0xefe8d8, metalness: 0, roughness: .8 }, 1),
    leather: L.plain({ color: 0x3a1c22, metalness: 0, roughness: .46, ...mr }, 1), felt: L.std(T.cFelt, {}, 2), velvet: L.std(T.cVelvet, {}, 2.4), rose: L.std(T.cRose, {}, 3),
    glass: L.phys({ color: 0xcfeaff, metalness: 0, roughness: .02, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide }, 0),
    tube: L.phys({ color: 0xdff2ff, metalness: 0, roughness: .04, transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 }, 0),
    plate: L.std(T.plating, { color: 0xd5dae2, metalness: .35 }, 12), plateDark: L.std(T.plating, { color: 0x2a2e37, metalness: .6 }, 12), plateBrass: L.std(T.plating, { color: 0xb98a3c, metalness: .9 }, 12),
    deck: L.wuv(L.std(T.cDeck, { color: 0x9aa0ae }, 2.4)),
    dish: L.plain({ color: 0xe9edf2, metalness: .15, roughness: .32, side: THREE.DoubleSide, ...mr }, 1),
  };
  M.hall.floor.userData.envI = 1.3; M.hall.wall.userData.envI = 1.5; M.lobby.wall.userData.envI = 1.5; M.embassy.wall.userData.envI = 1.2; M.post.wall.userData.envI = 1.5; M.view.wall.userData.envI = 1.4;
  M.glass.userData.envI = 1.8; M.tube.userData.envI = 1.1; M.screen.wall.userData.envI = 1.4;
  for (const k of ['plate', 'plateDark', 'plateBrass']) M[k].shadowSide = THREE.DoubleSide;
  return M;
}

// ------------------------------------------------------------------ things to do
export const TODO = [
  ['hello', 'Find the quickest way to say hello: the middle console'], ['tune', 'Tune the dish to three worlds at the listening post'], ['send', 'Send word by tube from the post room'],
  ['envoys', 'Take five envoys’ coordinates on embassy row'], ['screen', 'Watch the Contact screen at the far end'],
];
const done = new Set(), envoys = new Set(), tuned = new Set();
export function mark(ctx, id) { if (done.has(id)) return; done.add(id); ctx.act.toast(`Done: ${TODO.find(t => t[0] === id)[1].split(':')[0].toLowerCase()} (${done.size} of ${TODO.length})`); }
export const todoLines = () => TODO.map(([id, text]) => (done.has(id) ? 'Done · ' : 'To do · ') + text + (id === 'envoys' && !done.has(id) ? ` (${envoys.size} of 5)` : id === 'tune' && !done.has(id) ? ` (${tuned.size} of 3)` : ''));
/** An envoy gives its coordinates; five of them, and the job is done. */
export function meetEnvoy(ctx, i) { const first = !envoys.has(i); envoys.add(i); if (envoys.size >= 5) mark(ctx, 'envoys'); return { first, n: envoys.size }; }
export function tuneWorld(ctx, i) { const first = !tuned.has(i); tuned.add(i); if (tuned.size >= 3) mark(ctx, 'tune'); return { first, n: tuned.size }; }
export const isTuned = i => tuned.has(i);
