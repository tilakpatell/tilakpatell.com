// A star's glare in the dust between you and it: its light spilling past
// whatever stands in front of it, and the lanes of shade those things throw
// outward. Light shafts, as a pass of a post chain on the classic renderer,
// knowing no world. GPU Gems 3's way (ch. 13, Mitchell's "Volumetric light
// scattering as a post-process"): the star's seen disc smeared outward from
// its middle. Here the disc is read off the scene's depth, not its colours,
// so a lamp or an engine is never smeared, and the smear is weighed by how
// much dust the pixel is seen through:
//
//   shaft(p) = seen(p) · through(d) · rim(r)
//
// - seen(p): of `taps` reads from the pixel toward the star's middle (over
//   `reach` of the frame's height at most), the share that land on the star's
//   disc with nothing in front, each weighed `decay` of the one before, the
//   nearest the pixel the most (seenOf: a weighted mean of reads that are
//   each 0 or 1, so a share). Beside the disc's edge it is high, `reach` out
//   it is none, and behind a rock that hides the disc it is none: a lane.
// - through(d): how much dust the eye looks through to what the pixel shows:
//   little in front of a hull at arm's length, all of it out to the sky
//   (throughAt), so a far rock fades into the glare and the ship does not.
// - rim(r): on the star's own disc (r its radii from the middle) the star is
//   the light, so nothing is added but toward its limb (rimAt), where the
//   glare outside it would otherwise start at a step.
//
// What is in the way is anything nearer than the star (its depth read
// against the star's own distance); a read off the frame, inside the disc,
// is taken as seen (nothing is known to be there), and anything at the near
// plane is not in the dust at all (a seat's cover: lib/three/depthMask.js).
//
// It is marched small (`scale` of the frame, its long side `cap` at most)
// into a one-channel half-float picture a later pass adds, by a colour:
// the star's, times how much dust there is (the scene's to say). A pixel
// further than `reach` from the disc costs one read and no march; the pass
// is off (no draw at all) while its gain is nothing.
//
//   SHAFTS                     the numbers
//   tapsAt(detail, step)       how many reads a pixel makes at a level of detail and a pace's step
//   seenOf(reads, decay)       the weighted share of the reads that see the star, 0 … 1
//   throughAt(d, depth)        the dust looked through to a thing d off, 0 … 1
//   rimAt(r, rim)              the share kept on the star's own disc, r radii from its middle, 0 … 1
//   frameFade(ndc, size, off)  how much is left as the star leaves the frame, 0 … 1
//   shaftAt({ reads, d, sky, r }, o) → the pixel's shaft, as the shader works it out
//   shaftSize(w, h)            the picture's size for a frame w × h
//   ShaftsPass                 the pass: aim({ camera, ndc, size, dist, radius, taps }) | aim(null), texture

import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

export const SHAFTS = Object.freeze({
  // reads a pixel, by the level of detail: none on low (nor its picture, nor its program)
  taps: Object.freeze({ low: 0, mid: 12, high: 20, ultra: 28 }),
  most: 32, // the loop's bound in the shader: no plan asks for more
  pace: Object.freeze([1, 0.6]), // the share of them kept at the pace's steps 0 and 1; none from step 2
  scale: 0.25, // the picture's side against the frame's
  cap: 480, // and its long side at most
  least: 48,
  decay: 0.9, // each read toward the star weighs this much of the one before
  reach: 0.4, // how far the smear runs, in the frame's heights
  rim: 0.88, // on the star's own disc, nothing is added inside this share of its radius
  depth: 60, // the dust is seen whole through about three of these (the map's units)
  nearCut: 1.5, // near planes: nearer than this is no thing in the dust
  clearance: 1.2, // a thing counts as in front of the star from this many of its radii before its middle
  off: 0.6, // how far past the frame's edge (in half-frames) the star's rim may be before the shafts are gone
});

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function tapsAt(detail, step = 0) {
  const plan = SHAFTS.taps[detail] ?? 0;
  const keep = SHAFTS.pace[step] ?? 0;
  return Math.min(SHAFTS.most, Math.round(plan * keep));
}

export function seenOf(reads, decay = SHAFTS.decay) {
  let sum = 0;
  let total = 0;
  let w = 1;
  for (const read of reads) {
    sum += w * read;
    total += w;
    w *= decay;
  }
  return total > 0 ? sum / total : 0;
}

export const throughAt = (d, depth = SHAFTS.depth) => 1 - Math.exp(-Math.max(0, d) / depth);

export const rimAt = (r, rim = SHAFTS.rim) => (r >= 1 ? 1 : smooth(rim, 1, r));

// `ndc`: the star's middle on the frame (−1 … 1 each way); `size`: its radius
// in half-frame heights. Whole while its rim is on the frame, gone once the
// rim is `off` past the edge.
export function frameFade([x, y], size = 0, off = SHAFTS.off) {
  const out = Math.max(Math.abs(x), Math.abs(y)) - 1 - size;
  return 1 - smooth(0, off, out);
}

