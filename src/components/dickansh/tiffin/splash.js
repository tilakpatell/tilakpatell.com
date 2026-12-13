// The kitchen's backsplash over its worktops, painted in the Tiffin Room's
// own style (the HUD's, ./tiffin.css): a red-and-cream awning along the top
// with its scalloped edge, cream tiles under it with a saffron kolam diamond
// here and there, and a saffron stripe along the worktop, every edge in the
// same chocolate outline. One canvas a metre wide, repeated along each wall.
//
// splashMaterial() → a MeshStandardMaterial wearing it (null where there's no
//   document to paint on); splashGeo(len, h) → a plane len × h whose tiles
//   repeat once a metre along it.
// paintOver(mat) → paints the kitchen's walls (the same cream tiles, grouted,
//   a kolam diamond now and then) onto one of the house's materials, the
//   texture repeating over 0.6 m as ./house.js's boxes lay their UVs, with
//   the glaze's relief and gloss (./scans.js reliefOf); the texture, or null
//   where there's no document. (The floor is the terracotta scan now,
//   ./house.js's `kfloor`; it was a painted check.)
// Both are glazed tile under the room's light, not lit from inside: only a
// breath of their own colour as emissive, so the hood's lamps and the tube
// lights shade them and the steel in front reflects them.

import * as THREE from 'three';
import { reliefOf } from './scans';

const W = 512; // px a metre
const H = 320;
const INK = '#3b1d10';

function paint() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // the tiles
  const top = 84;
  const foot = H - 22;
  g.fillStyle = '#fff2d2';
  g.fillRect(0, top, W, foot - top);
  const tw = W / 8;
  const th = (foot - top) / 4;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 8; col++) {
      const x = col * tw;
      const y = top + row * th;
      // (a kolam diamond on every fifth tile, out of step row to row)
      if ((col + row * 3) % 5 === 0) {
        g.fillStyle = '#f2a51b';
        g.beginPath();
        g.moveTo(x + tw / 2, y + 8);
        g.lineTo(x + tw - 10, y + th / 2);
        g.lineTo(x + tw / 2, y + th - 8);
        g.lineTo(x + 10, y + th / 2);
        g.closePath();
        g.fill();
        g.fillStyle = '#fff2d2';
        g.beginPath();
        g.arc(x + tw / 2, y + th / 2, 5, 0, Math.PI * 2);
        g.fill();
      }
    }
  g.strokeStyle = '#d9bf94';
  g.lineWidth = 4;
  for (let col = 0; col <= 8; col++) {
    g.beginPath();
    g.moveTo(col * tw, top);
    g.lineTo(col * tw, foot);
    g.stroke();
  }
  for (let row = 1; row < 4; row++) {
    g.beginPath();
    g.moveTo(0, top + row * th);
    g.lineTo(W, top + row * th);
    g.stroke();
  }
  // the stripe along the worktop
  g.fillStyle = '#f2a51b';
  g.fillRect(0, foot, W, H - foot);
  g.fillStyle = INK;
  g.fillRect(0, foot - 3, W, 6);
  // the awning: red and cream stripes, scalloped along the bottom, outlined
  const sw = W / 8;
  const band = 54;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#fff6e2' : '#e2412f';
    g.fillRect(i * sw, 0, sw, band);
    g.beginPath();
    g.arc(i * sw + sw / 2, band, sw / 2, 0, Math.PI);
    g.fill();
  }
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.beginPath();
  for (let i = 0; i < 8; i++) g.arc(i * sw + sw / 2, band, sw / 2, Math.PI, 0, true);
  g.stroke();
  g.fillStyle = INK;
  g.fillRect(0, 0, W, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// the walls' tiles, 4 × 4 over the repeat
function paintTiles() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  const n = 4;
  const w = S / n;
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      const x = col * w;
      const y = row * w;
      g.fillStyle = '#fff4dc';
      g.fillRect(x, y, w, w);
      if ((col + row * 3) % 7 === 0) {
        g.fillStyle = '#f2a51b';
        g.beginPath();
        g.moveTo(x + w / 2, y + 12);
        g.lineTo(x + w - 12, y + w / 2);
        g.lineTo(x + w / 2, y + w - 12);
        g.lineTo(x + 12, y + w / 2);
        g.closePath();
        g.fill();
      }
    }
  g.strokeStyle = '#d9bf94';
  g.lineWidth = 4;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * w, 0);
    g.lineTo(i * w, S);
    g.moveTo(0, i * w);
    g.lineTo(S, i * w);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function paintOver(mat) {
  if (typeof document === 'undefined') return null;
  const map = paintTiles();
  mat.map = map;
  mat.emissiveMap = map;
  mat.color.set(0xffffff);
  mat.emissive.set(0xffffff);
  mat.emissiveIntensity = 0.05;
  mat.roughness = 1;
  // (the grout sunk on the same grid, each tile's edge eased: the glaze catches the tube lights)
  const relief = reliefOf(
    (g, w) => {
      g.strokeStyle = '#000';
      g.lineWidth = 5;
      for (let i = 0; i <= 4; i++) {
        g.beginPath();
        g.moveTo((i * w) / 4, 0);
        g.lineTo((i * w) / 4, w);
        g.moveTo(0, (i * w) / 4);
        g.lineTo(w, (i * w) / 4);
        g.stroke();
      }
    },
    [256, 256],
    { strength: 1.4, glaze: 0.14, grout: 0.9 },
  );
  if (relief) {
    mat.normalMap = relief.normal;
    mat.roughnessMap = relief.rough;
  }
  mat.needsUpdate = true;
  return map;
}

// the backsplash's relief: its tiles' grout and the stripe's edge sunk; the awning's cloth matt
function splashRelief() {
  const top = 84;
  const foot = H - 22;
  return reliefOf(
    (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, top); // (the awning: no glaze)
      g.lineWidth = 5;
      g.strokeStyle = '#000';
      const tw = W / 8;
      const th = (foot - top) / 4;
      for (let col = 0; col <= 8; col++) {
        g.beginPath();
        g.moveTo(col * tw, top);
        g.lineTo(col * tw, foot);
        g.stroke();
      }
      for (let row = 0; row <= 4; row++) {
        g.beginPath();
        g.moveTo(0, top + row * th);
        g.lineTo(W, top + row * th);
        g.stroke();
      }
    },
    [W, H],
    { strength: 1.6, glaze: 0.16, grout: 0.9 },
  );
}

export function splashMaterial() {
  if (typeof document === 'undefined') return null;
  const map = paint();
  const relief = splashRelief();
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.06, roughness: 1 });
  if (relief) {
    for (const t of [relief.normal, relief.rough]) t.wrapT = THREE.ClampToEdgeWrapping;
    m.normalMap = relief.normal;
    m.roughnessMap = relief.rough;
  }
  return m;
}

export function splashGeo(len, h) {
  const g = new THREE.PlaneGeometry(len, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len);
  return g;
}
