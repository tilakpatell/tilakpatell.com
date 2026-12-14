// The local observational foreground in the home sky. Distant generated
// galaxies and stars keep their own positions and their navigation targets.
import * as THREE from 'three';
import { catalogGalaxies, catalogStars } from './catalogDraw';
import { surveyGain } from './survey';

const PLATES = [
  { file: 'hyg', draw: catalogStars, stride: 7, high: 15167, ultra: 109400 },
  { file: 'ngc', draw: catalogGalaxies, stride: 9, high: 1731, ultra: 10008 },
];
// In this map's compressed space the edge of the photographic neighbourhood
// corresponds to Astra's 840 light-year survey transition.
const PC_PER_DRIFT = 840 / (3.26156 * 0.48);

export function createCatalogSky(level) {
  const group = new THREE.Group();
  group.name = 'Astra catalogues';
  const eye = { value: new THREE.Vector3() };
  const ratio = { value: 1 };
  const abort = new AbortController();
  const plates = PLATES.map((plate) => ({ ...plate, asked: false, start: 0, retry: 0, gain: { value: 0 } }));
  async function load(plate) {
    plate.asked = true;
    try {
      const response = await fetch('/astra/sky/' + plate.file + '-' + level + '.bin', { signal: abort.signal });
      if (!response.ok) throw new Error('Catalogue unavailable');
      const data = await response.arrayBuffer();
      if (abort.signal.aborted) return;
      if (data.byteLength !== plate[level] * plate.stride * 4) throw new Error('Incomplete catalogue');
      const drawn = plate.draw(new Float32Array(data), { uEye: eye, uRatio: ratio, uGain: plate.gain });
      plate.gain.value = 0;
      group.add(drawn);
      plate.start = performance.now();
    } catch {
      // The simulated sky remains live. Avoid asking every frame on failure.
      plate.retry = performance.now() + 60000;
      plate.asked = false;
    }
  }
  return {
    group,
    update(vantage, dpr) {
      if (abort.signal.aborted) return;
      const k = surveyGain(vantage);
      group.visible = k > 0;
      if (!group.visible) return;
      const [cx, , cz] = vantage.core;
      const bearing = Math.atan2(cz, cx);
      group.rotation.y = -bearing;
      const [x, y, z] = vantage.drift;
      const c = Math.cos(bearing), s = Math.sin(bearing);
      eye.value.set(c*x + s*z, y, -s*x + c*z).multiplyScalar(PC_PER_DRIFT);
      ratio.value = dpr;
      const now = performance.now();
      for (const plate of plates) {
        if (!plate.asked && now >= plate.retry) load(plate);
        plate.gain.value = k * THREE.MathUtils.smoothstep(now - plate.start, 0, 1000);
      }
    },
    dispose() {
      abort.abort();
      for (const obj of group.children) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
      group.clear();
    },
  };
}
