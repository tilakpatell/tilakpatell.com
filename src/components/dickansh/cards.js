// The stations' small painted things (a rate card, a board of today's shows,
// a ledger's page, a price tag, what's on a monitor): many to a station, so
// each station paints its own on one sheet and every card is a rectangle of
// it, all of them one draw.
//
// layout(cells, width) → { cells: name → { x, y, w, h }, height }: the cells
//   ({ name, w, h }, px) shelved left to right, top to bottom (pure)
// cards(list, { width, keep }) → { texture, quad(name, wide, tall?), ready }:
//   `list` is [{ name, w, h, paint(g, w, h) }]; quad() is that card as a
//   plane `wide` metres across (as tall as its picture is, unless told)
// say() and the Telugu face are ./signs.js's

import * as THREE from 'three';
import { anisotropyFor } from '../../lib/three/textures';
import { say } from './signs';

export const TELUGU = "'Noto Sans Telugu', 'Kohinoor Telugu', 'Telugu Sangam MN', 'Nirmala UI', Gautami, 'Lohit Telugu', sans-serif";
export const HAND = "'Bradley Hand', 'Segoe Print', 'Comic Sans MS', 'Chalkboard SE', cursive";
export const SANS = 'Tahoma, Verdana, Arial, sans-serif';
const GAP = 4; // px between cells: a card's edge never takes its neighbour's colour

export function layout(cells, width) {
  const out = {};
  let x = 0;
  let y = 0;
  let row = 0;
  for (const c of cells) {
    if (x > 0 && x + c.w > width) {
      x = 0;
      y += row + GAP;
      row = 0;
    }
    out[c.name] = { x, y, w: c.w, h: c.h };
    x += c.w + GAP;
    row = Math.max(row, c.h);
  }
  return { cells: out, height: y + row };
}

// the words of a line, fitted to a width: g.font is left set
export function fit(g, text, max, size, weight = 700, family = SANS) {
  let s = size;
  do {
    g.font = `${weight} ${s}px ${family}`;
    s -= 1;
  } while (g.measureText(text).width > max && s > 8);
}

// a line in Telugu where the device can draw it, else as spelt in Latin
export function write(g, line, x, y, { size = 32, max = 400, weight = 700, family = SANS } = {}) {
  const { text, family: face } = say(line);
  fit(g, text, max, size, weight, line.te && text === line.te ? face : family);
  g.fillText(text, x, y);
}

export function cards(list, { width = 1024, keep = (x) => x } = {}) {
  const { cells, height } = layout(list, width);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = 2 ** Math.ceil(Math.log2(Math.max(64, height)));
  const g = c.getContext('2d');
  const texture = keep(new THREE.CanvasTexture(c));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropyFor(8);
  const paint = () => {
    for (const cell of list) {
      const { x, y, w, h } = cells[cell.name];
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      cell.paint(g, w, h);
      g.restore();
    }
    texture.needsUpdate = true;
  };
  // (once with whatever faces are here, and again when the Telugu one is)
  paint();
  const ready =
    typeof document !== 'undefined' && document.fonts
      ? document.fonts
          .load(`700 32px ${TELUGU}`, 'టికెట్')
          .then(paint)
          .catch(() => {})
      : Promise.resolve();
  return {
    texture,
    ready,
    quad(name, wide, tall = null) {
      const { x, y, w, h } = cells[name];
      const geo = new THREE.PlaneGeometry(wide, tall ?? (wide * h) / w);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / c.width, 1 - (y + (1 - uv.getY(i)) * h) / c.height);
      return geo;
    },
  };
}
