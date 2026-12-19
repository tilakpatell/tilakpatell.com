// Shared physical lighting, color-temperature, exposure, and shadow-bias standard.
// Calibrated 1:1 against Houdini 22.0.508 Karma v009 (Tatooine) and Blender Cycles
// deep-space reference renders, and aligned with #3490 (21.5-stop EV100 + AgX),
// #3495 (Hillaire T2 binary-sun atmosphere), and the 8 canonical planet archetypes.
// Pure JS (no renderer, no GLSL, no upward imports outside src/astra/).

import { EV100_PRESETS, ev100ToExposure, luminanceToEv100, luxToEv100 } from '../post/autoExposureNode.js';
import {
  AGX_SPACE_GRADE,
  BACKLIT_ICE_SSS,
  CYCLES_SPACE_PRESETS,
  NABOO_CHROME_PBR,
  SURFACE_LIGHTING,
  TATOOINE_ALBEDO,
  VELVET_MILKYWAY_GRADE,
} from './lightingPresets.js';

export {
  AGX_SPACE_GRADE,
  BACKLIT_ICE_SSS,
  CYCLES_SPACE_PRESETS,
  EV100_PRESETS,
  NABOO_CHROME_PBR,
  SURFACE_LIGHTING,
  TATOOINE_ALBEDO,
  VELVET_MILKYWAY_GRADE,
  ev100ToExposure,
  luminanceToEv100,
  luxToEv100,
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

const normalize3 = (v, fallback = [0, 1, 0]) => {
  const x = v?.[0] ?? fallback[0];
  const y = v?.[1] ?? fallback[1];
  const z = v?.[2] ?? fallback[2];
  const len = Math.hypot(x, y, z);
  return len > 1e-8 ? [x / len, y / len, z / len] : [...fallback];
};

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Rec.709 relative luminance for linear RGB triplet. */
export const linearLuminance = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];

/**
 * Converts a correlated color temperature in Kelvin [1000..40000] into a
 * luminance-normalized linear Rec.709 RGB triplet (D65 reference, Y = 1).
 */
