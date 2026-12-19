// Dynamic procedural PMREM IBL probe generator with LRU caching and throttling.
// Supports three physical scene modes:
//   - orbital:  pitch-black vacuum + Milky Way galactic-plane band + archetype
//               planet-shine hemisphere + optional primary/secondary sun specular lobes
//   - surface:  calibrated sky dome (zenith/mid/horizon/Belt-of-Venus) + warm ground
//               bounce hemisphere + optional twin sun specular lobes
//   - interior: clinical 6800 K Imperial deck light strips, warm 2700 K cantina
//               sconces, or fiery 1800 K forge glow over a dark matte shell
// Zero raw GLSL sites; works identically on WebGLRenderer (via PMREMGenerator)
// and WebGPURenderer (via provided PMREMGenerator or native equirectangular PMREM).

import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  PMREMGenerator as ThreePMREMGenerator,
  RGBAFormat,
  RepeatWrapping,
} from 'three';
import {
  INTERIOR_LIGHTING,
  SPACE_LIGHTING,
  SURFACE_LIGHTING,
  kelvinToLinearRgb,
  resolvePlanetArchetype,
  velvetMilkyWayGrade,
} from './lightingStandard.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
// (edges may run either way: e0 > e1 falls from 1 to 0)
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (v, fb = [0, 1, 0]) => {
  const x = v?.[0] ?? fb[0];
  const y = v?.[1] ?? fb[1];
  const z = v?.[2] ?? fb[2];
  const l = Math.hypot(x, y, z);
  return l > 1e-8 ? [x / l, y / l, z / l] : [...fb];
};
const quant = (v, step = 0.05) => Math.round((Number(v) || 0) / step) * step;
const quant3 = (v, step = 0.05) => norm3(v).map((c) => quant(c, step).toFixed(2)).join(',');
const quantRgb = (v, step = 0.05) => (v ? [0, 1, 2].map((i) => quant(v[i], step).toFixed(2)).join(',') : 'none');

// Deterministic Milky Way galactic-plane normal & core direction (tilted ~32 deg).
const GAL_UP = norm3([-0.24, 0.85, 0.47]);
const GAL_CORE = norm3([0.78, -0.10, 0.62]);

