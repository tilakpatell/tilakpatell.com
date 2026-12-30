// Dunder Mifflin Scranton, the world: the set, built full height to walk
// round in. The bullpen's cream walls and blue-grey carpet, the drop
// ceiling and its fluorescent troffers, windows with vertical blinds on the
// outside walls, the glass fronts of Michael's office and the conference
// room with their blinds half open, every desk dressed as its owner keeps
// it, reception's curved counter, the kitchen hallway, the restrooms, Ryan's
// closet, the annex and its break room, Darryl's office, the supply room,
// the stairwell, and the lobby with the lift and Vance Refrigeration across
// the hall. From the page's office kit (../kit.js, ../props.js), so the two
// offices are dressed alike.
//
// buildSet(kit, props) → { group, seats, chairs, lights, dwightStapler,
// jello, chiliPot, spill(at), bin, update(t, mood) }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { merge, plainFaces } from '../kit';
import { rng } from '../../../lib/texture';
import { CEILING, COPIER, COOLER, DOORS, FILES, FIRE_BIN, FRIDGE, LEAVES, P, PANES, roomAt, PLANTS, RECEPTION, ROOMS, SEATS, SHELVES, SOLID, STAIRWELL, U, VENDING, rect } from './layout';
import { BREAK_TABLES, CONFERENCE_TABLE, KITCHEN_COUNTER, KITCHEN_TABLE, STAFF } from '../layout';
import { buildWindows } from './windows';
import { bakeDaylight, daylightUV } from './daylight';
import { TILE_X, buildFixtures } from './fixtures';
import { makeFurnish } from './furnish';
import { buildRestrooms } from './restrooms';
import * as art from './art';
import { EXITS, FACE, OFF, PICTURES, PLATES, hang } from './signs';
import { sharpen } from '../../../lib/three/textures';
import { loadParkSkyline } from './backdrop';

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const texOf = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  sharpen(t);
  return t;
};

// ── painted textures ──────────────────────────────────────────────────────
// A recessed three-lamp troffer. The silver cross blades stay dark against
// the tubes' reflections, even where the white of a bare panel would clip.
function trofferLens() {
  const c = canvas(256, 128);
  const x = c.getContext('2d');
  const across = x.createLinearGradient(0, 0, 0, c.height);
  for (let i = 0; i < 3; i++) {
    for (const [position, colour] of [[0, '#565d60'], [0.09, '#a6afae'], [0.33, '#d0d8d5'], [0.45, '#f3f4ec'], [0.53, '#fffff7'], [0.64, '#d4dcd8'], [0.91, '#aab1ad'], [1, '#565d60']]) {
      across.addColorStop((i + position) / 3, colour);
    }
  }
  x.fillStyle = across;
  x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 8; i++) {
    const at = Math.round((i + 0.5) * c.width / 8);
    x.fillStyle = '#717a7c';
    x.fillRect(at, 0, 2, c.height);
    x.fillStyle = '#b6bfbb';
    x.fillRect(at + 2, 0, 1, c.height);
  }
  return texOf(c);
}

