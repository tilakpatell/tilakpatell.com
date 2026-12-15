// A sheet of original luminous glass. Eight instruments and their nameplates
// share a single upload. Drawing the scales in the final texels keeps the
// lettering sharp up close without asking a tablet to hold the full sheet.
import * as THREE from 'three';
import { texScale } from '../../../lib/detail';
import { budget } from '../../../lib/device';
import { COMPARTMENTS } from './destroyer';

const displays = {
  briefing: '#7edfff',
  navigation: '#8ffbdb',
  quarters: '#ffd28c',
  barracks: '#ffc38a',
  mess: '#ffb077',
  medbay: '#77f6ed',
  comms: '#88cfff',
  engineering: '#ff9268',
};

const CELL = 1024;
const WIDTH = 4 * CELL;
const HEIGHT = 2 * CELL;
const tiles = COMPARTMENTS.map((room) => room.id);
const circle = Math.PI * 2;

export function displayUV(id, kind = 'screen') {
  const i = tiles.indexOf(id);
  const x = (i % 4) * CELL;
  const y = Math.floor(i / 4) * CELL;
  const [top, height] = kind === 'sign' ? [0, 160] : kind === 'keys' ? [800, 224] : [160, 640];
  return [(x + 7) / WIDTH, 1 - (y + top + height - 7) / HEIGHT, (x + CELL - 7) / WIDTH, 1 - (y + top + 7) / HEIGHT];
}

function drawCell(ctx, id, i) {
  const { name } = COMPARTMENTS[i];
  const tint = displays[id];
  const white = '#eaf4fe';
  const red = '#ff4e34';
  const panel = '#101720';
  const block = (colour, x, y, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  const label = (text, x, y, size, colour = white) => {
    ctx.fillStyle = colour;
    ctx.font = 'bold ' + size + 'px monospace';
    ctx.fillText(text, x, y);
  };
  const ring = (x, y, r, colour, w, a = 0, b = circle) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(x, y, r, a, b);
    ctx.stroke();
  };
  const line = (points, colour, w) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
  };
  // A recessed plaque above the travelling leaf. The left stamp and the
  // index on the console agree even when all the doors stand open.
  block('#0b1016', 0, 0, CELL, CELL);
  block(tint, 26, 22, 14, 116);
  label('0' + (i + 1), 67, 111, 82, tint);
  label(name.toUpperCase(), 208, 104, 65);
  for (let j = 0; j < 3; j++) block(white, 927 + j * 24, 56, 11, 48);
  ctx.translate(0, 160);
  // The barracks have no monitor. That patch of the sheet is the light
  // shining through the recovery tank's fluid, unrolled round the tube.
  if (id === 'barracks') {
    const bath = ctx.createLinearGradient(0, 0, 0, 640);
    for (const [stop, colour] of [[0, '#073e4c'], [0.08, '#39acbf'], [0.37, '#167588'], [0.68, '#0a4f5b'], [0.91, '#1b97ae'], [1, '#a5fcff']]) bath.addColorStop(stop, colour);
    block(bath, 0, 0, 1024, 640);
    for (let k = 0; k < 6; k++) {
      const x = (k + 0.5) * 1024 / 6;
      const shaft = ctx.createLinearGradient(x - 72, 0, x + 72, 0);
      shaft.addColorStop(0, '#03242900');
      shaft.addColorStop(0.44, '#022931ba');
      shaft.addColorStop(0.56, '#022931ba');
      shaft.addColorStop(1, '#03242900');
      block(shaft, x - 72, 0, 144, 640);
      for (let n = 0; n < 42; n++) {
        const p = (Math.sin(17.4 * n + k) * 26) + x + 58;
        const q = (Math.sin(87.7 * n + 3 * k) * 279) + 321;
        ring(p, q, 1 + n % 4, '#b6f6ff7a', 1.6, 3.2, 5.7);
      }
      block('#dcfffb66', x - 56, 46, 2, 536);
      for (let j = 0; j <= 40; j++) block('#dcfffb9c', x - 55, 49 + 13.2 * j, j % 5 ? 8 : 17, 2);
    }
    return;
  }
  const matrix = ctx.createRadialGradient(359, 315, 30, 359, 315, 350);
  matrix.addColorStop(0, tint + '31');
  matrix.addColorStop(1, tint + '00');
  block(matrix, 12, 12, 999, 616);
  for (let j = 0; j < 14; j++) block(tint + '24', 52 + 46 * j, 42, 2, 554);
  for (let j = 0; j < 13; j++) block(tint + '24', 52, 42 + 46 * j, 600, 2);
  if (id === 'medbay' || id === 'comms') {
    for (let k = 0; k < 3; k++) {
      const signal = [];
      for (let j = 0; j < 576; j++) {
        const t = (j % 192) - 88;
        const pulse = Math.sin(t / 4) * Math.exp(-t * t / 119) + 0.19 * Math.exp(-((t - 39) ** 2) / 188);
        const wave = Math.sin(j / (k + 3)) * (0.51 + 0.39 * Math.cos(j / (11 + k)));
        signal.push([j + 64, 143 + k * 179 - 83 * (id === 'medbay' ? pulse : wave)]);
      }
      line(signal, k === 1 ? white : tint, 5);
    }
  } else if (id === 'engineering') {
    for (let k = 0; k < 3; k++) {
      const x = 155 + k * 193;
      ring(x, 210, 76, tint, 7, 2.2, 7);
      ring(x, 210, 54, red, 13, 5.8, 7);
      line([[x, 210], [x + 8 * k, 143]], white, 5);
      for (let j = 0; j < 15; j++) block(j < 3 + k ? '#273640' : tint, x - 57, 322 + 16 * j, 114, 9);
    }
  } else {
    for (let j = 0; j < 96; j++) {
      const a = j * circle / 96;
      const r = 269;
      const q = j % 8 ? 259 : 247;
      line([[349 + q * Math.cos(a), 317 + q * Math.sin(a)], [349 + r * Math.cos(a), 317 + r * Math.sin(a)]], tint, 3);
    }
    for (let k = 1; k <= 4; k++) ring(349, 317, k * 59, tint, 2);
    ring(349, 317, 218, tint, 8, i, i + 1.4);
    for (let j = 1; j <= 15; j++) {
      const a = j * 2.62 + i;
      const x = 349 + j * 15 * Math.cos(a);
      const y = 317 + j * 15 * Math.sin(a);
      ring(x, y, j % 4 ? 3 : 11, j % 4 ? white : red, 5);
      if (j % 4 === 0) line([[349, 317], [x, y]], tint, 3);
    }
  }
  block(panel, 696, 40, 288, 553);
  block(tint, 696, 40, 288, 5);
  label('D  /  0' + (i + 1), 726, 114, 44, tint);
  for (let j = 0; j < 8; j++) {
    const y = 151 + 51 * j;
    const n = Math.floor(Math.abs(Math.sin(i + 2.7 * j)) * 90 + 10);
    label(String(n), 730, y + 21, 25);
    for (let k = 0; k < 10; k++) block(k > n / 10 ? '#273640' : tint, 807 + 16 * k, y, 9, 20);
  }
  for (let y = 0; y < 640; y += 6) block('#00000026', 0, y, CELL, 2);
  // Square opaque keycaps, clear tell-tales and red keys in short groups.
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 21; k++) {
      const code = (k * 13 + row * 3 + i) % 16;
      const x = 34 + 46 * k;
      const y = 670 + row * 56;
      if (k === 4 || k === 15) continue;
      block(code < 2 ? red : code < 4 ? tint : code < 7 ? white : '#374049', x, y, 35, 39);
      block('#0b1016', x + 6, y + 9, 23, 4);
    }
  }
}

