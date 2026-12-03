// A hammerbeam roof (the Great Hall’s, under its enchanted ceiling): oak
// trusses standing on stone corbels, each a hammer beam out from the wall on
// a curved brace, a hammer post up from its end, the principal rafters to
// the ridge, a collar and the great arch brace under it, a pendant hanging
// from each hammer beam’s end. A truss is one geometry in the x–y plane,
// centred on the hall’s middle, for a room’s kit to stand at each bay.
//
//   beam(a, b, deep, thick) → geometry: a squared timber from a to b ([x, y]) in the plane
//   hammerbeam({ half, spring, peak, thick, drop, reach }) → geometry
//     half: the hall’s half-width; spring: the wall plate’s height; peak: the ridge’s;
//     drop: how far below the plate the wall post’s corbel sits; reach: the hammer beam’s length

import * as THREE from 'three';
import { join, sweep } from './stone';

export function beam(a, b, deep, thick) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const g = new THREE.BoxGeometry(len, deep, thick);
  g.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
  return g;
}

// a curved timber along a line of points, squared, chamfered on its soffit
function curved(path, deep, thick) {
  const c = Math.min(deep, thick) * 0.22;
  const g = sweep(path, [[-deep / 2, -thick / 2 + c], [-deep / 2 + c, -thick / 2], [deep / 2, -thick / 2], [deep / 2, thick / 2], [-deep / 2 + c, thick / 2], [-deep / 2, thick / 2 - c]]);
  return g;
}

export function hammerbeam({ half = 10, spring = 13, peak = 21, thick = 0.42, drop = 3.6, reach = 2.8 } = {}) {
  const parts = [];
  const rise = peak - spring;
  const rafterY = (x) => spring + rise * (1 - Math.abs(x) / half);
  const hx = half - reach; // the hammer beam’s end
  const collarY = spring + rise * 0.66;
  const collarX = half * (1 - (collarY - spring) / rise);
  for (const s of [-1, 1]) {
    const P = (x, y) => [s * x, y];
    // the wall post down to its corbel, the hammer beam, the post up from its end
    parts.push(beam(P(half - 0.22, spring - drop), P(half - 0.22, spring + 0.1), 0.44, thick));
    parts.push(beam(P(half, spring - 0.05), P(hx - 0.25, spring - 0.05), 0.5, thick * 1.05));
    parts.push(beam(P(hx, spring + 0.1), P(hx, rafterY(hx) - 0.1), 0.42, thick));
    // the brace under the hammer beam: a quarter of an ellipse from the corbel to the beam’s end
    const brace = [];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * (Math.PI / 2);
      brace.push(P(hx + 0.2 + (reach - 0.55) * Math.cos(t), spring - drop + 0.15 + (drop - 0.5) * Math.sin(t)));
    }
    parts.push(curved(brace, 0.34, thick * 0.8));
    // the principal rafter
    parts.push(beam(P(half, spring + 0.1), P(0, peak), 0.5, thick));
    // the arch brace: from the hammer post’s foot up under the collar, meeting its twin in a point
    const amax = 0.86 * (Math.PI / 2);
    const arch = [];
    const ax = hx - 0.2;
    const ay = spring + 0.25;
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * amax;
      arch.push(P((ax * (Math.cos(a) - Math.cos(amax))) / (1 - Math.cos(amax)), ay + ((collarY - 0.3 - ay) * Math.sin(a)) / Math.sin(amax)));
    }
    parts.push(curved(arch, 0.36, thick * 0.8));
    // the struts in the spandrel between the arch and the rafter
    for (const k of [0.3, 0.52, 0.72]) {
      const i = Math.round(k * 14);
      const [x, y] = arch[i];
      const top = rafterY(x) - 0.2;
      if (top - y > 0.5) parts.push(beam([x, y + 0.1], [x, top], 0.16, thick * 0.5));
    }
    // the pendant under the hammer beam’s end: a turned drop
    const drop_ = new THREE.LatheGeometry(
      [[0.0, -0.62], [0.07, -0.56], [0.13, -0.44], [0.09, -0.34], [0.12, -0.26], [0.17, -0.14], [0.17, 0], [0.2, 0.02]].map(([r, y]) => new THREE.Vector2(r, y)),
      8,
    );
    drop_.translate(s * (hx - 0.02), spring - 0.3, 0);
    parts.push(drop_);
  }
  // the collar, and the king post up from it to the ridge
  parts.push(beam([-collarX, collarY], [collarX, collarY], 0.42, thick));
  parts.push(beam([0, collarY], [0, peak - 0.1], 0.34, thick * 0.8));
  return join(parts);
}
