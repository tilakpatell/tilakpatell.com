// Unified AAA shadow rig: wires #3495 csmSnap (0-px texel-snapped cascades),
// practical-logarithmic cascade splits (lambda = 0.72 / 0-18-85-400 m),
// 32-tap blue-noise/IGN Vogel-disk PCSS (pure TSL, +0 GLSL, reversed-Z safe),
// texel-scaled bias calibration, and #3495 screen-space contact shadows.

import { Vector3, NearestFilter } from 'three';
import {
  Fn,
  If,
  Loop,
  abs,
  clamp,
  float,
  frameId,
  int,
  interleavedGradientNoise,
  max,
  reference,
  renderGroup,
  screenCoordinate,
  texture,
  vogelDiskSample,
} from 'three/tsl';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { snapCascadeCamera, snapOrthoBounds, texelSize } from '../post/csmSnap.js';
import { CONTACT, createContactShadowNode } from '../post/contactShadowNode.js';
import { SPACE_LIGHTING, shadowBiasFor } from './lightingStandard.js';

export { snapCascadeCamera, snapOrthoBounds, texelSize };

export const AAA_CSM_LAMBDA = 0.72;
export const DEFAULT_SURFACE_SPLITS_M = Object.freeze([0.1, 18, 85, 400]);

export const PCSS_TIERS = Object.freeze({
  ultra: Object.freeze({ initial: 8, samples: 32, threshold: 0.05 }),
  high: Object.freeze({ initial: 8, samples: 24, threshold: 0.05 }),
  mid: Object.freeze({ initial: 6, samples: 16, threshold: 0.06 }),
  low: Object.freeze({ initial: 4, samples: 8, threshold: 0.08 }),
});

export const SHADOW_TIERS = Object.freeze({
  ultra: Object.freeze({ cascades: 4, mapSize: 2048, maxFar: 400, lightMargin: 180 }),
  high: Object.freeze({ cascades: 3, mapSize: 2048, maxFar: 320, lightMargin: 160 }),
  mid: Object.freeze({ cascades: 3, mapSize: 1024, maxFar: 220, lightMargin: 120 }),
  low: Object.freeze({ cascades: 2, mapSize: 1024, maxFar: 120, lightMargin: 90 }),
});

export const CONTACT_DOMAIN_DEFAULTS = Object.freeze({
  surface: Object.freeze({ steps: 8, maxDistance: CONTACT.maxDistance, thickness: CONTACT.thickness }),
  orbital: Object.freeze({ steps: 6, maxDistance: 1.8, thickness: 0.28 }),
  interior: Object.freeze({ steps: 8, maxDistance: 0.45, thickness: 0.06 }),
});

const GOLDEN_ANGLE = 2.399963229728653;
const DEFAULT_SEARCH_DEPTH_M = 18;
const MIN_PENUMBRA_TEXELS = 1.25;
const MAX_PENUMBRA_TEXELS = 28;

/**
 * Computes practical-logarithmic cascade split distances (Zhang et al. 2006).
 * Returns `count + 1` monotonically increasing distances from `near` to `far`.
 */
export function practicalCascadeSplits(near, far, count = 3, lambda = AAA_CSM_LAMBDA) {
  const n = Math.max(1, Math.round(Number(count) || 1));
  const lo = Math.max(1e-4, Number(near) || 0.1);
  const hi = Math.max(lo + 1e-3, Number(far) || 400);
  const w = Math.max(0, Math.min(1, Number.isFinite(lambda) ? lambda : AAA_CSM_LAMBDA));
  const splits = [lo];
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const uniformSplit = lo + (hi - lo) * f;
    const logSplit = lo * (hi / lo) ** f;
    splits.push(w * logSplit + (1 - w) * uniformSplit);
  }
  splits.push(hi);
  return splits;
}

/**
 * Converts cascade far edges into normalized `(0, 1]` break fractions expected by
 * Three.js `CSMShadowNode` `customSplitsCallback(amount, near, far, target)`.
 */
