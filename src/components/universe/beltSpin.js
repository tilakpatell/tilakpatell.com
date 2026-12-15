// A belt's rocks turn, each about an axis of its own: an asteroid tumbles, and a field of them standing still read
// as a picture. The turn is in the vertex shader, in the rock's own space before its instance places it, so it costs
// nothing a frame on the processor and the batches' matrices are never written for it. A rock's axis, period and
// phase come from where it stands (a hash of its instance's place), so it turns the same way on every level and in
// both its batches, far and close, and its shader pits (rock.js's vRockObj, read before the turn) ride with it.
//
// SPIN: a turn's length in seconds, the smallest rocks at `shortest`, the largest at `longest`, each ±25 %.
//   (Real small asteroids turn in hours down to minutes, the smaller quicker; a turn of two to fifteen minutes is
//   one the eye sees move at a belt rock's distance without its looking spun.)
// spinOf(x, y, z, size, largest) → { axis, period, phase }: what the shader works out, in JS (tested)
// spinHook(material, { uBeltSpinT, uBeltSpinLargest }): the turn on a standard material's vertex shader; the
//   uniforms are shared, so one clock turns every batch

export const SPIN = Object.freeze({ shortest: 120, longest: 900 });

const fract = (v) => v - Math.floor(v);
// (Dave Hoskins's hash33, as the shader has it)
function hash3(x, y, z) {
  let p = [fract(x * 0.1031), fract(y * 0.103), fract(z * 0.0973)];
  const d = p[0] * (p[1] + 33.33) + p[1] * (p[0] + 33.33) + p[2] * (p[2] + 33.33);
  p = p.map((v) => v + d);
  return [fract((p[0] + p[1]) * p[2]), fract((p[0] + p[0]) * p[1]), fract((p[1] + p[0]) * p[0])];
}

export function spinOf(x, y, z, size, largest) {
  const h = hash3(x, y, z);
  let axis = h.map((v) => v * 2 - 1);
  const n = Math.hypot(...axis);
  axis = n > 1e-4 ? axis.map((v) => v / n) : [0, 1, 0];
  const share = Math.sqrt(Math.min(1, Math.max(0, size / largest)));
  const period = (SPIN.shortest + (SPIN.longest - SPIN.shortest) * share) * (0.75 + 0.5 * h[0]);
  return { axis, period, phase: 2 * Math.PI * h[1] };
}

const PARS = /* glsl */ `
uniform float uBeltSpinT;
uniform float uBeltSpinLargest;
vec3 beltSpinHash(vec3 q) {
  vec3 p = fract(q * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
mat3 beltSpin() {
  #ifdef USE_INSTANCING
  vec3 h = beltSpinHash(instanceMatrix[3].xyz);
  vec3 k = h * 2.0 - 1.0;
  k = length(k) > 1e-4 ? normalize(k) : vec3(0.0, 1.0, 0.0);
  float share = sqrt(clamp(length(instanceMatrix[0].xyz) / uBeltSpinLargest, 0.0, 1.0));
  float period = (${SPIN.shortest.toFixed(1)} + ${(SPIN.longest - SPIN.shortest).toFixed(1)} * share) * (0.75 + 0.5 * h.x);
  float a = 6.2831853 * (uBeltSpinT / period + h.y);
  float c = cos(a);
  float s = sin(a);
  // (Rodrigues: v c + (k × v) s + k (k · v)(1 − c), as a matrix, column by column)
  return mat3(
    c + k.x * k.x * (1.0 - c), k.z * s + k.x * k.y * (1.0 - c), -k.y * s + k.x * k.z * (1.0 - c),
    -k.z * s + k.y * k.x * (1.0 - c), c + k.y * k.y * (1.0 - c), k.x * s + k.y * k.z * (1.0 - c),
    k.y * s + k.z * k.x * (1.0 - c), -k.x * s + k.z * k.y * (1.0 - c), c + k.z * k.z * (1.0 - c)
  );
  #else
  return mat3(1.0);
  #endif
}`;

export function spinHook(mat, uniforms) {
  const prev = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        mat3 beltSpinM = beltSpin();
        objectNormal = beltSpinM * objectNormal;
        #ifdef USE_TANGENT
        objectTangent = beltSpinM * objectTangent;
        #endif`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = beltSpinM * transformed;');
  };
  mat.customProgramCacheKey = () => `${prevKey?.call(mat) ?? ''}|belt-spin`;
  return mat;
}
