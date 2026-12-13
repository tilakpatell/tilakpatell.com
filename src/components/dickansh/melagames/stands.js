// The mela's games, drawn: a stand each on the maidan (./melaplan.js's
// MELA.games), to be walked up to and played (./MelaGames.jsx). The filter
// coffee stall with its brass urn and a pour drawn out a metre long between
// the tumbler and the davara; the utti, a painted pot hung off a bamboo
// pole's arm over a chalk ring; the vamana guntalu board on a mat under a
// canopy, a lamp beside it; the auto at its stand, yellow over black; and
// the parrot astrologer's mat inside the arch, his cage, his cards fanned
// out, his umbrella. Every piece is the party kit's (./herokit.js), baked
// into its draws; the boards are one painted sheet, one draw.
//
// buildStands(kit, { low, swag, keep }) (before kit.build(): `swag(a, b,
//   sag, step)` strings the fair's bulbs from a to b; `keep(x)` has the
//   fair dispose of x with the rest)

import * as THREE from 'three';
import { paint } from '../herokit';
import { say } from '../signs';
import { MELA } from '../melaplan';
import { GAMES } from './games';

const HUE = { coffee: 28, utti: 205, guntalu: 140, auto: 48, josyam: 330 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildStands(kit, { low = false, swag, keep = (x) => x } = {}) {
  const wood = kit.mat('melaWood', { color: 0x6b4423, roughness: 0.8 });
  const cloth = kit.mat('melaCloth', { color: 0xf3ead8, roughness: 0.9 });
  const gold = kit.mat('gold', { color: 0xe6b04a, metalness: 1, roughness: 0.22 });
  const steel = kit.mat('mgSteel', { color: 0xdfe3e8, metalness: 1, roughness: 0.24 });
  const bamboo = kit.mat('mgBamboo', { color: 0xb99a4e, roughness: 0.7 });
  const clay = kit.mat('mgClay', { color: 0xb5542d, roughness: 0.85, emissive: 0x2a0e06 });
  const chalk = kit.mat('mgChalk', { color: 0xf2efe6, roughness: 1 });
  const coffee = kit.mat('mgCoffee', { color: 0x5a341c, roughness: 0.4 });
  const stripe = kit.mat('mgStripe', { color: 0x7a4a26, roughness: 0.85, side: THREE.DoubleSide });
  const mat = kit.mat('mgMat', { color: 0xc9a85a, roughness: 0.95 });
  const red = kit.mat('melaRed', { color: 0xb3122e, roughness: 0.6 });
  const marigold = kit.mat('mgMarigold', { color: 0xff9a1a, roughness: 0.8, emissive: 0x3a1c00 });
  const black = kit.mat('mgBlack', { color: 0x18181b, roughness: 0.5, metalness: 0.2 });
  const yellow = kit.mat('mgYellow', { color: 0xf2b705, roughness: 0.55, emissive: 0x2a1e00 });
  const tyre = kit.mat('mgTyre', { color: 0x0c0c0e, roughness: 0.95 });
  const glass = kit.mat('mgGlass', { color: 0x9fc4d8, roughness: 0.1, metalness: 0.6 });
  const lamp = kit.mat('mgLamp', { color: 0xfff2c4, emissive: 0xffd27a, emissiveIntensity: 2.2, roughness: 0.4 });
  const green = kit.mat('mgParrot', { color: 0x3fae3a, roughness: 0.6, emissive: 0x0a2408 });
  const beak = kit.mat('mgBeak', { color: 0xd8262a, roughness: 0.5 });
  const lime = kit.mat('mgLime', { color: 0xe9e2cf, roughness: 0.95 });
  const pit = kit.mat('mgPit', { color: 0x2c1a0d, roughness: 0.9 });

  // the boards: the game's name, Telugu over English, a row each of one sheet
  const sheet = keep(
    paint(1024, 256 * GAMES.length, (g) => {
      GAMES.forEach((game, i) => {
        const y = i * 256;
        g.fillStyle = `hsl(${HUE[game.id]} 72% 20%)`;
        g.fillRect(0, y, 1024, 256);
        g.strokeStyle = '#ffd27a';
        g.lineWidth = 10;
        g.strokeRect(12, y + 12, 1000, 232);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#fff4dc';
        const te = say({ te: game.te, en: '' });
        const en = say({ en: game.name });
        g.font = `700 104px ${te.family}`;
        g.fillText(te.text, 512, y + 96);
        g.fillStyle = '#ffd98a';
        g.font = `700 58px ${en.family}`;
        g.fillText(game.name.toUpperCase(), 512, y + 196);
      });
    }),
  );
  const boardMat = kit.mat('mgBoard', new THREE.MeshStandardMaterial({ map: sheet, emissive: 0xffffff, emissiveMap: sheet, emissiveIntensity: 0.6, roughness: 0.6, side: THREE.DoubleSide }));
  const board = (id, p, s, wide = 4) => {
    const i = GAMES.findIndex((g) => g.id === id);
    const plane = new THREE.PlaneGeometry(wide, wide / 4);
    const uv = plane.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, (GAMES.length - 1 - i + uv.getY(k)) / GAMES.length);
    kit.addGeo(plane, boardMat, { p, r: [0, s * (Math.PI / 2), 0] });
  };
  // a board up on two posts behind a stand, bulbs along its top
  const hoarding = (g, s, u, top = 4.9, wide = 4) => {
    const x = g.x + s * u;
    for (const v of [-wide / 2 + 0.1, wide / 2 - 0.1]) kit.add('cyl', bamboo, { p: [x - s * 0.08, top / 2, g.z + v], s: [0.12, top, 0.12] });
    board(g.id, [x, top - wide / 8, g.z], s, wide);
    swag?.(V(x + s * 0.1, top + 0.12, g.z - wide / 2), V(x + s * 0.1, top + 0.12, g.z + wide / 2), 0.08, low ? 0.6 : 0.3);
  };
  const at = Object.fromEntries(MELA.games.map((g) => [g.id, { ...g, s: g.face === '+x' ? 1 : -1 }]));

  // ---- metre coffee: a stall, its urn, and the pour ----
  {
    const g = at.coffee;
    const { s } = g;
    const P = (u, y, v) => [g.x + s * u, y, g.z + v];
    kit.add('box', wood, { p: P(1.1, 0.5, 0), s: [0.7, 1, 3.4] });
    kit.add('box', cloth, { p: P(-1.2, 1.5, 0), s: [0.1, 3, 3.6] });
    for (const u of [1.4, -1.2]) for (const v of [-1.7, 1.7]) kit.add('box', wood, { p: P(u, 1.4, v), s: [0.12, 2.8, 0.12] });
    for (let i = 0; i < 6; i++) kit.add('box', i % 2 ? cloth : stripe, { p: P(0.4, 3.0, -1.5 + i * 0.6), r: [0, 0, s * 0.2], s: [3.6, 0.06, 0.6] });
    // the urn on its burner, its lid and its tap
    kit.add('cyl', black, { p: P(1.1, 1.08, -1.05), s: [0.5, 0.16, 0.5] });
    kit.add('cyl', gold, { p: P(1.1, 1.56, -1.05), s: [0.62, 0.8, 0.62] });
    kit.add('half', gold, { p: P(1.1, 1.96, -1.05), s: [0.62, 0.36, 0.62] });
    kit.add('sphere', gold, { p: P(1.1, 2.18, -1.05), s: 0.12 });
    kit.add('cyl', gold, { p: P(1.46, 1.32, -1.05), r: [0, 0, Math.PI / 2], s: [0.06, 0.18, 0.06] });
    // tumblers in their davaras along the counter
    for (let i = 0; i < 5; i++) {
      const v = -0.2 + i * 0.36;
      kit.add('cyl', steel, { p: P(1.15, 1.04, v), s: [0.2, 0.08, 0.2] });
      kit.add('cyl', steel, { p: P(1.15, 1.12, v), s: [0.11, 0.16, 0.11] });
    }
    // the pour, held out for show: a tumbler up at arm's length, the davara down by the counter, a metre of coffee between
    kit.add('cyl', bamboo, { p: P(0.55, 1.75, 1.35), s: [0.05, 1.5, 0.05] });
    kit.add('cyl', steel, { p: P(0.72, 2.52, 1.35), r: [0, 0, -s * 0.9], s: [0.12, 0.17, 0.12] });
    kit.add('cyl', coffee, { p: P(0.84, 1.92, 1.35), s: [0.03, 1.1, 0.03] });
    kit.add('cyl', steel, { p: P(0.84, 1.34, 1.35), s: [0.24, 0.09, 0.24] });
    kit.add('cyl', bamboo, { p: P(0.84, 1.15, 1.35), s: [0.05, 0.3, 0.05] });
    hoarding(g, s, -1.3);
  }

  // ---- utti: the pot hung off a pole's arm, over a chalk ring ----
  {
    const g = at.utti;
    const { s } = g;
    const P = (u, y, v) => [g.x + s * u, y, g.z + v];
    kit.add('cyl', bamboo, { p: P(0, 3.4, 0), s: [0.2, 6.8, 0.2] });
    for (let y = 0.9; y < 6.6; y += 0.95) kit.add('cyl', wood, { p: P(0, y, 0), s: [0.23, 0.05, 0.23] });
    kit.add('cyl', bamboo, { p: P(1.5, 6.5, 0), r: [0, 0, Math.PI / 2], s: [0.12, 3.4, 0.12] });
    kit.add('cyl', bamboo, { p: P(0.8, 5.7, 0), r: [0, 0, -s * 0.8], s: [0.08, 2.2, 0.08] });
    kit.add('cyl', cloth, { p: P(3, 5.75, 0), s: [0.03, 1.5, 0.03] });
    // the pot: its belly, its neck and rim, a marigold garland round it, bands of lime
    kit.add('sphere', clay, { p: P(3, 4.5, 0), s: [0.95, 0.85, 0.95] });
    kit.add('cyl', clay, { p: P(3, 4.95, 0), s: [0.4, 0.2, 0.4] });
    kit.add('ring', clay, { p: P(3, 5.06, 0), r: [Math.PI / 2, 0, 0], s: 0.5 });
    kit.add('ring', marigold, { p: P(3, 4.86, 0), r: [Math.PI / 2, 0, 0], s: [0.62, 0.62, 1.6] });
    kit.add('ring', chalk, { p: P(3, 4.5, 0), r: [Math.PI / 2, 0, 0], s: [0.96, 0.96, 0.5] });
    kit.add('ring', chalk, { p: P(3, 4.25, 0), r: [Math.PI / 2, 0, 0], s: [0.82, 0.82, 0.5] });
    // the ring chalked on the ground under it, and the sticks leant on the pole
    kit.add('ring', chalk, { p: P(3, 0.02, 0), r: [Math.PI / 2, 0, 0], s: [3.2, 3.2, 0.12] });
    for (const v of [-0.3, 0.32]) kit.add('cyl', wood, { p: P(0.3, 0.8, v), r: [v, 0, -s * 0.32], s: [0.05, 1.7, 0.05] });
    board('utti', P(0.14, 2.9, 0), s, 3);
    swag?.(V(g.x, 6.8, g.z), V(g.x + s * 3.2, 6.6, g.z), 0.25, low ? 0.6 : 0.3);
  }

  // ---- vamana guntalu: the board on a mat on a low platform, under a canopy ----
  {
    const g = at.guntalu;
    const { s } = g;
    const P = (u, y, v) => [g.x + s * u, y, g.z + v];
    kit.add('box', lime, { p: P(0, 0.22, 0), s: [2.8, 0.44, 3.2] });
    kit.add('box', red, { p: P(0, 0.4, 0), s: [2.84, 0.06, 3.24] });
    kit.add('box', mat, { p: P(0, 0.46, 0), s: [2.2, 0.03, 2.6] });
    kit.add('box', wood, { p: P(0, 0.55, 0), s: [0.56, 0.14, 1.7] });
    for (let i = 0; i < 7; i++) for (const u of [-0.13, 0.13]) kit.add('cyl', pit, { p: P(u, 0.625, -0.66 + i * 0.22), s: [0.17, 0.01, 0.17] });
    for (const u of [-0.75, 0.75]) kit.add('sphere', red, { p: P(u, 0.56, 0), s: [0.7, 0.2, 0.7] });
    // a heap of tamarind seeds by the board, and the lamp
    for (let i = 0; i < 9; i++) kit.add('sphere', pit, { p: P(0.42 + (i % 3) * 0.07, 0.5 + Math.floor(i / 6) * 0.05, 0.95 + Math.floor((i % 6) / 3) * 0.07), s: 0.08 });
    kit.add('cyl', gold, { p: P(-0.9, 0.5, -1.2), s: [0.34, 0.08, 0.34] });
    kit.add('cyl', gold, { p: P(-0.9, 0.95, -1.2), s: [0.07, 0.85, 0.07] });
    kit.add('half', gold, { p: P(-0.9, 1.38, -1.2), r: [Math.PI, 0, 0], s: [0.3, 0.12, 0.3] });
    kit.add('sphere', lamp, { p: P(-0.9, 1.45, -1.2), s: [0.08, 0.14, 0.08] });
    for (const u of [-1.3, 1.3]) for (const v of [-1.5, 1.5]) kit.add('cyl', bamboo, { p: P(u, 1.5, v), s: [0.09, 3, 0.09] });
    for (let i = 0; i < 6; i++) kit.add('box', i % 2 ? cloth : red, { p: P(0, 3.02, -1.5 + (i + 0.5) * 0.5), s: [3, 0.05, 0.5] });
    hoarding(g, s, -1.5);
  }

  // ---- the auto at its stand: yellow over black, three wheels, one headlamp ----
  {
    const g = at.auto;
    const { s } = g;
    const P = (u, y, v) => [g.x + s * u, y, g.z + v];
    // (it stands along the street, its nose to +z)
    kit.add('box', black, { p: P(0, 0.7, -0.25), s: [1.3, 0.7, 2.1] });
    kit.add('box', black, { p: P(0, 0.72, 1.05), s: [0.95, 0.62, 0.6] });
    kit.add('half', black, { p: P(0, 0.7, 1.3), r: [Math.PI / 2, 0, 0], s: [0.95, 0.5, 0.62] });
    kit.add('box', yellow, { p: P(0, 1.08, -0.25), s: [1.34, 0.1, 2.14] });
    // the hood on its four stays, its back panel, the bench under it
    kit.add('box', yellow, { p: P(0, 1.92, -0.2), s: [1.36, 0.08, 2.3] });
    kit.add('half', yellow, { p: P(0, 1.94, -0.2), s: [1.36, 0.3, 2.3] });
    kit.add('box', yellow, { p: P(0, 1.5, -1.28), s: [1.3, 0.84, 0.06] });
    for (const u of [-0.62, 0.62]) for (const v of [-1.25, 0.72]) kit.add('cyl', black, { p: P(u, 1.5, v), s: [0.05, 0.84, 0.05] });
    kit.add('box', red, { p: P(0, 1.2, -0.85), s: [1.15, 0.18, 0.6] });
    kit.add('box', red, { p: P(0, 1.5, -1.18), s: [1.15, 0.5, 0.12] });
    kit.add('box', glass, { p: P(0, 1.5, 0.8), r: [-0.18, 0, 0], s: [1.2, 0.8, 0.04] });
    kit.add('sphere', lamp, { p: P(0, 0.98, 1.56), s: [0.24, 0.24, 0.12] });
    kit.add('cyl', tyre, { p: P(0, 0.26, 1.25), r: [0, 0, Math.PI / 2], s: [0.52, 0.16, 0.52] });
    for (const u of [-0.68, 0.68]) kit.add('cyl', tyre, { p: P(u, 0.26, -0.8), r: [0, 0, Math.PI / 2], s: [0.52, 0.16, 0.52] });
    // the meter on its bracket, its flag down
    kit.add('box', steel, { p: P(-0.5, 1.3, 0.62), s: [0.16, 0.2, 0.1] });
    kit.add('box', red, { p: P(-0.5, 1.44, 0.62), r: [0, 0, 0.9], s: [0.12, 0.04, 0.02] });
    hoarding(g, s, -1.9, 4.4);
  }

  // ---- the parrot astrologer: a mat, a cage, the cards, an umbrella ----
  {
    const g = at.josyam;
    const { s } = g;
    const P = (u, y, v) => [g.x + s * u, y, g.z + v];
    kit.add('box', red, { p: P(0, 0.02, 0), s: [1.7, 0.04, 1.9] });
    kit.add('box', mat, { p: P(0, 0.045, 0), s: [1.5, 0.02, 1.7] });
    // the cage: a floor, its bars, a domed top with a ring to carry it by
    kit.add('cyl', wood, { p: P(-0.3, 0.09, -0.4), s: [0.5, 0.06, 0.5] });
    const bars = low ? 8 : 14;
    for (let i = 0; i < bars; i++) {
      const a = (i / bars) * Math.PI * 2;
      kit.add('cyl', gold, { p: P(-0.3 + Math.cos(a) * 0.23, 0.32, -0.4 + Math.sin(a) * 0.23), s: [0.014, 0.42, 0.014] });
    }
    kit.add('ring', gold, { p: P(-0.3, 0.53, -0.4), r: [Math.PI / 2, 0, 0], s: 0.47 });
    kit.add('cone', gold, { p: P(-0.3, 0.63, -0.4), s: [0.5, 0.2, 0.5] });
    kit.add('ring', gold, { p: P(-0.3, 0.76, -0.4), s: 0.1 });
    // the parrot, out on the mat, over the cards
    kit.add('sphere', green, { p: P(0.2, 0.2, 0.05), r: [0, 0, s * 0.5], s: [0.13, 0.22, 0.13] });
    kit.add('sphere', green, { p: P(0.27, 0.33, 0.05), s: 0.11 });
    kit.add('cone', beak, { p: P(0.33, 0.32, 0.05), r: [0, 0, -s * 1.9], s: [0.05, 0.08, 0.05] });
    kit.add('cone', green, { p: P(0.08, 0.12, 0.05), r: [0, 0, s * 1.1], s: [0.07, 0.26, 0.04] });
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.2;
      kit.add('box', chalk, { p: P(0.5 + Math.cos(a) * 0.12, 0.062 + i * 0.001, 0.05 + Math.sin(a) * 0.6), r: [0, -s * a, 0], s: [0.2, 0.004, 0.12] });
    }
    // his umbrella, stuck in the ground behind the mat, and a brass pot for the coins
    kit.add('cyl', black, { p: P(-0.7, 1.05, 0.45), r: [0, 0, s * 0.14], s: [0.035, 2.1, 0.035] });
    kit.add('cone', black, { p: P(-0.55, 2.05, 0.45), r: [0, 0, s * 0.14], s: [1.9, 0.42, 1.9] });
    kit.add('sphere', gold, { p: P(0.35, 0.12, -0.6), s: [0.2, 0.16, 0.2] });
    for (const v of [-0.8, 0.8]) kit.add('cyl', bamboo, { p: P(-0.98, 1.45, v), s: [0.07, 2.9, 0.07] });
    board('josyam', P(-0.9, 2.6, 0), s, 2.2);
  }
}
