// Astra's near materials on the flight's streamed, collidable terrain.
// Source scans are shared across flights and the liquid shader. A cold
// cache or missing scan leaves the analytic material in place.
//
// Every level wears the same ground (the owner, 2026-12-14: Low gets
// everything, scaled by resolution and distance, never a feature left
// out). High and Ultra draw the 4096 masters; Mid and Low the same maps two
// and three mips down (`-md` 1024, `-sm` 512: scripts/astra-ground-copies.mjs,
// lib/detail.js's sizes), their scans fading out sooner (scanReach).
import { Matrix3, RedFormat, Vector2, Vector3, Vector4 } from 'three';
import { seeded } from '../../../lib/seeded';
import { loadTexture } from '../../../lib/three/textures';
import { surfaceFunctions, surfaceLighting, surfacePatch } from './astraStone';
import { modAir } from './astraAir';
import { iceFrame } from './astraGlacier';
import { erosionFrame, reliefFor } from './astraErosion';
import { deepFor } from './astraParallax';
import { takeAstraMap } from '../../galaxy/shared/astraMaps';

// the copy a level draws: the master, or its mip (a tablet never the master: its memory is a phone's)
const COPY = { low: '-sm', mid: '-md', high: '', ultra: '' };
export function scanFor(spec, tier, touch) {
  if (!spec.astra || spec.soft) return null;
  const copy = COPY[tier] ?? '-md';
  const tag = touch && !copy ? '-md' : copy;
  const pair = spec.type === 'lava' ? ['melt', 'meltgrain'] : spec.type === 'forest' ? ['forestfloor', 'forestnormal'] : ['strata', 'stratanormal'];
  return pair.map((name) => name + tag);
}

// How far the scans reach, against High's 120 to 780 m: a coarser copy has
// given way to the palette's own grain by then, and the pixels past it are
// spared the scan's taps.
const REACH = { low: 0.45, mid: 0.7, high: 1, ultra: 1 };
export const scanReach = (tier) => REACH[tier] ?? 1;

// All tiling functions have integral periods dividing 32768 m. Integer
// offsets preserve the local phase across the 50 km origin handover.
export const localPhase = modAir;

// The two scan channels share the same placement. One step of 1/64
// tile per metre wraps by 512 tiles, keeping the sheared half-row on
// the same texel of the 256-wide noise table after an origin shift.
export function surfaceGrain({ seed, type, character }) {
  const draw = seeded(seed ^ 0x71f43a25);
  const x = Math.floor(draw() * 256), z = Math.floor(draw() * 256);
  const scale = (8 + Math.floor(draw() * 5)) / (type === 'forest' ? 32 : 64);
  const kind = character?.kind;
  // Thick shelves in mesas and canyons, tighter bedding on ridges.
  const beds = kind === 'mesas' || kind === 'canyons' ? .38 : kind === 'ridges' ? .71 : .52;
  const grain = new Vector4(x, z, scale, beds + .27 * draw());
  // Cycles per metre and the matching direction for the ripple normal.
  // Even the broadest noise layer (512 m) wraps at this precision.
  const angle = draw() * 2 * Math.PI;
  const rate = 11 + 7 * draw();
  const u = Math.round(Math.cos(angle) * rate) / 32;
  const v = Math.round(Math.sin(angle) * rate) / 32;
  const length = Math.hypot(u, v);
  return { grain, ripple: new Vector4(u, v, u / length, v / length) };
}

const profiles = { desert: 'DUNES', forest: 'FOREST', ice: 'ICE', lava: 'LAVA', ocean: 'COAST', rock: 'ROCK' };
const clamp = (k) => Math.max(0, Math.min(1, k));

