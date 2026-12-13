// The red carpet at Granby Ct, as a runner: laid by its own UVs (across its
// width, and along it a repeat every width), a woven gold border down each
// side, the pile mottled the way a brushed carpet is, light and dark in
// patches a hand to a forearm across, so it reads as cloth from a walker's
// height and not one red, and down the middle, where the guests walk, the
// pile crushed flat: a shade lighter and smoother, its sheen up.
//
// runnerBands(width) → { border: [from, to], worn: [from, to] }: in metres from
//   the carpet's middle, where the border and the worn band lie (pure)
// carpetRunner({ width, size }) → { map, normalMap, roughnessMap }: the
//   pictures, `size` pixels a side, a tile `width` metres square

import * as THREE from 'three';
import { anisoFor } from './filtering';
import { reliefOf } from './surfaces';

const BORDER = 0.2; // metres: the woven band, each side
const MARGIN = 0.03; // metres: red outside it, to the edge (the brass edging sits there)
const WORN = 0.45; // metres either side of the middle: where the feet go

export function runnerBands(width) {
  const half = width / 2;
  const to = Math.max(0, half - MARGIN);
  const from = Math.max(0, to - BORDER);
  return { border: [from, to], worn: [0, Math.min(WORN, from)] };
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function carpetRunner({ width = 3.2, size = 512 } = {}) {
  const N = size;
  const px = N / width; // pixels a metre
  const { border, worn } = runnerBands(width);
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    return [c, c.getContext('2d', { willReadFrequently: true })];
  };
  const [cc, g] = mk(); // colour
  const [hc, h] = mk(); // height, for the relief
  const [rc, r] = mk(); // roughness (green)
  let seed = 11;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  // the red, and its height and roughness as they are off the path
  g.fillStyle = '#9c0d1b';
  g.fillRect(0, 0, N, N);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, N, N);
  r.fillStyle = 'rgb(0,224,0)';
  r.fillRect(0, 0, N, N);
  // the pile brushed in patches: soft blots light and dark, drawn again across the top and bottom
  // edges (the runner tiles along its length)
  for (let k = 0; k < 140; k++) {
    const [x, y, rr] = [rand() * N, rand() * N, (0.06 + rand() * 0.22) * px];
    const light = rand() < 0.5;
    for (const oy of [-N, 0, N]) {
      const blot = g.createRadialGradient(x, y + oy, 0, x, y + oy, rr);
      blot.addColorStop(0, light ? 'rgba(255,90,90,0.10)' : 'rgba(30,0,4,0.16)');
      blot.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = blot;
      g.fillRect(x - rr, y + oy - rr, rr * 2, rr * 2);
      const bump = h.createRadialGradient(x, y + oy, 0, x, y + oy, rr);
      bump.addColorStop(0, light ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)');
      bump.addColorStop(1, 'rgba(0,0,0,0)');
      h.fillStyle = bump;
      h.fillRect(x - rr, y + oy - rr, rr * 2, rr * 2);
    }
  }
  // the tufts: short strokes along the length, light and dark
  for (let k = 0; k < N * N * 0.35; k++) {
    const [x, y, l] = [rand() * N, rand() * N, 1 + rand() * 2.5];
    const v = rand() < 0.5;
    g.fillStyle = v ? `rgba(255,120,120,${0.04 + rand() * 0.08})` : `rgba(20,0,0,${0.06 + rand() * 0.1})`;
    g.fillRect(x, y, 1, l);
    h.fillStyle = v ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)';
    h.fillRect(x, y, 1, l);
  }
  // the worn path down the middle: crushed flat (less relief), a shade lighter, smoother
  const mid = N / 2;
  for (let x = 0; x < N; x++) {
    const d = Math.abs(x + 0.5 - mid) / px; // metres from the middle
    const k = 1 - smooth(worn[1] * 0.5, worn[1], d);
    if (k <= 0) continue;
    g.fillStyle = `rgba(214,70,78,${0.16 * k})`;
    g.fillRect(x, 0, 1, N);
    h.fillStyle = `rgba(128,128,128,${0.55 * k})`;
    h.fillRect(x, 0, 1, N);
    r.fillStyle = `rgba(0,150,0,${k})`;
    r.fillRect(x, 0, 1, N);
  }
  // the woven gold border each side: a gold ground, a red lozenge down it, the weave's threads across
  const motif = Math.max(2, Math.round((border[1] - border[0]) * px * 1.6)); // a lozenge's length, px
  for (const side of [-1, 1]) {
    const a = mid + side * border[0] * px;
    const b = mid + side * border[1] * px;
    const x0 = Math.min(a, b);
    const w = Math.abs(b - a);
    g.fillStyle = '#c99a3c';
    g.fillRect(x0, 0, w, N);
    // its edges, a darker line each side
    g.fillStyle = '#6e4a12';
    g.fillRect(x0, 0, Math.max(1, w * 0.08), N);
    g.fillRect(x0 + w - Math.max(1, w * 0.08), 0, Math.max(1, w * 0.08), N);
    // the lozenges, red with a gold heart (a whole number down the tile, so it joins)
    const n = Math.max(1, Math.round(N / motif));
    const step = N / n;
    for (let i = 0; i < n; i++) {
      const cy = (i + 0.5) * step;
      const cx = x0 + w / 2;
      g.fillStyle = '#7a0a16';
      g.beginPath();
      g.moveTo(cx, cy - step * 0.42);
      g.lineTo(cx + w * 0.3, cy);
      g.lineTo(cx, cy + step * 0.42);
      g.lineTo(cx - w * 0.3, cy);
      g.closePath();
      g.fill();
      g.fillStyle = '#e8bf5a';
      g.beginPath();
      g.arc(cx, cy, w * 0.07, 0, Math.PI * 2);
      g.fill();
    }
    // the weave: threads across the band, raised in the relief, catching light in the colour
    for (let y = 0; y < N; y += 2) {
      g.fillStyle = y % 4 ? 'rgba(255,230,160,0.10)' : 'rgba(60,30,0,0.12)';
      g.fillRect(x0, y, w, 1);
      h.fillStyle = y % 4 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
      h.fillRect(x0, y, w, 1);
    }
    // gold thread is smoother and a little metallic-bright: rougher than metal, smoother than pile
    r.fillStyle = 'rgb(0,120,0)';
    r.fillRect(x0, 0, w, N);
  }
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisoFor('ground');
    return t;
  };
  return { map: tex(cc, true), normalMap: reliefOf(hc, 2), roughnessMap: tex(rc, false) };
}
