// What the gaming world's ground is painted with, point by point: four of the
// site's photo scans (src/lib/three/scans.js; Poly Haven, CC0), weighed at
// each point of the grid by its slope and by the zones' masks (the design:
// docs/superpowers/specs/2026-12-15-dot-matrix-gaming-world-design.md, "The
// ground"). Grass by default, rock where it is steep, gravel along a path,
// sand under water and on its banks, and a plaza what its zone's `surface.plaza`
// names. The weights always sum to one. ./draw.js puts them on the mesh.
//
// Pure: no three.js.
//
//   ROLES: the four scans, in the order of a point's weights
//   roleSlot(role) → its index (an unknown one is grass's)
//   slopeAt(grid, i, j) → degrees
//   splatGrid(grid, masks, registry) → Float32Array, four weights a point

import { lineDistance, smoothstep } from './carve.js';
import { outside } from '../zones/registry.js';

export const ROLES = Object.freeze(['grass', 'gravel', 'rock', 'sand']);
const STEEP = [26, 38]; // degrees: grass under the first, rock over the second

export const roleSlot = (role) => Math.max(0, ROLES.indexOf(role));

export function slopeAt({ n, step, heights }, i, j) {
  const h = (a, b) => heights[Math.min(n - 1, Math.max(0, b)) * n + Math.min(n - 1, Math.max(0, a))];
  const span = (a, b) => (Math.min(n - 1, b) - Math.max(0, a)) * step;
  const dx = (h(i + 1, j) - h(i - 1, j)) / span(i - 1, i + 1);
  const dz = (h(i, j + 1) - h(i, j - 1)) / span(j - 1, j + 1);
  return (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI;
}

// lay `w` of slot `s` over what is there, the rest scaled down to make room
function over(out, k, s, w) {
  if (w <= 0) return;
  for (let c = 0; c < 4; c++) out[k + c] *= 1 - w;
  out[k + s] += w;
}

export function splatGrid(grid, { plazas = [], paths = [], water = [] }, registry) {
  const { n, step, half } = grid;
  const out = new Float32Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 4;
      const x = i * step - half;
      const z = j * step - half;
      out[k] = 1;
      over(out, k, 2, smoothstep(STEEP[0], STEEP[1], slopeAt(grid, i, j)));
      for (const p of plazas) {
        const zone = registry.get(p.id);
        const role = zone?.surface.plaza;
        if (role) over(out, k, roleSlot(role), 1 - smoothstep(0, p.edge, outside({ centre: p.centre, plaza: p }, x, z)));
      }
      for (const path of paths) over(out, k, 1, 1 - smoothstep(path.width / 2, path.width / 2 + step, lineDistance(x, z, path.points).d));
      for (const pond of water) {
        const d = pond.shape === 'disc' ? Math.hypot(x - pond.centre[0], z - pond.centre[1]) - pond.radius : lineDistance(x, z, pond.points).d - pond.width / 2;
        over(out, k, 3, 1 - smoothstep(0, step * 2, d));
      }
    }
  return out;
}
