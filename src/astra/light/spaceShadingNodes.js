// Pure-TSL real-time space shading helpers replicating Blender Cycles (gal_90 / gal_92)
// in Three.js WebGPU: Barré-Brisebois 4-ALU backlit ice wrap-SSS, velvet-black
// Milky Way plate toe/grade, analytic disk-integral planet-shine bounce, and
// AgX Medium High Contrast look-equivalent s-curve + saturation. Zero raw GLSL sites.

import { ClampToEdgeWrapping, Data3DTexture, LinearFilter, NoColorSpace, RGBAFormat, UnsignedByteType } from 'three';
import { Fn, clamp, dot, float, log2, luminance, max, mix, normalize, pow, smoothstep, texture3D, vec3 } from 'three/tsl';
import { AGX_SPACE_GRADE, BACKLIT_ICE_SSS, VELVET_MILKYWAY_GRADE } from './lightingStandard.js';

/**
 * Barré-Brisebois (2011) 4-ALU backlit translucent wrap-SSS node for crystalline
 * ice ring boulders (gal_92b): `pow(clamp(dot(V, -L + N * distortion), 0, 1), power) * thickness`.
 */
export function barreBriseboisSssNode({
  viewDir,
  lightDir,
  normal,
  thickness = float(1),
  color = vec3(...BACKLIT_ICE_SSS.colorLinear),
  distortion = BACKLIT_ICE_SSS.distortion,
  power = BACKLIT_ICE_SSS.power,
  scale = BACKLIT_ICE_SSS.scale,
}) {
  const halfBack = vec3(lightDir).negate().add(vec3(normal).mul(distortion));
  const lobe = pow(clamp(dot(normalize(viewDir), halfBack), 0, 1), power);
  return vec3(color).mul(lobe.mul(thickness).mul(scale));
}

/**
 * Velvet-black Milky Way plate grade (matches sky_projector.py / galactic16):
 * crushes 8-bit sky-plate pedestal smoothly to 0.008 floor while lifting bright
 * ochre core contrast (+0.24 gamma) and saturation (1.16x).
 */
export function velvetMilkyWayNode(linearRgb, exposure = float(1)) {
  return Fn(([rgbIn, expIn]) => {
    const col = max(vec3(rgbIn), vec3(0)).mul(expIn);
    const lum = luminance(col);
    const toe = smoothstep(float(VELVET_MILKYWAY_GRADE.toeLo).mul(expIn), float(VELVET_MILKYWAY_GRADE.toeHi).mul(expIn), lum);
    const lumC = lum.mul(mix(float(VELVET_MILKYWAY_GRADE.floorMult), float(1), toe));
    const gain = pow(lumC.add(1e-6), float(VELVET_MILKYWAY_GRADE.contrastGammaExtra))
      .div(lum.add(1e-6))
      .mul(lumC)
      .mul(VELVET_MILKYWAY_GRADE.gainMult);
    const graded = max(col.mul(gain), vec3(0));
    const lf = luminance(graded);
    return max(mix(vec3(lf), graded, float(VELVET_MILKYWAY_GRADE.saturationMult)), vec3(0));
  })(linearRgb, exposure);
}

/**
 * Analytic spherical-disk (solid-angle) planet-shine diffuse bounce node for
 * spacecraft hulls in orbit (e.g. warm ochre Tatooine light on an ISD belly).
 * Uses `max(0, dot(N, toPlanet) * 0.72 + 0.28)` smooth hemisphere horizon wrap
 * weighted by the caller's solid-angle * phase * bondAlbedo radiance.
 */
export function diskPlanetShineNode({ normalWorld, toPlanetDir, bounceRadiance, albedo = vec3(1, 1, 1) }) {
  const nDotP = dot(normalize(normalWorld), normalize(toPlanetDir));
  const horizonWrap = clamp(nDotP.mul(0.72).add(0.28), 0, 1);
  return vec3(albedo).mul(vec3(bounceRadiance)).mul(horizonWrap.mul(horizonWrap));
}

/**
 * AgX Medium High Contrast look-equivalent grade applied on post-tonemap display-
 * linear RGB in [0, 1]: gentle smoothstep S-curve contrast + 1.06x saturation.
 */
export function agxMediumHighContrastNode(rgb, { contrast = AGX_SPACE_GRADE.contrast, saturation = AGX_SPACE_GRADE.saturation } = {}) {
  const c = clamp(vec3(rgb), 0, 1);
  const sCurve = c.mul(c).mul(c.mul(-2).add(3));
  const k = clamp(float((contrast - 1) * 1.4), 0, 0.5);
  const contrasted = mix(c, sCurve, k);
  const l = luminance(contrasted);
  return clamp(mix(vec3(l), contrasted, float(saturation)), 0, 1);
}

/** Blender 5.2 OCIO 2.5.0 AgX Log2 shaper and pre-baked 33^3 RGBA8 LUT contract. */
export const AGX_OCIO_LUT = Object.freeze({
  size: 33,
  minEv: -12.4739311883324,
  maxEv: 4.02606881166759,
  paths: Object.freeze({
    mediumHigh: '/astra/lut/agx-medium-high-33.rgba8',
    punchy: '/astra/lut/agx-punchy-33.rgba8',
  }),
});

/** Wraps raw 33^3 RGBA8 display-encoded sRGB bytes into a linear-filtered Data3DTexture. */
export function createAgxOcioLutTexture(bytes, size = AGX_OCIO_LUT.size) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const tex = new Data3DTexture(data, size, size, size);
  tex.format = RGBAFormat;
  tex.type = UnsignedByteType;
  tex.colorSpace = NoColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.wrapR = ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/** Fetches and constructs a baked Blender 5.2 OCIO AgX 3D LUT texture ('mediumHigh' | 'punchy'). */
export async function loadAgxOcioLut(look = 'mediumHigh', fetchFn = fetch) {
  const url = AGX_OCIO_LUT.paths[look] ?? AGX_OCIO_LUT.paths.mediumHigh;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`AgX LUT fetch failed (${res.status}): ${url}`);
  return createAgxOcioLutTexture(await res.arrayBuffer(), AGX_OCIO_LUT.size);
}

/**
 * Pure-TSL Blender 5.2 OCIO AgX 3D LUT transform: takes scene-referred linear
 * Rec.709 RGB and returns display-encoded sRGB in [0, 1]. Callers using
 * RenderPipeline MUST set `pipeline.outputColorTransform = false` so no second
 * tone-map or sRGB encode is applied.
 */
export function agxOcioLutNode(linearRgb, lutTexture, { exposure = 1, size = AGX_OCIO_LUT.size } = {}) {
  const minEv = float(AGX_OCIO_LUT.minEv);
  const invSpan = float(1 / (AGX_OCIO_LUT.maxEv - AGX_OCIO_LUT.minEv));
  const minLin = float(2 ** AGX_OCIO_LUT.minEv);
  const scale = float((size - 1) / size);
  const bias = float(0.5 / size);
  const expNode = exposure?.isNode ? exposure : float(exposure);
  return Fn(([rgbIn]) => {
    const lin = max(vec3(rgbIn).mul(expNode), vec3(0));
    const shaped = clamp(log2(max(lin, vec3(minLin))).sub(minEv).mul(invSpan), 0, 1);
    return texture3D(lutTexture, shaped.mul(scale).add(bias)).rgb;
  })(linearRgb);
}
