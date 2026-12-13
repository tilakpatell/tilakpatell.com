// The mansion’s façade, dressed: what ./mansion.js builds is the house’s
// shell (its walls, cornices, window frames, roofs and portico); this puts
// the life on it. Its render wears a real painted-plaster scan and its stone
// the house look’s sandstone (lib/three/core), its Mangalore tiles a relief;
// every window shows a room lit behind it, curtains drawn back, with glazing
// bars across the glass, stone jambs either side of it, louvred shutters
// beside it and a pediment over the first floor’s; gutters run under the
// eaves with pipes down the corners, chimneys stand up through the roofs;
// uplighters on the porch under the washes of colour, a lantern hung in the
// portico and the porch’s warm light, and the party’s floodlight on the
// front from the lawn. Placed by ./mansionfacadeplan.js.
//
// It adds to the party’s kit (./herokit.js), so its stone, frames and
// render are drawn in the draws those already have; new are the rooms, the
// shutters, the gutters and the pots, a draw each.
//
// dressFacade(kit, scene, { detail }) → { ready, dispose }
// wearPlaster(kit, materials, { detail }) the painted-plaster scan on these
//   materials (./granbyhorizon.js’s neighbours wear it too)

import * as THREE from 'three';
import { dress, wear } from '../../lib/three/core';
import { anisoFor } from './filtering';
import { paint } from './herokit';
import { cellOf } from './housekit';
import { CHIMNEYS, DOWNPIPES, GUTTERS, SHUTTER, UPLIGHTS, facadeWindows, shutters } from './mansionfacadeplan';
import { HOUSE, LEVEL } from './granbyplan';
import { reliefOf } from './surfaces';

// Poly Haven’s Painted Plaster Wall (CC0, public/hq/CREDITS.md): its 1K maps, or the 512 copies
const PLASTER = '/hq/tex/m64-plaster/';
const PLASTER_METRES = 2.5;