export function instrumentGlass() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const scale = texScale(WIDTH, { max: WIDTH });
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  tiles.forEach((id, i) => {
    ctx.save();
    ctx.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
    drawCell(ctx, id, i);
    ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'Command deck instruments';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = budget().aniso;
  return texture;
}

// All four headers face the junction. Their numbers match the plaques
// above the small doors. Keep the text stationary while the leaves part.
const headers = [
  ['cross-spur', 0, '07–08', 'COMMS   /   ENGINEERING', 'HANGAR'],
  ['cross-fore', -Math.PI / 2, '05–06', 'NAVIGATION   /   BRIEFING', 'FORWARD'],
  ['cross-lift', Math.PI, 'B4', 'BRIDGE   /   TRAINING', 'TURBOLIFT'],
  ['mid-cross', Math.PI / 2, '01–04', 'QUARTERS / MEDICAL / MESS', 'AFT'],
];

export function junctionSigns(group, doors) {
  if (typeof document === 'undefined') return [];
  const canvas = document.createElement('canvas');
  const scale = texScale(2048, { max: 2048 });
  canvas.width = 2048 * scale;
  canvas.height = 1024 * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.scale(scale, scale);
  const vertices = [], uv = [], indices = [];
  headers.forEach(([id, yaw, number, line, end], i) => {
    const d = doors.get(id);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const ink = i % 2 === 0 ? '#ffbb62' : '#97dbff';
    const fill = (c, x, y, w, h) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    fill('#0b0e13', 0, 0, 2048, 256);
    fill('#606771', 0, 8, 2048, 6);
    fill('#353c45', 0, 226, 2048, 14);
    fill('#181c22', 20, 24, 2008, 194);
    for (const x of [45, 1975]) {
      for (let j = 0; j < 3; j++) fill(j ? ink : '#fb532a', x, 48 + j * 54, 28, 40);
    }
    ctx.fillStyle = ink;
    ctx.font = 'bold 104px monospace';
    ctx.fillText(number, 112, 160);
    ctx.font = 'bold 70px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(end, 1920, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f1f7ff';
    ctx.font = 'bold 84px monospace';
    ctx.fillText(line, 966, 151, 996);
    ctx.textAlign = 'left';
    ctx.translate(0, 256);

    // A single draw on the four 26 cm-deep door frames. Inset the UVs
    // so a neighbouring header never bleeds in at a distance.
    for (const y of [0, 1]) for (const u of [0, 1]) {
      const x = (u - 0.5) * 2.12;
      vertices.push(d.x + 0.27 * sin + x * cos, 2.305 + 0.24 * y, d.z + 0.27 * cos - x * sin);
      uv.push(u, 1 - (i + 0.98 - 0.96 * y) / 4);
    }
    for (const j of [0, 1, 2, 2, 1, 3]) indices.push(i * 4 + j);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = budget().aniso;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, roughness: 0.36, metalness: 0.52 });
  const signs = new THREE.Mesh(geometry, material);
  signs.name = 'ship-junction-directions';
  signs.receiveShadow = true;
  group.add(signs);
  return [geometry, material, map];
}