export function kelvinToLinearRgb(kelvin, { normalize = 'luma' } = {}) {
  const t = clamp(Number(kelvin) || 5778, 1000, 40000) / 100;
  let r;
  let g;
  let b;
  if (t <= 66) {
    r = 1;
    g = clamp((99.4708025861 * Math.log(Math.max(t, 1e-3)) - 161.1195681661) / 255, 0, 1);
    b = t <= 19 ? 0 : clamp((138.5177312231 * Math.log(t - 10) - 305.0447927307) / 255, 0, 1);
  } else {
    r = clamp((329.698727446 * (t - 60) ** -0.1332047592) / 255, 0, 1);
    g = clamp((288.1221695283 * (t - 60) ** -0.0755148492) / 255, 0, 1);
    b = 1;
  }
  const lin = [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
  if (normalize === 'max') {
    const m = Math.max(lin[0], lin[1], lin[2], 1e-6);
    return [lin[0] / m, lin[1] / m, lin[2] / m];
  }
  const y = Math.max(linearLuminance(lin), 1e-6);
  return [lin[0] / y, lin[1] / y, lin[2] / y];
}

/** Canonical filmic & stellar correlated color temperatures (Kelvin). */
export const COLOR_TEMPS_K = Object.freeze({
  forgeTorch: 1800,
  cantinaSconce: 2700,
  tatooII: 3850,
  daylightWb: 5500,
  solarG2V: 5778,
  tatooI: 5860,
  d65: 6504,
  imperialDeck: 6800,
});

/** Main-sequence Morgan-Keenan spectral class temperatures (Kelvin) and linear tints. */
export const SPECTRAL_CLASSES = Object.freeze({
  O: Object.freeze({ kelvin: 30000, rgb: Object.freeze(kelvinToLinearRgb(30000)) }),
  B: Object.freeze({ kelvin: 15000, rgb: Object.freeze(kelvinToLinearRgb(15000)) }),
  A: Object.freeze({ kelvin: 8800, rgb: Object.freeze(kelvinToLinearRgb(8800)) }),
  F: Object.freeze({ kelvin: 6600, rgb: Object.freeze(kelvinToLinearRgb(6600)) }),
  G: Object.freeze({ kelvin: 5778, rgb: Object.freeze(kelvinToLinearRgb(5778)) }),
  K: Object.freeze({ kelvin: 4400, rgb: Object.freeze(kelvinToLinearRgb(4400)) }),
  M: Object.freeze({ kelvin: 3200, rgb: Object.freeze(kelvinToLinearRgb(3200)) }),
});

export function spectralColor(spectralClass = 'G') {
  const key = String(spectralClass || 'G').trim().charAt(0).toUpperCase();
  const row = SPECTRAL_CLASSES[key] ?? SPECTRAL_CLASSES.G;
  return [...row.rgb];
}

/**
 * Eight canonical planet archetypes shared 1:1 with src/astra/planets/planetArchetypes.js.
 * `bondAlbedo` matches physical hemisphere reflectance; `planetShineColor` is linear Rec.709
 * surface + cloud + atmosphere bounce tint; `nightEmission` accounts for magma/city glow.
 */
export const PLANET_ARCHETYPES = Object.freeze({
  terrestrial: Object.freeze({
    archetype: 'terrestrial',
    bondAlbedo: 0.30,
    planetShineColor: Object.freeze([0.32, 0.56, 0.92]),
    atmoTint: Object.freeze([0.38, 0.66, 1.0]),
    nightEmission: Object.freeze([0.002, 0.0018, 0.0012]),
  }),
  desert: Object.freeze({
    archetype: 'desert',
    bondAlbedo: 0.34,
    planetShineColor: Object.freeze([0.88, 0.60, 0.34]),
    atmoTint: Object.freeze([0.92, 0.72, 0.50]),
    nightEmission: Object.freeze([0.0, 0.0, 0.0]),
  }),
  gas_giant: Object.freeze({
    archetype: 'gas_giant',
    bondAlbedo: 0.42,
    planetShineColor: Object.freeze([0.94, 0.78, 0.56]),
    atmoTint: Object.freeze([0.96, 0.80, 0.58]),
    nightEmission: Object.freeze([0.0, 0.0, 0.0]),
  }),
  ice: Object.freeze({
    archetype: 'ice',
    bondAlbedo: 0.62,
    planetShineColor: Object.freeze([0.74, 0.88, 1.0]),
    atmoTint: Object.freeze([0.66, 0.84, 1.0]),
    nightEmission: Object.freeze([0.0, 0.0, 0.0]),
  }),
  volcanic: Object.freeze({
    archetype: 'volcanic',
    bondAlbedo: 0.06,
    planetShineColor: Object.freeze([0.98, 0.30, 0.07]),
    atmoTint: Object.freeze([0.86, 0.26, 0.08]),
    nightEmission: Object.freeze([0.055, 0.015, 0.003]),
  }),
  ecumenopolis: Object.freeze({
    archetype: 'ecumenopolis',
    bondAlbedo: 0.14,
    planetShineColor: Object.freeze([0.76, 0.62, 0.46]),
    atmoTint: Object.freeze([0.80, 0.70, 0.56]),
    nightEmission: Object.freeze([0.036, 0.024, 0.011]),
  }),
  ocean_storm: Object.freeze({
    archetype: 'ocean_storm',
    bondAlbedo: 0.38,
    planetShineColor: Object.freeze([0.28, 0.54, 0.86]),
    atmoTint: Object.freeze([0.34, 0.58, 0.84]),
    nightEmission: Object.freeze([0.001, 0.0012, 0.0015]),
  }),
  barren: Object.freeze({
    archetype: 'barren',
    bondAlbedo: 0.12,
    planetShineColor: Object.freeze([0.46, 0.45, 0.43]),
    atmoTint: Object.freeze([0.18, 0.18, 0.20]),
    nightEmission: Object.freeze([0.0, 0.0, 0.0]),
  }),
});

const ARCHETYPE_ALIASES = Object.freeze({
  tatooine: 'desert',
  jakku: 'desert',
  geonosis: 'desert',
  jedha: 'desert',
  arrakis: 'desert',
  nevarro: 'desert',
  sand: 'desert',
  naboo: 'terrestrial',
  endor: 'terrestrial',
  yavin4: 'terrestrial',
  scarif: 'terrestrial',
  takodana: 'terrestrial',
  alderaan: 'terrestrial',
  earth: 'terrestrial',
  kashyyyk: 'terrestrial',
  dathomir: 'volcanic',
  mustafar: 'volcanic',
  sullust: 'volcanic',
  lava: 'volcanic',
  magma: 'volcanic',
  hoth: 'ice',
  ilum: 'ice',
  crait: 'ice',
  starkiller: 'ice',
  europa: 'ice',
  snow: 'ice',
  bespin: 'gas_giant',
  yavin: 'gas_giant',
  saturn: 'gas_giant',
  jupiter: 'gas_giant',
  gas: 'gas_giant',
  coruscant: 'ecumenopolis',
  hosnian: 'ecumenopolis',
  corellia: 'ecumenopolis',
  narshaddaa: 'ecumenopolis',
  city: 'ecumenopolis',
  kamino: 'ocean_storm',
  moncala: 'ocean_storm',
  ocean: 'ocean_storm',
  water: 'ocean_storm',
  exegol: 'ocean_storm',
  moon: 'barren',
  deathstar: 'barren',
  mandalore: 'barren',
  rock: 'barren',
});

/** Resolves a planet archetype descriptor from an id, archetype name, look, or system object. */
export function resolvePlanetArchetype(input) {
  if (input && typeof input === 'object') {
    const raw = input.archetype ?? input.body?.archetype ?? input.body?.look ?? input.look ?? input.id;
    const base = resolvePlanetArchetype(raw);
    if (Array.isArray(input.planetShineColor) || Number.isFinite(input.bondAlbedo)) {
      return {
        ...base,
        bondAlbedo: Number.isFinite(input.bondAlbedo) ? clamp(input.bondAlbedo, 0, 1) : base.bondAlbedo,
        planetShineColor: Array.isArray(input.planetShineColor) ? input.planetShineColor.slice(0, 3) : base.planetShineColor,
      };
    }
    return base;
  }
  const key = String(input ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (PLANET_ARCHETYPES[key]) return PLANET_ARCHETYPES[key];
  if (ARCHETYPE_ALIASES[key]) return PLANET_ARCHETYPES[ARCHETYPE_ALIASES[key]];
  for (const [alias, arch] of Object.entries(ARCHETYPE_ALIASES)) {
    if (key.includes(alias)) return PLANET_ARCHETYPES[arch];
  }
  return PLANET_ARCHETYPES.barren;
}

/** Deep-space / orbital lighting constants (Rogue One / NASA / Cycles agy-space-ilm-v002 parity). */
export const SPACE_LIGHTING = Object.freeze({
  vacuumAmbientFloor: 0.0,
  starlightFillRatio: 0.006,
  starlightFillRange: Object.freeze([0.004, 0.008]),
  starlightFillColor: Object.freeze([0.78, 0.86, 0.98]),
  galacticPlaneColor: Object.freeze([0.96, 0.78, 0.58]),
  keyIntensity: 2.35,
  planetLambertKey: 1.35,
  secondaryKeyRatio: 0.55,
  planetShineRatioMin: 0.04,
  planetShineRatioMax: 0.14,
  ringShineRatio: 0.04,
  ringShineColor: Object.freeze([0.95, 0.85, 0.68]),
  eclipseRimGain: 0.06,
  solarAngularRadiusDeg: 0.266,
  bloomThreshold: 2.8,
  bloomStrength: 0.14,
  legacyBloomThreshold: 1.4,
  legacyBloomStrength: 0.35,
  ev100: 14.5,
});

/** CPU twin for Barré-Brisebois 4-ALU backlit translucent wrap-SSS scalar. */
export function barreBriseboisSss(viewDir, lightDir, normal, thickness = 1, cfg = BACKLIT_ICE_SSS) {
  const v = normalize3(viewDir, [0, 0, 1]);
  const l = normalize3(lightDir, [0, 1, 0]);
  const n = normalize3(normal, [0, 1, 0]);
  const hx = -l[0] + n[0] * cfg.distortion;
  const hy = -l[1] + n[1] * cfg.distortion;
  const hz = -l[2] + n[2] * cfg.distortion;
  const d = clamp(v[0] * hx + v[1] * hy + v[2] * hz, 0, 1);
  return d ** cfg.power * clamp(thickness, 0, 1) * cfg.scale;
}

/** CPU twin for the velvet-black Milky Way plate toe/contrast/saturation grade (linear RGB). */
export function velvetMilkyWayGrade(rgb, exposure = 1.0, cfg = VELVET_MILKYWAY_GRADE) {
  const r = Math.max(0, Number(rgb?.[0]) || 0) * exposure;
  const g = Math.max(0, Number(rgb?.[1]) || 0) * exposure;
  const b = Math.max(0, Number(rgb?.[2]) || 0) * exposure;
  const lum = linearLuminance([r, g, b]);
  const lo = cfg.toeLo * exposure;
  const hi = Math.max(lo + 1e-6, cfg.toeHi * exposure);
  const t = clamp((lum - lo) / (hi - lo), 0, 1);
  const toe = t * t * (3 - 2 * t);
  const lumC = lum * (cfg.floorMult + (1 - cfg.floorMult) * toe);
  const gain = ((lumC + 1e-6) ** cfg.contrastGammaExtra / (lum + 1e-6)) * lumC * cfg.gainMult;
  let gr = r * gain;
  let gg = g * gain;
  let gb = b * gain;
  const lf = linearLuminance([gr, gg, gb]);
  gr = Math.max(0, lf + (gr - lf) * cfg.saturationMult);
  gg = Math.max(0, lf + (gg - lf) * cfg.saturationMult);
  gb = Math.max(0, lf + (gb - lf) * cfg.saturationMult);
  return [gr, gg, gb];
}

/**
 * Analytic spherical-disk integral for orbital planet-shine bounce:
 * A uniform disk of angular radius alpha = asin(r / d) has cosine-weighted form factor
 * sin^2(alpha) = (r / d)^2 (Lambertian disk integral). Weighted by sub-observer solar
 * phase and Bond albedo, calibrated to [0.04..0.14] of key in low day-side orbit
 * (matching Cycles gal_90a Tatooine 0.09 and gal_92b ring 0.14).
 */
export function computePlanetShine({
  archetype = 'barren',
  planetShineColor = null,
  bondAlbedo = null,
  toPlanet = [0, -1, 0],
  sunDir = [0, 1, 0],
  distance = 2.0,
  radius = 1.0,
  keyIntensity = SPACE_LIGHTING.keyIntensity,
  ringBoost = 0,
} = {}) {
  const spec = resolvePlanetArchetype(
    planetShineColor || bondAlbedo != null ? { archetype, planetShineColor, bondAlbedo } : archetype,
  );
  const dirToPlanet = normalize3(toPlanet, [0, -1, 0]);
  const sun = normalize3(sunDir, [0, 1, 0]);
  const subObserverSun = -dot3(dirToPlanet, sun);
  const phase = clamp(subObserverSun * 0.65 + 0.35, 0, 1) ** 1.15;
  const r = Math.max(1e-4, Number(radius) || 1);
  const d = Math.max(r * 1.05, Number(distance) || r * 2);
  // Exact Lambertian disk form factor sin^2(alpha) = (r / d)^2, normalized for low orbit (d ~ 1.4r).
  const formFactor = clamp((r / d) * (r / d), 0, 1);
  const solidFactor = clamp(formFactor * 2.1, 0, 1);
  const albedoNorm = clamp(spec.bondAlbedo / 0.62, 0.1, 1);
  const reflectedRatio = clamp(
    (SPACE_LIGHTING.planetShineRatioMin +
      (SPACE_LIGHTING.planetShineRatioMax - SPACE_LIGHTING.planetShineRatioMin) * albedoNorm) *
      phase *
      solidFactor +
      clamp(ringBoost, 0, 1) * SPACE_LIGHTING.ringShineRatio * solidFactor,
    0,
    SPACE_LIGHTING.planetShineRatioMax + SPACE_LIGHTING.ringShineRatio,
  );
  const nightLuma = linearLuminance(spec.nightEmission);
  const nightFactor = (1 - phase) * solidFactor;
  const totalRatio = reflectedRatio + nightLuma * nightFactor;
  const color = [0, 1, 2].map((i) => spec.planetShineColor[i] * reflectedRatio + spec.nightEmission[i] * nightFactor * 2.5);
  const peak = Math.max(color[0], color[1], color[2], 1e-6);
  return {
    archetype: spec.archetype,
    color: totalRatio > 1e-6 ? color.map((c) => c / peak) : [...spec.planetShineColor],
    ratio: totalRatio,
    intensity: keyIntensity * totalRatio,
    fromPlanet: dirToPlanet,
    awayFromPlanet: [-dirToPlanet[0], -dirToPlanet[1], -dirToPlanet[2]],
    phase,
    formFactor,
    solidFactor,
  };
}

export const computeDiskPlanetShine = computePlanetShine;

/** Starship interior, hangar, cantina, and subterranean chiaroscuro presets (inverse-square decay = 2). */
export const INTERIOR_LIGHTING = Object.freeze({
  imperialDeck: Object.freeze({
    id: 'imperialDeck',
    kelvin: COLOR_TEMPS_K.imperialDeck,
    color: Object.freeze(kelvinToLinearRgb(COLOR_TEMPS_K.imperialDeck)),
    decay: 2,
    lux: 420,
    ev100: luxToEv100(420),
    ambientRatio: 0.025,
    shellAlbedo: Object.freeze([0.04, 0.048, 0.06]),
  }),
  cantinaSconce: Object.freeze({
    id: 'cantinaSconce',
    kelvin: COLOR_TEMPS_K.cantinaSconce,
    color: Object.freeze(kelvinToLinearRgb(COLOR_TEMPS_K.cantinaSconce)),
    decay: 2,
    lux: 85,
    ev100: luxToEv100(85),
    ambientRatio: 0.03,
    shellAlbedo: Object.freeze([0.09, 0.058, 0.032]),
  }),
  mustafarForge: Object.freeze({
    id: 'mustafarForge',
    kelvin: COLOR_TEMPS_K.forgeTorch,
    color: Object.freeze(kelvinToLinearRgb(COLOR_TEMPS_K.forgeTorch)),
    decay: 2,
    lux: 260,
    ev100: luxToEv100(260),
    ambientRatio: 0.018,
    shellAlbedo: Object.freeze([0.05, 0.022, 0.015]),
  }),
  rancorPit: Object.freeze({
    id: 'rancorPit',
    kelvin: COLOR_TEMPS_K.cantinaSconce,
    color: Object.freeze(kelvinToLinearRgb(COLOR_TEMPS_K.cantinaSconce)),
    decay: 2,
    lux: 15,
    ev100: luxToEv100(15),
    ambientRatio: 0.015,
    shellAlbedo: Object.freeze([0.035, 0.03, 0.024]),
  }),
});

/** Enforces physical inverse-square falloff (decay = 2) on a PointLight or SpotLight. */
export function applyPhysicalDecay(light, { intensity, distance, kelvin = null } = {}) {
  if (!light) return light;
  light.decay = 2;
  if (Number.isFinite(intensity)) light.intensity = Math.max(0, intensity);
  if (Number.isFinite(distance)) light.distance = Math.max(0, distance);
  if (kelvin != null && light.color?.setRGB) {
    const rgb = kelvinToLinearRgb(kelvin, { normalize: 'max' });
    light.color.setRGB(rgb[0], rgb[1], rgb[2]);
  }
  return light;
}

/**
 * Shared uniform naming contract matching #3495 atmosphereNodes.js and src/astra/planets/.
 * Prevents drift between planet shaders, Hillaire T2 atmosphere, and lighting/IBL rigs.
 */
export const ATMO_UNIFORM_CONTRACT = Object.freeze({
  planet: Object.freeze({
    sunDir: 'uSunDir',
    sunColor: 'uSunColor',
    sunIntensity: 'uSunIntensity',
    secondarySunDir: 'uSecondarySunDir',
    secondarySunColor: 'uSecondarySunColor',
    secondarySunIntensity: 'uSecondarySunIntensity',
  }),
  atmosphere: Object.freeze({
    radius: 'uR',
    center: 'uCenter',
    color: 'uAtmo',
    params: 'uAtmoP',
    sunset: 'uSunset',
    sunDirs: 'uSunDir',
    sunColors: 'uSunCol',
    inner: 'uInner',
    strength: 'uStrength',
  }),
});

/**
 * Shadow depth-bias & normal-bias calibration table (at reference texel = span / mapSize).
 * Tuned to avoid both peter-panning (floating feet/rocks/landing gear) and diagonal acne.
 */
export const SHADOW_BIAS_TABLE = Object.freeze({
  orbital: Object.freeze({
    refTexel: 0.025,
    bias: -0.00025,
    normalBiasTexels: 1.05,
    minScale: 0.25,
    maxBiasAbs: 0.0025,
    maxNormalBias: 0.45,
  }),
  surface: Object.freeze({
    refTexel: 0.018,
    bias: -0.00022,
    normalBiasTexels: 1.15,
    minScale: 0.25,
    maxBiasAbs: 0.003,
    maxNormalBias: 0.28,
  }),
  interior: Object.freeze({
    refTexel: 0.006,
    bias: -0.00018,
    normalBiasTexels: 0.85,
    minScale: 0.2,
    maxBiasAbs: 0.0015,
    maxNormalBias: 0.06,
  }),
});

/** Computes calibrated shadow bias and normalBias for a given orthographic cascade/frustum. */
// Negative either way: three's ShadowNode subtracts it under a reversed buffer and adds it otherwise.
export function shadowBiasFor({ domain = 'surface', span = 36, mapSize = 2048 } = {}) {
  const row = SHADOW_BIAS_TABLE[domain] ?? SHADOW_BIAS_TABLE.surface;
  const texel = Math.max(1e-5, Number(span) || 36) / Math.max(1, Number(mapSize) || 2048);
  const scale = Math.max(row.minScale, texel / row.refTexel);
  const rawBias = clamp(Math.abs(row.bias) * scale, 1e-5, row.maxBiasAbs);
  const normalBias = clamp(texel * row.normalBiasTexels, 0.001, row.maxNormalBias);
  return { bias: -rawBias, normalBias, texel };
}