export function normalizedCascadeBreaks(near, far, count = 3, lambda = AAA_CSM_LAMBDA, customDistances = null) {
  const hi = Math.max(near + 1e-3, Number(far) || 400);
  if (Array.isArray(customDistances) && customDistances.length >= count) {
    const raw = customDistances.slice(-count);
    const out = [];
    for (let i = 0; i < count - 1; i++) {
      const frac = Math.max(1e-4, Math.min(0.999, Number(raw[i]) / hi));
      const prev = out[i - 1] ?? 0;
      out.push(Math.max(prev + 1e-4, frac));
    }
    out.push(1);
    return out;
  }
  const splits = practicalCascadeSplits(near, hi, count, lambda);
  return splits.slice(1).map((d, i) => (i === count - 1 ? 1 : Math.max(1e-4, Math.min(0.999, d / hi))));
}

/** CPU twin for Vogel-disk PCSS tap offset in unit disc space. */
export function vogelDiskOffset(index, count, angleOffset = 0) {
  const n = Math.max(1, count);
  const r = Math.sqrt((index + 0.5) / n);
  const theta = index * GOLDEN_ANGLE + angleOffset;
  return [Math.cos(theta) * r, Math.sin(theta) * r];
}

/** CPU twin for contact-hardening penumbra radius (world units). */
export function computePenumbraWidth(blockerGapM, angularRadiusDeg = SPACE_LIGHTING.solarAngularRadiusDeg, penumbraSize = 3.5, filterScale = 1) {
  if (!(blockerGapM > 0)) return 0;
  return blockerGapM * Math.tan((angularRadiusDeg * Math.PI) / 180) * penumbraSize * filterScale;
}

const PCSS_META = new WeakMap();

/** Returns `{ initial, samples, threshold, temporal }` metadata for a filter returned by `createVogelPcssFilter`. */
export const pcssFilterMeta = (filterFn) => PCSS_META.get(filterFn) ?? null;

/**
 * Creates a pure-TSL 32-tap (tier-scaled) interleaved-gradient-noise rotated
 * Vogel-disk PCSS shadow filter compatible with `LightShadow.filterNode` on r186.
 */