// the company's name, on the wall in the lobby and behind reception
function logoTex(dark = false) {
  const c = canvas(1024, 300);
  const x = c.getContext('2d');
  x.fillStyle = dark ? '#2b2e33' : '#f4f2ec';
  x.fillRect(0, 0, 1024, 300);
  // the two words side by side, measured so they never run into each other
  x.font = 'bold 128px Arial, Helvetica, sans-serif';
  x.textBaseline = 'alphabetic';
  const gap = 34;
  const a = x.measureText('DUNDER').width;
  const b = x.measureText('MIFFLIN').width;
  const k = Math.min(1, 940 / (a + gap + b));
  x.save();
  x.translate(512, 0);
  x.scale(k, 1);
  const left = -(a + gap + b) / 2;
  x.fillStyle = dark ? '#f4f2ec' : '#121212';
  x.fillText('DUNDER', left, 168);
  x.fillStyle = '#2a5ea8';
  x.fillText('MIFFLIN', left + a + gap, 168);
  x.restore();
  x.fillStyle = dark ? '#d8d6cf' : '#3a3a3a';
  x.textAlign = 'center';
  x.font = 'italic 40px Georgia, serif';
  x.fillText('Paper Company, Inc.', 512, 236);
  return texOf(c);
}
// (the lettering as big as fits: its lines stacked in the plate's height,
// the widest of them in its width, a margin all round)
function plateTex(lines, { bg = '#2a2c30', fg = '#e9e6dc', w = 512, h = 160, font = 'Arial, sans-serif' } = {}) {
  const c = canvas(w, h);
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.fillStyle = fg;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const scale = (i) => (i ? 0.55 : 1);
  const tall = lines.reduce((a, _, i) => a + scale(i) * 1.05, 0);
  let size = (h * 0.74) / tall;
  for (const [i, l] of lines.entries()) {
    x.font = `${i ? '' : 'bold '}${size * scale(i)}px ${font}`;
    size = Math.min(size, (size * (w * 0.86)) / Math.max(1, x.measureText(l).width));
  }
  let y = h / 2 - (tall * size) / 2;
  lines.forEach((l, i) => {
    x.font = `${i ? '' : 'bold '}${size * scale(i)}px ${font}`;
    y += (scale(i) * size * 1.05) / 2;
    x.fillText(l, w / 2, y);
    y += (scale(i) * size * 1.05) / 2;
  });
  return texOf(c);
}
// Pam's watercolour of the building: the low white office block, its lot and a tree
function paintingTex() {
  const c = canvas(512, 360);
  const x = c.getContext('2d');
  x.fillStyle = '#f3efe4';
  x.fillRect(0, 0, 512, 360);
  const wash = (col, a, f) => {
    x.globalAlpha = a;
    x.fillStyle = col;
    f();
    x.globalAlpha = 1;
  };
  wash('#9cc0dc', 0.55, () => x.fillRect(24, 20, 464, 170));
  wash('#d8d2c2', 0.9, () => x.fillRect(70, 120, 360, 120));
  wash('#5c6f86', 0.65, () => {
    for (let i = 0; i < 6; i++) x.fillRect(90 + i * 56, 150, 40, 26);
    for (let i = 0; i < 6; i++) x.fillRect(90 + i * 56, 196, 40, 26);
  });
  wash('#6f8f4f', 0.7, () => {
    x.beginPath();
    x.ellipse(440, 170, 42, 64, 0, 0, Math.PI * 2);
    x.fill();
  });
  wash('#8a8a86', 0.55, () => x.fillRect(24, 240, 464, 90));
  wash('#3a3a3a', 0.8, () => {
    x.font = 'bold 18px Arial';
    x.fillText('SCRANTON BUSINESS PARK', 150, 112);
  });
  x.strokeStyle = '#5a3b22';
  x.lineWidth = 22;
  x.strokeRect(0, 0, 512, 360);
  return texOf(c);
}
function whiteboardTex() {
  const c = canvas(512, 256);
  const x = c.getContext('2d');
  x.fillStyle = '#fbfbf8';
  x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#1d3f9a';
  x.font = 'bold 30px "Comic Sans MS", "Marker Felt", cursive';
  x.fillText('TODAY:', 26, 46);
  x.font = '26px "Comic Sans MS", "Marker Felt", cursive';
  ['1. Morale', '2. Fun', '3. Morale (again)', '4. Toby (NO)'].forEach((l, i) => x.fillText(l, 40, 92 + i * 38));
  x.fillStyle = '#c0282e';
  x.font = 'bold 26px "Comic Sans MS", cursive';
  x.fillText('Party Planning Cmte → 4pm', 250, 230);
  x.strokeStyle = '#9aa0a8';
  x.lineWidth = 10;
  x.strokeRect(0, 0, 512, 256);
  return texOf(c);
}
// the break room's machines, as on the set: a black snack machine with its
// glass front and rows of spirals, and a tall blue soda machine with its
// column of buttons
function vendingTex(drinks) {
  const c = canvas(256, 512);
  const x = c.getContext('2d');
  const r = rng(drinks ? 7 : 8);
  if (drinks) {
    const g = x.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#0f3d9c');
    g.addColorStop(0.55, '#1f63d6');
    g.addColorStop(1, '#0d2f7a');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 512);
    x.save();
    x.translate(118, 470);
    x.rotate(-Math.PI / 2);
    x.fillStyle = '#ffffff';
    x.font = 'bold italic 64px Arial, sans-serif';
    x.fillText('Ice Cold', 0, 0);
    x.font = 'bold 34px Arial, sans-serif';
    x.fillText('DRINKS', 40, 46);
    x.restore();
    x.fillStyle = '#1b1d22';
    x.fillRect(196, 0, 60, 512);
    for (let i = 0; i < 9; i++) {
      x.fillStyle = ['#e8eef7', '#f4d24a', '#e8eef7', '#d23a3a'][i % 4];
      x.fillRect(206, 40 + i * 30, 40, 22);
    }
    x.fillStyle = '#9aa3aa';
    x.fillRect(208, 330, 36, 60);
    x.fillStyle = '#0a0b0d';
    x.fillRect(206, 420, 40, 50);
  } else {
    x.fillStyle = '#16181c';
    x.fillRect(0, 0, 256, 512);
    x.fillStyle = '#20262c';
    x.fillRect(14, 20, 166, 380);
    const cols = ['#e8b23a', '#c0392b', '#f4e04d', '#3a6fb8', '#e67e22', '#2e9b4b', '#7d4a2a', '#d84f8f'];
    for (let row = 0; row < 6; row++) {
      for (let k = 0; k < 5; k++) {
        x.fillStyle = cols[Math.floor(r() * cols.length)];
        x.fillRect(22 + k * 31, 30 + row * 62, 24, 36);
        x.fillStyle = 'rgba(255,255,255,0.25)';
        x.fillRect(24 + k * 31, 32 + row * 62, 6, 30);
      }
      x.fillStyle = '#b9c0c7';
      x.fillRect(18, 72 + row * 62, 158, 4);
    }
    // the glass's sheen
    x.fillStyle = 'rgba(255,255,255,0.08)';
    x.beginPath();
    x.moveTo(14, 400);
    x.lineTo(110, 20);
    x.lineTo(150, 20);
    x.lineTo(54, 400);
    x.fill();
    x.fillStyle = '#c9ced3';
    x.fillRect(194, 40, 50, 150);
    x.fillStyle = '#3ad16a';
    x.fillRect(200, 48, 38, 14);
    x.fillStyle = '#20262c';
    for (let i = 0; i < 12; i++) x.fillRect(201 + (i % 3) * 13, 72 + Math.floor(i / 3) * 18, 9, 12);
    x.fillStyle = '#0a0b0d';
    x.fillRect(30, 430, 140, 48);
  }
  return texOf(c);
}
// a bankers box: white card, the green panel and its label, the hand hole
function storageTex() {
  const c = canvas(256, 192);
  const x = c.getContext('2d');
  x.fillStyle = '#f3f2ec';
  x.fillRect(0, 0, 256, 192);
  x.fillStyle = '#2f8a4a';
  x.beginPath();
  x.moveTo(0, 70);
  x.lineTo(256, 40);
  x.lineTo(256, 192);
  x.lineTo(0, 192);
  x.fill();
  x.fillStyle = '#ffffff';
  x.font = 'bold 26px Arial, sans-serif';
  x.fillText('STORAGE BOXES', 22, 120);
  x.font = '12px Arial, sans-serif';
  x.fillText('HEAVY DUTY · LETTER · LEGAL SIZE', 24, 142);
  x.fillStyle = '#4a4a46';
  x.beginPath();
  x.ellipse(128, 24, 34, 9, 0, 0, Math.PI * 2);
  x.fill();
  return texOf(c);
}
function boardTex() {
  const c = canvas(512, 320);
  const x = c.getContext('2d');
  x.fillStyle = '#b78b5a';
  x.fillRect(0, 0, 512, 320);
  for (let i = 0; i < 1600; i++) {
    x.fillStyle = `rgba(90,60,30,${Math.random() * 0.25})`;
    x.fillRect(Math.random() * 512, Math.random() * 320, 2, 2);
  }
  const notes = [
    ['#fffbe6', 'PARTY PLANNING', 'COMMITTEE', 'Meeting Thurs'],
    ['#e6f1ff', 'FUN RUN', 'Michael Scott’s', 'Rabies Awareness'],
    ['#ffeef0', 'LOST:', 'Cat figurine', 'see Angela'],
    ['#efffe6', 'Pretzel Day', 'is coming', '— Stanley'],
    ['#ffffff', 'SAFETY FIRST', 'Fire drill', 'procedures'],
  ];
  notes.forEach(([bg, a, b, d], i) => {
    const nx = 18 + (i % 3) * 165 + (i > 2 ? 80 : 0);
    const ny = 18 + Math.floor(i / 3) * 150;
    x.save();
    x.translate(nx + 70, ny + 60);
    x.rotate((i % 2 ? 1 : -1) * 0.04);
    x.fillStyle = bg;
    x.fillRect(-70, -60, 140, 120);
    x.fillStyle = '#c0282e';
    x.beginPath();
    x.arc(0, -52, 5, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#1b1b1b';
    x.textAlign = 'center';
    x.font = 'bold 15px Arial';
    x.fillText(a, 0, -20);
    x.font = '14px Arial';
    x.fillText(b, 0, 4);
    x.fillText(d, 0, 26);
    x.restore();
  });
  return texOf(c);
}

export async function buildSet(kit, props, { tier = 'high' } = {}) {
  const group = new THREE.Group();
  const own = [];
  const keep = (x) => (own.push(x), x);
  const add = (o, parent = group) => (parent.add(o), o);
  const mat = (o) => keep(new THREE.MeshStandardMaterial(o));
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, seg = 16, hs = 1, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, hs, open);
  const mesh = (geo, m, x = 0, y = 0, z = 0, parent = group) => {
    const o = new THREE.Mesh(keep(geo), m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    return add(o, parent);
  };
  const put = (geo, m, [x, y, z], { r, ry, cast = true, recv = true, parent = group, ro } = {}) => {
    const o = mesh(geo, m, x, y, z, parent);
    if (r) o.rotation.set(r[0], r[1], r[2]);
    else if (ry != null) o.rotation.y = ry;
    o.castShadow = cast;
    o.receiveShadow = recv;
    if (ro != null) o.renderOrder = ro;
    return o;
  };
  const place = (o, [x, y, z], { ry, s, parent = group } = {}) => {
    o.position.set(x, y, z);
    if (ry != null) o.rotation.y = ry;
    if (s != null) o.scale.multiplyScalar(s);
    return add(o, parent);
  };
  const W = (px, py) => P(px, py);
  const big = tier !== 'low';

  // The opening, viewed from inside, and the amount of blind over it.
  // Both the sill geometry and the daylight bake read the same openings.
  const openings = [
    [215, 12, 314, 12, 1, 'open'], [334, 12, 420, 12, 1, 'half'], [430, 12, 505, 12, 1, 'open'],
    [748, 12, 798, 12, 1, 'shut'], [815, 12, 915, 12, 1, 'open'], [926, 160, 926, 250, -1, 'half'],
    [926, 270, 926, 360, -1, 'open'], [161, 252, 161, 300, 1, 'shut'], [161, 312, 161, 372, 1, 'half'],
    [302, 376, 400, 376, -1, 'open'],
  ].map(([ax, az, bx, bz, room, blind]) => ({ a: W(ax, az), b: W(bx, bz), room, blind }));
  const daylight = keep(bakeDaylight(openings, { low: !big }));
  const bounce = keep(bakeDaylight(openings, { low: !big, bounce: true }));

  // ── floors ──
  const floorRect = (r, material, y = 0) => {
    const m = rect(r);
    const geo = new THREE.PlaneGeometry(m.w, m.d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * m.w, uv.getY(i) * m.d);
    geo.rotateX(-Math.PI / 2);
    daylightUV(geo, m.cx, m.cz);
    return put(geo, material, [m.cx, y, m.cz], { cast: false });
  };
  const surf = (name, extra) => kit.surface(name, 1, 1, 1.1, { lightMap: daylight, lightMapIntensity: 4, ...extra });
  const [carpet, tiles, lobbyTiles] = [surf('carpet', { color: 0xaeb8c8 }), surf('tiles', { color: 0xe6e1d4 }), surf('tiles', { color: 0xcfc8b8 })];
  for (const id of ['bullpen', 'michael', 'conference', 'annex', 'breakroom', 'darryl', 'supplies']) floorRect(ROOMS[id], carpet, id === 'bullpen' ? 0 : 0.002);
  for (const id of ['hallway', 'men', 'women']) floorRect(ROOMS[id], tiles, 0.004);
  floorRect(ROOMS.closet, carpet, 0.006);
  floorRect(ROOMS.lobby, lobbyTiles, 0.002);
  // the stairwell's landing: concrete, round the opening the stairs go down
  {
    const conc = mat({ color: 0x9a9a94, roughness: 0.9 });
    const [room, f] = [rect(ROOMS.stairs), STAIRWELL.flight];
    const [ox0, ox1, oz0, oz1] = [f.x - f.w / 2, f.x + f.w / 2, f.z - f.d / 2, f.z + f.d / 2];
    for (const [x0, z0, x1, z1] of [[room.x, oz1, room.x + room.w, room.z + room.d], [room.x, room.z, room.x + room.w, oz0], [room.x, oz0, ox0, oz1], [ox1, oz0, room.x + room.w, oz1]]) {
      if (x1 - x0 >= 0.01 && z1 - z0 >= 0.01) put(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), conc, [(x0 + x1) / 2, 0.002, (z0 + z1) / 2], { cast: false });
    }
  }
  // the strip by the west wall the plan leaves (by accounting)
  floorRect({ x: 142, y: 238, w: 19, h: 138 }, carpet, 0.001);

  // ── the drop ceiling ──
  // (one texture, one grid: the tiles are laid by the UVs in metres from
  // the building's origin, so the grid runs on unbroken from room to room,
  // and where a room's ceiling lies over the bullpen's the two are the same)
  // The scan has six tiles on each axis. Its seams follow the grid on
  // which the fixtures sit. Keep its low-relief stipple at grazing angles.
  const ceilMat = kit.surface('ceiling', 1, 1, 1, {
    color: 0xe5e1d7, normalScale: new THREE.Vector2(0.3, 0.3),
    lightMap: bounce, lightMapIntensity: 0.7,
  });
  for (const id of ['bullpen', 'michael', 'conference', 'hallway', 'men', 'women', 'annex', 'darryl', 'supplies', 'lobby', 'stairs']) {
    const m = rect(ROOMS[id]);
    const geo = new THREE.PlaneGeometry(m.w, m.d).rotateX(Math.PI / 2).translate(m.cx, CEILING, m.cz);
    const [pos, uv] = [geo.attributes.position, geo.attributes.uv];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (6 * TILE_X), pos.getZ(i) / (3 * TILE_X));
    daylightUV(geo);
    put(geo, ceilMat, [0, 0, 0], { cast: false });
  }
  // the fluorescent troffers, in the tile grid (./fixtures.js), and the
  // diffusers, grilles, sprinklers and smoke detectors round them
  const fixtures = buildFixtures({ T: 0.12 });
  add(fixtures.group);
  const troffers = fixtures.plan.troffers;
  const lights = troffers.map(([x, z]) => [x, CEILING - 0.2, z]);
  // one tube in the annex is on its way out
  const flickerAt = troffers.findIndex(([x, z]) => roomAt(x, z) === 'annex' && z > 0);
  let flicker = null;
  {
    const frameGeo = keep(box(1.2, 0.04, 0.6));
    const glowGeo = keep(new THREE.PlaneGeometry(1.12, 0.52).rotateX(Math.PI / 2));
    const frames = new THREE.InstancedMesh(frameGeo, kit.M.metal, troffers.length);
    const lens = keep(trofferLens());
    const diffuser = mat({ map: lens, emissive: 0xf6f8f0, emissiveMap: lens, emissiveIntensity: 2.4, roughness: 0.46 });
    const glows = new THREE.InstancedMesh(glowGeo, diffuser, troffers.length);
    const m4 = new THREE.Matrix4();
    troffers.forEach(([x, z], i) => {
      frames.setMatrixAt(i, m4.makeTranslation(x, CEILING - 0.02, z));
      // (the annex's tired tube is drawn on its own, below, so it can flicker)
      glows.setMatrixAt(i, i === flickerAt ? m4.makeScale(0, 0, 0) : m4.makeTranslation(x, CEILING - 0.045, z));
    });
    add(frames);
    add(glows);
    if (flickerAt >= 0) {
      const [x, z] = troffers[flickerAt];
      flicker = { index: flickerAt, material: keep(diffuser.clone()) };
      flicker.mesh = put(glowGeo, flicker.material, [x, CEILING - 0.045, z], { cast: false, recv: false });
    }
  }

  // ── walls: the cream drywall, full height, a dark skirting at their feet ──
  const T = 0.12;
  const wallGeos = [];
  const skirts = [];
  // (a run is carried half its thickness past each end, to close the corner
  // it meets, but not into a doorway: there it ended a hand into the
  // opening, past the frame)
  const doorEnds = DOORS.flatMap((d) => (d.along === 'x' ? [[d.x - d.w / 2, d.z], [d.x + d.w / 2, d.z]] : [[d.x, d.z - d.w / 2], [d.x, d.z + d.w / 2]]));
  const past = (x, z, thick) => (doorEnds.some(([a, b]) => Math.abs(a - x) < 1e-4 && Math.abs(b - z) < 1e-4) ? 0 : thick / 2);
  const run = ([x0, z0, x1, z1], y0 = 0, y1 = CEILING, list = wallGeos, thick = T) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    const [e0, e1] = [past(x0, z0, thick), past(x1, z1, thick)];
    const g = box(l + e0 + e1, y1 - y0, thick);
    if (Math.abs(x1 - x0) < 1e-6) g.rotateY(Math.PI / 2);
    // (its middle moved toward the end carried further)
    const k = (e1 - e0) / 2 / Math.max(l, 1e-6);
    g.translate((x0 + x1) / 2 + (x1 - x0) * k, (y0 + y1) / 2, (z0 + z1) / 2 + (z1 - z0) * k);
    if (list === wallGeos) {
      const [pos, normal] = [g.attributes.position, g.attributes.normal];
      for (let i = 0; i < pos.count; i++) {
        const along = Math.abs(normal.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i);
        g.attributes.uv.setXY(i, along, Math.abs(normal.getY(i)) > 0.5 ? pos.getZ(i) : pos.getY(i));
      }
    }
    list.push(g);
  };
  for (const r of SOLID) { run(r); run(r, 0, 0.1, skirts, T + 0.02); }
  // under and over the glass fronts: a knee wall and a soffit
  for (const r of PANES) { run(r, 0, 0.86); run(r, 2.1, CEILING); run(r, 0, 0.1, skirts, T + 0.02); }
  // over every doorway
  for (const d of DOORS) {
    const half = d.w / 2;
    run(d.along === 'x' ? [d.x - half, d.z, d.x + half, d.z] : [d.x, d.z - half, d.x, d.z + half], 2.12, CEILING);
  }
  const wallMat = kit.surface('wall', 1, 1, 1.5, { map: null, color: 0xe4d9c2, normalScale: new THREE.Vector2(0.45, 0.45), lightMap: bounce, lightMapIntensity: 1 });
  const walls = merge(wallGeos);
  daylightUV(walls);
  mesh(walls, wallMat);
  mesh(keep(merge(skirts)), mat({ color: 0x3b3a38, roughness: 0.7 }));
  // door frames: a painted steel frame through each doorway and a casing
  // round it on both faces of the wall, in the set's warm taupe (bare steel
  // caught the lights and read as a glowing outline)
  {
    const parts = [];
    const piece = (d, w, h, depth, along, y, out = 0) => {
      // a box w (along the wall) × h × depth (through it), `along` from the
      // doorway's middle, `out` off the wall's middle
      const g = box(w, h, depth);
      if (d.along === 'x') g.translate(d.x + along, y, d.z + out);
      else g.rotateY(Math.PI / 2).translate(d.x + out, y, d.z + along);
      parts.push(g);
    };
    for (const d of DOORS) {
      const half = d.w / 2;
      for (const s of [-1, 1]) {
        piece(d, 0.05, 2.12, T + 0.01, s * (half - 0.005), 1.06); // the jamb, in the opening
        for (const o of [-1, 1]) piece(d, 0.07, 2.17, 0.016, s * (half + 0.03), 1.085, o * (T / 2 + 0.008)); // the casing, each face
      }
      piece(d, d.w + 0.04, 0.05, T + 0.01, 0, 2.12); // the head
      for (const o of [-1, 1]) piece(d, d.w + 0.2, 0.07, 0.016, 0, 2.17, o * (T / 2 + 0.008)); // and its casing
    }
    put(keep(merge(parts)), mat({ color: 0x8c8274, roughness: 0.55, metalness: 0.25 }), [0, 0, 0], { cast: false });
  }

  // ── the doors, standing open (layout's LEAVES): oak veneer with a lever
  // handle each side, the supply room's and the stairwell's grey steel with
  // a kick plate and the stairwell's a narrow wired-glass window ──
  {
    const oak = kit.surface('wood', 1, 2.1, 1.1, { color: 0x9a8f80 });
    const [steel, plate, wired] = [mat({ color: 0x8b9096, roughness: 0.45, metalness: 0.35 }), mat({ color: 0xb9bcbf, roughness: 0.3, metalness: 0.9 }), mat({ color: 0x1b2026, roughness: 0.08, metalness: 0.2 })];
    for (const l of LEAVES) {
      mesh(box(l.w, 2.08, l.d), l.kind === 'steel' ? steel : oak, l.x, 1.04, l.z);
      // along the leaf, from the hinge, and out of each face
      const along = l.flat ? [-l.away, 0] : [0, l.swing];
      const out = l.flat ? [0, l.swing] : [1, 0];
      const hingeEnd = l.flat ? { x: l.hinge.x, z: l.z } : { x: l.x, z: l.hinge.z + l.swing * 0.06 };
      const p = (a, o, y) => [hingeEnd.x + along[0] * a + out[0] * o, y, hingeEnd.z + along[1] * a + out[1] * o];
      // its three hinges, on the jamb where it swings from
      for (const y of [0.22, 1.04, 1.86]) put(cyl(0.011, 0.011, 0.1, 10), kit.M.chrome, [l.hinge.x + (l.flat ? 0 : l.away * 0.008), y, l.hinge.z + l.swing * 0.066], { cast: false });
      for (const sd of l.flat ? [-1] : [-1, 1]) { // (flat against the wall, only one face shows)
        put(box(l.flat ? 0.12 : 0.02, 0.02, l.flat ? 0.02 : 0.12), kit.M.chrome, p(l.width - 0.13, sd * (0.024 + 0.022), 1.0), { cast: false });
        put(cyl(0.03, 0.03, 0.012, 14), kit.M.chrome, p(l.width - 0.07, sd * 0.03, 1.0), { r: [l.flat ? Math.PI / 2 : 0, 0, l.flat ? 0 : Math.PI / 2] });
        if (l.kind === 'steel') put(box(l.flat ? l.width - 0.06 : 0.004, 0.25, l.flat ? 0.004 : l.width - 0.06), plate, p(l.width / 2, sd * 0.026, 0.14), { cast: false });
        if (l.kind === 'steel' && l.flat === false && l.width > 0.6 && sd) put(box(0.004, 0.6, 0.12), wired, p(l.width - 0.22, sd * 0.026, 1.55), { cast: false });
      }
    }
  }

  // ── the glass fronts, and their blinds ──
  const glassMat = mat({ color: 0xd5e6f0, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, depthWrite: false });
  for (const [x0, z0, x1, z1] of PANES) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = Math.abs(x1 - x0) < 1e-6 ? Math.PI / 2 : 0;
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    put(new THREE.PlaneGeometry(len, 1.24), glassMat, [cx, 1.48, cz], { ry, cast: false, ro: 3 });
    put(box(len, 0.03, 0.16), kit.M.metal, [cx, 0.87, cz], { ry });
  }

  // ── windows in the outside walls, a view of the lot through each, and
  // the blinds in them and in the glass fronts (./windows.js) ──
  const park = keep(await loadParkSkyline(tier));
  const windows = buildWindows({ tier, park, windows: openings, panes: PANES, T });
  add(windows.group);

  // ── the signs, plates and pictures on the walls, where ./signs.js hangs
  // them (and its test holds each to a wall) ──
  const hung = (t, extra = 0) => {
    const h = hang(t);
    const d = T / 2 + OFF + extra;
    return [h.x + h.out.x * d, t.y, h.z + h.out.z * d];
  };
  const onWall = (t, tex, extra = {}, off = 0) => put(new THREE.PlaneGeometry(t.w, t.h), mat({ map: tex, roughness: 0.6, ...extra }), hung(t, off), { ry: FACE[t.face], cast: false });
  // framed: a frame standing off the wall, the picture in it
  const framed = (t, tex) => {
    put(box(t.w + 0.05, t.h + 0.05, 0.022), mat({ color: t.frame, roughness: 0.4, metalness: t.frame === 0xb8933f ? 0.8 : 0.1 }), hung(t, 0.011 - OFF), { ry: FACE[t.face], cast: false });
    put(new THREE.PlaneGeometry(t.w, t.h), mat({ map: tex, roughness: 0.25 }), hung(t, 0.0235 - OFF), { ry: FACE[t.face], cast: false });
  };
  // a plate: a thin brushed-metal back, the lettering on its face (its
  // texture as wide as the plate is, so the letters keep their shape)
  const plateBack = mat({ color: 0x9a9ea3, roughness: 0.35, metalness: 0.8 });
  const plate = (t, tex, extra = {}) => {
    put(box(t.w + 0.016, t.h + 0.016, 0.008), plateBack, hung(t, 0.004 - OFF), { ry: FACE[t.face], cast: false });
    return onWall(t, tex, extra, 0.0085);
  };
  for (const t of PLATES) {
    const tex = keep(plateTex(t.lines, { w: 512, h: Math.max(64, Math.round((512 * t.h) / t.w)), ...(t.bg ? { bg: t.bg, fg: t.fg } : {}), ...(t.font ? { font: t.font } : {}) }));
    const glow = t.glow ? { emissive: t.glow, emissiveMap: tex, emissiveIntensity: 0.3 } : {};
    (t.painted ? onWall : plate)(t, tex, glow);
  }
  for (const t of EXITS) {
    const tex = keep(plateTex(['EXIT'], { bg: '#0e3d1c', fg: '#6dff8f', w: 256, h: Math.round((256 * t.h) / t.w), size: 70 }));
    put(box(t.w + 0.03, t.h + 0.03, 0.05), kit.M.plasticLight ?? plateBack, hung(t, 0.025 - OFF), { ry: FACE[t.face], cast: false });
    onWall(t, tex, { emissive: 0x3dff6a, emissiveMap: tex, emissiveIntensity: 0.9 }, 0.052);
  }
  const PICTURE = { teamwork: () => texOf(art.teamwork()), success: () => texOf(art.success()), persistence: () => texOf(art.persistence()), directory: () => texOf(art.directory()), kitchenSign: () => texOf(art.kitchenSign()) };
  const CERTIFICATES = {
    'cert-achievement': ['Certificate of Achievement', ['Michael Gary Scott', 'Regional Manager of the Year', 'Northeastern Pennsylvania']],
    'cert-boss': ['World’s Best Boss', ['Awarded to Michael Scott', 'by Michael Scott', '(it counts)']],
  };
  for (const t of PICTURES) {
    if (t.kind === 'logo') onWall(t, keep(logoTex(t.id === 'logo-lobby')));
    else if (t.kind === 'painting') framed({ ...t, frame: 0x6b5a44 }, keep(paintingTex()));
    else if (t.kind === 'board') onWall(t, keep(boardTex()));
    else if (t.kind === 'whiteboard') onWall(t, keep(whiteboardTex()));
    else if (t.kind === 'certificate') framed(t, keep(texOf(art.certificate(...CERTIFICATES[t.id]))));
    else if (PICTURE[t.kind]) framed(t, keep(PICTURE[t.kind]()));
    else if (t.kind === 'tv') {
      // the conference room's TV, on the wall
      put(box(t.w, t.h, t.depth), kit.M.plasticDark, hung(t, t.depth / 2 - OFF), { ry: FACE[t.face], cast: false });
      put(new THREE.PlaneGeometry(t.w - 0.07, t.h - 0.06), mat({ color: 0x0b0e14, roughness: 0.15, metalness: 0.2 }), hung(t, t.depth + 0.002 - OFF), { ry: FACE[t.face] });
    } else if (t.kind === 'clock') {
      const c = kit.model('clock');
      c.rotation.x = -Math.PI / 2;
      const holder = place(new THREE.Group(), hung(t, 0.08 - T / 2 - OFF), { ry: FACE[t.face] });
      holder.add(c);
    }
  }

  // Vance Refrigeration's door, across the hall from the suite (its sign's a plate)
  {
    const a = W(14, 50);
    put(box(0.06, 2.1, 0.95), mat({ color: 0x8a6b4a, roughness: 0.6 }), [a.x + 0.07, 1.05, a.z], { cast: false });
    put(new THREE.SphereGeometry(0.03, 10, 8), kit.M.chrome, [a.x + 0.12, 1.0, a.z + 0.36], { cast: false });
  }
  // the lift: brushed doors, its call buttons (the floor's over them, a plate)
  {
    const [a, b] = [W(70, 89), W(118, 89)];
    const doorMat = mat({ color: 0xb8bcc0, roughness: 0.28, metalness: 0.85 });
    for (const s of [-1, 1]) mesh(box((b.x - a.x) / 2 - 0.01, 2.1, 0.04), doorMat, (a.x + b.x) / 2 + (s * (b.x - a.x)) / 4, 1.05, a.z - 0.08);
    mesh(box(b.x - a.x + 0.16, 2.24, 0.03), kit.M.metal, (a.x + b.x) / 2, 1.12, a.z - 0.065);
    put(box(0.1, 0.22, 0.02), kit.M.metal, [b.x + 0.25, 1.15, a.z - 0.075], { cast: false });
    for (const dy of [-0.05, 0.05]) put(new THREE.CircleGeometry(0.022, 14), mat({ color: 0xfff2c4, emissive: 0xffd27a, emissiveIntensity: 0.8 }), [b.x + 0.25, 1.15 + dy, a.z - 0.088], { ry: Math.PI });
  }
  // the suite's door: glass in a brushed frame, held open into the lobby, a pull handle on it
  {
    const a = W(142, 40);
    const leaf = place(new THREE.Group(), [a.x - T / 2 - 0.02, 0, a.z + 0.03], { ry: Math.PI / 2 + 0.12 }); // (swung out against its stop, not quite flat to the wall)
    put(box(0.86, 2.02, 0.012), glassMat, [0.45, 1.05, 0], { parent: leaf, cast: false, ro: 3 });
    for (const [w, h, x, y] of [[0.92, 0.06, 0.45, 2.07], [0.92, 0.12, 0.45, 0.06], [0.04, 2.12, 0.02, 1.06], [0.04, 2.12, 0.88, 1.06]]) mesh(box(w, h, 0.04), kit.M.metal, x, y, 0, leaf);
    put(box(0.025, 0.42, 0.025), kit.M.chrome, [0.8, 1.05, 0.06], { parent: leaf, cast: false });
    for (const y of [0.88, 1.22]) put(box(0.025, 0.025, 0.06), kit.M.chrome, [0.8, y, 0.03], { parent: leaf, cast: false });
  }

  // ── desks, as the page's 3D office dresses them ──
  const NAMEPLATES = { michael: ['MICHAEL SCOTT', 'REGIONAL MANAGER'], dwight: ['DWIGHT K. SCHRUTE', 'ASST. TO THE REGIONAL MGR'], ryan: ['Ryan Howard', ''] };
  const seats = new Map(); // who → { group, chair }
  for (const s of SEATS) {
    const g = place(new THREE.Group(), [s.x, 0, s.z], { ry: s.turn });
    const [top, front, pedestals] = [0.76, s.depth / 2, s.exec ? 'both' : s.i % 2 ? 'left' : 'right'];
    g.add(kit.desk({ w: Math.round(s.width * 100) / 100, d: Math.round(s.depth * 100) / 100, pedestals, exec: s.exec }));
    place(kit.monitor(0), [0, top, -front + 0.2], { parent: g }); // (every one on the set shows the Intra-Office Digital Hub)
    place(kit.blotter(), [0, top, front - 0.2], { parent: g });
    place(kit.keyboard(), [-0.04, top + 0.004, front - 0.15], { parent: g });
    place(kit.phone(), [s.width / 2 - 0.2, top, -front + 0.25], { ry: -0.4, parent: g });
    place(kit.pencilCup(), [-s.width / 2 + 0.14, top, -front + 0.14], { parent: g });
    if (s.i % 3 === 0) place(kit.model('notepads'), [s.width / 2 - 0.3, top, front - 0.18], { s: 0.6, parent: g });
    if (s.i % 4 === 1 && big) place(kit.deskLamp(), [-s.width / 2 + 0.16, top, -front + 0.32], { parent: g });
    if (NAMEPLATES[s.who]) place(kit.nameplate(...NAMEPLATES[s.who]), [0.25, top, front - 0.06], { parent: g });
    const who = STAFF.find((x) => x.id === s.who);
    if (who && who.id !== 'jim' && who.id !== 'dwight') {
      const item = props.item(who.item);
      if (item) place(item, who.item === 'banjo' ? [s.width / 2 + 0.1, 0, 0] : [s.width / 2 - 0.42, top, 0.02], { parent: g });
    }
    // Jim's desk: a paper ball or two, the bin beside it
    if (s.who === 'jim') {
      for (let k = 0; k < 3; k++) place(kit.paperBall(k), [-0.2 + k * 0.13, top + 0.04, 0.05 - k * 0.04], { parent: g });
      place(kit.bin(), [s.width / 2 + 0.35, 0, 0.2], { parent: g });
    }
    const ch = place(kit.chair(), [0.1, 0, front + 0.34], { ry: Math.PI + ((s.i % 5) - 2) * 0.08, parent: g });
    seats.set(s.who ?? `desk${s.i}`, { group: g, chair: ch, top, front, width: s.width, depth: s.depth, i: s.i, who: s.who, exec: s.exec, pedestals });
  }

  // Dwight's desk: his stapler (for the Jell-O), his beets
  const dwight = seats.get('dwight');
  const stapler = place(kit.stapler(), [-dwight.width / 2 + 0.35, dwight.top, 0.05], { parent: dwight.group });
  place(kit.beet(), [dwight.width / 2 - 0.35, dwight.top, 0], { parent: dwight.group });
  const jelloOnDesk = place(kit.jello(), [stapler.position.x, stapler.position.y, stapler.position.z], { parent: dwight.group });
  jelloOnDesk.visible = false;
  // Michael's mug
  const mSeat = seats.get('michael');
  place(kit.mug(), [-mSeat.width / 2 + 0.4, mSeat.top, 0.1], { parent: mSeat.group });

  // what's on and under every desk (./furnish.js)
  const furnish = makeFurnish();
  furnish.dressDesks(seats);

  // ── reception: the curved counter, Erin's chair, the phone and Pam's jelly beans ──
  {
    place(kit.reception(), [RECEPTION.x, 0, RECEPTION.z], { ry: Math.PI * 0.82 });
    const ch = place(kit.chair(), [RECEPTION.chair.x, 0, RECEPTION.chair.z], { ry: RECEPTION.face });
    seats.set('erin', { group, chair: ch, top: 1.07 });
    place(kit.monitor(0), [RECEPTION.x - 0.22, 0.76, RECEPTION.z - 0.12], { ry: RECEPTION.face + Math.PI });
    put(box(1.3, 0.04, 0.6), kit.M.plasticLight, [RECEPTION.x - 0.25, 0.74, RECEPTION.z - 0.05], { ry: RECEPTION.face });
    place(kit.phone(), [RECEPTION.x + 0.35, 1.07, RECEPTION.z - 0.55]);
    // the jelly beans in a cut-glass bowl, and the counter's own nameplate
    const bowlPts = [[0.001, 0], [0.05, 0.004], [0.11, 0.05], [0.125, 0.075], [0.118, 0.078]].map(([x, y]) => new THREE.Vector2(x, y));
    put(new THREE.LatheGeometry(bowlPts, 28), mat({ color: 0xeef6ff, transparent: true, opacity: 0.38, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, depthWrite: false }), [RECEPTION.x - 0.12, 1.075, RECEPTION.z - 1.02], { cast: false, ro: 2 });
    {
      const r = rng(41);
      const cols = [0xe0503a, 0xf2c230, 0x3c9a3c, 0xf08ab0, 0x7a3fa0, 0xffffff, 0xff8a2a, 0x2a2a2a];
      const parts = Array.from({ length: 70 }, (_, i) => {
        const [a, d] = [r() * Math.PI * 2, Math.sqrt(r()) * 0.085];
        const g = new THREE.SphereGeometry(0.009, 6, 4).scale(1.5, 1, 1).rotateY(r() * 3).translate(Math.cos(a) * d, 0.012 + (0.085 - d) * 0.45 + r() * 0.01, Math.sin(a) * d);
        const col = new THREE.Color(cols[i % cols.length]);
        const n = g.attributes.position.count;
        const arr = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) col.toArray(arr, k * 3);
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        return g.toNonIndexed();
      });
      put(mergeGeometries(parts, false), mat({ vertexColors: true, roughness: 0.35 }), [RECEPTION.x - 0.12, 1.075, RECEPTION.z - 1.02], { cast: false });
      for (const g of parts) g.dispose();
    }
    place(kit.nameplate('RECEPTION', '', true), [RECEPTION.x + 0.26, 1.075, RECEPTION.z - 1.02], { ry: Math.atan2(0.26, -1.02) }); // (facing out, across the counter)
    place(kit.model('plant'), [RECEPTION.x + 0.8, 0, RECEPTION.z + 0.6], { s: 0.8 });
  }

  // ── Michael's office: the credenza with his Dundies, two chairs for visitors ──
  {
    const a = W(208, 64);
    mesh(box(0.45, 0.78, 44 * U), mat({ color: 0x5e2f20, roughness: 0.55 }), a.x + 0.22, 0.39, a.z + (44 * U) / 2);
    const [gold, plinthMat] = [mat({ color: 0xd8b04a, roughness: 0.25, metalness: 0.9 }), mat({ color: 0x151515, roughness: 0.5 })];
    for (let k = 0; k < 4; k++) {
      const z = a.z + 0.25 + k * 0.32;
      mesh(box(0.08, 0.04, 0.08), plinthMat, a.x + 0.2, 0.8, z);
      put(cyl(0.018, 0.026, 0.16, 8), gold, [a.x + 0.2, 0.9, z], { cast: false });
      put(new THREE.SphereGeometry(0.022, 10, 8), gold, [a.x + 0.2, 0.995, z], { cast: false });
    }
    for (const [px, py] of [[256, 92], [290, 92]]) { const at = W(px, py); place(kit.chair(), [at.x, 0, at.z], { ry: Math.PI }); }
    const pa = W(318, 20);
    place(kit.model('plant'), [pa.x, 0, pa.z], { s: 0.75 });
  }

  // ── the conference room: its long table, ten chairs, a bin by the window ──
  {
    const t = CONFERENCE_TABLE;
    const [c, len, dep] = [W(t.x + t.w / 2, t.y + t.h / 2), t.w * U, t.h * U];
    mesh(box(len, 0.045, dep), kit.surface('wood', len, dep, 1.2, { color: 0x8a5a3a }), c.x, 0.74, c.z);
    for (const sx of [-1, 1]) mesh(box(0.1, 0.72, dep * 0.55), kit.M.plasticDark, c.x + sx * (len / 2 - 0.5), 0.36, c.z);
    for (let k = 0; k < 5; k++)
      for (const sz of [-1, 1]) place(kit.chair(), [c.x - len / 2 + 0.45 + k * ((len - 0.9) / 4), 0, c.z + sz * (dep / 2 + 0.36)], { ry: sz > 0 ? Math.PI : 0 });
  }
  // the bins: Dwight's fire's, in the conference room, and one by the copier
  place(kit.bin(), [FIRE_BIN.x, 0, FIRE_BIN.z]);

  // ── the copier, the water cooler, the filing cabinets, the plants ──
  {
    place(furnish.copier(COPIER.w, COPIER.d), [COPIER.x, 0, COPIER.z]);
    place(furnish.waterCooler(), [COOLER.x, 0, COOLER.z], { ry: Math.PI / 2 }); // facing into the room, away from the wall
    const [fileMat, storeMat] = [mat({ color: 0xc7c4bb, roughness: 0.45, metalness: 0.3 }), mat({ map: keep(storageTex()), roughness: 0.85 })];
    // on top, as along the set's walls: a ream box and a row of green and white storage boxes
    const storeGeo = keep(plainFaces(box(0.32, 0.26, 0.4), [0, 1, 2, 3], 0.97, 0.97));
    for (const f of FILES) {
      mesh(box(f.w, 1.3, f.d), fileMat, f.x, 0.65, f.z);
      const [along, len] = [f.w > f.d, Math.max(f.w, f.d)];
      const ry = along ? 0 : Math.PI / 2;
      place(kit.paperBox(), [f.x + (along ? -len / 2 + 0.24 : 0), 1.435, f.z + (along ? 0 : -len / 2 + 0.24)], { ry });
      const n = Math.floor((len - 0.5) / 0.34);
      for (let k = 0; k < n; k++) {
        const o = -len / 2 + 0.52 + k * 0.34 + 0.16;
        put(storeGeo, storeMat, [f.x + (along ? o : 0), 1.43, f.z + (along ? 0 : o)], { ry: ry + (k % 2 ? 0.04 : -0.03) }); // (the labelled ends out into the room)
      }
    }
    PLANTS.forEach((p, k) => place(kit.model('plant'), [p.x, 0, p.z], { ry: k, s: 0.7 + (k % 3) * 0.12 }));
  }

  // ── the kitchen hallway: the counter, sink and microwave, the fridge, a round table ──
  {
    const k = KITCHEN_COUNTER;
    const [a, cw, cd] = [W(k.x, k.y), k.w * U, k.h * U];
    const [cab, tap] = [mat({ color: 0xe7e2d6, roughness: 0.6 }), mat({ color: 0xd8dadc, roughness: 0.15, metalness: 1 })];
    mesh(box(cw, 0.88, cd), cab, a.x + cw / 2, 0.44, a.z + cd / 2);
    mesh(box(cw + 0.04, 0.04, cd + 0.03), mat({ color: 0x8c8478, roughness: 0.35 }), a.x + cw / 2, 0.9, a.z + cd / 2);
    mesh(box(cw, 0.7, 0.34), cab, a.x + cw / 2, 1.85, a.z + 0.17); // the cupboards over it
    // the doors and handles on both, the microwave, the coffee maker
    place(furnish.cupboards(cw), [a.x + cw / 2, 0, a.z + cd]);
    place(furnish.microwave(), [a.x + cw - 0.36, 0.92, a.z + cd / 2 - 0.01]);
    place(furnish.coffeeMaker(), [a.x + 0.28, 0.92, a.z + cd / 2 - 0.02]);
    // the sink, set into the top, and its tap, plus paper towels and fridge
    put(box(0.5, 0.02, 0.3), mat({ color: 0x8e9196, roughness: 0.25, metalness: 0.9 }), [a.x + cw / 2, 0.915, a.z + cd / 2 + 0.01], { cast: false });
    mesh(cyl(0.014, 0.018, 0.24, 12), tap, a.x + cw / 2, 1.04, a.z + 0.06);
    put(cyl(0.011, 0.011, 0.16, 10), tap, [a.x + cw / 2, 1.15, a.z + 0.13], { r: [Math.PI / 2, 0, 0] });
    mesh(box(0.02, 0.02, 0.07), tap, a.x + cw / 2 + 0.05, 0.97, a.z + 0.07);
    put(cyl(0.055, 0.055, 0.26, 18), mat({ color: 0xf6f5f0, roughness: 0.95 }), [a.x + 0.62, 1.05, a.z + 0.08], { r: [0, 0, Math.PI / 2] });
    place(furnish.fridge(FRIDGE.w, FRIDGE.d), [FRIDGE.x, 0, FRIDGE.z]);
    // the kitchen's round table and chairs
    const [kt, r] = [W(KITCHEN_TABLE.x, KITCHEN_TABLE.y), KITCHEN_TABLE.r * U];
    mesh(cyl(r, r, 0.03, 32), kit.M.white, kt.x, 0.74, kt.z);
    mesh(cyl(0.04, 0.04, 0.72, 10), kit.M.plasticDark, kt.x, 0.36, kt.z);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + 0.4;
      place(kit.chair(), [kt.x + Math.sin(ang) * (r + 0.4), 0, kt.z + Math.cos(ang) * (r + 0.4)], { ry: ang + Math.PI });
    }
  }

  // ── the restrooms: stalls, a vanity and its mirror (./restrooms.js) ──
  buildRestrooms({ mesh, mat });

  // ── the break room: two vending machines, three tables ──
  {
    VENDING.forEach((v, k) => {
      const t = keep(vendingTex(k === 1));
      mesh(box(v.w, 1.85, v.d), mat({ color: k ? 0x15398a : 0x16181c, roughness: 0.45 }), v.x, 0.925, v.z);
      put(new THREE.PlaneGeometry(v.d * 0.96, 1.8), mat({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.3 }), [v.x + v.w / 2 + 0.005, 0.925, v.z], { ry: Math.PI / 2, cast: false });
    });
    // white laminate rounds on black pedestals, and grey stacking chairs on chrome sleds
    const stack = {
      frame: keep(merge([-1, 1].flatMap((sx) => [cyl(0.011, 0.011, 0.45, 6).translate(sx * 0.2, 0.225, 0.2), cyl(0.011, 0.011, 0.86, 6).translate(sx * 0.2, 0.43, -0.2), cyl(0.011, 0.011, 0.42, 6).rotateX(Math.PI / 2).translate(sx * 0.2, 0.01, 0)]))),
      seat: keep(merge([box(0.44, 0.05, 0.42).translate(0, 0.46, 0), box(0.42, 0.26, 0.04).rotateX(-0.1).translate(0, 0.74, -0.21)])),
    };
    const seatMat = mat({ color: 0x8d8a94, roughness: 0.85 });
    for (const [px, py] of BREAK_TABLES) {
      const c = W(px, py);
      for (const [rt, rb, h, seg, m, y] of [[0.45, 0.45, 0.03, 28, kit.M.white, 0.74], [0.04, 0.05, 0.72, 10, kit.M.plasticDark, 0.36], [0.26, 0.28, 0.03, 18, kit.M.plasticDark, 0.015]]) mesh(cyl(rt, rb, h, seg), m, c.x, y, c.z);
      for (let i = 0; i < 2; i++) {
        const ang = i * Math.PI + 0.6;
        const ch = place(new THREE.Group(), [c.x + Math.sin(ang) * 0.72, 0, c.z + Math.cos(ang) * 0.72], { ry: ang + Math.PI });
        ch.add(new THREE.Mesh(stack.frame, kit.M.chrome), new THREE.Mesh(stack.seat, seatMat));
        ch.traverse((o) => (o.castShadow = o.receiveShadow = true));
      }
    }
  }

  // ── the supply room: steel shelves stacked with boxes of paper ──
  {
    const steel = mat({ color: 0x8a8f96, roughness: 0.5, metalness: 0.6 });
    const boxes = [];
    for (const s of SHELVES) {
      for (const y of [0.05, 0.75, 1.45, 2.05]) put(box(s.w, 0.03, s.d), steel, [s.x, y, s.z], { cast: false });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.03, 2.1, 0.03), steel, [s.x + sx * (s.w / 2 - 0.02), 1.05, s.z + sz * (s.d / 2 - 0.02)], { cast: false });
      const along = s.w > s.d;
      const n = Math.floor((along ? s.w : s.d) / 0.46);
      for (const y of [0.065, 0.765, 1.465])
        for (let i = 0; i < n; i++) {
          if ((i * 7 + y * 10) % 5 < 1) continue;
          const off = -((along ? s.w : s.d) / 2) + 0.24 + i * 0.46;
          boxes.push([along ? s.x + off : s.x, y, along ? s.z : s.z + off, along ? 0 : Math.PI / 2]);
        }
    }
    const proto = kit.paperBox();
    const inst = new THREE.InstancedMesh(proto.geometry, proto.material, boxes.length);
    const [m4, q, one, v, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];
    boxes.forEach(([x, y, z, r], i) => inst.setMatrixAt(i, m4.compose(v.set(x, y + 0.135, z), q.setFromAxisAngle(up, r), one)));
    inst.castShadow = inst.receiveShadow = true;
    add(inst);
  }

  // ── the stairwell: down two flights from the landing, round a half
  // landing at the far end, into a concrete shaft; steel rails, yellow
  // nosings, a light on the ceiling, the floor's number on the wall ──
  {
    const f = STAIRWELL.flight;
    const [ox0, ox1, oz0, oz1, half, RISE, TREAD] = [f.x - f.w / 2, f.x + f.w / 2, f.z - f.d / 2, f.z + f.d / 2, f.d / 2, 0.17, 0.29];
    const n = Math.floor((f.w - 0.7) / TREAD); // steps in a flight
    const [conc, nosing, block] = [mat({ color: 0x8f8f8a, roughness: 0.88 }), mat({ color: 0xe0b52a, roughness: 0.6 }), mat({ color: 0xb9b5aa, roughness: 0.95 })];
    const [steps, noses] = [[], []];
    const addFlight = (xOf, noseDx, top0, z) => {
      for (let i = 0; i < n; i++) {
        const [x, top] = [xOf(i), top0 - RISE * (i + 1)];
        steps.push(box(TREAD, 0.6, half - 0.04).translate(x, top - 0.3, z));
        noses.push(box(0.05, 0.012, half - 0.06).translate(x + noseDx, top + 0.006, z));
      }
    };
    addFlight((i) => ox1 - TREAD * (i + 0.5), TREAD / 2 - 0.03, 0, oz1 - half / 2); // first flight down westward
    const [mid, landW] = [-RISE * (n + 1), ox1 - TREAD * n - ox0];
    steps.push(box(landW, 0.3, f.d - 0.04).translate(ox0 + landW / 2, mid - 0.15, f.z)); // half landing
    addFlight((i) => ox0 + landW + TREAD * (i + 0.5), -TREAD / 2 + 0.03, mid, oz0 + half / 2); // second flight back eastward
    mesh(keep(merge(steps)), conc);
    put(keep(merge(noses)), nosing, [0, 0, 0], { cast: false });
    // the shaft's walls, down from the landing's edge, and a dark floor far below
    const deep = mid * 2 - 0.6;
    const shaft = [[f.w, -deep, 0.1, f.x, oz0 - 0.05], [f.w, -deep, 0.1, f.x, oz1 + 0.05], [0.1, -deep, f.d, ox0 - 0.05, f.z], [0.1, -deep, f.d, ox1 + 0.05, f.z]].map(([w, h, d, x, z]) => box(w, h, d).translate(x, deep / 2, z));
    put(keep(merge(shaft)), block, [0, 0, 0], { cast: false });
    put(box(f.w, 0.02, f.d), mat({ color: 0x2a2a28, roughness: 1 }), [f.x, deep, f.z], { cast: false });
    put(box(f.w - landW, -mid + 0.1, 0.08), block, [(ox0 + landW + ox1) / 2, mid / 2 - 0.05, f.z], { cast: false }); // low block wall between flights
    // rails: round the opening but for the way in, and down the open side of each flight
    const rail = mat({ color: 0x3a3d42, roughness: 0.4, metalness: 0.7 });
    const bars = [];
    const xAxis = new THREE.Vector3(1, 0, 0);
    for (const [x0, z0, x1, z1, y0 = 0, y1 = 0] of [
      [ox0, oz0 - 0.02, ox1, oz0 - 0.02], // behind the opening
      [ox0 - 0.02, oz0, ox0 - 0.02, oz1], // the far end
      [ox0, oz1 + 0.02, ox1, oz1 + 0.02], // along the landing
      [ox1 + 0.02, oz0, ox1 + 0.02, f.z], // the near end, over the second flight
      [ox1 - 0.05, f.z, ox0 + landW, f.z, -RISE, mid], // down the first flight, on its open side
    ]) {
      const len = Math.hypot(x1 - x0, z1 - z0, y1 - y0);
      const dir = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize();
      bars.push(cyl(0.022, 0.022, len, 8).rotateZ(Math.PI / 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(xAxis, dir)).translate((x0 + x1) / 2, 0.98 + (y0 + y1) / 2, (z0 + z1) / 2));
      const posts = Math.max(1, Math.round(len / 0.9));
      for (let i = 0; i <= posts; i++) {
        const k = i / posts;
        bars.push(box(0.025, 0.98, 0.025).translate(x0 + (x1 - x0) * k, 0.49 + y0 + (y1 - y0) * k, z0 + (z1 - z0) * k));
      }
    }
    put(keep(merge(bars)), rail, [0, 0, 0], { cast: false });
    // a wrap-round light on the stairwell's high ceiling, and the emergency light over the door
    put(box(1.2, 0.08, 0.3), mat({ color: 0xffffff, emissive: 0xf2f6ff, emissiveIntensity: 2.4, roughness: 1 }), [f.x + 1.4, CEILING - 0.04, oz1 + 1.4], { cast: false });
    lights.push([f.x + 1.4, CEILING - 0.2, oz1 + 1.4]);
    const ep = P(703, 175);
    const em = put(box(0.34, 0.12, 0.08), mat({ color: 0xeeede6, roughness: 0.5 }), [ep.x, 2.55, ep.z - T / 2 - 0.04], { cast: false });
    const lampMat = mat({ color: 0xfff6dc, emissive: 0xfff2d0, emissiveIntensity: 0.6, roughness: 0.3 });
    for (const sx of [-1, 1]) put(new THREE.SphereGeometry(0.045, 12, 8), lampMat, [em.position.x + sx * 0.12, 2.5, em.position.z - 0.05], { cast: false });
  }

  // ── the props the jobs move about ──
  // the Jell-O, carried, and the chili pot
  const carried = add(new THREE.Group());
  const jelloCarry = kit.jello();
  jelloCarry.visible = false;
  carried.add(jelloCarry);
  const chiliStart = P(94, 70);
  const pot = place(new THREE.Group(), [chiliStart.x, 0, chiliStart.z]);
  {
    const steel = mat({ color: 0xb9bcc0, roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide });
    mesh(cyl(0.17, 0.15, 0.24, 24, 1, true), steel, 0, 0.12, 0, pot);
    mesh(cyl(0.15, 0.15, 0.01, 24), steel, 0, 0.005, 0, pot);
    mesh(cyl(0.16, 0.16, 0.02, 24), mat({ color: 0x7a2614, roughness: 0.6 }), 0, 0.2, 0, pot);
    for (const s of [-1, 1]) put(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), steel, [s * 0.19, 0.2, 0], { ry: s * (Math.PI / 2), parent: pot });
  }
  // chili on the carpet, wherever it went over
  const spills = [];
  const spill = (at) => spills.push(place(props.chiliSpill(), [at.x, 0.008, at.z], { ry: Math.random() * Math.PI * 2 }));
  return {
    group, seats, lights, jelloOnDesk, stapler, jelloCarry, carried, pot, potHome: chiliStart, spill,
    clearSpills() {
      for (const s of spills) s.removeFromParent();
      spills.length = 0;
    },
    windows, park, flicker,
    dispose() {
      windows.dispose();
      fixtures.dispose();
      furnish.dispose();
      for (const o of own) o.dispose?.();
    },
  };
}
