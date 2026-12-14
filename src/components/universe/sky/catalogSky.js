// The local observational foreground in the home sky. Distant generated
// galaxies and stars keep their own positions and their navigation targets.
import * as THREE from 'three';
import { device } from '../../../lib/device';
import { catalogGalaxies, catalogStars } from './catalogDraw';
import { catalogFrame } from './catalogFrame';
import { surveyGain } from './survey';

// Astra draws all 109,400 HYG stars and all 10,008 OpenNGC galaxies on every
// machine, each one draw. Mid and above take every star; the galaxies, a
// quad each, are whole on High and Ultra. Low, and a Mid browser that
// reports under 4 GB, keep the cut to magnitude 7.
const CUTS = { high: { hyg: 15167, ngc: 1731 }, ultra: { hyg: 109400, ngc: 10008 } };
const PLATES = [
  { file: 'hyg', draw: catalogStars, stride: 7, cut: { low: 'high', mid: 'ultra', high: 'ultra', ultra: 'ultra' } },
  { file: 'ngc', draw: catalogGalaxies, stride: 9, cut: { low: 'high', mid: 'high', high: 'ultra', ultra: 'ultra' } },
];

export function canCatalog(small, level, signals) {
  if (small || !PLATES[0].cut[level]) return false;
  const dev = signals ?? device();
  return !dev.phone && !dev.saveData;
}

export function createCatalogSky(level, signals) {
  const tight = level === 'mid' && (signals ?? device()).memory < 4; // (null, a browser that does not say, is not tight)
  const group = new THREE.Group();
  group.name = 'Astra catalogues';
  const eye = { value: new THREE.Vector3() };
  const ratio = { value: 1 };
  const abort = new AbortController();
  const plates = PLATES.map((plate) => ({ ...plate, cut: tight ? 'high' : plate.cut[level], asked: false, start: null, retry: 0, gain: { value: 0 } }));
  async function load(plate) {
    plate.asked = true;
    try {
      const response = await fetch('/astra/sky/' + plate.file + '-' + plate.cut + '.bin', { signal: abort.signal });
      if (!response.ok) throw new Error('Catalogue unavailable');
      const data = await response.arrayBuffer();
      if (abort.signal.aborted) return;
      if (data.byteLength !== CUTS[plate.cut][plate.file] * plate.stride * 4) throw new Error('Incomplete catalogue');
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
      if (abort.signal.aborted) return 0;
      const k = surveyGain(vantage);
      group.visible = k > 0;
      if (!group.visible) return 0;
      const { bearing, eye: offset } = catalogFrame(vantage);
      group.rotation.y = -bearing;
      eye.value.fromArray(offset);
      ratio.value = dpr;
      const now = performance.now();
      for (const plate of plates) {
        if (!plate.asked && now >= plate.retry) load(plate);
        plate.gain.value = plate.start == null ? 0 : k * THREE.MathUtils.smoothstep(now - plate.start, 0, 1000);
      }
      // Only a visible HYG foreground replaces the synthetic neighbours.
      return plates[0].gain.value;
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
