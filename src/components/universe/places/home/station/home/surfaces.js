// The Home station’s surfaces and the small things its rooms share: his
// runner’s stations/home_plan.js, less its plan (./plan.js) and its list of
// things to do (the site’s, ../../home.js’s todo). Its painted surfaces are
// rows of the kit’s (lib/three/built/surfacesHome.js); these are the
// materials a room wears of them.
//
//   surfaces(ctx) → M: one set a room (hangar, lobby, atrium, cantina, garden, gallery, screen: { wall, floor,
//     ceil }), and the finishes the rooms share (trim, stone, slate, ashlar, dome, leafWall, carpetRug, wineRug,
//     plate, plateDark, plateBrass);  plating(ctx) → { plate, plateDark, plateBrass } alone
//   postcard(ctx, Z, i, x, y, z, ry) → one of the six postcards (./data.js’s POSTCARDS), lying at (x, y, z); E at it
//     is the dock’s spot of the same name (../../home.js’s todo), which says what it says
//   candle(ctx, b, glowMat, x, y, z): a lit candle in a glass, added to builder b
//   wallPanel(ctx, key, p, o) → shell.js’s panel() where ./plan.js’s PANELS[key] says, showing its words

import * as THREE from 'three';
import { mesh, hot, canvasTex, FONT_D, FONT_M, P, S } from '../../../../../../lib/three/built/kit';
import { POSTCARDS } from './data';
import { PANELS, SHELLS } from './plan';

/** The station's surfaces: one set per room, and the few extra finishes the rooms share. */
export function surfaces(ctx) {
  if (ctx.M) return ctx.M;
  const { L, T } = ctx,
    rs = L.roomSet;
  const M = (ctx.M = {
    // (the bay in the kit's hangar finishes, as a hangar is: a steel deck of plates with tread, hatches and wear, and
    // structural wall panels in his cream; the lobby's polished slate and panelled cream, laid over a 72 by 104 m
    // room, read as a mirror of every lamp and a grid of tiles)
    // (its deck worn steel, rough as one walked and flown over is: the kit's plates are painted at 0.26 to 0.42, a
    // polished deck the mirror all but owns; 1.8 times that, 0.47 to 0.76, keeps their scuffs and spread)
    hangar: rs('wall', 'deck', 0xbdb5a4, { wallTile: 4, floorTile: 4, wall: { color: 0xd6cfbf }, floor: { roughness: 1.8 } }),
    lobby: rs('hPlaster', 'hTravertine', 0xffffff, { wallTile: 4, floorTile: 3, ceil: 'hCoffer' }),
    atrium: rs('hPlaster', 'hTravertine', 0xffffff, { wallTile: 4, floorTile: 3, ceil: 'hCoffer' }),
    cantina: rs('hGlaze', 'hParquet', 0x4a3a2c, { wallTile: 2.4, floorTile: 2.4 }),
    garden: rs('hAshlar', 'hPavers', 0x9a9484, { wallTile: 3, floorTile: 3 }),
    gallery: rs('hLacquer', 'hCarpet', 0x2a3348, { wallTile: 3, floorTile: 2 }),
    screen: rs('hPadded', 'hWine', 0x2a2228, { wallTile: 2.4, floorTile: 2 }),
    trim: L.std(T.paint, { color: 0xcfc6b2 }, 2),
    stone: L.std(T.hTravertine, {}, 2),
    slate: L.std(T.hSlate, {}, 2),
    ashlar: L.std(T.hAshlar, {}, 1.5),
    dome: L.std(T.hCoffer, { side: THREE.BackSide }, 0),
    leafWall: L.std(T.hLeaves, {}, 2),
    carpetRug: L.std(T.hCarpet, {}, 2),
    wineRug: L.std(T.hWine, {}, 2),
    ...plating(ctx),
  });
  M.gallery.wall.userData.envI = 2;
  M.cantina.wall.userData.envI = 2;
  M.screen.wall.userData.envI = 1.6;
  M.atrium.floor.userData.envI = 1.1;
  M.leafWall.userData.envI = 0.6;
  return M;
}
/** The hull’s three platings alone (the map’s hull paints no room: universe/homeHull.js). */
export function plating(ctx) {
  if (ctx.plating) return ctx.plating;
  const { L, T } = ctx;
  const M = (ctx.plating = {
    plate: L.std(T.plating, { color: 0xe8e0cf, metalness: 0.3 }, 14),
    plateDark: L.std(T.plating, { color: 0x7d705a, metalness: 0.55 }, 12),
    plateBrass: L.std(T.plating, { color: 0xc9a24a, metalness: 0.9, roughness: 0.8 }, 6),
  });
  M.plateBrass.userData.envI = 1.3;
  M.plateBrass.shadowSide = THREE.DoubleSide;
  M.plate.shadowSide = THREE.DoubleSide;
  return M;
}

/** One of the six postcards, lying on a surface at (x, y, z). */
export function postcard(ctx, Z, i, x, y, z, ry = 0) {
  const { title, colour: col, id } = POSTCARDS[i],
    g = P.grp(Z.group, x, y, z, ry),
    PM = P.mats(ctx);
  const tex = ctx.L.own(
    canvasTex(256, 176, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, col);
      gr.addColorStop(1, '#1c2230');
      c.fillStyle = '#f1ead8';
      c.fillRect(0, 0, w, h);
      c.fillStyle = gr;
      c.fillRect(10, 10, w - 20, h - 62);
      c.fillStyle = 'rgba(255,255,255,.85)';
      c.beginPath();
      c.arc(w * 0.72, 58, 22, 0, 7);
      c.fill();
      c.fillStyle = '#20242c';
      c.font = `700 22px ${FONT_D}`;
      c.fillText(title.toUpperCase(), 12, h - 28);
      c.font = `500 11px ${FONT_M}`;
      c.fillStyle = '#6a6458';
      c.fillText('POSTCARD ' + (i + 1) + ' / 6', 12, h - 11);
    }),
  );
  const m = ctx.L.plain({ map: tex, roughness: 0.7, metalness: 0 }, 0);
  mesh(g, new THREE.BoxGeometry(0.19, 0.004, 0.13), [PM.paper, PM.paper, m, PM.paper, PM.paper, PM.paper], 0, 0.002, 0, { cast: false });
  // (his card opened on E; on the site the card is a thing to find, so E is the dock’s spot that stands here, the
  // concourse’s todo, which says the card’s words and counts it found)
  const it = hot(ctx, Z.name, g, [0.5, 0.3, 0.44], [0, 0.1, 0], 'Read the postcard', () => POSTCARDS[i].line, 5, [0, 0.32, 0]);
  it.userData.hot.use = id;
  return g;
}
/** A lit candle in a glass; adds to builder b. */
export function candle(ctx, b, glowMat, x, y, z) {
  b.cyl(P.mats(ctx).paper, 0.03, 0.07, x, y + 0.035, z, { seg: 10, cast: false });
  b.geo(glowMat, new THREE.SphereGeometry(0.013, 16, 12), x, y + 0.085, z, { sy: 1.7, cast: false });
}

/** One of his panels, where ./plan.js’s PANELS says it hangs (the dock’s spot that reads it is the plan’s too). */
export function wallPanel(ctx, key, p, o) {
  const W = PANELS[key];
  return S.panel(ctx, ctx.zones[W.zone], W.side, SHELLS[W.zone].box, W.a, W.y, W.w, W.h, { ...p, slot: W.slot }, o);
}