const srgbByteToLin = (b) => {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Reads a compact equirectangular RGBA pixel buffer from a loaded Three.js Texture (browser only). */
export function readEquirectPixels(texture, width = 256, height = 128) {
  const img = texture?.image;
  if (!img?.width || typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    if (texture.flipY === false) {
      ctx.translate(0, height);
      ctx.scale(1, -1);
    }
    ctx.drawImage(img, 0, 0, width, height);
    return { data: ctx.getImageData(0, 0, width, height).data, width, height };
  } catch {
    return null;
  }
}

function sampleSkyPlate(d, plate, exposure) {
  const u = (Math.atan2(d[2], d[0]) / (Math.PI * 2) + 0.5) % 1;
  const v = clamp(Math.acos(clamp(d[1], -1, 1)) / Math.PI, 0, 0.9999);
  // bilinear about the texel centres: wraps round in u, clamps at the poles in v
  const fx = (u < 0 ? u + 1 : u) * plate.width - 0.5;
  const fy = clamp(v * plate.height - 0.5, 0, plate.height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const xa = (x0 + plate.width) % plate.width;
  const xb = (x0 + 1) % plate.width;
  const yb = Math.min(plate.height - 1, y0 + 1);
  const at = (x, y, c) => srgbByteToLin(plate.data[(y * plate.width + x) * 4 + c]);
  const lin = [0, 1, 2].map((c) => lerp(lerp(at(xa, y0, c), at(xb, y0, c), tx), lerp(at(xa, yb, c), at(xb, yb, c), tx), ty));
  return velvetMilkyWayGrade(lin, exposure);
}

function sampleOrbitalTexel(d, cfg) {
  let r = 0;
  let g = 0;
  let b = 0;

  if (cfg.skyPlate) {
    const graded = sampleSkyPlate(d, cfg.skyPlate, cfg.skyExposure);
    r += graded[0];
    g += graded[1];
    b += graded[2];
  } else {
    // Milky Way band with warm ochre dust-lane core and cool outer star-cloud wings.
    const galLat = dot3(d, GAL_UP);
    const band = Math.exp(-(galLat * galLat) * 28.0);
    const broad = Math.exp(-(galLat * galLat) * 4.5);
    const coreFacing = smoothstep(-0.2, 0.95, dot3(d, GAL_CORE));
    const rift = 1 - 0.58 * Math.exp(-((galLat - 0.015) * (galLat - 0.015)) * 420.0) * (0.4 + 0.6 * coreFacing);
    const ripple = 0.78 + 0.22 * Math.sin(d[0] * 19.3 + d[2] * 13.7) * Math.cos(d[1] * 23.1 - d[0] * 11.4);
    const mwGain = cfg.milkyWayIntensity * (band * (0.55 + 1.15 * coreFacing) * rift + broad * 0.14) * ripple;
    const mwCol = SPACE_LIGHTING.galacticPlaneColor;
    const fillCol = SPACE_LIGHTING.starlightFillColor;
    r += mwCol[0] * mwGain + fillCol[0] * cfg.milkyWayIntensity * broad * 0.08;
    g += mwCol[1] * mwGain + fillCol[1] * cfg.milkyWayIntensity * broad * 0.08;
    b += mwCol[2] * mwGain + fillCol[2] * cfg.milkyWayIntensity * broad * 0.08;
  }

  // Optional Cassini-style ring reflection arc for hero metallic hulls (Naboo N-1 chrome).
  if (cfg.ring && cfg.ring.intensity > 0) {
    const rPlane = Math.abs(dot3(d, cfg.ring.normal));
    const pDot = dot3(d, cfg.planetDir);
    const arc = smoothstep(cfg.ring.outerCos - 0.03, cfg.ring.outerCos + 0.02, pDot) * (1 - smoothstep(cfg.planetCos - 0.01, cfg.planetCos + 0.02, pDot));
    const bandMask = smoothstep(cfg.ring.halfThickness, 0, rPlane) * arc;
    if (bandMask > 0) {
      const cassiniGap = 1 - 0.75 * Math.exp(-((pDot - (cfg.ring.outerCos + cfg.planetCos) * 0.5) ** 2) * 1800);
      const rg = bandMask * cassiniGap * cfg.ring.intensity;
      r += cfg.ring.color[0] * rg;
      g += cfg.ring.color[1] * rg;
      b += cfg.ring.color[2] * rg;
    }
  }

  // Directional planet-shine hemisphere + bright sunlit atmospheric rim.
  if (cfg.planetIntensity > 0) {
    const pDot = dot3(d, cfg.planetDir);
    const disc = smoothstep(cfg.planetCos - 0.18, cfg.planetCos + 0.18, pDot);
    const limb = Math.exp(-((pDot - cfg.planetCos) * (pDot - cfg.planetCos)) * 36.0) * 0.55;
    const bounce = (disc + limb) * cfg.planetIntensity;
    r += cfg.planetColor[0] * bounce;
    g += cfg.planetColor[1] * bounce;
    b += cfg.planetColor[2] * bounce;
  }

  return [r, g, b];
}

function sampleSurfaceTexel(d, cfg) {
  const y = d[1];
  const sunDot = dot3(d, cfg.suns[0]?.dir ?? [0, 1, 0]);
  const sunSide = smoothstep(-0.35, 0.85, sunDot);
  const horizon = [0, 1, 2].map((i) => lerp(cfg.dome.horizonOpposite[i], cfg.dome.horizonSun[i], sunSide));
  if (y >= 0) {
    const midMix = smoothstep(0, 0.35, y);
    const zenMix = smoothstep(0.28, 0.92, y);
    const low = [0, 1, 2].map((i) => lerp(horizon[i], cfg.dome.midSky[i], midMix));
    const sky = [0, 1, 2].map((i) => lerp(low[i], cfg.dome.zenith[i], zenMix));
    // Mie forward-scattering solar glow on the sky dome (excluding the disc itself).
    const mie = Math.pow(Math.max(0, sunDot), 10) * 0.55 * cfg.skyGain;
    return [sky[0] * cfg.skyGain + mie * cfg.dome.horizonSun[0], sky[1] * cfg.skyGain + mie * cfg.dome.horizonSun[1], sky[2] * cfg.skyGain + mie * cfg.dome.horizonSun[2]];
  }
  const down = clamp(-y, 0, 1);
  const ground = [0, 1, 2].map((i) => cfg.groundAlbedo[i] * cfg.groundBounce * lerp(1.05, 0.65, down));
  const blend = smoothstep(0, 0.14, down);
  return [
    lerp(horizon[0] * cfg.skyGain * 0.72, ground[0], blend),
    lerp(horizon[1] * cfg.skyGain * 0.72, ground[1], blend),
    lerp(horizon[2] * cfg.skyGain * 0.72, ground[2], blend),
  ];
}

function sampleInteriorTexel(d, cfg) {
  const base = cfg.shellAlbedo;
  const wallGrad = 0.7 + 0.3 * (1 - Math.abs(d[1]));
  let r = base[0] * wallGrad;
  let g = base[1] * wallGrad;
  let b = base[2] * wallGrad;

  if (cfg.interiorStyle === 'imperialDeck') {
    // Crisp overhead longitudinal deck banks (6800 K) + subtle warm floor bounce.
    if (d[1] > 0.35) {
      const stripX = Math.abs(Math.sin(d[0] * 14.0));
      const stripMask = smoothstep(0.82, 0.96, stripX) * smoothstep(0.35, 0.72, d[1]);
      const energy = stripMask * cfg.stripIntensity;
      r += cfg.primaryColor[0] * energy;
      g += cfg.primaryColor[1] * energy;
      b += cfg.primaryColor[2] * energy;
    }
    // Side vertical wall slit strips (Death Star / Star Destroyer signature).
    const wallBand = smoothstep(0.28, 0.04, Math.abs(d[1] - 0.05));
    const slot = smoothstep(0.88, 0.98, Math.abs(Math.cos(d[2] * 18.0)));
    const sideEnergy = wallBand * slot * cfg.stripIntensity * 0.38;
    r += cfg.primaryColor[0] * sideEnergy;
    g += cfg.primaryColor[1] * sideEnergy;
    b += cfg.primaryColor[2] * sideEnergy;
    // Subtle dark-slate polished deck reflection on the underside.
    if (d[1] < 0) {
      const floor = smoothstep(0, -0.5, d[1]) * 0.08 * cfg.stripIntensity;
      r += cfg.primaryColor[0] * floor * 0.35;
      g += cfg.primaryColor[1] * floor * 0.42;
      b += cfg.primaryColor[2] * floor * 0.55;
    }
  } else if (cfg.interiorStyle === 'mustafarForge') {
    // Fiery 1800 K under-glow rising from molten trench + cool slate ceiling contrast.
    const under = smoothstep(0.18, -0.55, d[1]) * cfg.stripIntensity * 0.95;
    const coolTop = smoothstep(0.2, 0.85, d[1]) * 0.14;
    r += cfg.primaryColor[0] * under + 0.16 * coolTop;
    g += cfg.primaryColor[1] * under + 0.22 * coolTop;
    b += cfg.primaryColor[2] * under + 0.38 * coolTop;
  } else {
    // Warm 2700 K alcove sconces + cool skylight shaft above.
    const band = smoothstep(0.32, 0.0, Math.abs(d[1] - 0.08));
    const alcove = smoothstep(0.76, 0.95, Math.abs(Math.sin(Math.atan2(d[2], d[0]) * 3.0)));
    const warm = band * alcove * cfg.stripIntensity * 0.85;
    const cool = smoothstep(0.55, 0.92, d[1]) * cfg.stripIntensity * 0.22;
    r += cfg.primaryColor[0] * warm + 0.45 * cool;
    g += cfg.primaryColor[1] * warm + 0.62 * cool;
    b += cfg.primaryColor[2] * warm + 0.95 * cool;
  }

  return [r, g, b];
}

function normalizeSpec(raw = {}) {
  const mode = raw.mode === 'surface' || raw.mode === 'interior' ? raw.mode : 'orbital';
  const preset = SURFACE_LIGHTING[raw.timeOfDay] ?? SURFACE_LIGHTING.dusk;
  const arch = resolvePlanetArchetype(raw.archetype ?? raw.planet ?? 'barren');
  const includeSuns = raw.includeSuns !== false;
  const rawSuns = Array.isArray(raw.suns) && raw.suns.length
    ? raw.suns
    : mode === 'surface'
      ? preset.suns.map((s, i) => ({ dir: s.dir, color: s.colorNormalized, intensity: i === 0 ? 10 : 5.5, radiusDeg: 4.5 }))
      : mode === 'orbital'
        ? [{ dir: raw.sunDir ?? [-0.6, 0.4, 0.7], color: raw.sunColor ?? kelvinToLinearRgb(5778), intensity: 11, radiusDeg: 4.0 }]
        : [];
  const suns = includeSuns
    ? rawSuns.slice(0, 2).map((s) => ({
        dir: norm3(s.dir, [0, 1, 0]),
        color: Array.isArray(s.color) ? s.color.slice(0, 3) : [1, 0.97, 0.92],
        intensity: clamp(Number(s.intensity) || 8, 0, 64),
        cosRadius: Math.cos((clamp(Number(s.radiusDeg) || 4.0, 0.5, 25) * Math.PI) / 180),
      }))
    : [];

  const interiorStyle = raw.style ?? 'imperialDeck';
  const interiorPreset = INTERIOR_LIGHTING[interiorStyle] ?? INTERIOR_LIGHTING.imperialDeck;

  return {
    mode,
    // (interiors are finer: their light strips are narrow, and a glossy deck shows them)
    width: Math.max(32, Math.min(512, Math.round(raw.width ?? (mode === 'interior' ? 256 : 128)))),
    height: Math.max(16, Math.min(256, Math.round(raw.height ?? (mode === 'interior' ? 128 : 64)))),
    outputWidth: Math.min(2048, Math.round(raw.outputWidth ?? 0)),
    size: Math.max(64, Math.min(512, Math.round(raw.size ?? 256))),
    includeSuns,
    suns,
    archetype: arch.archetype,
    planetDir: norm3(raw.planetDir ?? [0, -1, 0], [0, -1, 0]),
    planetColor: Array.isArray(raw.planetColor) ? raw.planetColor.slice(0, 3) : [...arch.planetShineColor],
    planetIntensity: clamp(Number(raw.planetIntensity ?? (0.35 + arch.bondAlbedo * 1.1)), 0, 4),
    planetCos: clamp(Number(raw.planetCos ?? 0.35), -0.5, 0.95),
    milkyWayIntensity: clamp(Number(raw.milkyWayIntensity ?? 0.14), 0, 2),
    skyPlate: raw.skyPlate?.data ? raw.skyPlate : null,
    skyPlateId: raw.skyPlateId ?? (raw.skyPlate?.data ? `${raw.skyPlate.width}x${raw.skyPlate.height}` : ''),
    skyExposure: clamp(Number(raw.skyExposure ?? 1.0), 0.05, 8),
    ring: raw.ring
      ? {
          normal: norm3(raw.ring.normal ?? [0.15, 0.95, 0.25], [0, 1, 0]),
          outerCos: clamp(Number(raw.ring.outerCos ?? 0.05), -0.8, 0.9),
          halfThickness: clamp(Number(raw.ring.halfThickness ?? 0.055), 0.005, 0.25),
          color: Array.isArray(raw.ring.color) ? raw.ring.color.slice(0, 3) : [0.95, 0.85, 0.68],
          intensity: clamp(Number(raw.ring.intensity ?? 1.15), 0, 6),
        }
      : null,
    dome: raw.dome ?? preset.dome,
    groundAlbedo: raw.groundAlbedo ?? preset.groundAlbedo,
    skyGain: clamp(Number(raw.skyGain ?? 1.0), 0, 8),
    groundBounce: clamp(Number(raw.groundBounce ?? 0.85), 0, 4),
    interiorStyle,
    primaryColor: raw.primaryColor ?? [...interiorPreset.color],
    shellAlbedo: raw.shellAlbedo ?? [...interiorPreset.shellAlbedo],
    stripIntensity: clamp(Number(raw.stripIntensity ?? 4.2), 0.1, 20),
  };
}

/** Stable quantized cache key for an IBL probe descriptor. */
export function iblCacheKey(rawSpec = {}) {
  const c = normalizeSpec(rawSpec);
  const sunKey = c.suns.map((s) => `${quant3(s.dir, 0.04)}:${quantRgb(s.color)}:${quant(s.intensity, 0.5)}`).join('|');
  if (c.mode === 'orbital') {
    const ringKey = c.ring ? `:r${quant3(c.ring.normal, 0.05)}:${quant(c.ring.intensity, 0.1)}` : '';
    const plateKey = c.skyPlateId ? `:p${c.skyPlateId}:${quant(c.skyExposure, 0.1)}` : '';
    return `orb:${c.size}:${c.width}x${c.height}:${c.archetype}:${quant3(c.planetDir, 0.05)}:${quantRgb(c.planetColor)}:${quant(c.planetIntensity, 0.05)}:${quant(c.milkyWayIntensity, 0.02)}${ringKey}${plateKey}:${sunKey}`;
  }
  if (c.mode === 'surface') {
    return `srf:${c.size}:${c.width}x${c.height}:${quantRgb(c.dome.zenith)}:${quantRgb(c.dome.horizonSun)}:${quantRgb(c.groundAlbedo)}:${quant(c.skyGain, 0.1)}:${sunKey}`;
  }
  return `int:${c.size}:${c.width}x${c.height}:${c.interiorStyle}:${quantRgb(c.primaryColor)}:${quant(c.stripIntensity, 0.25)}:${sunKey}`;
}

/** Synthesizes a procedural linear-HDR equirectangular HalfFloat DataTexture (zero GLSL). */
export function buildEquirectIblTexture(rawSpec = {}) {
  const cfg = normalizeSpec(rawSpec);
  const { width, height } = cfg;
  const rgbs = new Float32Array(width * height * 3);
  const taps = cfg.mode === 'interior' ? 2 : 1; // (2 × 2 a texel: no stair-steps along a strip's edge)

  const sample = (u, v) => {
    const theta = v * Math.PI; // 0 = +Y zenith, pi = -Y nadir
    const phi = (u - 0.5) * Math.PI * 2;
    const dir = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
    const rgb =
      cfg.mode === 'orbital'
        ? sampleOrbitalTexel(dir, cfg)
        : cfg.mode === 'surface'
          ? sampleSurfaceTexel(dir, cfg)
          : sampleInteriorTexel(dir, cfg);
    for (const s of cfg.suns) {
      const lobe = smoothstep(s.cosRadius - 0.008, s.cosRadius + 0.004, dot3(dir, s.dir));
      if (lobe > 0) for (let c = 0; c < 3; c++) rgb[c] += s.color[c] * s.intensity * lobe;
    }
    return rgb;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      for (let j = 0; j < taps; j++) {
        for (let i = 0; i < taps; i++) {
          const rgb = sample((x + (i + 0.5) / taps) / width, (y + (j + 0.5) / taps) / height);
          for (let c = 0; c < 3; c++) rgbs[idx + c] += rgb[c] / (taps * taps);
        }
      }
    }
  }

  const outW = Math.max(width, cfg.outputWidth);
  const outH = outW === width ? height : Math.round(outW / 2);
  const data = new Uint16Array(outW * outH * 4);
  const oneHalf = DataUtils.toHalfFloat(1);
  for (let y = 0; y < outH; y++) {
    const fy = clamp(((y + 0.5) / outH) * height - 0.5, 0, height - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < outW; x++) {
      const fx = ((x + 0.5) / outW) * width - 0.5;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const xa = (x0 + width) % width;
      const xb = (x0 + 1) % width;
      const idx = (y * outW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = lerp(rgbs[(y0 * width + xa) * 3 + c], rgbs[(y0 * width + xb) * 3 + c], tx);
        const bottom = lerp(rgbs[(y1 * width + xa) * 3 + c], rgbs[(y1 * width + xb) * 3 + c], tx);
        data[idx + c] = DataUtils.toHalfFloat(clamp(lerp(top, bottom, ty), 0, 60000));
      }
      data[idx + 3] = oneHalf;
    }
  }

  const tex = new DataTexture(data, outW, outH, RGBAFormat, HalfFloatType);
  tex.mapping = EquirectangularReflectionMapping;
  tex.colorSpace = LinearSRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.needsPMREMUpdate = true;
  return tex;
}

/**
 * Creates a cached, throttled procedural PMREM IBL rig.
 * - `renderer`: WebGLRenderer or WebGPURenderer (may be null in headless CPU tests).
 * - `PMREMGenerator`: optional generator class (pass `three/webgpu`'s PMREMGenerator if
 *   you want an explicit prefiltered RenderTarget on WebGPU; otherwise WebGPURenderer
 *   prefilters the returned EquirectangularReflectionMapping DataTexture natively).
 */
export function createIblRig(
  renderer = null,
  { size = 256, maxEntries = 8, minUpdateIntervalMs = 250, PMREMGenerator = null, now = () => Date.now() } = {},
) {
  const isWebGPU = renderer?.isWebGPURenderer === true;
  // (the classic generator can't draw with the node renderer: that one prefilters the equirect itself)
  const classic = !isWebGPU && renderer ? ThreePMREMGenerator : null;
  const GenCtor = isWebGPU && PMREMGenerator === ThreePMREMGenerator ? null : (PMREMGenerator ?? classic);
  const pmrem = GenCtor && renderer ? new GenCtor(renderer) : null;
  const cache = new Map(); // key -> { key, texture, renderTarget, equirect, createdAt }
  let current = null;
  let lastBuildAt = -Infinity;
  let hits = 0;
  let misses = 0;
  let disposed = false;

  const disposeEntry = (entry) => {
    entry.renderTarget?.dispose?.();
    entry.equirect?.dispose?.();
  };

  const evictIfNeeded = () => {
    while (cache.size > Math.max(1, maxEntries)) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      const entry = cache.get(oldestKey);
      cache.delete(oldestKey);
      if (entry && entry !== current) disposeEntry(entry);
    }
  };

  function get(rawSpec = {}, { force = false } = {}) {
    if (disposed) return null;
    const spec = { size, ...rawSpec };
    const key = iblCacheKey(spec);
    if (cache.has(key)) {
      const entry = cache.get(key);
      // Refresh LRU ordering.
      cache.delete(key);
      cache.set(key, entry);
      current = entry;
      hits += 1;
      return entry;
    }

    const t = now();
    if (!force && current && t - lastBuildAt < minUpdateIntervalMs) {
      return current;
    }

    // fromEquirectangular makes its cube a quarter of the image's width: enlarged, so the cube is `size`
    const full = pmrem && rawSpec.width == null ? 4 * Math.max(64, Math.min(512, spec.size)) : 0;
    const equirect = buildEquirectIblTexture(full ? { ...spec, outputWidth: full } : spec);
    let renderTarget = null;
    let texture = equirect;
    if (pmrem && typeof pmrem.fromEquirectangular === 'function') {
      renderTarget = pmrem.fromEquirectangular(equirect);
      texture = renderTarget.texture;
      equirect.dispose();
    }

    const entry = { key, texture, renderTarget, equirect: renderTarget ? null : equirect, createdAt: t };
    cache.set(key, entry);
    current = entry;
    lastBuildAt = t;
    misses += 1;
    evictIfNeeded();
    return entry;
  }

  return {
    get,
    apply(scene, rawSpec = {}, opts = {}) {
      const entry = get(rawSpec, opts);
      if (scene && entry?.texture) scene.environment = entry.texture;
      return entry;
    },
    get current() {
      return current;
    },
    get size() {
      return cache.size;
    },
    get stats() {
      return { hits, misses, entries: cache.size, maxEntries };
    },
    clear() {
      for (const entry of cache.values()) disposeEntry(entry);
      cache.clear();
      current = null;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of cache.values()) disposeEntry(entry);
      cache.clear();
      current = null;
      pmrem?.dispose?.();
    },
  };
}
