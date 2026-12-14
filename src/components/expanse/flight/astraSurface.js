// Astra's near materials on the flight's streamed, collidable terrain.
// Source scans are shared across flights and the liquid shader. A cold
// cache or missing scan leaves the analytic material in place.
import { Vector4 } from 'three';
import { loadTexture } from '../../../lib/three/textures';
import { surfaceFunctions, surfaceLighting, surfacePatch } from './astraStone';
import { modAir } from './astraAir';

export function scanFor(spec, tier, touch) {
  if (!spec.astra || spec.soft || touch || (tier !== 'high' && tier !== 'ultra')) return null;
  if (spec.type === 'lava') return ['melt', 'meltgrain'];
  if (spec.type === 'forest') return ['forestfloor', 'forestnormal'];
  return ['strata', 'stratanormal'];
}

// All tiling functions have integral periods dividing 32768 m. Integer
// offsets preserve the local phase across the 50 km origin handover.
export const localPhase = modAir;

const profiles = { desert: 'DUNES', forest: 'FOREST', ice: 'ICE', lava: 'LAVA', ocean: 'COAST', rock: 'ROCK' };
const clamp = (k) => Math.max(0, Math.min(1, k));

export function astraSurface(material, spec, { tier, scans, load = loadTexture }) {
  if (!spec.astra || spec.soft || tier === 'low') return null;
  const p = spec.astra;
  const weather = spec.weather;
  const rain = p.air && weather?.kind === 'rain' ? clamp(weather.amount ?? 0) : 0;
  const snow = p.air && weather?.kind === 'snow' ? clamp(weather.amount ?? 0) : 0;
  const cold = clamp((288 - p.temp) / 36);
  const salt = p.seed % 251;
  const origin = new Vector4(0, 0, salt, 0);
  const uniforms = {
    asChart: { value: origin },
    asClimate: { value: new Vector4(cold, rain, snow, spec.water?.level ?? -10000) },
    asWeather: { value: new Vector4(0, 0, 0, 0) },
    asShadow: { value: new Vector4(0, 0, 0, 0) },
    asScan: { value: null },
    asFinish: { value: null },
  };
  const mode = profiles[spec.type] ?? 'ROCK';
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ':astra-' + mode + (scans ? '-scan' : '');
  material.defines = { ...material.defines, ['AS_' + mode]: 1, ...(scans ? { AS_SCANNED: 1 } : {}) };
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aClimate; varying vec4 vClimate;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClimate = aClimate;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', surfaceFunctions + '\nvoid main() {')
      // Periods on the old palette noise also need to agree at the rebase.
      .replaceAll('vec2 xz = vGround.xz;', 'vec2 xz = vGround.xz + asChart.xy;')
      .replace('xz / 560.0', 'xz / 512.0').replace('xz / 140.0', 'xz / 128.0')
      .replace('xz / 70.0', 'xz / 64.0').replace('xz / 22.0', 'xz / 32.0').replace('xz / 9.0', 'xz / 8.0')
      .replace('xz.x * 0.004 + xz.y * 0.003', 'xz.x / 256.0 + xz.y * (3.0 / 1024.0)')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + surfacePatch)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + surfaceLighting);
  };

  let alive = true, installed = false, start = -1;
  const ready = scans && (load !== loadTexture || typeof document !== 'undefined')
    ? Promise.all(scans.map((name) => load('/astra/' + name + '.webp', { color: false, wrap: true, aniso: 4 }))).then(([base, finish]) => {
        if (!alive || !base || !finish) return;
        uniforms.asScan.value = base;
        uniforms.asFinish.value = finish;
        installed = true;
        if (start < 0) origin.w = 1;
      }).catch(() => {}) // preserve the terrain if the network is unavailable
    : Promise.resolve();

  return {
    ready,
    set(t, at, sky) {
      origin.x = localPhase(at[0]);
      origin.y = localPhase(at[2]);
      if (!installed || start < 0) start = t;
      if (installed && origin.w < 1) origin.w = clamp((t - start) * 1.8);
      uniforms.asWeather.value.x = t;
      if (p.air && sky?.sun) {
        const [x,y,z] = sky.sun.dir;
        const k = Math.max(.18,y);
        const cover = sky.clouds.cover*.82 + .18*p.cloud;
        uniforms.asWeather.value.set(t, sky.clouds.drift, p.seed, cover);
        uniforms.asShadow.value.set(x/k, z/k, clamp(y*4), 1460+390*cover);
      }
    },
    dispose() { alive = false; },
  };
}
