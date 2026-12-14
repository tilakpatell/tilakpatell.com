// Home station, "the concourse": the plan every Home file builds from. Metres, Y up. The bay mouth faces -z, toward the sun;
// you walk +z: bay, lift lobby, atrium, then the screen room straight ahead. Cantina west, garden east, gallery south-east.
import * as THREE from 'three';
import { mesh, hot } from '../kit.js';
import { canvasTex, FONT_D, FONT_M } from '../tex.js';
import { register } from '../texreg.js';
import { texPanelled, texPavers } from '../tex3.js';
import * as P from '../props.js';

export const ACC = 0xffd27a, ACCH = '#ffd27a';
// Interior boxes. Rooms that share a door stand 1.2 m apart (two wall thicknesses).
export const HB = { x0: -20, x1: 20, z0: -28, z1: 0, h: 14 }, LB = { x0: -6, x1: 6, z0: 1.2, z1: 9.2, h: 5 }, AB = { x0: -24, x1: 24, z0: 10.4, z1: 26.4, h: 8.5 },
  CB = { x0: -43.2, x1: -25.2, z0: 8.4, z1: 26.4, h: 5 }, GB = { x0: 25.2, x1: 43.2, z0: 8.4, z1: 26.4, h: 10 }, SB = { x0: -8, x1: 8, z0: 27.6, z1: 39.6, h: 9 }, OB = { x0: 9.2, x1: 25.2, z0: 27.6, z1: 39.6, h: 7 };
/** The bay: where a visiting ship comes in, sets down and leaves. The runner parks the visitor's ship on the pad; the station stands none of its own. */
export const BAY = {
  mouth: { side: 'n', a: -16, b: 16, y1: 11, kind: 'mouth' },           // the door field: x -16..16, y 0..11, in the plane z = -28
  pad: [0, -15], padR: 7.5,                                               // pad centre (x, z) and radius; clear floor to 9 m for a hard landing
  approach: [[0, 7, -120], [0, 6, -60], [0, 5, -30], [0, 2.5, -15]],      // straight in along -z to +z, level with the middle of the mouth
  ship: { pos: [0, 0, -15], ry: 2.62, len: 16 },
};
export const DOME = { x: 0, z: 18.4, a: 7.4, rise: 3.9 }, ORR = { y: 5.5, ring: 3.3, sun: .62 };
export const door = (a, b, y1, accent = ACC) => ({ a, b, y1, kind: 'door', accent }), hole = (a, b, y1) => ({ a, b, y1, kind: 'hole' });

register({
  hCoffer: S => texPanelled(S, { base: '#d9d1bf', cols: 2, rows: 2, gap: 22, fix: false, stain: 6, scratch: 0, rough: .7, seed: 321, normal: 3.2 }),
  hAshlar: S => texPavers(S, { base: '#cfc3ab', joint: '#7a705e', rows: 4, gap: 4, rough: .66, seed: 322, normal: 2 }),
});

/** The station's surfaces: one set per room, and the few extra finishes the rooms share. */
export function surfaces(ctx) {
  const { L, T } = ctx, rs = L.roomSet;
  const M = {
    hangar: rs('hCream', 'hSlate', 0xbdb5a4, { wallTile: 4, floorTile: 4 }),
    lobby: rs('hPlaster', 'hTravertine', 0xffffff, { wallTile: 4, floorTile: 3, ceil: 'hCoffer' }),
    atrium: rs('hPlaster', 'hTravertine', 0xffffff, { wallTile: 4, floorTile: 3, ceil: 'hCoffer' }),
    cantina: rs('hGlaze', 'hParquet', 0x4a3a2c, { wallTile: 2.4, floorTile: 2.4 }),
    garden: rs('hAshlar', 'hPavers', 0x9a9484, { wallTile: 3, floorTile: 3 }),
    gallery: rs('hLacquer', 'hCarpet', 0x2a3348, { wallTile: 3, floorTile: 2 }),
    screen: rs('hPadded', 'hWine', 0x2a2228, { wallTile: 2.4, floorTile: 2 }),
    trim: L.std(T.paint, { color: 0xcfc6b2 }, 2), stone: L.std(T.hTravertine, {}, 2), slate: L.std(T.hSlate, {}, 2), ashlar: L.std(T.hAshlar, {}, 1.5),
    dome: L.std(T.hCoffer, { side: THREE.BackSide }, 0), leafWall: L.std(T.hLeaves, {}, 2), carpetRug: L.std(T.hCarpet, {}, 2), wineRug: L.std(T.hWine, {}, 2),
    plate: L.std(T.plating, { color: 0xe8e0cf, metalness: .3 }, 14), plateDark: L.std(T.plating, { color: 0x7d705a, metalness: .55 }, 12), plateBrass: L.std(T.plating, { color: 0xc9a24a, metalness: .9, roughness: .8 }, 6),
  };
  M.gallery.wall.userData.envI = 2; M.cantina.wall.userData.envI = 2; M.screen.wall.userData.envI = 1.6; M.atrium.floor.userData.envI = 1.1; M.leafWall.userData.envI = .6; M.plateBrass.userData.envI = 1.3; M.plateBrass.shadowSide = THREE.DoubleSide; M.plate.shadowSide = THREE.DoubleSide;
  return M;
}

