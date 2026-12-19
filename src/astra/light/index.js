// Shared physical lighting, shadows, bilateral GTAO, procedural PMREM IBL,
// and bounded volumetric light shafts for Astra and live shipped worlds.

export {
  AGX_SPACE_GRADE,
  ATMO_UNIFORM_CONTRACT,
  BACKLIT_ICE_SSS,
  COLOR_TEMPS_K,
  CYCLES_SPACE_PRESETS,
  EV100_PRESETS,
  INTERIOR_LIGHTING,
  NABOO_CHROME_PBR,
  PLANET_ARCHETYPES,
  SHADOW_BIAS_TABLE,
  SPACE_LIGHTING,
  SPECTRAL_CLASSES,
  SURFACE_LIGHTING,
  TATOOINE_ALBEDO,
  VELVET_MILKYWAY_GRADE,
  applyPhysicalDecay,
  barreBriseboisSss,
  computeDiskPlanetShine,
  computePlanetShine,
  ev100ToExposure,
  kelvinToLinearRgb,
  linearLuminance,
  luminanceToEv100,
  luxToEv100,
  resolvePlanetArchetype,
  shadowBiasFor,
  spectralColor,
  velvetMilkyWayGrade,
} from './lightingStandard.js';

export {
  AAA_CSM_LAMBDA,
  AaaCSMShadowNode,
  CONTACT_DOMAIN_DEFAULTS,
  DEFAULT_SURFACE_SPLITS_M,
  PCSS_TIERS,
  SHADOW_TIERS,
  attachContactShadows,
  computePenumbraWidth,
  createAaaShadowRig,
  createVogelPcssFilter,
  normalizedCascadeBreaks,
  pcssFilterMeta,
  practicalCascadeSplits,
  snapCascadeCamera,
  snapOrthoBounds,
  texelSize,
  updateAaaShadowRig,
  vogelDiskOffset,
} from './shadowRig.js';

export {
  GTAO_TIERS,
  aoMultiBounce,
  aoMultiBounceNode,
  bilateralWeight,
  createGtaoNode,
  gtaoTierFor,
  integrateArc,
  isSkyDepth,
  r2Noise,
  reconstructViewZ,
} from './gtaoNode.js';

export { buildEquirectIblTexture, createIblRig, iblCacheKey, readEquirectPixels } from './iblRig.js';

export {
  AGX_OCIO_LUT,
  agxMediumHighContrastNode,
  agxOcioLutNode,
  barreBriseboisSssNode,
  createAgxOcioLutTexture,
  diskPlanetShineNode,
  loadAgxOcioLut,
  velvetMilkyWayNode,
} from './spaceShadingNodes.js';

export {
  DEFAULT_MAX_CONTRIBUTION,
  DEFAULT_SHAFT_G,
  SHAFT_TIERS,
  clampShaftContribution,
  createVolumetricShaftsNode,
  henyeyGreenstein,
  projectSunToScreen,
  shaftsTierFor,
} from './volumetricShaftsNode.js';