export function createVogelPcssFilter({
  quality = 'ultra',
  initial = null,
  samples = null,
  threshold = null,
  angularRadiusDeg = SPACE_LIGHTING.solarAngularRadiusDeg,
  penumbraSize = 3.5,
  filterScale = 1.0,
  searchDepth = DEFAULT_SEARCH_DEPTH_M,
  temporal = false,
} = {}) {
  const tier = PCSS_TIERS[quality] ?? PCSS_TIERS.high;
  const searchCount = Math.max(1, Math.min(16, Math.round(initial ?? tier.initial)));
  const filterCount = Math.max(1, Math.min(32, Math.round(samples ?? tier.samples)));
  const earlyThresh = Math.max(0, Math.min(0.45, threshold ?? tier.threshold));
  const perMetre = computePenumbraWidth(1, angularRadiusDeg, penumbraSize, filterScale);

  const fn = Fn(({ depthTexture, shadowCoord, shadow, depthLayer }, builder) => {
    depthTexture.compareFunction = null;
    depthTexture.minFilter = NearestFilter;
    depthTexture.magFilter = NearestFilter;

    const reversed = builder?.renderer?.reversedDepthBuffer === true;
    const readDepth = (uvCoord) => {
      const clampedUv = clamp(uvCoord, 0, 1);
      let s = texture(depthTexture, clampedUv);
      if (depthTexture.isArrayTexture) s = s.depth(depthLayer);
      return s.level(0).r;
    };
    const isBlocked = (d, z) => (reversed ? d.greaterThan(z) : d.lessThan(z));

    const cam = shadow.camera;
    const camRef = (prop) => reference(prop, 'float', cam).setGroup(renderGroup);
    const span = max(abs(camRef('right').sub(camRef('left'))), float(1e-3));
    const depthRange = max(abs(camRef('far').sub(camRef('near'))), float(1e-3));
    const mapSizeRef = reference('mapSize', 'vec2', shadow).setGroup(renderGroup);
    const texel = float(1).div(max(mapSizeRef.x, float(1)));
    const z = shadowCoord.z;

    const pixel = temporal ? screenCoordinate.xy.add(float(frameId.mod(64)).mul(5.588238)) : screenCoordinate.xy;
    const phi = interleavedGradientNoise(pixel).mul(Math.PI * 2);

    const searchRadius = clamp(float(perMetre * searchDepth).div(span), texel.mul(MIN_PENUMBRA_TEXELS), texel.mul(MAX_PENUMBRA_TEXELS));
    const blockerSum = float(0).toVar();
    const blockerCount = float(0).toVar();
    Loop({ start: int(0), end: int(searchCount), type: 'int', condition: '<' }, ({ i }) => {
      const offset = vogelDiskSample(i, int(searchCount), phi).mul(searchRadius);
      const d = readDepth(shadowCoord.xy.add(offset));
      If(isBlocked(d, z), () => {
        blockerSum.addAssign(d);
        blockerCount.addAssign(1);
      });
    });

    const ratio = blockerCount.div(searchCount);
    const lit = float(1).toVar();
    If(ratio.greaterThanEqual(1 - earlyThresh), () => {
      lit.assign(0);
    }).ElseIf(ratio.greaterThan(earlyThresh), () => {
      const meanBlocker = blockerSum.div(max(blockerCount, float(1)));
      const gapMetres = abs(z.sub(meanBlocker)).mul(depthRange);
      const radius = clamp(gapMetres.mul(perMetre).div(span), texel.mul(MIN_PENUMBRA_TEXELS), texel.mul(MAX_PENUMBRA_TEXELS));
      const open = float(0).toVar();
      Loop({ start: int(0), end: int(filterCount), type: 'int', condition: '<' }, ({ i }) => {
        const offset = vogelDiskSample(i, int(filterCount), phi).mul(radius);
        const d = readDepth(shadowCoord.xy.add(offset));
        If(isBlocked(d, z).not(), () => {
          open.addAssign(1);
        });
      });
      lit.assign(open.div(filterCount));
    });
    return lit;
  });

  PCSS_META.set(fn, { initial: searchCount, samples: filterCount, threshold: earlyThresh, temporal: Boolean(temporal) });
  return fn;
}

/**
 * CSMShadowNode specialization that forwards `filterNode` onto every cloned cascade
 * shadow (r186 `LightShadow.copy()` omits it), enforces `fade = true`, applies
 * texel-scaled bias calibration. Three's updateBefore already snaps each cascade to its texels.
 */
export class AaaCSMShadowNode extends CSMShadowNode {
  constructor(light, data = {}, opts = {}) {
    const lambda = opts.lambda ?? AAA_CSM_LAMBDA;
    const customDistances = opts.customDistances ?? null;
    const csmData = {
      ...data,
      mode: 'custom',
      customSplitsCallback: (amount, near, far, target) => {
        const breaks = normalizedCascadeBreaks(near, far, amount, lambda, customDistances);
        for (const b of breaks) target.push(b);
      },
    };
    super(light, csmData);
    this.isAaaCSMShadowNode = true;
    this.isCSMShadowNode = true;
    this.fade = opts.fade !== false;
    this.filterNodeFn = opts.filterNode ?? null;
    this.domain = opts.domain ?? 'surface';
    this.reversedZ = opts.reversedZ === true;
    this.lambda = lambda;
  }

  _init(builder) {
    super._init(builder);
    if (builder?.renderer?.reversedDepthBuffer !== undefined) {
      this.reversedZ = builder.renderer.reversedDepthBuffer === true;
    }
    this.syncCascades();
  }