export function astraSurface(material, spec, { tier, scans, fronts, grass = 0, load = loadTexture }) {
  if (!spec.astra || spec.soft) return null;
  const p = spec.astra;
  const weather = spec.weather;
  const rain = p.air && weather?.kind === 'rain' ? clamp(weather.amount ?? 0) : 0;
  const snow = p.air && weather?.kind === 'snow' ? clamp(weather.amount ?? 0) : 0;
  const dust = p.air && (weather?.kind === 'dust' || weather?.kind === 'ash') ? clamp(weather.amount ?? 0) : 0;
  const cold = clamp((288 - p.temp) / 36);
  const salt = p.seed % 251;
  const origin = new Vector4(0, 0, salt, 0);
  const { grain, ripple } = surfaceGrain(spec);
  const ice = scans && iceFrame(p);
  // Astra's erosion field, on the planet's own sphere (./astraErosion.js): shared with the orbit view
  const relief = reliefFor(spec, scans);
  const worn = relief ? erosionFrame(spec) : null;
  const erode = new Vector4(worn?.radius ?? 1, worn?.periods ?? 1, worn?.metres ?? 0, 0);
  // the scans' own relief, per pixel up close (./astraParallax.js)
  const deep = deepFor(spec, tier, scans);
  const sun = new Vector4(0, 0, 0, deep?.shade ?? 0);
  const uniforms = {
    ...fronts,
    ...(ice ? { asIce: { value: new Vector4(...ice) } } : {}),
    asChart: { value: origin },
    asGrass: { value: grass },
    asReach: { value: scanReach(tier) },
    asGrain: { value: grain },
    asRipple: { value: ripple },
    asClimate: { value: new Vector4(cold, p.temp - 273.15, 0, spec.water?.level ?? -10000) },
    asDeposit: { value: new Vector4(rain, snow, 0, dust) },
    asWeather: { value: new Vector4(0, 0, 0, 0) },
    asShadow: { value: new Vector4(0, 0, 0, rain) },
    asScan: { value: null },
    asFinish: { value: null },
    ...(deep ? {
      asHeight: { value: null },
      // (no depth until the height is in: the ground is the scans' flat one till then)
      asDeep: { value: new Vector4(0, deep.most, deep.range, deep.steps) },
      asSun: { value: sun },
    } : {}),
    ...(worn ? {
      asRelief: { value: null },
      asGlobe: { value: new Matrix3().fromArray(worn.globe) },
      asErode: { value: erode },
      asErodeAt: { value: new Vector3(...worn.phase) },
      asSpot: { value: new Vector2() },
    } : {}),
  };
  const mode = profiles[spec.type] ?? 'ROCK';
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ':astra-' + mode + (scans ? '-scan' : '') + (fronts ? '-fronts' : '') + (ice ? '-ice' : '') + (worn ? '-worn' : '') + (deep ? '-deep' : '');
  material.defines = {
    ...material.defines, ['AS_' + mode]: 1,
    ...(scans ? { AS_SCANNED: 1 } : {}),
    ...(fronts ? { AS_FRONTS: 1 } : {}),
    ...(ice ? { AS_GLACIER: 1 } : {}),
    ...(worn ? { AS_ERODED: 1 } : {}),
    ...(deep ? { AS_DEEP: 1 } : {}),
  };
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aClimate; varying vec4 vClimate;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClimate = aClimate;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', surfaceFunctions + '\nvoid main() {')
      // Periods on the old palette noise also need to agree at the rebase.
      .replaceAll('vec2 xz = vGround.xz;', 'vec2 xz = vGround.xz + asChart.xy + asGrain.xy;')
      .replace('xz / 560.0', 'xz / 512.0').replace('xz / 140.0', 'xz / 128.0')
      .replace('xz / 70.0', 'xz / 64.0').replace('xz / 22.0', 'xz / 32.0').replace('xz / 9.0', 'xz / 8.0')
      .replace('xz.x * 0.004 + xz.y * 0.003', 'xz.x / 256.0 + xz.y * (3.0 / 1024.0)')
      .replace('vec2 across = vec2(uRipple.z, uRipple.w);', 'vec2 across = asRipple.zw;')
      .replace('dot(xz, across) * uRipple.y', '6.2831853 * fract(dot(xz, asRipple.xy))')
      .replace('xz / 40.0', 'xz / 32.0').replaceAll('xz / 7.0', 'xz / 8.0')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + surfacePatch)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + surfaceLighting);
  };

  let alive = true, installed = false, start = -1;
  const ready = scans && (load !== loadTexture || typeof document !== 'undefined')
    ? Promise.all(scans.map((name) => load('/astra/' + name + '.webp', { color: false, wrap: true }))).then(([base, finish]) => {
        if (!alive || !base || !finish) return;
        uniforms.asScan.value = base;
        uniforms.asFinish.value = finish;
        installed = true;
        if (start < 0) origin.w = 1;
        // (the molten scan carries its height in its red: the relief reads it where it is)
        if (deep && !deep.height) {
          uniforms.asHeight.value = base;
          uniforms.asDeep.value.x = deep.share;
        }
      }).catch(() => {}) // preserve the terrain if the network is unavailable
    : Promise.resolve();

  // the scan's measured height: one channel, kept as one (a quarter of the memory); a flight whose
  // height never comes keeps the scans flat, as they were
  if (deep?.height && (load !== loadTexture || typeof document !== 'undefined')) {
    Promise.resolve().then(() => load('/astra/' + deep.height + '.webp', { color: false, wrap: true })).then((t) => {
      if (!alive || !t) return;
      if (t.isTexture) {
        t.format = RedFormat;
        t.needsUpdate = true;
      }
      uniforms.asHeight.value = t;
      uniforms.asDeep.value.x = deep.share;
    }).catch(() => {});
  }
  // (the field comes in over a second once it is here; a flight without it keeps the ground it has)
  let field = null, wornAt = -1;
  // (the page's map is the one the orbit view holds, counted: galaxy/shared/astraMaps.js; a caller's own
  // loader, a test's, is asked straight)
  const eroded = !worn ? null
    : load !== loadTexture ? { ready: Promise.resolve().then(() => load('/astra/' + relief + '.webp', { color: false, wrap: true })).catch(() => null), dispose() {} }
    : typeof document !== 'undefined' ? takeAstraMap(relief) : null;
  eroded?.ready.then((t) => {
    if (!alive || !t) return;
    uniforms.asRelief.value = field = t;
  });

  return {
    ready,
    set(t, at, sky) {
      origin.x = localPhase(at[0]);
      origin.y = localPhase(at[2]);
      // (the way to the sun, for the relief's own shadow: none by night)
      const up = sky?.sun?.dir;
      if (up && up[1] > 0) sun.set(up[0], up[1], up[2], deep?.shade ?? 0);
      else sun.set(0, 0, 0, 0);
      if (worn) {
        // (the whole chart, unwrapped: the sphere is found from it)
        uniforms.asSpot.value.set(at[0], at[2]);
        if (field && wornAt < 0) wornAt = t;
        if (field) erode.w = clamp(t - wornAt);
      }
      if (!installed || start < 0) start = t;
      if (installed && origin.w < 1) origin.w = clamp((t - start) * 1.8);
      uniforms.asWeather.value.x = t;
      const w = p.air && sky?.weathering;
      if (w) {
        uniforms.asDeposit.value.set(clamp(w.wet ?? 0), clamp(w.snow ?? 0), clamp(w.runoff ?? 0), clamp(w.dust ?? 0));
        uniforms.asClimate.value.y = w.temp ?? p.temp - 273.15;
        uniforms.asClimate.value.z = clamp(w.wind ?? 0);
      }
      if (p.air && sky?.sun) {
        const [x,y,z] = sky.sun.dir;
        const k = Math.max(.18,y);
        const cover = sky.clouds.cover*.82 + .18*p.cloud;
        uniforms.asWeather.value.set(t, sky.clouds.drift, p.seed, cover);
        uniforms.asShadow.value.set(x/k, z/k, clamp(y*4), w ? clamp(w.rain ?? 0) : rain);
      } else uniforms.asShadow.value.set(0, 0, 0, w ? clamp(w.rain ?? 0) : rain);
    },
    dispose() {
      alive = false;
      eroded?.dispose();
    },
  };
}
