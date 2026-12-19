// Frozen calibrated lighting preset tables shared by lightingStandard.js:
//   - Houdini 22.0.508 Karma v009 / agy-atmo-dusk-v001 Tatooine surface presets
//   - Blender Cycles 128-SPP agy-space-ilm-v002/1.0 deep-space & orbital presets
//   - Velvet-black Milky Way plate grade, AgX look, Barré-Brisebois ice SSS, Naboo chrome

/** Tatooine terrain linear Rec.709 albedos (Houdini 22 Karma v009 / gal_91 64-SPP final lock). */
export const TATOOINE_ALBEDO = Object.freeze({
  sandRipples: Object.freeze([0.542, 0.379, 0.201]),
  chottCrust: Object.freeze([0.473, 0.322, 0.190]),
  desertGravel: Object.freeze([0.442, 0.296, 0.176]),
  sandstoneCliff: Object.freeze([0.455, 0.276, 0.135]),
  groundBounceShare: 0.41,
  meanGround: Object.freeze([0.49, 0.33, 0.18]),
  filmView: Object.freeze({ toe: 1.32, chroma: 1.44, shoulderK: 0.86 }),
});

/** Exact Blender Cycles 128-SPP hero shot look-match presets (agy-space-ilm-v002/1.0). */
export const CYCLES_SPACE_PRESETS = Object.freeze({
  isdTatooine: Object.freeze({
    keyKelvin: 6150,
    keyColor: Object.freeze([0.98, 0.99, 1.0]),
    keyDir: Object.freeze([-0.78, -0.34, 0.52]),
    keyEnergy: 6.4,
    angularDiameterDeg: 0.53,
    planetShineRatio: 0.09,
    planetShineColor: Object.freeze([0.96, 0.82, 0.66]),
    coolStarlightRatio: 0.035,
    coolStarlightColor: Object.freeze([0.78, 0.86, 0.98]),
    mwExposure: 0.88,
    agxExposure: 0.966,
    evOffset: -0.05,
    ventralHangarKelvin: 6800,
    ventralHangarColor: Object.freeze([0.68, 0.86, 1.0]),
  }),
  cassiniOrbital: Object.freeze({
    keyKelvin: 5780,
    keyColor: Object.freeze([1.0, 0.96, 0.90]),
    keyEnergy: 7.2,
    angularDiameterDeg: 0.32,
    planetShineRatio: 0.04,
    planetShineColor: Object.freeze([0.95, 0.85, 0.68]),
    mwExposure: 0.72,
    agxExposure: 0.946,
    evOffset: -0.08,
  }),
  insideRingChase: Object.freeze({
    keyKelvin: 5700,
    keyColor: Object.freeze([1.0, 0.95, 0.86]),
    keyDir: Object.freeze([-0.82, 0.22, 0.53]),
    keyEnergy: 9.5,
    angularDiameterDeg: 0.53,
    planetShineRatio: 0.14,
    planetShineColor: Object.freeze([0.98, 0.86, 0.68]),
    iceBounceRatio: 0.05,
    iceBounceColor: Object.freeze([0.62, 0.82, 1.0]),
    mwExposure: 0.78,
    agxExposure: 0.966,
    evOffset: -0.05,
  }),
  nabooChrome: Object.freeze({
    keyKelvin: 5860,
    keyColor: Object.freeze([1.0, 0.95, 0.88]),
    keyEnergy: 6.2,
    secondaryKelvin: 3850,
    secondaryColor: Object.freeze([1.0, 0.72, 0.42]),
    secondaryEnergy: 2.4,
    mwExposure: 0.95,
    envMapIntensityChrome: 4.8,
    agxExposure: 0.966,
    evOffset: -0.05,
  }),
});

/** Velvet-black Milky Way plate grade constants (matching sky_projector.py / galactic16). */
export const VELVET_MILKYWAY_GRADE = Object.freeze({
  pedestalSrgb: 0.012,
  toeLo: 0.0062,
  toeHi: 0.036,
  floorMult: 0.008,
  contrastGammaExtra: 0.24,
  gainMult: 1.18,
  saturationMult: 1.16,
  ditherLsb: 1.25,
});

