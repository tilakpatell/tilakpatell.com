// Terminal station, "the core": a mainframe. Metres, Y up. The bay mouth faces -z; you walk +z: bay, lobby, then 24 m straight
// down the middle cold aisle of the server hall to the Terminal screen. West of the hall, the core chamber: round, a ring of deck
// round a square well 26 m deep, a bridge out to the core. East, the operator's den (by the screen) and the cooling plant (by the lobby).
import * as THREE from 'three';
import { register } from '../texreg.js';
import { texPanelled, texMarble, texCarpet, texPadded, texGlazed } from '../tex3.js';
import { PROFILE, EDUCATION, SKILLS, ROLES, PROJECTS, OTHER_PROJECTS, FOCUS } from '../content.js';

export const ACC = 0x7dff9a, ACCH = '#7dff9a', GREEN = 0x39ff6a, AMBER = 0xffb347, COOL = 0xbfe9ff, RED = 0xff3b2f, LAMP = 0xffcf8a, PLANT = 0x9fd4ff;
export const HB = { x0: -36, x1: 36, z0: -104, z1: 0, h: 24 }, LB = { x0: -6, x1: 6, z0: 1.2, z1: 9.2, h: 5 },
  TB = { x0: -18, x1: 18, z0: 10.4, z1: 34.4, h: 8 },               // the server hall: the middle cold aisle is x = ±2.75
  KB = { x0: -47.2, x1: -19.2, z0: 8.4, z1: 36.4, h: 14 },          // the core chamber's box; the room is round, r 14, about CORE
  DB = { x0: 19.2, x1: 31.2, z0: 22.4, z1: 34.4, h: 5 },            // the operator's den, north-east, by the screen
  PB = { x0: 19.2, x1: 33.2, z0: 9.2, z1: 21.2, h: 7 },             // the cooling plant, south-east, by the lobby
  SB = { x0: -6, x1: 6, z0: 35.6, z1: 47.6, h: 8 };                 // the Terminal screen
export const CORE = { x: -33.2, z: 22.4, r: 14, well: 8, depth: 26, col: 1.2, bridge: 1.5, plat: 3 };
/** Cross aisles across the hall, 6, 12 and 18 m in from the lobby wall: the doors are on them. */
export const CROSS = [16.4, 22.4, 28.4];
/** Six rows of racks: their centres, the way each faces (+1 faces +x), and the hot aisles between backs. */
export const ROWS = [[-14.2, 1], [-8.2, -1], [-3.6, 1], [3.6, -1], [8.2, 1], [14.2, -1]], RACK = { pitch: 1.25, depth: 1.7, h: 2.2 };
/** Each row runs in four lengths between the cross aisles: 3, 2, 2 and 3 racks, sixty in all. */
export const RUNS = [[11.4, 3], [17.65, 2], [24.65, 2], [29.65, 3]];
export const HOT = [[-7.35, -4.45], [4.45, 7.35]];                  // the hot aisles, shut under amber glass
/** Breakers: A on the west wall, B on the east, C on the west; z along the hall. */
export const BREAKERS = [{ id: 'A', x: TB.x0 + .1, z: 13.6, ry: Math.PI / 2 }, { id: 'B', x: TB.x1 - .1, z: 25.4, ry: -Math.PI / 2 }, { id: 'C', x: TB.x0 + .1, z: 31.4, ry: Math.PI / 2 }];
const PAD_LINE = (x, z) => [[x, 8, -194], [x, 8, -164], [x, 8, -134], [x, 8, -104], [x, 4, (z - 104) / 2], [x, 2.5, z]];
export const BAY = {
  mouth: { side: 'n', a: -25, b: 25, y1: 16, kind: 'mouth' },
  room: { w: 72, d: 104, h: 24 },
  pads: [
    { id: '01', centre: [0, -66], radius: 21, takes: 'freighter, up to 38 m' },
    { id: '02', centre: [-15, -22], radius: 9, takes: 'fighter or saucer, up to 16 m' },
    { id: '03', centre: [15, -22], radius: 9, takes: 'fighter or saucer, up to 16 m' },
  ],
  approach: { '01': PAD_LINE(0, -66), '02': PAD_LINE(-15, -22), '03': PAD_LINE(15, -22) },
  standIn: { pad: '01', len: 34.75, ry: Math.PI, figure: [-16.4, -58] },
};
export const CLEAR = (x, z) => (Math.abs(x) < 24 && z < -21.4) || (Math.abs(Math.abs(x) - 15) < 9 && z < -10.7);
export const door = (a, b, y1, accent = ACC) => ({ a, b, y1, kind: 'door', accent }), hole = (a, b, y1, y0 = 0) => ({ a, b, y0, y1, kind: 'hole' });
/** Where you may stand in the core chamber: inside the round wall, not over the well, except the bridge and the platform. */
export function walkMask(x, z) {
  if (x > TB.x0 && x < TB.x1 && z > TB.z0 && z < TB.z1) {                 // the hall: racks and shut hot aisles are solid
    for (const [z0, n] of RUNS) { if (z < z0 - .35 || z > z0 + n * RACK.pitch + .35) continue;
      for (const [rx] of ROWS) if (Math.abs(x - rx) < RACK.depth / 2 + .35) return false;
      for (const [a, b] of HOT) if (x > a - .1 && x < b + .1) return false; }
    return true;
  }
  if (x > KB.x1 || x < KB.x0 || z < KB.z0 || z > KB.z1) return true;
  const dx = x - CORE.x, dz = z - CORE.z;
  if (Math.hypot(dx, dz) > CORE.r - .7) return x > KB.x1 - .9 && Math.abs(dz) < 1.1;   // the door through the round wall
  const inWell = Math.abs(dx) < CORE.well + .4 && Math.abs(dz) < CORE.well + .4;
  if (!inWell) return true;
  if (Math.abs(dz) < CORE.bridge - .35 && dx > 0) return Math.hypot(dx, dz) > CORE.col + .7;    // the bridge
  return Math.abs(dx) < CORE.plat - .35 && Math.abs(dz) < CORE.plat - .35 && Math.hypot(dx, dz) > CORE.col + .7;   // the platform
}