// `sky`: the pixel shows the star or the sky behind it (all the dust is looked through); `r`: its distance
// from the star's middle in the star's radii
export function shaftAt({ reads, d = 0, sky = false, r = 2 }, { decay = SHAFTS.decay, depth = SHAFTS.depth, rim = SHAFTS.rim } = {}) {
  return seenOf(reads, decay) * (sky ? rimAt(r, rim) : throughAt(d, depth));
}

export function shaftSize(w, h, { scale = SHAFTS.scale, cap = SHAFTS.cap, least = SHAFTS.least } = {}) {
  const long = Math.max(w, h, 1);
  const k = Math.min(scale, cap / long);
  return [Math.max(least, Math.round(w * k)), Math.max(least, Math.round(h * k))];
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const SHAFTS_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDepth;
uniform vec2 uSun;
uniform float uSunR, uSunDepth, uAspect, uNear, uFar;
uniform float uDecay, uReach, uThrough, uNearCut, uRim;
uniform int uTaps;
varying vec2 vUv;
// how far off what a pixel shows is, from the depth it was drawn at
float distAt(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return uNear * uFar / max(uFar - d * (uFar - uNear), 1e-6);
}
// (interleaved gradient noise, Jimenez 2014: each pixel starts its reads a
// little apart from its neighbours', so a few reads don't show as rings; it
// keeps its place from frame to frame, so nothing crawls)
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// is the star's disc seen there: on the disc, and nothing nearer than the star
float seenAt(vec2 q) {
  if (length((uSun - q) * vec2(uAspect, 1.0)) > uSunR) return 0.0;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 1.0;
  return distAt(q) >= uSunDepth ? 1.0 : 0.0;
}
void main() {
  // (in the frame's heights, so a length is the same along and across)
  vec2 to = (uSun - vUv) * vec2(uAspect, 1.0);
  float far = length(to);
  float here = distAt(vUv);
  bool sky = here >= uSunDepth;
  float light = sky ? (far < uSunR ? smoothstep(uRim, 1.0, far / uSunR) : 1.0) : here <= uNearCut ? 0.0 : 1.0 - exp(-here / uThrough);
  if (light <= 0.0 || uTaps <= 0 || far - uSunR >= uReach) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec2 step = to / max(far, 1e-6) / vec2(uAspect, 1.0) * min(far, uReach);
  float j = ign(gl_FragCoord.xy);
  float sum = 0.0;
  float total = 0.0;
  float w = 1.0;
  float n = float(uTaps);
  for (int i = 0; i < ${SHAFTS.most}; i++) {
    if (i >= uTaps) break;
    sum += w * seenAt(vUv + step * ((float(i) + j) / n));
    total += w;
    w *= uDecay;
  }
  gl_FragColor = vec4(light * sum / total, 0.0, 0.0, 1.0);
}`;

export class ShaftsPass extends Pass {
  constructor() {
    super();
    this.uniforms = {
      tDepth: { value: null },
      uSun: { value: new THREE.Vector2(0.5, 0.5) },
      uSunR: { value: 0.1 },
      uSunDepth: { value: 1 },
      uAspect: { value: 1 },
      uNear: { value: 0.1 },
      uFar: { value: 1000 },
      uDecay: { value: SHAFTS.decay },
      uReach: { value: SHAFTS.reach },
      uThrough: { value: SHAFTS.depth },
      uNearCut: { value: 0.1 * SHAFTS.nearCut },
      uRim: { value: SHAFTS.rim },
      uTaps: { value: 0 },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: SHAFTS_FRAG, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.material);
    this.target = new THREE.WebGLRenderTarget(SHAFTS.least, SHAFTS.least, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false });
    this.enabled = false;
    this.needsSwap = false;
  }

  // the picture the march leaves, for whoever adds it
  get texture() {
    return this.target.texture;
  }

  // Where the star is and how it is read this frame, or null for none (the
  // pass off: nothing drawn). `ndc` its middle on the frame, `size` its
  // radius in half-frame heights, `dist` how far its middle is and `radius`
  // how big it is in the scene's units, `taps` the reads a pixel makes.
  aim(o) {
    if (!o || !(o.taps > 0)) {
      this.enabled = false;
      return false;
    }
    const u = this.uniforms;
    u.uSun.value.set(o.ndc[0] * 0.5 + 0.5, o.ndc[1] * 0.5 + 0.5);
    u.uSunR.value = Math.max(1e-4, o.size * 0.5);
    u.uSunDepth.value = Math.max(o.camera.near * 2, Math.min(o.dist - o.radius * SHAFTS.clearance, o.camera.far * 0.98));
    u.uAspect.value = o.camera.aspect;
    u.uNear.value = o.camera.near;
    u.uFar.value = o.camera.far;
    u.uNearCut.value = o.camera.near * SHAFTS.nearCut;
    u.uTaps.value = Math.min(SHAFTS.most, Math.round(o.taps));
    this.enabled = true;
    return true;
  }

  setSize(w, h) {
    const [sw, sh] = shaftSize(w, h);
    this.target.setSize(sw, sh);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
    this.target.dispose();
  }
}