// ------------------------------------------------------------------ things to do
export const TODO = [
  ['course', 'Set a course at the console by the orrery'], ['bar', 'Order at the bar in the cantina'], ['cards', 'Find the six postcards'],
  ['scope', 'Look through the telescope in the gallery'], ['screen', 'Watch the Home screen at the far end'],
];
const done = new Set(), cards = new Set();
export function mark(ctx, id) { if (done.has(id)) return; done.add(id); ctx.act.toast(`Done: ${TODO.find(t => t[0] === id)[1].toLowerCase()} (${done.size} of ${TODO.length})`); }
export const todoLines = () => TODO.map(([id, text]) => (done.has(id) ? 'Done · ' : 'To do · ') + text + (id === 'cards' && !done.has(id) ? ` (${cards.size} of 6 found)` : ''));

const POSTCARDS = [
  ['From the Citadel', 'The gift shop sells portal guns. Do not buy the portal gun.', '#ff5a5a'], ['From the Shire', 'Second breakfast was excellent. Elevenses, better.', '#8fb56a'],
  ['From the castle', 'The stairs moved twice before lunch. The owls send their regards.', '#f6c343'], ['From the Outer Rim', 'Two suns, sand everywhere. Wish you were here. Bring water.', '#ffe81f'],
  ['From Scranton', 'The paper is very good. Ask anyone. Ask everyone.', '#e9e4d6'], ['From the desert', 'The sky at dawn is something else. Call before you visit.', '#5fe0d0'],
];
/** One of the six postcards, lying on a surface at (x, y, z). */
export function postcard(ctx, Z, i, x, y, z, ry = 0) {
  const [title, text, col] = POSTCARDS[i], g = P.grp(Z.group, x, y, z, ry);
  const tex = canvasTex(256, 176, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, col); gr.addColorStop(1, '#1c2230'); c.fillStyle = '#f1ead8'; c.fillRect(0, 0, w, h); c.fillStyle = gr; c.fillRect(10, 10, w - 20, h - 62);
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(w * .72, 58, 22, 0, 7); c.fill(); c.fillStyle = '#20242c'; c.font = `700 22px ${FONT_D}`; c.fillText(title.toUpperCase(), 12, h - 28); c.font = `500 11px ${FONT_M}`; c.fillStyle = '#6a6458'; c.fillText('POSTCARD ' + (i + 1) + ' / 6', 12, h - 11);
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .7, metalness: 0 }); mesh(g, new THREE.BoxGeometry(.19, .004, .13), [P.mats(ctx).paper, P.mats(ctx).paper, m, P.mats(ctx).paper, P.mats(ctx).paper, P.mats(ctx).paper], 0, .002, 0, { cast: false });
  hot(ctx, Z.name, g, [.5, .3, .44], [0, .1, 0], 'Read the postcard', () => {
    cards.add(i); ctx.act.card({ accent: col, kicker: `Postcard ${i + 1} of 6 · ${cards.size} found`, title, stack: [], lines: [text] }); if (cards.size === 6) mark(ctx, 'cards');
  }, 5, [0, .32, 0]);
  return g;
}
/** A lit candle in a glass; adds to builder b. */
export function candle(ctx, b, glowMat, x, y, z) { b.cyl(P.mats(ctx).paper, .03, .07, x, y + .035, z, { seg: 10, cast: false }); b.geo(glowMat, new THREE.SphereGeometry(.013, 8, 6), x, y + .085, z, { sy: 1.7, cast: false }); }
