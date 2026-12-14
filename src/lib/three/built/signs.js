// What is written and drawn on a canvas for a built room: a lit sign’s
// picture, a line of text wrapped, and paint stencilled on a deck with its
// edges worn. The owner’s reference station’s (its tex.js’s signage
// helpers), as they were.
//
//   FONT_D, FONT_M: the display face and the mono, as canvas font stacks; fontsReady() → a promise, once the page has them
//   canvasTex(w, h, draw, { mips }) → a colour texture drawn once: draw(ctx, w, h)
//   wrapText(ctx, text, x, y, maxW, lineHeight) → the y after its last line
//   paintDecal(w, h, draw, wear = 0.55, seed = 5) → a texture of paint worn through by a seeded noise

import * as THREE from 'three';
import { makeCanvas } from '../../canvas';
import { noiseField } from './paint';

// (the reference’s two faces first, for a page that has them, its own check among them; then the site’s own, which
// the site ships with itself: nothing is fetched from a font service)
export const FONT_D = '"Chakra Petch", "Archivo Variable", Archivo, "Segoe UI", system-ui, sans-serif';
export const FONT_M = '"IBM Plex Mono", "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
// (a canvas paints with a face only once the page has it: asked for before the first sign is drawn)
export function fontsReady() {
  const fonts = typeof document === 'undefined' ? null : document.fonts;
  if (!fonts?.load) return Promise.resolve();
  return Promise.all([`700 40px ${FONT_D}`, `500 40px ${FONT_D}`, `500 28px ${FONT_M}`].map((f) => fonts.load(f).catch(() => null))).then(() => null);
}

let aniso = 8;
export const setAniso = (n) => {
  aniso = n;
};

export function canvasTex(w, h, draw, { mips = true } = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (!mips) {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
  }
  return t;
}

export function wrapText(ctx, text, x, y, maxW, lh) {
  let line = '';
  for (const w of text.split(' ')) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lh;
  }
  return y;
}

export function paintDecal(w, h, draw, wear = 0.55, seed = 5) {
  return canvasTex(w, h, (ctx) => {
    draw(ctx, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const nf = noiseField(512, seed, 8, 6);
    const nf2 = noiseField(512, seed + 1, 64, 3);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (!d[i + 3]) continue;
        const n = nf[(y & 511) * 512 + (x & 511)] * 0.65 + nf2[((y * 2) & 511) * 512 + ((x * 2) & 511)] * 0.35;
        const k = Math.max(0, Math.min(1, (n - (wear - 0.28)) / 0.22));
        d[i + 3] *= 0.25 + 0.75 * k;
      }
    ctx.putImageData(img, 0, 0);
  });
}
