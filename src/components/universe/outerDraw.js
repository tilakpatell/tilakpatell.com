// The Solar System past Neptune, drawn in flight (outerSystem.js says where): the Kuiper belt and the scattered disc
// as mainBeltDraw.js's faint band of points, each a body at its place on its orbit, a thick ring beyond Neptune from
// afar and nothing close in. The comet cloud, the Oort shell and the heliosphere no eye sees: they are the map's
// (chart), not drawn here.
//
// createOuterSystem(map, { tier, small, sunAt, dpr }) → { group, update(cam), dispose() }
// OUTER_POINTS: the band's points by level

import * as THREE from 'three';
import { bandPoints } from './mainBeltDraw';
import { sampleKuiper, sampleScattered } from './outerSystem';

export const OUTER_POINTS = Object.freeze({ low: 8000, mid: 14000, high: 20000, ultra: 30000 });

export function createOuterSystem(map, { tier = 'high', small = false, sunAt, dpr = 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'outer-system';
  map.add(group);
  const n = small ? OUTER_POINTS.low : OUTER_POINTS[tier] ?? OUTER_POINTS.high;
  const scattered = Math.round(n * 0.2);
  const band = bandPoints([...sampleKuiper(n - scattered, 2006), ...sampleScattered(scattered, 2007)], sunAt);
  band.name = 'kuiper-band';
  band.material.uniforms.uDpr.value = dpr;
  group.add(band);
  return {
    group,
    update(cam) {
      band.material.uniforms.uCam.value.copy(cam);
    },
    dispose() {
      band.geometry.dispose();
      band.material.dispose();
      group.removeFromParent();
    },
  };
}
