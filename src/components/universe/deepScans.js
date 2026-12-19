// Scan luminance modulates the bespoke planets' existing paint, storm and
// crater fields. IDs follow deep.js's solids, including one-based orbiters.
import * as THREE from 'three';
import { device } from '../../lib/device';
import { uploadSlices } from '../../lib/three/gpuWork';
import { forgetTexture, loadTexture, sharpen } from '../../lib/three/textures';

export const DEEP_SCANS = Object.freeze({
  aurelia: 'jupiter',
  glacia: 'neptune',
  'ember-1': 'mars',
  'ember-2': 'venus_atmosphere',
  'halcyon-1': 'mercury',
  'halcyon-2': 'saturn',
  wanderer: 'moon',
});

// Exclusively owned textures. Evicting a scan must never free a shared
// material belonging to another world. At most one body is resident and
// one file being decoded, even through a run of successive jumps.
// A scan baked from measured data (scripts/real-maps.mjs: the brightness of
// the Moon's LROC mosaic, Mars's Viking mosaic and Mercury's MESSENGER one)
// is read in place of Astra's file of that name.
const MEASURED = Object.freeze(Object.fromEntries(['moon', 'mars', 'mercury'].map(name => [name, '/textures/universe/scan-' + name + '.webp'])));
// `size`: the scan's own (4,096, Mars 8,192) for a capable desktop, or a
// smaller level of the same scan for a lighter one: 2,048 at Mid, 1,024 at
// Low (public/textures/universe/scans/, cut by scripts/real-maps.mjs), so
// every level's deep worlds wear their scan.
export const scanFile = (name, size = 4096) => size < 4096
  ? '/textures/universe/scans/' + name + (size === 2048 ? '-md' : '-sm') + '.webp'
  : MEASURED[name] ?? '/astra/explorer/assets/' + name + '.webp';

const release = slot => {
  slot.value?.dispose();
  slot.value = null;
};

export function createDeepScans({ renderer, tier, signals = device(), load = null }) {
  const read = load ?? ((url) => {
    const p = loadTexture(url, { renderer, color: false, aniso: 4 });
    // Exclusively owned here: forget the cache entry so eviction never disposes a cached copy.
    forgetTexture(url);
    return p;
  });
  const limit = renderer?.capabilities?.maxTextureSize ?? 0;
  const ample = signals.memory == null ? signals.detail === 'ultra' : signals.memory >= 8;
  const native = (tier === 'high' || tier === 'ultra') && (signals.detail === 'high' || signals.detail === 'ultra')
    && !signals.phone && !signals.saveData && (signals.memory == null || signals.memory >= 4) && limit >= 4096;
  // A lighter device reads a smaller level of the same scans. One who asked
  // to save data downloads none, and keeps the worlds' own paint.
  const light = tier === 'low' || signals.detail === 'low' || limit < 2048 ? 1024 : 2048;
  const enabled = !signals.saveData && limit >= 1024;
  const bodies = [];
  let current = null;
  let loading = false;
  let gone = false;

  function evict() {
    if (!current) return;
    const { u } = current.body;
    release(u.uScan);
    if (u.uHazeScan) release(u.uHazeScan);
    u.uScanMix.value.set(0, 0);
    current = null;
  }

  async function request(visit, name, slot) {
    loading = true;
    try {
      const size = !native ? light : name === 'mars' ? 8192 : 4096;
      const texture = await read(scanFile(name, size));
      if (current !== visit || texture?.image?.width !== size || texture.image.height !== size / 2) {
        texture?.dispose();
        return;
      }
      // Luminance is read as data. A texture's local mean is subtracted
      // in the shader before its contrast modulates the original paint.
      texture.wrapS = THREE.RepeatWrapping;
      sharpen(texture, { renderer, color: false, aniso: 4 });
      // Upload and fence before binding so the first draw never stalls on the upload.
      await uploadSlices(renderer, [texture], { sliceMB: 8, alive: () => !gone && current === visit });
      if (gone || current !== visit) {
        texture.dispose();
        return;
      }
      slot.value = texture;
    } catch {
      // Stay procedural until the next visit, without a per-frame retry.
    } finally {
      loading = false;
    }
  }

  return {
    add(id, material, at) {
      if (gone || !enabled || !Object.hasOwn(DEEP_SCANS, id)) return;
      let name = DEEP_SCANS[id];
      if (native && name === 'mars' && (limit < 8192 || !ample)) name = 'mercury';
      const u = material.uniforms;
      material.defines.ASTRA_SCAN = 1;
      u.uScan = { value: null };
      u.uScanMix = { value: new THREE.Vector2() };
      if (id === 'glacia') u.uHazeScan = { value: null };
      bodies.push({ at, name, u, radius: u.uRadius.value });
    },
    update(cam, dt) {
      if (gone || !enabled || !cam) return;
      let best = null, distance = Infinity;
      for (const body of bodies) {
        const { at, radius } = body;
        const d = Math.hypot(cam.x - at[0], cam.y - at[1], cam.z - at[2]) / radius;
        if (d < distance && d < (body === current?.body ? 15 : 12)) {
          best = body;
          distance = d;
        }
      }
      if (best !== current?.body) {
        evict();
        if (best) current = { body: best, started: false, haze: false };
      }
      if (!best) return;
      const { u, name } = best;
      if (!loading && !current.started) {
        current.started = true;
        request(current, name, u.uScan);
      } else if (!loading && u.uHazeScan && u.uScan.value && !current.haze) {
        current.haze = true;
        request(current, 'uranus', u.uHazeScan);
      }
      const k = 1 - THREE.MathUtils.smoothstep(distance, 6, 12);
      const fade = Math.max(1 / 60, dt) * 2;
      const mix = u.uScanMix.value;
      mix.x = u.uScan.value ? Math.min(k, mix.x + fade) : 0;
      mix.y = u.uHazeScan?.value ? Math.min(k, mix.y + fade) : 0;
    },
    dispose() {
      gone = true;
      evict();
      bodies.length = 0;
    },
  };
}
