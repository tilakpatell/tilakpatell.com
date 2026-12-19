// Shared pure-TSL physical star PSF, Pogson photometry, CIE 1931 Planckian
// blackbody chromaticity (2,800 K - 28,000 K) and reversed-Z far-plane depth.
// Lives under src/astra/ so both /universe + /galaxy and #/tatooine share one
// single source of truth with +0 GLSL sites.

export const NYQUIST_SIGMA_PX = 0.58;
export const POGSON_BASE = 10 ** 0.4; // 2.51188643150958
export const ZERO_MAG_LUX = 2.54e-6;
export const SOLAR_WHITE_K = 5772;
export const MIN_STAR_KELVIN = 2800;
export const MAX_STAR_KELVIN = 28000;

const C2_NM_K = 1.438777e7;
const TO_RGB = [3.2406, -1.5372, -0.4986, -0.9689, 1.8758, 0.0415, 0.0557, -0.204, 1.057];
const BRADFORD = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296];
const BRADFORD_INV = [0.9869929, -0.1470543, 0.1599627, 0.4323053, 0.5183603, 0.0492912, -0.0085287, 0.0400428, 0.9684867];
const D65_XYZ = [0.9505, 1.0, 1.089];

const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));
const mat3Mul = (m, [x, y, z]) => [
  m[0] * x + m[1] * y + m[2] * z,
  m[3] * x + m[4] * y + m[5] * z,
  m[6] * x + m[7] * y + m[8] * z,
];

// Wyman-Sloan-Shirley 2013 analytic CIE 1931 2-deg observer lobes
function gaussianLobe(x, mu, s1, s2) {
  const t = (x - mu) / (x < mu ? s1 : s2);
  return Math.exp(-0.5 * t * t);
}

function cie1931Cmf(nm) {
  return [
    1.056 * gaussianLobe(nm, 599.8, 37.9, 31.0) + 0.362 * gaussianLobe(nm, 442.0, 16.0, 26.7) - 0.065 * gaussianLobe(nm, 501.1, 20.4, 26.2),
    0.821 * gaussianLobe(nm, 568.8, 46.9, 40.5) + 0.286 * gaussianLobe(nm, 530.9, 16.3, 31.1),
    1.217 * gaussianLobe(nm, 437.0, 11.8, 36.0) + 0.681 * gaussianLobe(nm, 459.0, 26.0, 13.8),
  ];
}

function blackbodyXyz(kelvin) {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let nm = 380; nm <= 780; nm += 5) {
    const p = 1 / (nm ** 5 * Math.expm1(C2_NM_K / (nm * kelvin)));
    const [cx, cy, cz] = cie1931Cmf(nm);
    x += p * cx;
    y += p * cy;
    z += p * cz;
  }
  return [x / y, 1, z / y];
}

const SOLAR_WHITE_XYZ = blackbodyXyz(SOLAR_WHITE_K);

/**
 * CIE 1931 Planckian blackbody linear Rec. 709 colour (unit luminance),
 * white-balanced to the solar photosphere (5,772 K -> D65).
 */
export function planckianStarRgb(kelvin, { whiteK = SOLAR_WHITE_K } = {}) {
  const k = clampNum(Number.isFinite(kelvin) ? kelvin : SOLAR_WHITE_K, MIN_STAR_KELVIN, MAX_STAR_KELVIN);
  const srcXyz = blackbodyXyz(k);
  const srcWhite = whiteK === SOLAR_WHITE_K ? SOLAR_WHITE_XYZ : blackbodyXyz(whiteK);
  const c = mat3Mul(BRADFORD, srcXyz);
  const s = mat3Mul(BRADFORD, srcWhite);
  const d = mat3Mul(BRADFORD, D65_XYZ);
  const adapted = mat3Mul(BRADFORD_INV, [c[0] * (d[0] / s[0]), c[1] * (d[1] / s[1]), c[2] * (d[2] / s[2])]);
  const rgb = mat3Mul(TO_RGB, adapted).map((v) => Math.max(0, v));
  const luma = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return luma > 1e-8 ? [rgb[0] / luma, rgb[1] / luma, rgb[2] / luma] : [1, 1, 1];
}

/** True Pogson flux ratio: 2.512^(refMag - mag) = 10^(-0.4 * (mag - refMag)). */
export const pogsonFlux = (magnitude, referenceMag = 0) => POGSON_BASE ** (referenceMag - magnitude);

/** Top-of-atmosphere illuminance in lux from visual magnitude m_V. */
export const starIlluminanceLux = (magnitude) => ZERO_MAG_LUX * pogsonFlux(magnitude, 0);

/** Solid angle (sr) subtended by one pixel at vertical FOV (rad) and pixel height. */
export function pixelSolidAngle(fovRad, heightPx) {
  const pxRad = (2 * Math.tan(fovRad * 0.5)) / Math.max(1, heightPx);
  return pxRad * pxRad;
}

/**
 * Nyquist-clamped 2D Gaussian PSF evaluation (pure JS twin of the TSL node).
 * Clamps sigma_eff >= minSigmaPx (0.58 px) and scales peak by exact 2D area
 * conservation (sigma_opt / sigma_eff)^2 so total integrated star flux stays
 * invariant across sub-pixel camera pans with zero flicker.
 */
export function nyquistFluxScale(sigmaOptPx, minSigmaPx = NYQUIST_SIGMA_PX) {
  const opt = Math.max(1e-4, sigmaOptPx);
  const sigmaEff = Math.max(opt, minSigmaPx);
  const ratio = opt / sigmaEff;
  return { sigmaEff, scale: Math.min(1, ratio * ratio) };
}