// (until the scan’s in, a picture at its middle brightness and a flat relief, so the shader the scan
// will be is made with the first frame, and the scan goes in later with no shader made again)
const flat = (r, g, b) => {
  const t = new THREE.DataTexture(Uint8Array.from([r, g, b, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
};

const scans = new WeakMap(); // kit → a promise of { map, normalMap, mean }
function plasterScan(kit, detail) {
  if (!scans.has(kit)) {
    const small = detail === 'low' || detail === 'mid';
    const loader = new THREE.TextureLoader();
    const get = (file, srgb) =>
      loader.loadAsync(PLASTER + file).then((t) => {
        kit.keep(t);
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = anisoFor('ground');
        return t;
      });
    scans.set(
      kit,
      Promise.all([get(small ? 'color-512.webp' : 'color.webp', true), detail === 'low' ? null : get(small ? 'normal-512.jpg' : 'normal.jpg', false)])
        .then(([map, normalMap]) => ({ map, normalMap, mean: meanOf(map) }))
        .catch(() => null),
    );
  }
  return scans.get(kit);
}
// the picture’s mean brightness, linear (the detail is the picture over it)
function meanOf(t) {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    g.drawImage(t.image, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += ((d[i] + d[i + 1] + d[i + 2]) / 765) ** 2.2;
    return sum / (d.length / 4);
  } catch {
    return 0.25;
  }
}

export function wearPlaster(kit, materials, { detail = 'high' } = {}) {
  const centre = 0.55;
  const standIn = { map: kit.keep(flat(...Array(3).fill(Math.round(255 * centre ** 2.2)))), normalMap: kit.keep(flat(128, 128, 255)) };
  const worn = materials.filter((m) => m && !m.userData.core);
  for (const m of worn) wear(m, standIn, { metres: PLASTER_METRES, strength: detail === 'low' ? 0.35 : 0.5, normal: 0.7, mean: centre });
  return plasterScan(kit, detail).then((scan) => {
    for (const m of worn) {
      const u = m.userData.core;
      if (!u) continue;
      if (!scan) {
        u.uCoreStrength.value = 0;
        u.uCoreNormalStrength.value = 0;
        continue;
      }
      u.uCoreMap.value = scan.map;
      u.uCoreMean.value = scan.mean;
      if (scan.normalMap) u.uCoreNormal.value = scan.normalMap;
      else u.uCoreNormalStrength.value = 0;
    }
  });
}

// ---- the pictures: the rooms behind the windows, and a shutter’s louvres ----

// four rooms, side by side, a window’s shape each (2:3): the drawing room’s
// chandelier, the study’s shelves, a bedroom’s lamp and picture, and a guest
// at the window; each with its curtains drawn back and a pelmet over them
const ROOM_W = 256;
const ROOM_H = 384;
const ROOMS = [
  { wall: ['#ffe2b0', '#d9945a'], curtain: ['#8a1020', '#c8303e'] },
  { wall: ['#ffeccc', '#c88a52'], curtain: ['#6a4a12', '#c8962e'] },
  { wall: ['#ffd7c2', '#c57a6a'], curtain: ['#2d4f6a', '#4d7fa0'] },
  { wall: ['#fff0d0', '#d6a060'], curtain: ['#5a1a4a', '#a8327e'] },
];
function roomsTexture() {
  return paint(ROOM_W * 4, ROOM_H, (g) => {
    ROOMS.forEach((room, k) => {
      const x0 = k * ROOM_W;
      g.save();
      g.translate(x0, 0);
      g.beginPath();
      g.rect(0, 0, ROOM_W, ROOM_H);
      g.clip();
      // the wall, lit from the ceiling
      const wall = g.createLinearGradient(0, 0, 0, ROOM_H);
      wall.addColorStop(0, room.wall[0]);
      wall.addColorStop(1, room.wall[1]);
      g.fillStyle = wall;
      g.fillRect(0, 0, ROOM_W, ROOM_H);
      const lamp = g.createRadialGradient(ROOM_W / 2, 30, 4, ROOM_W / 2, 60, 200);
      lamp.addColorStop(0, 'rgba(255, 250, 230, 0.95)');
      lamp.addColorStop(1, 'rgba(255, 230, 180, 0)');
      g.fillStyle = lamp;
      g.fillRect(0, 0, ROOM_W, ROOM_H);
      // the floor, and a skirting
      g.fillStyle = 'rgba(70, 30, 10, 0.55)';
      g.fillRect(0, ROOM_H * 0.84, ROOM_W, ROOM_H * 0.16);
      g.fillStyle = 'rgba(255, 255, 255, 0.35)';
      g.fillRect(0, ROOM_H * 0.83, ROOM_W, 4);
      // what's in the room, in shadow against the light
      g.fillStyle = 'rgba(60, 28, 12, 0.75)';
      g.strokeStyle = 'rgba(60, 28, 12, 0.75)';
      if (k === 0) {
        // a chandelier: a ring of lights on chains
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(128, 0);
        g.lineTo(128, 70);
        g.stroke();
        g.beginPath();
        g.ellipse(128, 92, 48, 14, 0, 0, Math.PI * 2);
        g.stroke();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          g.fillStyle = 'rgba(255, 252, 235, 1)';
          g.beginPath();
          g.arc(128 + Math.cos(a) * 48, 92 + Math.sin(a) * 14 - 6, 5, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = 'rgba(60, 28, 12, 0.75)';
        g.fillRect(70, 260, 116, 60); // (a sofa’s back)
      } else if (k === 1) {
        // shelves of books
        for (let s = 0; s < 5; s++) {
          const y = 110 + s * 48;
          g.fillRect(56, y + 40, 144, 6);
          for (let b = 0; b < 14; b++) {
            g.fillStyle = `hsla(${(b * 47 + s * 31) % 360}, 45%, 30%, 0.85)`;
            g.fillRect(60 + b * 10, y + 40 - (24 + ((b * 7 + s) % 3) * 6), 8, 24 + ((b * 7 + s) % 3) * 6);
          }
          g.fillStyle = 'rgba(60, 28, 12, 0.75)';
        }
      } else if (k === 2) {
        // a picture on the wall, a lamp on a table
        g.fillStyle = 'rgba(120, 70, 20, 0.85)';
        g.fillRect(78, 110, 100, 74);
        g.fillStyle = 'rgba(60, 90, 110, 0.85)';
        g.fillRect(86, 118, 84, 58);
        g.fillStyle = 'rgba(60, 28, 12, 0.75)';
        g.fillRect(90, 270, 76, 10);
        g.fillRect(124, 236, 8, 36);
        g.fillStyle = 'rgba(255, 240, 200, 1)';
        g.beginPath();
        g.moveTo(110, 238);
        g.lineTo(146, 238);
        g.lineTo(138, 212);
        g.lineTo(118, 212);
        g.fill();
      } else {
        // a guest at the window, looking down at the party
        g.beginPath();
        g.arc(128, 168, 26, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(70, ROOM_H);
        g.quadraticCurveTo(76, 210, 128, 200);
        g.quadraticCurveTo(180, 210, 186, ROOM_H);
        g.fill();
      }
      // the curtains, drawn back each side, their folds catching the light, a pelmet over them
      for (const side of [0, 1]) {
        const cw = 62;
        const cx = side ? ROOM_W - cw : 0;
        const c = g.createLinearGradient(cx, 0, cx + cw, 0);
        for (let i = 0; i <= 6; i++) c.addColorStop(i / 6, i % 2 ? room.curtain[1] : room.curtain[0]);
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(cx, 0);
        g.lineTo(cx + cw, 0);
        const tie = side ? cx + 10 : cx + cw - 10;
        g.quadraticCurveTo(side ? cx - 10 : cx + cw + 10, ROOM_H * 0.45, tie, ROOM_H * 0.62);
        g.lineTo(side ? ROOM_W : 0, ROOM_H);
        g.lineTo(cx, ROOM_H);
        g.fill();
      }
      g.fillStyle = ROOMS[k].curtain[0];
      g.fillRect(0, 0, ROOM_W, 22);
      g.fillStyle = 'rgba(255, 220, 140, 0.9)';
      g.fillRect(0, 20, ROOM_W, 3);
      g.restore();
    });
  });
}

// a louvred shutter: its stiles and rails, and the slats between, each lit on top and shaded under
function louvreTexture() {
  return paint(128, 512, (g, w, h) => {
    g.fillStyle = '#8a8a8a';
    g.fillRect(0, 0, w, h);
    const slats = 18;
    for (let i = 0; i < slats; i++) {
      const y = 28 + (i * (h - 56)) / slats;
      const s = (h - 56) / slats;
      const grad = g.createLinearGradient(0, y, 0, y + s);
      grad.addColorStop(0, '#d8d8d8');
      grad.addColorStop(0.6, '#9a9a9a');
      grad.addColorStop(1, '#2a2a2a');
      g.fillStyle = grad;
      g.fillRect(16, y, w - 32, s);
    }
    g.fillStyle = '#b4b4b4';
    g.fillRect(0, 0, 16, h);
    g.fillRect(w - 16, 0, 16, h);
    g.fillRect(0, 0, w, 28);
    g.fillRect(0, h - 28, w, 28);
    g.fillRect(0, h / 2 - 8, w, 16);
  });
}

// a pediment: a low triangle of stone, a metre across at its foot, facing +z
function pedimentGeometry() {
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 0.24)]);
  return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
}

export function dressFacade(kit, scene, { detail = 'high' } = {}) {
  const low = detail === 'low';
  const render = kit.mat('render', { color: 0xf2ece0, roughness: 0.75 });
  const stone = kit.mat('stone', { color: 0xc9bca4, roughness: 0.85 });
  const plinth = kit.mat('plinthStone', { color: 0x9c8f7a, roughness: 0.9 });
  const frame = kit.mat('frame', { color: 0x1d1714, roughness: 0.5 });
  const brass = kit.mat('brass', { color: 0xd9a441, metalness: 1, roughness: 0.25 });
  const tiles = kit.mat('roofTile', { color: 0xffffff, roughness: 0.8 });
  const lantern = kit.glow('lantern', 0xffc070, 3);
  const keep = (x) => kit.keep(x);

  // ---- what it’s made of: real plaster, real stone, the tiles in relief ----
  const jobs = [wearPlaster(kit, [render], { detail }), dress({ stone, plinthStone: plinth }, { stone: 'stone', plinthStone: 'stone' }, { keep: true, strength: 0.45 })];
  if (!low && tiles.map?.image) {
    tiles.normalMap = keep(reliefOf(tiles.map.image, 3));
    tiles.normalScale.set(1.2, 1.2);
    tiles.needsUpdate = true;
  }

  // ---- the windows ----
  const windows = facadeWindows();
  const rooms = kit.mat('rooms', new THREE.MeshBasicMaterial({ map: keep(roomsTexture()), toneMapped: false }));
  rooms.color.setScalar(1.35); // (lit from within, a little over white, so the world’s bloom takes it as it does a lit pane)
  const louvres = low ? null : keep(louvreTexture());
  const shutter = kit.mat('shutter', { color: 0x2f5a48, roughness: 0.7, ...(louvres ? { map: louvres, normalMap: keep(reliefOf(louvres.image, 4)) } : {}) });
  const pediment = keep(pedimentGeometry());
  const room = Array.from({ length: 4 }, (_, k) => keep(cellOf(new THREE.PlaneGeometry(1.6, 2.4), [k / 4, 0, (k + 1) / 4, 1])));
  // (a box on a window’s face: `a` along it from the window’s middle, `y` up, `off` out from the wall; size along, up, out)
  const at = (w, a, y, off, [len, h, deep]) => ({
    p: [w.x + w.ox * off + (w.ox ? 0 : a), w.y + y, w.z + w.oz * off + (w.ox ? a : 0)],
    s: w.ox ? [deep, h, len] : [len, h, deep],
  });
  const turn = (w) => (w.ox ? (w.ox > 0 ? Math.PI / 2 : -Math.PI / 2) : w.oz > 0 ? 0 : Math.PI);
  windows.forEach((w, n) => {
    // the room behind the glass, just in front of the lit pane ./mansion.js puts there
    kit.addGeo(room[(n * 7 + w.floor * 3) % 4], rooms, { p: [w.x + w.ox * 0.095, w.y, w.z + w.oz * 0.095], r: [0, turn(w), 0] });
    // the glazing bars: one up the middle, two across
    kit.add('box', frame, at(w, 0, 0, 0.11, [0.05, 2.4, 0.04]));
    if (!low) for (const y of [-0.45, 0.45]) kit.add('box', frame, at(w, 0, y, 0.11, [1.6, 0.05, 0.04]));
    // stone jambs either side of the frame, and over the first floor’s windows a pediment
    for (const s of [-1, 1]) kit.add('box', stone, at(w, s * 1.03, 0, 0.08, [0.14, 2.75, 0.18]));
    if (!low && w.floor === 1) kit.addGeo(pediment, stone, { p: [w.x + w.ox * 0.14, w.y + 1.62, w.z + w.oz * 0.14], r: [0, turn(w), 0], s: [2.5, 1.6, 0.26] });
  });
  for (const s of shutters(windows)) kit.add('box', shutter, { ...at(s, 0, 0, 0.06, [SHUTTER.w, SHUTTER.h, 0.05]) });

  // ---- the roofs: gutters under the eaves, pipes down the corners, chimneys up through them ----
  const gutter = kit.mat('gutter', { color: 0x3b3f44, metalness: 0.6, roughness: 0.45 });
  for (const { a, b } of GUTTERS) {
    const [x, y, z] = a.map((v, i) => (v + b[i]) / 2);
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
    kit.add('cyl', gutter, { p: [x, y, z], r: alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], s: [0.2, len, 0.2] });
  }
  for (const [x, z, top] of DOWNPIPES) kit.add('box', gutter, { p: [x, (top + LEVEL.ground) / 2, z], s: [0.12, top - LEVEL.ground, 0.12] });
  const pot = kit.mat('chimneyPot', { color: 0x9a4a2a, roughness: 0.85 });
  for (const c of CHIMNEYS) {
    const h = c.y1 - c.y0;
    kit.add('box', render, { p: [c.x, c.y0 + h / 2, c.z], s: [1.3, h, 0.95] });
    kit.add('box', stone, { p: [c.x, c.y1 - 0.55, c.z], s: [1.42, 0.14, 1.07] });
    kit.add('box', stone, { p: [c.x, c.y1 + 0.09, c.z], s: [1.55, 0.18, 1.2] });
    for (const s of [-1, 1]) kit.add('cyl', pot, { p: [c.x + s * 0.32, c.y1 + 0.45, c.z], s: [0.32, 0.55, 0.32] });
  }

  // ---- lit by the party: uplighters on the porch, a lantern in the portico, the porch’s light, the floodlight ----
  const lens = kit.glow('uplightLens', 0xfff0d8, 4);
  for (const [x, y, z] of UPLIGHTS) {
    kit.add('box', frame, { p: [x, y + 0.1, z], s: [0.34, 0.2, 0.34] });
    kit.add('box', lens, { p: [x, y + 0.21, z], s: [0.24, 0.02, 0.24] });
  }
  const F = HOUSE.front;
  kit.add('box', brass, { p: [0, 4.95, F + 2.2], s: [0.03, 0.8, 0.03] });
  kit.add('box', brass, { p: [0, 4.5, F + 2.2], s: [0.5, 0.08, 0.5] });
  kit.add('box', lantern, { p: [0, 4.2, F + 2.2], s: [0.38, 0.52, 0.38] });
  kit.add('cone', brass, { p: [0, 3.85, F + 2.2], s: [0.4, 0.2, 0.4], r: [Math.PI, 0, 0] });
  const lights = [];
  if (!low) {
    const porch = new THREE.PointLight(0xffb46a, 49, 16, 2);
    porch.position.set(0, 4, F + 2.4);
    // (wide and soft, from well out on the lawn, so it shows the plaster’s grain across the front without a hot spot;
    // both fall off as real lights do, set to be as strong where they land: the porch 4 m off, the front 38 m)
    const flood = new THREE.SpotLight(0xffd6c0, 3340, 80, 0.5, 1, 2);
    flood.position.set(0, 2, 6);
    flood.target.position.set(0, 7.5, F);
    lights.push(porch, flood, flood.target);
    scene.add(...lights);
  }

  return {
    ready: Promise.all(jobs).catch(() => {}),
    dispose() {
      for (const l of lights) l.removeFromParent();
    },
  };
}