  syncCascades() {
    for (const lw of this.lights) {
      if (this.filterNodeFn) lw.shadow.filterNode = this.filterNodeFn;
      const cam = lw.shadow.camera;
      const span = Math.abs(cam.right - cam.left);
      const mapSize = lw.shadow.mapSize?.width ?? lw.shadow.mapSize?.x ?? 2048;
      if (span > 0) {
        const cal = shadowBiasFor({ domain: this.domain, span, mapSize, reversedZ: this.reversedZ });
        lw.shadow.bias = cal.bias;
        lw.shadow.normalBias = cal.normalBias;
      }
    }
  }

  updateFrustums() {
    super.updateFrustums();
    if (this.lights.length) this.syncCascades();
  }

  free() {
    for (const node of this._shadowNodes ?? []) node?.dispose?.();
    this.dispose();
  }
}

/**
 * Configures a `DirectionalLight` with either a snapped multi-cascade `AaaCSMShadowNode`
 * or a single light-space texel-snapped orthographic shadow map plus 32-tap Vogel PCSS.
 */
export function createAaaShadowRig({
  light,
  domain = 'surface',
  quality = 'high',
  csm = true,
  cascades = null,
  mapSize = null,
  maxFar = null,
  lightMargin = null,
  lambda = AAA_CSM_LAMBDA,
  customDistances = null,
  span = 64,
  pcss = true,
  temporal = false,
  angularRadiusDeg = SPACE_LIGHTING.solarAngularRadiusDeg,
  penumbraSize = 3.5,
  reversedZ = false,
} = {}) {
  if (!light) throw new Error('createAaaShadowRig requires a DirectionalLight');
  const tier = SHADOW_TIERS[quality] ?? SHADOW_TIERS.high;
  const resolvedMap = Math.max(256, Math.round(mapSize ?? tier.mapSize));
  const resolvedFar = Math.max(10, Number(maxFar ?? tier.maxFar));
  const resolvedMargin = Math.max(10, Number(lightMargin ?? tier.lightMargin));
  const resolvedCascades = Math.max(1, Math.round(cascades ?? tier.cascades));
  const filterNode = pcss ? createVogelPcssFilter({ quality, temporal, angularRadiusDeg, penumbraSize }) : null;

  light.castShadow = true;
  light.shadow.mapSize.set(resolvedMap, resolvedMap);
  if (filterNode) light.shadow.filterNode = filterNode;

  let csmNode = null;
  const halfSpan = Math.max(1, Number(span) || 64) * 0.5;
  if (csm && resolvedCascades > 1) {
    light.shadow.camera.near = domain === 'interior' ? 0.1 : 0.5;
    light.shadow.camera.far = resolvedMargin * 2 + resolvedFar * 2;
    csmNode = new AaaCSMShadowNode(
      light,
      { cascades: resolvedCascades, maxFar: resolvedFar, lightMargin: resolvedMargin },
      { lambda, customDistances, filterNode, domain, reversedZ, fade: true },
    );
    light.shadow.shadowNode = csmNode;
  } else {
    const cam = light.shadow.camera;
    Object.assign(cam, {
      left: -halfSpan,
      right: halfSpan,
      top: halfSpan,
      bottom: -halfSpan,
      near: domain === 'interior' ? 0.1 : 0.5,
      far: Math.max(halfSpan * 8, resolvedMargin * 2),
    });
    const cal = shadowBiasFor({ domain, span: halfSpan * 2, mapSize: resolvedMap, reversedZ });
    light.shadow.bias = cal.bias;
    light.shadow.normalBias = cal.normalBias;
    cam.updateProjectionMatrix();
  }

  return {
    light,
    csm: csmNode,
    filterNode,
    domain,
    quality,
    mapSize: resolvedMap,
    maxFar: resolvedFar,
    lightMargin: resolvedMargin,
    lambda,
    halfSpan,
    reversedZ,
    _projectionKey: '',
    _dir: new Vector3(0, 1, 0),
    _target: new Vector3(),
    dispose() {
      if (csmNode) {
        csmNode.free();
        if (light.shadow.shadowNode === csmNode) light.shadow.shadowNode = null;
      }
      light.shadow.map?.dispose?.();
    },
  };
}

