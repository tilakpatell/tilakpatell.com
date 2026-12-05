// The house bloom on the classic renderer (./bloom.js says what it draws and
// why): three's UnrealBloomPass, its sizes, its blurs and its composite kept,
// with two things of the house's. Its bright pass glows only the light over
// the threshold, eased in over the knee and held down under the peak, read
// through finite() (a pixel that isn't a number reads as black, and nothing
// as hotter than 64: one bad pixel otherwise blurs into blocks of black) at
// four taps a quarter of a bloom texel round its middle, so a thin light
// moving across a bloom drawn smaller than half the frame doesn't shimmer.
// And its five mips fall away from the sharpest by the radius (each mip's
// tint, set from the radius before every frame, so a panel's slider moves
// the shape too), or by a look's own `falloff` where it names one.
//
//   new HouseBloomPass(resolution, strength, radius, threshold, { knee, peak, falloff })
//     the pass, with `knee`, `peak` and `falloff` live beside three's
//     `strength`, `radius` and `threshold`
//   BRIGHT: its bright pass's fragment shader

import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BLOOM, kneeOf, mipTints, peakOf } from './bloom';

// NaN and infinity both have every exponent bit set; tested on the bits,
// since a compiler allowed fast maths may drop isnan()
const FINITE = /* glsl */ `
vec3 finite(vec3 c) {
  bvec3 bad = equal(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u));
  return clamp(mix(c, vec3(0.0), bad), 0.0, 64.0);
}`;

export const BRIGHT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float uKnee;
uniform float uPeak;
uniform vec2 uStep;
varying vec2 vUv;
${FINITE}
vec3 at(vec2 o) { return finite(texture2D(tDiffuse, vUv + o).rgb); }
void main() {
  vec3 c = 0.25 * (at(-uStep) + at(vec2(uStep.x, -uStep.y)) + at(vec2(-uStep.x, uStep.y)) + at(uStep));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = max(uKnee, 1e-4);
  float soft = clamp(l - luminosityThreshold + k, 0.0, 2.0 * k);
  soft = soft * soft / (4.0 * k);
  float share = max(soft, l - luminosityThreshold) / max(l, 1e-4);
  gl_FragColor = vec4(c * share / (1.0 + l * share / uPeak), 1.0);
}`;

// (a peak of none, as a number a shader can hold)
const NONE = 1e9;

export class HouseBloomPass extends UnrealBloomPass {
  constructor(resolution = new THREE.Vector2(256, 256), strength = BLOOM.strength, radius = BLOOM.radius, threshold = BLOOM.threshold, { knee, peak, falloff = null } = {}) {
    super(resolution, strength, radius, threshold);
    const m = this.materialHighPassFilter;
    // (the material's uniforms are the pass's highPassUniforms: one object)
    m.uniforms.uKnee = { value: kneeOf({ threshold, knee }) };
    m.uniforms.uPeak = { value: Math.min(NONE, peakOf({ peak })) };
    m.uniforms.uStep = { value: new THREE.Vector2() };
    m.fragmentShader = BRIGHT;
    m.needsUpdate = true;
    this.falloff = falloff;
    this.step();
  }

  get knee() {
    return this.highPassUniforms.uKnee.value;
  }
  set knee(v) {
    this.highPassUniforms.uKnee.value = v;
  }
  get peak() {
    return this.highPassUniforms.uPeak.value;
  }
  set peak(v) {
    this.highPassUniforms.uPeak.value = Math.min(NONE, v);
  }

  // a quarter of a texel of the bright pass's own target
  step() {
    const t = this.renderTargetBright;
    this.highPassUniforms.uStep.value.set(0.25 / Math.max(1, t.width), 0.25 / Math.max(1, t.height));
  }

  setSize(width, height) {
    super.setSize(width, height);
    this.step();
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    const tints = mipTints(this.radius, this.falloff ?? undefined);
    this.bloomTintColors.forEach((t, i) => t.setScalar(tints[i]));
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}