register({
  tHull: S => texPanelled(S, { base: '#3a404a', cols: 2, rows: 2, trim: '#7dff9a', trimAt: [.5], rough: .36, metal: .5, stain: 8, seed: 701 }),
  tDeck: S => texPanelled(S, { base: '#1d2128', cols: 4, rows: 4, rough: .3, metal: .6, stain: 12, scratch: 50, seed: 702, normal: 3 }),
  tTile: S => texGlazed(S, { base: '#2a2f38', n: 4, grout: '#0b0d10', rough: .32, seed: 703, normal: 2 }),
  tWall: S => texPanelled(S, { base: '#262a32', cols: 1, rows: 3, rough: .4, metal: .45, stain: 10, scratch: 30, seed: 704 }),
  tCore: S => texPanelled(S, { base: '#15181d', cols: 2, rows: 4, rough: .3, metal: .8, stain: 14, scratch: 40, seed: 705, normal: 3.2 }),
  tCarpet: S => texCarpet(S, { base: '#14201a', motif: '#2f5a3c', n: 6, seed: 706 }),
  tFloor: S => texMarble(S, { base: '#0f1114', vein: '#2a4a36', slabs: 2, polish: .14, veins: 4, seed: 707, normal: .5 }),
  tPad: S => texPadded(S, { base: '#10161a', cols: 3, rows: 2, band: '#7dff9a', seed: 708 }),
});

export function surfaces(ctx) {
  const { L, T } = ctx, rs = L.roomSet, mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(.5, .5) };
  const M = {
    hangar: rs('tHull', 'tDeck', 0x6a7078, { wallTile: 4, floorTile: 4 }), lobby: rs('tWall', 'tFloor', 0x8a9098, { wallTile: 2.5, floorTile: 3 }),
    hall: rs('tWall', 'tTile', 0x5a6068, { wallTile: 3, floorTile: 2.4 }), core: rs('tCore', 'tDeck', 0x2a2e36, { wallTile: 4, floorTile: 3 }),
    den: rs('tPad', 'tCarpet', 0x3a3a38, { wallTile: 2.4, floorTile: 2.4 }), plant: rs('tHull', 'tDeck', 0x8a9098, { wallTile: 3, floorTile: 3 }), screen: rs('tPad', 'tCarpet', 0x14181c, { wallTile: 2.4, floorTile: 2 }),
    steel: L.plain({ color: 0xb4bac4, metalness: 1, roughness: .3, ...mr }, 1), iron: L.plain({ color: 0x16191e, metalness: .9, roughness: .45, ...mr }, 1), dark: L.plain({ color: 0x23272e, metalness: .6, roughness: .38, ...mr }, 1),
    rack: L.plain({ color: 0x14171c, metalness: .7, roughness: .4, ...mr }, 1), mesh: L.plain({ color: 0x2a2f36, metalness: .9, roughness: .5, ...mr }, 1), copper: L.copper, brass: L.brass,
    amber: L.phys({ color: 0xffb347, metalness: 0, roughness: .06, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, emissive: 0xffb347, emissiveIntensity: .12 }, 0),
    glass: L.phys({ color: 0xbfe9ff, metalness: 0, roughness: .02, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide }, 0),
    wood: L.std(T.planks, { color: 0x6a4a30 }, 1.2), beige: L.plain({ color: 0xcfc6ae, metalness: .05, roughness: .55, ...mr }, 1), paper: L.plain({ color: 0xefe8d8, metalness: 0, roughness: .8 }, 1),
    pipeBlue: L.plain({ color: 0x2f6fb0, metalness: .3, roughness: .4, ...mr }, 1), pipeRed: L.plain({ color: 0xb03a2f, metalness: .3, roughness: .4, ...mr }, 1),
    plate: L.std(T.plating, { color: 0x6a7078, metalness: .5 }, 12), plateDark: L.std(T.plating, { color: 0x1d2128, metalness: .7 }, 12), plateGreen: L.std(T.plating, { color: 0x2a6a3c, metalness: .6 }, 12),
  };
  M.hall.floor.userData.envI = 1.3; M.hall.wall.userData.envI = 1.4; M.core.wall.userData.envI = 1.6; M.glass.userData.envI = 1.8; M.amber.userData.envI = 1.6; M.rack.userData.envI = 1.4;
  for (const k of ['plate', 'plateDark', 'plateGreen']) M[k].shadowSide = THREE.DoubleSide;
  return M;
}