/** Exact peak pixel radiance for a star of illuminance E (lux) spread over sigmaEff px. */
export function nyquistPeakRadiance({ illuminanceLux, omegaPx, sigmaOptPx = NYQUIST_SIGMA_PX, minSigmaPx = NYQUIST_SIGMA_PX }) {
  const sigmaEff = Math.max(sigmaOptPx, minSigmaPx);
  return illuminanceLux / (Math.max(1e-18, omegaPx) * 2 * Math.PI * sigmaEff * sigmaEff);
}

/** Evaluates the flux-conserving Gaussian star PSF at radial pixel distance rPx. */
export function evaluateNyquistPsf(rPx, sigmaOptPx, minSigmaPx = NYQUIST_SIGMA_PX) {
  const { sigmaEff, scale } = nyquistFluxScale(sigmaOptPx, minSigmaPx);
  return scale * Math.exp(-(rPx * rPx) / (2 * sigmaEff * sigmaEff));
}

/**
 * Reversed-Z safe clip-space Z for far-plane stars.
 * In Three.js r186 perspective matrices, standard depth has P[2][2] < 0 (far -> w * 0.99999)
 * while reversed depth has P[2][2] >= 0 (far -> w * 1e-7, strictly > 0.0 cleared depth and
 * strictly behind every world object out to >100 km in 32-bit float depth).
 */
export function starClipZ(tsl, clipPos, reversedDepth = 'auto') {
  const { cameraProjectionMatrix, select } = tsl;
  const standardZ = clipPos.w.mul(0.99999);
  const reversedFarZ = clipPos.w.mul(1e-7);
  if (reversedDepth === true) return reversedFarZ;
  if (reversedDepth === false) return standardZ;
  const isReversed = cameraProjectionMatrix.element(2).z.greaterThanEqual(0);
  return select(isReversed, reversedFarZ, standardZ);
}

/**
 * Pure-TSL Nyquist-clamped, 2D-flux-conserving Gaussian PSF node pair for
 * instanced star quads (position: unit dir, aCorner: [-0.5..0.5]^2,
 * aColor: linear tint, aFlux or aStops, optional aSigmaPx).
 * Zero synthetic diffraction spikes, zero linear floor inflation, reversed-Z safe.
 */
export function createStarPsfNodes(tsl, {
  radius = 5096,
  uDpr = null,
  uPixelSolidAngle = null,
  uExposure = null,
  transmittance = null,
  fade = 1,
  reversedDepth = 'auto',
  minSigmaPx = NYQUIST_SIGMA_PX,
} = {}) {
  const {
    Fn,
    attribute,
    cameraProjectionMatrix,
    clamp,
    exp,
    float,
    length,
    max,
    min,
    modelViewMatrix,
    select,
    smoothstep,
    vec2,
    vec3,
    vec4,
    viewportSize,
  } = tsl;

  const dir = attribute('position', 'vec3');
  const corner = attribute('aCorner', 'vec2');
  const tint = attribute('aColor', 'vec3');
  const fluxAttr = attribute('aFlux', 'float');

  const dprNode = uDpr ?? float(1);
  const exposureNode = uExposure ?? float(1);
  const omegaNode = uPixelSolidAngle ?? float(1e-7);
  const transNode = transmittance ?? float(1);

  const effFlux = max(fluxAttr, 0).mul(fade).mul(transNode);
  // Optical core width grows weakly with flux; clamped to Nyquist sigma >= 0.58 px
  const sigmaOpt = clamp(float(0.32).add(effFlux.mul(0.08)), 0.25, 1.35).mul(dprNode);
  const sigmaEff = max(sigmaOpt, minSigmaPx);
  const spritePx = max(sigmaEff.mul(6.0), 4.0);

  // Exact 2D-integrated peak radiance L_peak = (E * exposure) / (omega_px * 2*pi*sigma_eff^2)
  const peak = effFlux.mul(exposureNode).div(max(omegaNode, 1e-15).mul(2 * Math.PI).mul(sigmaEff).mul(sigmaEff));
  const vColor = max(tint, vec3(0)).mul(peak).toVarying('vPsfColor');
  const vSigma = sigmaEff.toVarying('vPsfSigma');
  const vSpritePx = spritePx.toVarying('vPsfSpritePx');
  const vCoord = vec2(corner.x.add(0.5), float(0.5).sub(corner.y)).toVarying('vPsfCoord');

  const vertexNode = Fn(() => {
    const p = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(dir.mul(radius), 1))).toVar();
    const off = corner.mul(spritePx).div(viewportSize.mul(0.5)).mul(p.w);
    const clipZ = starClipZ(tsl, p, reversedDepth);
    return select(effFlux.greaterThan(0), vec4(p.xy.add(off), clipZ, p.w), vec4(2, 2, 2, 1));
  })();

  const colorNode = Fn(() => {
    const q = vCoord.sub(0.5).mul(vSpritePx);
    const r = length(q);
    const inv2s2 = float(0.5).div(vSigma.mul(vSigma));
    const core = exp(r.mul(r).negate().mul(inv2s2));
    // Smooth radial window so quad corners vanish cleanly without clipping artifacts
    const windowEdge = float(1).sub(smoothstep(vSpritePx.mul(0.42), vSpritePx.mul(0.5), r));
    const energy = min(core.mul(windowEdge), 1);
    return vec4(vColor.mul(energy), 1);
  })();

  return { vertexNode, colorNode };
}

/**
 * Builds a scene-linear HDR additive NodeMaterial for a Pogson + Planckian
 * starfield (intended to draw BEFORE bloom and AgX film tonemapping).
 */
export function createCatalogueStarMaterial({ THREE, MeshBasicNodeMaterial, tsl }, opts = {}) {
  const { vertexNode, colorNode } = createStarPsfNodes(tsl, opts);
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
  material.vertexNode = vertexNode;
  material.colorNode = colorNode;
  return material;
}
