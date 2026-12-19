// The map's mountains: a peak that stands up off the parchment as broken rock, not a
// cone. A cone welded, then each vertex pushed out and in by a ridged multifractal
// (nodes/fx/jaggedRockNode's rockHeight), cut into spurs round its axis and leant a little
// at the crown, its normals smoothed over the weld, so the lit side shows ridges and
// gullies the candle rakes across and no facet. Its snow cap is the same field laid over a
// smaller cone, so it lies on the same rock.
//
//   jaggedPeakGeometry(seed) → { peak, cap }   (the peak 2 tall, 0.95 across its foot at the origin; the cap's
//     at 1.4 to 2.0, both on the one shape per seed, so several seeds make a range that is never one mountain)

import * as THREE from 'three';
import { displaceJagged, rockHeight } from './nodes/fx/jaggedRockNode';

const TALL = 2;

function shaper(seed) {
  return (v) => {
    const t = Math.min(1, Math.max(0, v.y / TALL));
    const rough = rockHeight(v.x * 3.4 + seed * 7, v.y * 3.4, v.z * 3.4, { scale: 1, seed, octaves: 4, sharp: 1.4 });
    const a = Math.atan2(v.z, v.x);
    // spurs: ridges running down the flanks, one side steeper
    const spur = Math.abs(Math.sin(a * 2.5 + seed * 1.7 + t * 1.3));
    const k = (0.8 + 0.5 * spur) * (1 + (rough - 0.4) * 0.8 * (1 - 0.45 * t));
    v.x *= k;
    v.z *= k;
    // the crown leans, and the shoulders are ledged
    v.x += 0.16 * t * t * Math.cos(seed);
    v.z += 0.16 * t * t * Math.sin(seed);
    v.y += (rough - 0.4) * 0.2 * t + Math.sin(v.y * 9 + seed) * 0.02 * (1 - t);
  };
}

export function jaggedPeakGeometry(seed = 1) {
  const fn = shaper(seed);
  const strip = (g) => {
    // (the cone's normals and uvs differ across its seam, so they are dropped for the weld and found again smooth)
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    return g;
  };
  const peak = displaceJagged(strip(new THREE.ConeGeometry(0.95, TALL, 18, 14, true).translate(0, TALL / 2, 0)), fn);
  const cap = displaceJagged(strip(new THREE.ConeGeometry(0.46, 0.62, 18, 5, true).translate(0, 1.7, 0)), fn);
  return { peak, cap };
}