/**
 * Updates a shadow rig each frame: repositions the directional light along `sunDir`
 * around `target` (or `camera.position`), refits CSM frustums on projection change,
 * and snaps orthographic shadow bounds to light-space texels (`0` swimming).
 */
export function updateAaaShadowRig(rig, { camera = null, target = null, sunDir = null, span = null } = {}) {
  if (!rig?.light) return null;
  const { light, csm } = rig;
  if (sunDir) {
    if (Array.isArray(sunDir)) rig._dir.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    else rig._dir.copy(sunDir).normalize();
  } else {
    rig._dir.subVectors(light.position, light.target.position);
    if (rig._dir.lengthSq() > 1e-10) rig._dir.normalize();
    else rig._dir.set(0, 1, 0);
  }

  if (target) {
    if (Array.isArray(target)) rig._target.set(target[0], target[1], target[2]);
    else rig._target.copy(target);
  } else if (camera?.position) {
    rig._target.copy(camera.position);
  }

  if (csm) {
    light.target.position.copy(rig._target);
    light.position.copy(rig._target).addScaledVector(rig._dir, rig.lightMargin);
    light.target.updateMatrixWorld();
    light.updateMatrixWorld();
    if (csm.camera && camera?.isCamera) {
      const key = `${camera.fov},${camera.aspect},${camera.near},${camera.far},${camera.zoom}`;
      if (rig._projectionKey && key !== rig._projectionKey) csm.updateFrustums();
      rig._projectionKey = key;
    }
    return null;
  }

  const half = Number.isFinite(span) && span > 0 ? span * 0.5 : rig.halfSpan;
  rig.halfSpan = half;
  const cam = light.shadow.camera;
  cam.left = -half;
  cam.right = half;
  cam.top = half;
  cam.bottom = -half;
  cam.near = rig.domain === 'interior' ? 0.1 : 0.5;
  cam.far = Math.max(half * 8, rig.lightMargin * 2);

  const cal = shadowBiasFor({ domain: rig.domain, span: half * 2, mapSize: rig.mapSize, reversedZ: rig.reversedZ });
  light.shadow.bias = cal.bias;
  light.shadow.normalBias = cal.normalBias;

  light.target.position.copy(rig._target);
  light.position.copy(rig._target).addScaledVector(rig._dir, cam.far * 0.5);
  light.target.updateMatrixWorld();
  light.updateMatrixWorld();
  cam.position.copy(light.position);
  cam.up.set(0, 1, 0);
  if (Math.abs(rig._dir.y) > 0.99) cam.up.set(0, 0, 1);
  cam.lookAt(light.target.position);
  cam.updateMatrixWorld(true);
  return snapCascadeCamera(cam, rig.mapSize);
}

/**
 * Convenience wrapper over #3495's reversed-Z-safe `createContactShadowNode` with
 * domain-calibrated step counts, ray distances, and thicknesses.
 */
export function attachContactShadows({
  depthNode,
  normalNode,
  lightDir,
  camera,
  domain = 'surface',
  quality = 'high',
  reversedZ = true,
  steps = null,
  maxDistance = null,
  thickness = null,
} = {}) {
  const base = CONTACT_DOMAIN_DEFAULTS[domain] ?? CONTACT_DOMAIN_DEFAULTS.surface;
  const tierScale = quality === 'low' ? 0.6 : quality === 'mid' ? 0.75 : 1;
  const resolvedSteps = Math.max(4, Math.min(8, Math.round(steps ?? base.steps * tierScale)));
  return createContactShadowNode({
    depthNode,
    normalNode,
    lightDir: lightDir ?? new Vector3(0, 1, 0),
    camera,
    steps: resolvedSteps,
    maxDistance: maxDistance ?? base.maxDistance,
    thickness: thickness ?? base.thickness,
    reversedZ,
  });
}
