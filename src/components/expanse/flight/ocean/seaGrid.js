// The sea's sheet: one square grid, fine and even round its middle (the eye), each row and column
// past that a little wider than the last, out to the sheet's edge past the fog. The even middle
// follows the eye in whole cells, so its vertices never slide under a wave; further out a vertex
// reads the waves blurred to its own cell (`aCell`), so what it cannot hold never shimmers.
//
//   gridCoords(half, cell, size) → Float32Array(2 half + 1): a row's places, −size/2 … size/2
//   seaGrid(level, size) → THREE.PlaneGeometry of them, with `aCell`, each vertex's cell in metres
//   INNER: the share of the rows that are even

import * as THREE from 'three';

export const INNER = 0.35;

export function gridCoords(half, cell, size) {
  const inner = Math.round(half * INNER);
  const outer = half - inner;
  const need = size / 2 - inner * cell;
  // (the growth a row that takes the outer rows exactly to the edge: bisected, the sum only grows with it)
  const sum = (g) => (cell * g * (g ** outer - 1)) / (g - 1);
  let lo = 1 + 1e-9, hi = 4;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (sum(mid) < need) lo = mid; else hi = mid;
  }
  const g = (lo + hi) / 2;
  const coords = new Float32Array(2 * half + 1);
  let step = cell, at = 0;
  for (let i = 1; i <= half; i++) {
    step = i <= inner ? cell : step * g;
    at += step;
    coords[half + i] = at;
    coords[half - i] = -at;
  }
  coords[2 * half] = size / 2;
  coords[0] = -size / 2;
  return coords;
}

export function seaGrid(level, size) {
  const half = level.grid;
  const n = 2 * half + 1;
  const coords = gridCoords(half, level.cell, size);
  const stepAt = (i) => Math.max(coords[Math.min(n - 1, i + 1)] - coords[i], coords[i] - coords[Math.max(0, i - 1)]);
  const g = new THREE.PlaneGeometry(size, size, 2 * half, 2 * half);
  const { position, uv } = g.attributes;
  const cells = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const ix = i % n, iy = Math.floor(i / n);
    const x = coords[ix], y = coords[n - 1 - iy];
    position.setXY(i, x, y);
    uv.setXY(i, x / size + 0.5, y / size + 0.5);
    cells[i] = Math.max(stepAt(ix), stepAt(n - 1 - iy));
  }
  g.setAttribute('aCell', new THREE.BufferAttribute(cells, 1));
  return g;
}
