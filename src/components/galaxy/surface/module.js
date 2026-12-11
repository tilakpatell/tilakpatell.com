// A world's surface, the world module: ./scene.js (a scene written for
// lib/three/useScene) on the world runtime, through fromScene, at 1.5× at
// most as it always has (1,280 × 720 at most at Low, the floor). The galaxy hands over to it as the ship comes
// down through the air (pages/Galaxy.jsx), and it hands back as the ship
// climbs out (pages/GalaxySurface.jsx).

import { fromScene } from '../../../runtime/module';
import { device } from '../../../lib/device';
import { floorRatio } from '../../../lib/floorRatio';

const base = fromScene('galaxy-surface', (canvas, ctx) => import('./scene').then((m) => m.create(canvas, ctx)), {
  shading: 'nodes', // (everything it reaches is TSL: the twins, nodes/; the node renderer, on WebGPU or WebGL 2)
  mb: 19, // (WORLD_MB['/galaxy'], which counts its worlds' surfaces)
  sharpness: 'own', // (the pace's steps are the post's: lowerQuality)
});
function surfaceWithBudget(pixels) {
  return {
    ...base,
    get ratio() {
      if (typeof window === 'undefined') return 1.5;
      return floorRatio(1.5, { w: window.innerWidth, h: window.innerHeight, detail: device().detail, pixels });
    },
  };
}

const surface = surfaceWithBudget();
// Software rasterizes the desert, its graded sky and bloom on the CPU. Cap
// their drawing buffer at 640 × 400 pixels; labels and controls stay native.
const softwareDesert = surfaceWithBudget(640 * 400);
export function usesSoftwareRaster(site, caps = device()) {
  return Boolean(site?.softwareRaster && caps.detail === 'low' && caps.why.includes('software'));
}
export function surfaceFor(site, caps = device()) {
  return usesSoftwareRaster(site, caps) ? softwareDesert : surface;
}

export default surface;