/** AgX Medium High Contrast look-equivalent parameters. */
export const AGX_SPACE_GRADE = Object.freeze({
  contrast: 1.12,
  saturation: 1.06,
  defaultExposure: 0.966,
  defaultEvOffset: -0.05,
  ditherLsb: 1.25,
});

/** Barré-Brisebois 4-ALU backlit translucent ice wrap-SSS parameters (gal_92b). */
export const BACKLIT_ICE_SSS = Object.freeze({
  distortion: 0.30,
  power: 3.0,
  scale: 0.85,
  colorLinear: Object.freeze([0.38, 0.78, 1.15]),
});

/** Naboo N-1 mirror Nubian chromium reference PBR values (gal_90_04). */
export const NABOO_CHROME_PBR = Object.freeze({
  metalness: 1.0,
  roughness: 0.035,
  colorLinear: Object.freeze([0.91, 0.93, 0.96]),
  normalScale: 0.05,
  clearcoat: 0.95,
  clearcoatRoughness: 0.04,
  envMapIntensity: 4.8,
});

/**
 * Exact Houdini 22.0.508 Karma v009 / agy-atmo-dusk-v001 surface lighting presets
 * (linear Rec.709, 5500 K daylight white balance Bradford-adapted to D65).
 */
export const SURFACE_LIGHTING = Object.freeze({
  morning: Object.freeze({
    id: 'morning',
    aod550: 0.12,
    mieG: 0.72,
    levelLux: 31258.5,
    sunsOnLevelLux: 19300.6,
    skyOnLevelLux: 11957.9,
    sunsToSkyRatio: 1.61,
    ev100: 13.61,
    evComp: 0.02,
    suns: Object.freeze([
      Object.freeze({
        name: 'Tatoo I',
        kelvin: 5860,
        elevationDeg: 18.0,
        azimuthDeg: 105.37,
        dir: Object.freeze([0.9171, 0.309, 0.252]),
        angularRadiusDeg: 0.265,
        normalLux: 28436,
        onLevelLux: 8787,
        colorNormalized: Object.freeze([1.2459, 0.9683, 0.5898]),
      }),
      Object.freeze({
        name: 'Tatoo II',
        kelvin: 3850,
        elevationDeg: 20.02,
        azimuthDeg: 105.97,
        dir: Object.freeze([0.9033, 0.3424, 0.2586]),
        angularRadiusDeg: 0.265,
        normalLux: 30710,
        onLevelLux: 10514,
        colorNormalized: Object.freeze([1.2415, 0.9681, 0.6049]),
      }),
    ]),
    shadeColor: Object.freeze([0.956, 0.996, 1.168]),
    sunlitColor: Object.freeze([1.134, 0.979, 0.816]),
    dome: Object.freeze({
      zenith: Object.freeze([0.22, 0.42, 0.86]),
      midSky: Object.freeze([0.54, 0.68, 0.92]),
      horizonSun: Object.freeze([1.35, 0.98, 0.62]),
      horizonOpposite: Object.freeze([0.78, 0.80, 0.88]),
    }),
    groundAlbedo: TATOOINE_ALBEDO.meanGround,
  }),
  noon: Object.freeze({
    id: 'noon',
    aod550: 0.12,
    mieG: 0.72,
    levelLux: 101383,
    sunsOnLevelLux: 82634,
    skyOnLevelLux: 18749,
    sunsToSkyRatio: 4.41,
    ev100: 15.31,
    evComp: 0.0,
    suns: Object.freeze([
      Object.freeze({
        name: 'Tatoo I',
        kelvin: 5860,
        elevationDeg: 60.0,
        azimuthDeg: 180.0,
        dir: Object.freeze([0.0, 0.866025, 0.5]),
        angularRadiusDeg: 0.265,
        normalLux: 47593,
        onLevelLux: 41216,
        colorNormalized: Object.freeze([1.1532, 0.976, 0.7867]),
      }),
      Object.freeze({
        name: 'Tatoo II',
        kelvin: 3850,
        elevationDeg: 60.37,
        azimuthDeg: 184.16,
        dir: Object.freeze([-0.0359, 0.8692, 0.4932]),
        angularRadiusDeg: 0.265,
        normalLux: 47651,
        onLevelLux: 41418,
        colorNormalized: Object.freeze([1.1628, 0.9745, 0.7733]),
      }),
    ]),
    shadeColor: Object.freeze([1.0, 0.981, 1.185]),
    sunlitColor: Object.freeze([1.15, 0.976, 0.782]),
    dome: Object.freeze({
      zenith: Object.freeze([0.18, 0.44, 0.98]),
      midSky: Object.freeze([0.52, 0.74, 1.08]),
      horizonSun: Object.freeze([1.12, 1.04, 0.92]),
      horizonOpposite: Object.freeze([0.86, 0.92, 1.02]),
    }),
    groundAlbedo: TATOOINE_ALBEDO.meanGround,
  }),
  dusk: Object.freeze({
    id: 'dusk',
    aod550: 0.085,
    mieG: 0.82,
    levelLux: 1258.9,
    sunsOnLevelLux: 1011.9,
    skyOnLevelLux: 247.0,
    skyOnLevelRgbLux: Object.freeze([334.1, 220.4, 254.4]),
    sunsToSkyRatio: 4.10,
    ev100: 8.98,
    evComp: -1.75,
    canonicalEvComp: -2.25,
    suns: Object.freeze([
      Object.freeze({
        name: 'Tatoo I',
        kelvin: 5860,
        elevationDeg: 3.2,
        azimuthDeg: 261.6,
        dir: Object.freeze([-0.98773, 0.05582, 0.14586]),
        angularRadiusDeg: 0.30,
        normalLux: 6764,
        onLevelLux: 377.6,
        colorNormalized: Object.freeze([1.2771, 0.9522, 0.6571]),
      }),
      Object.freeze({
        name: 'Tatoo II',
        kelvin: 3850,
        elevationDeg: 9.8,
        azimuthDeg: 265.2,
        dir: Object.freeze([-0.98195, 0.17021, 0.08246]),
        angularRadiusDeg: 0.24,
        normalLux: 3726.7,
        onLevelLux: 634.3,
        colorNormalized: Object.freeze([1.4719, 0.9095, 0.5062]),
      }),
    ]),
    shadeColor: Object.freeze([1.239, 0.817, 0.944]),
    sunlitColor: Object.freeze([1.407, 0.93, 0.662]),
    domeCdM2: Object.freeze({
      zenith: Object.freeze([19.1, 18.9, 58.9]),
      midSkyWest: Object.freeze([208.3, 121.8, 110.1]),
      horizonWest: Object.freeze([2965, 1618, 438]),
      horizonEast: Object.freeze([556.5, 277.3, 136.4]),
    }),
    dome: Object.freeze({
      zenith: Object.freeze([0.077, 0.076, 0.238]),
      midSky: Object.freeze([0.843, 0.493, 0.446]),
      horizonSun: Object.freeze([3.2, 1.75, 0.47]),
      horizonOpposite: Object.freeze([1.15, 0.57, 0.28]),
    }),
    groundAlbedo: TATOOINE_ALBEDO.meanGround,
  }),
  night: Object.freeze({
    id: 'night',
    aod550: 0.06,
    mieG: 0.68,
    levelLux: 0.35,
    sunsOnLevelLux: 0.22,
    skyOnLevelLux: 0.13,
    sunsToSkyRatio: 1.69,
    ev100: -2.84,
    evComp: 0.0,
    suns: Object.freeze([
      Object.freeze({
        name: 'Ghomrassen',
        kelvin: 4900,
        elevationDeg: 38.0,
        azimuthDeg: 132.0,
        dir: Object.freeze([0.586, 0.616, 0.527]),
        angularRadiusDeg: 0.32,
        normalLux: 0.36,
        onLevelLux: 0.22,
        colorNormalized: Object.freeze([0.78, 0.90, 1.24]),
      }),
    ]),
    shadeColor: Object.freeze([0.12, 0.18, 0.34]),
    sunlitColor: Object.freeze([0.72, 0.86, 1.18]),
    dome: Object.freeze({
      zenith: Object.freeze([0.004, 0.008, 0.022]),
      midSky: Object.freeze([0.008, 0.015, 0.036]),
      horizonSun: Object.freeze([0.018, 0.028, 0.056]),
      horizonOpposite: Object.freeze([0.007, 0.012, 0.026]),
    }),
    groundAlbedo: TATOOINE_ALBEDO.meanGround,
  }),
});
