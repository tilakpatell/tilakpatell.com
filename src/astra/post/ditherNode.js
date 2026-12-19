// Triangular-PDF (TPDF) blue-noise dithering for eliminating 8-bit dark-space
// banding in deep-space skies, galactic dust gradients and final post passes.
// Lives in src/astra/post/ so both WebGPU/TSL worlds and Tatooine share it with +0 GLSL sites.

/**
 * Maps two independent uniform samples u1, u2 in [0, 1] into a zero-mean
 * triangular PDF sample in [-1, +1] (variance 1/6).
 */
export function triangularDitherPdf(u1, u2) {
  return u1 - u2;
}

/**
 * Remaps a single uniform blue-noise sample u in [0, 1] into a zero-mean
 * triangular PDF sample in [-1, +1] (Vlachos / Valve VR technique).
 */
export function remapTriangularNoise(u) {
  const orig = u * 2 - 1;
  const sign = orig >= 0 ? 1 : -1;
  return sign * (1 - Math.sqrt(Math.max(0, 1 - Math.abs(orig))));
}

/**
 * Inline GLSL TPDF interleaved-gradient-noise dither helper (+0 ShaderMaterial sites)
 * for legacy WebGL sky/dust shaders before final sRGB encode.
 */
export const TRIANGULAR_DITHER_GLSL = /* glsl */ `
float tpdfIgn(vec2 p) {
  vec3 m = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(m.z * fract(dot(p, m.xy)));
}
vec3 triangularBlueDither(vec2 fragCoord, float levels) {
  float n1 = tpdfIgn(fragCoord);
  float n2 = tpdfIgn(fragCoord + vec2(47.0, 17.0));
  return vec3((n1 - n2) / max(levels, 1.0));
}`;

/**
 * Pure-TSL triangular blue-noise dither node for final display output.
 * Samples an optional 64x64 void-and-cluster blue-noise DataTexture when provided
 * (two decorrelated tile offsets -> exact TPDF blue noise), or falls back to
 * dual-tap Jimenez Interleaved Gradient Noise TPDF with zero extra texture binds.
 */
export function createBlueNoiseDitherNode(tsl, colorNode, {
  blueNoiseTexture = null,
  tileSize = 64,
  levels = 255,
  strength = 1,
  temporalSeed = null,
} = {}) {
  const { Fn, dot, float, floor, fract, max, mod, screenCoordinate, texture, vec2, vec3, vec4 } = tsl;

  return Fn(() => {
    const src = vec4(colorNode).toVar();
    const coord = floor(screenCoordinate.xy).toVar();
    const shift = temporalSeed ? vec2(temporalSeed.mul(5.588238), temporalSeed.mul(11.176476)) : vec2(0, 0);
    const p = coord.add(shift);

    let dither;
    if (blueNoiseTexture) {
      const inv = float(1 / Math.max(1, tileSize));
      const uvA = mod(p, float(tileSize)).add(0.5).mul(inv);
      const uvB = mod(p.add(vec2(23, 37)), float(tileSize)).add(0.5).mul(inv);
      const n1 = texture(blueNoiseTexture, uvA).r;
      const n2 = texture(blueNoiseTexture, uvB).r;
      dither = n1.sub(n2);
    } else {
      const ign = (xy) => fract(float(52.9829189).mul(fract(dot(xy, vec2(0.06711056, 0.00583715)))));
      const n1 = ign(p);
      const n2 = ign(p.add(vec2(47.0, 17.0)));
      dither = n1.sub(n2);
    }

    const amp = float(strength).div(max(float(levels), 1));
    const rgb = max(vec3(0), src.rgb.add(vec3(dither.mul(amp))));
    return vec4(rgb, src.a);
  })();
}