// ------------------------------------------------------------------ the site's own words, as the shell prints them
const pad = (s, n) => (s + ' '.repeat(n)).slice(0, n);
export const NSKILL = SKILLS.reduce((n, s) => n + s.items.length, 0);
const shortOrg = r => r.short || r.org.split(/[ (]/)[0];
export const SHELL = {
  help: ['about        who I am', 'experience   roles, newest first', 'projects     projects and research', 'skills       languages, tools', 'education    school and degree', 'contact      GitHub, LinkedIn', 'logs         the roles, as a log', 'core         the breakers and the core', 'Also: whoami, ls, neofetch'],
  about: [PROFILE.name.toUpperCase(), PROFILE.identity, PROFILE.lead, PROFILE.focus],
  whoami: [`${PROFILE.name}: ${PROFILE.identity}`],
  ls: ['about.txt  experience/  projects/  skills.txt  education.txt  contact.txt  resume.pdf'],
  experience: ROLES.map(r => `${pad(shortOrg(r), 10)} ${r.title} · ${r.when}`),
  projects: PROJECTS.map(p => `${pad(p.title, 26)} ${p.stack.slice(0, 3).join(', ')}`).concat(OTHER_PROJECTS.length ? [`also: ${OTHER_PROJECTS.join(', ')}`] : []),
  skills: SKILLS.map(s => `${pad(s.label, 12)} ${s.items.join(', ')}`),
  education: [EDUCATION.school, `${EDUCATION.degree} · ${EDUCATION.grad}`, EDUCATION.gpa],
  contact: PROFILE.links.map(l => `${pad(l[0], 16)} ${l[1].replace(/^https?:\/\/(www\.)?/, '')}`),
  logs: ['/var/log/roles · newest first'].concat(ROLES.map(r => `${r.when.split(/[–-]/)[0].trim().padEnd(9)} ${shortOrg(r)} · ${r.title}`)),
  neofetch: [PROFILE.name, `role: ${PROFILE.identity}`, `school: ${EDUCATION.school}`, 'shell: tilakpatell.com', `focus: ${FOCUS.map(f => (f.title || f[0] || f).toString().toLowerCase()).slice(0, 3).join(', ')}`],
};
export const COUNTS = { roles: ROLES.length, projects: PROJECTS.length, skills: NSKILL, groups: SKILLS.length, focus: FOCUS.length };

// ------------------------------------------------------------------ things to do
export const TODO = [
  ['core', 'Bring the core up: three breakers on the hall’s walls'], ['shell', 'Ask the shell who built this, in the operator’s den'], ['logs', 'Read the logs: two of the CRT panel, the help panel and the rack'],
  ['plant', 'Check the sensors in the cooling plant'], ['screen', 'Watch the Terminal screen at the far end'],
];
const done = new Set(), thrown = new Set(), read = new Set(), onCore = [];
export function mark(ctx, id) { if (done.has(id)) return; done.add(id); ctx.act.toast(`Done: ${TODO.find(t => t[0] === id)[1].split(':')[0].split(',')[0].toLowerCase()} (${done.size} of ${TODO.length})`); }
export const todoLines = () => TODO.map(([id, text]) => (done.has(id) ? 'Done · ' : 'To do · ') + text + (id === 'core' && !done.has(id) ? ` (${thrown.size} of 3 in)` : id === 'logs' && !done.has(id) ? ` (${read.size} of 2)` : ''));
export const isThrown = id => thrown.has(id), coreUp = () => thrown.size === 3, whenCore = fn => onCore.push(fn);
export function throwBreaker(ctx, id) { if (thrown.has(id)) return false; thrown.add(id); for (const f of onCore) f(id, thrown.size); if (thrown.size === 3) { mark(ctx, 'core'); ctx.act.toast('All three breakers are in: the core is coming up'); } else ctx.act.toast(`Breaker ${id} is in: ${thrown.size} of 3`); return true; }
export function readLog(ctx, id) { read.add(id); if (read.size >= 2) mark(ctx, 'logs'); }
