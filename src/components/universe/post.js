// How the universe map is drawn, after the scene itself: into an HDR target
// (multisampled short of a sharp screen: the canvas's own antialiasing
// doesn't reach an offscreen one, so the canvas goes without), then bloom for what's brighter than lit paint (the sun,
// lit windows, engines, shots), then one last pass: the tone map, the sRGB
// encoding and a light grade (a touch of contrast and saturation, a
// vignette), and, while the ship boosts, a rush: the Edge rush (./rush.js),
// the picture's edges poured back toward where the ship is going (the ship
// and the middle stay sharp), fringed, the vignette drawn in a little, and the heat
// haze behind its engines. A laser hit flashes the edges red. Near a black hole
// the picture is traced round it first, before the bloom, the universe map's
// and the galaxy's (createPost's `hole`, with the chain by itself; hole():
// holeLens.js's pass, its shadow, its disk and the sky bent round
// it, worked out from each pixel's ray, so its light blooms as the rest
// does). The tone map is the shoulder of Khronos' neutral one without
// its toe: everything under 0.8 stays exactly as drawn (the faint Milky Way,
// the planets' night sides, the signs' colours) and only what's brighter is
// rounded off toward white; or, for a scene that asks (createPost's `film`,
// the universe map's), a film's curve (lib/three/filmTone.js: a toe that
// keeps the faint sky, a shoulder that goes to white), with the glare's
// line moved to where that film runs out at the exposure held. While frames run long (lib/three/pace) the scene
// and its passes are drawn less sharp, a step at a time, and the last pass
// spreads them over the whole canvas (which keeps its size, so the names and
// the HUD over it stay crisp); still too slow at the softest, the scene
// turns the post off and draws straight to the canvas, as before there was
// any. Short of that, lite() drops the bloom (the costliest pass) and keeps
// the last one, so the tone map and the grade stay.
//
// The universe map's bloom is the lens's (createPost's `chain`, off by
// default, so the galaxy's and Cybertron's picture is as it was; its
// numbers ./look.js's CHAIN): lib/three/bloomChain's mip chain, thirteen
// taps down with Karis's average on the first level (a star or a bolt's tip
// can't flicker in it as it moves), a tent back up, each level at its
// weight and the light kept; a veil of all the light (a lit limb's haze, a
// sun's sky never quite black) under a glare of what's over the line. The
// rest take the house's (lib/three/bloomPass: three's UnrealBloomPass, its
// bright pass the light over the line, eased in over a knee and read through
// finite(), its mips falling away from the sharpest), with their look's
// knee, peak and falloff (the galaxy's: its own knee and falloff, no peak).
//
// Bloom and the last pass both read the scene through finite(): a pixel
// that isn't a number (some GPUs make one of a pow() just below zero, or a
// normal of length zero) reads as black, and nothing reads hotter than 64.
// Unchecked, the blur smears one bad pixel into blocks of black across the
// screen, bigger at each of its levels.
//
// spaceEnvironment(renderer, sky, { light, colour }) (or, made again and
// again, createSpaceEnvironment's make) is what shiny things
// reflect: the Milky Way, brought up, with the key light's glow where the
// key light is (`light`, the way toward it; `colour`, its star's, linear
// [r, g, b]) and a cool fill opposite, so metal catches the same light the
// scene is lit by.
//
// overlay(scene, camera) draws a second scene over the first with its own
// depth, before the bloom (the cockpit, from the pilot's seat, so its frame
// is always in front of whatever is out there and its lights glow too); null
// takes it off again.
//
// view(scene, camera) draws another scene in the first's place, from its own
// camera (the galaxy's holotable, while the map is open: the bloom and the
// grade as the flight has them, and nothing of the flight drawn); null puts
// the first back.
//
// The finish (the universe map asks for it; the galaxy and its surfaces,
// which draw through here too, keep their picture as it was): a blue-noise
// dither after the sRGB encode, a fraction of a step, so the dark gradients
// round the suns and the Maw don't band at 8 bits; a little film grain on
// top while asked (grain(k), moving each frame); a touch of chromatic
// aberration toward the edges (aberration(k): red and blue read a little
// apart, more in the boost and a hit); an exposure that opens up in the dark
// and stops down into a sun (exposure(k), lib/three/exposure.js); and the
// bloom worked out at half the frame, its long side no more than 640
// (bloomSize). setLevel(level) follows lib/three/pace: the sun's flare
// (flareOn, drawn by the scene) goes at step 2, the aberration at 3, and
// both come back as the frames do.
//
// And a lens, the universe map's alone (off by default, so the galaxy's
// picture is as it was): a toe (setToe(lo, hi)) that takes what's darker
// than `lo` to black and leaves what's brighter than `hi` exactly as drawn,
// smooth between, so the sky between the stars has a floor while the faint
// things above it (the Milky Way's band, a night side's city lights, a
// sign's colour, all over 0.08) keep theirs; more contrast (contrast(k)); and
// a soft edge (defocus(k)): the fine detail toward the corners blurred over
// five reads, nothing in the middle third where the ship is, so the eye
// stays on it. The soft edge goes at pace step 3 with the aberration.

//
// And a finish of its own for a scene that draws its sharpness itself (the
// universe map's: createPost's `upscale`, off by default, so the galaxy's
// picture is as it was). The scene says how sharp it could be drawn at
// most (`top`: the budget's least and the visitor's render resolution, over
// a canvas of the screen's own pixels, module.js's `canvas: 'screen'`), and
// the pace's steps come off that. Sharper than the canvas, the last pass
// averages source-pixel coverage in the universe map. Softer, the grade is
// worked out at the scene's size into an 8-bit picture and brought up by FSR 1
// (AMD's FidelityFX Super Resolution, GPUOpen, MIT): EASU, a Lanczos kernel
// stretched along the edge it finds, so edges come up as edges rather than
// stairs, and RCAS, a sharpen limited by each pixel's own contrast, which
// gives back what the stretch soft-focused without ringing; then the
// dither again, as the canvas is 8 bits too. Its multisampling follows the
// sharpness it's drawn at (samplesAt): none where the pixels are too small
// for a stair to show, two, then four as they grow, since a softer picture
// brought up shows its stairs bigger; where it's none, the universe map
// (with its chain, on High and Ultra) puts SMAA after the grade, while the
// scene is drawn at the canvas's own pixels (lib/three/finish's edgesAt).
// maxSamples caps it (the visitor's video settings), and glowing(on) takes
// the bloom off and back.
//
// And a temporal resolve, the universe map's (createPost's `temporal`, off by
// default, so the galaxy's, the Curve's and Cybertron's picture is as it
// was): lib/three/temporalResolve.js, the scene drawn a sub-pixel apart each
// frame and averaged over the frames by its depth and the camera (and, inside
// the flown ship's bounds, that ship's own frame: follow()), so a hull's lips
// and trench lines thinner than a pixel hold still as the camera turns. After
// the scene, its occlusion, the shafts and the black hole's trace; before the
// cockpit (drawn over it unjittered), the bloom and the grade (and the hit's
// red wash, which is the grade's). At every level with the visitor's
// anti-aliasing on (lib/three/finish's temporalOn), its history read more
// cheaply on Mid, Low and a small screen (temporalCheap); its history goes on
// a resize, a cut, a cap of 0 and another scene drawn in the first's place.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { CHAIN, LENS_V2, LOOK } from './look';
import { ChainBloomPass } from '../../lib/three/bloomChain';
import { HouseBloomPass } from '../../lib/three/bloomPass';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { blueNoiseTexture } from '../../lib/three/noise';
import { guardOf } from '../../lib/three/frameGuard';
import { setSpatialScale } from '../../lib/three/mipBias';
import { RCAS_STOPS, drawnRatio, edgesAt, rcasStops, samplesAt, temporalCheap, temporalOn, upscaling } from '../../lib/three/finish';
import { createTemporalResolve, jittered } from '../../lib/three/temporalResolve';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { budget } from '../../lib/device';
import { precompile } from '../../lib/three/renderer';
import { HoleTracePass, aimHole } from './holeLens';
import { ShaftsPass, tapsAt } from '../../lib/three/light/shafts';
import { createDepthMask } from '../../lib/three/depthMask';
import { RUSH, RUSH_GLSL, rushUniforms } from './rush';
import { AGX_GLSL, AGX_GREY, FILM_GLSL, glareLine } from '../../lib/three/filmTone';
import { createOcclusion } from '../../lib/three/stageOcclusion';

// (the key's and the fill's ways, and what metal reflects: spaceEnvironment.js,
// which the jump's overlay takes without this file's passes)
export { FILL, LIGHT, createSpaceEnvironment, spaceEnvironment } from './spaceEnvironment';

// bloom: only what's well past lit paint glows (lit surfaces top out near
// 2 under the key light; the sun, windows and engines are drawn hotter):
// the map's look's (./look.js) unless a scene brings its own (createPost's
// `bloom`, from its look.js), each post's a copy its ?debug panel can set
const SOFTEST = 0.6; // device pixels to a CSS one, at the least, however busy

// the bloom's first level: half the frame (a quarter on a small one), its
// long side no more than `cap`, never under 64 (UnrealBloomPass halves what
// it's given for its first level, so it's given twice this)
export function bloomSize(w, h, { small = false, cap = 640 } = {}) {
  const k = small ? 0.25 : 0.5;
  let bw = w * k;
  let bh = h * k;
  const long = Math.max(bw, bh);
  if (long > cap) {
    bw *= cap / long;
    bh *= cap / long;
  }
  return [Math.max(64, Math.round(bw)), Math.max(64, Math.round(bh))];
}

// how far red and blue read apart at the frame's edge: none on a low tier,
// a hair at rest (more and the sky's stars out toward the edges had
// coloured fringes, softening them), more in the boost's rush and a hit
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The universe map's lens (scene.js sets it). The toe is on linear light
// after exposure, where 0.08 is already 30 % grey on screen: wide, it took
// rocks and ships in shadow and planets' night sides down to black with the
// sky. It takes only what's darker than the dark between the stars, the sky
// shader's blue-black (sky/shaders.js's, galaxy/sky.js's: a luminance of
// about 0.005), so that dark and the faint stars scattered over it come
// through as the Star Wars galaxy draws them (its lens has no toe), and the
// bloom's veil over a black that is darker still goes to black; anything lit
// is left as it is. The contrast stays gentle, since it darkens what's under
// mid-grey too.
export const MAP_LENS = { toe: [0.0005, 0.004], contrast: 0.1 };

// The toe, as the last pass works it out on a luminance (`hi` 0: off; proved in
// proofs/Proofs/Sky.lean: `toe_keeps`, `toe_black`, `toe_bounds`, `dark_kept`)
export const toe = (l, lo, hi) => (hi > 0 ? l * smooth(lo, hi, l) : l);

// How much of the soft edge a pixel at uv (0…1) gets on a frame `aspect`
// wide: by its distance from the centre over the corner's, so a corner is
// whole and the middle untouched at any shape of screen
export const edgeWeight = ([u, v], aspect) => smooth(0.55, 1, Math.hypot((u - 0.5) * aspect, v - 0.5) / (0.5 * Math.hypot(aspect, 1)));

// how much of its steps a black hole's trace keeps at each of the pace's steps (lib/three/pace)
export const TRACE_PACE = [1, 0.85, 0.7, 0.55];

// The lens of lighting engine v2: ./look.js's LENS_V2 (the selective bloom, the halation, the grain)
export { LENS_V2 } from './look';

// The glow the bloom's first level holds for a pixel of scene light `l` (its light over the line, as the
// house's bright pass and the chain's first pass weigh it, the knee left out: the line is far past it), so
// the halation can start where the scene's light passed `core` at the exposure held: the chain's veil of all
// the light plus its glare's share over the line; the house's light over the line, held under its peak.
export function haloLine({ chain = false, threshold, strength = 1, veil = 0, peak = Infinity, core = LENS_V2.halation.core, exposure = 1 } = {}) {
  const l = core / Math.max(exposure, 1e-6);
  const over = Math.max(0, l - threshold);
  const glow = chain ? veil * l + strength * over : over / (1 + over / peak);
  return Math.max(glow, 1e-4);
}

export const aberrationFor = ({ rush = 0, hit = 0, tier = 'high', base = 0.0006 } = {}) => (tier === 'low' ? 0 : base + 0.0054 * rush + 0.0034 * hit);

// The finish's numbers (`upscale`): lib/three/finish.js, shared with the
// galaxy's node twin, which can't reach this file's GLSL
export { RCAS_STOPS, drawnRatio, rcasStops, samplesAt, upscaling } from '../../lib/three/finish';

// The most samples a pixel on a 4K-class target (3,000 wide or 1,700 tall, as drawn): four. Two half-float
// buffers multisampled eight times at 3840 × 2160 are over half a gigabyte, and their resolve the frame's
// cost; samplesAt never asks past four today, and this holds that whatever it, or the visitor's settings,
// come to ask. Any other size takes what it's asked.
export const MSAA_4K = 4;
export const samplesFor = (n, w = 0, h = 0) => (w >= 3000 || h >= 1700 ? Math.min(n, MSAA_4K) : n);

// EASU (FSR 1's edge-adaptive spatial upsampling), from three r186's
// FSR1Node (examples/jsm/tsl/display), itself after GPUOpen's ffx_fsr1.h:
// twelve texels round the pixel, the way the edge runs through them read
// from their luma, and an approximate Lanczos 2 stretched along it and
// narrowed across it, clamped to the nearest four so it never rings.
// Read with texelFetch at the picture's own texels (8 bits, sRGB, the
// perceptual space it's made for).
const EASU = `
uniform sampler2D tDiffuse;
uniform vec2 uIn;
varying vec2 vUv;
vec3 tap(ivec2 p) { return texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb; }
float lumaOf(vec3 s) { return s.r * 0.5 + s.g + s.b * 0.5; }
// (one of the four bilinear quadrants: a above, b left, c the middle, d right, e below)
void edge(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e) {
  float dirX = d - b;
  float lenX = max(abs(d - c), abs(c - b));
  float sX = clamp(abs(dirX) / max(lenX, 1.0 / 65536.0), 0.0, 1.0);
  dir.x += dirX * w;
  len += sX * sX * w;
  float dirY = e - a;
  float lenY = max(abs(e - c), abs(c - a));
  float sY = clamp(abs(dirY) / max(lenY, 1.0 / 65536.0), 0.0, 1.0);
  dir.y += dirY * w;
  len += sY * sY * w;
}
void lanczos(inout vec3 sum, inout float total, vec2 off, vec2 dir, vec2 len2, float lob, float clp, vec3 c) {
  vec2 v = vec2(off.x * dir.x + off.y * dir.y, -off.x * dir.y + off.y * dir.x) * len2;
  float d2 = min(dot(v, v), clp);
  float wB = 0.4 * d2 - 1.0;
  float wA = lob * d2 - 1.0;
  float w = (25.0 / 16.0 * wB * wB - (25.0 / 16.0 - 1.0)) * (wA * wA);
  sum += c * w;
  total += w;
}
void main() {
  vec2 pp = vUv * uIn - 0.5;
  vec2 fp = floor(pp);
  vec2 f = pp - fp;
  ivec2 i = ivec2(fp);
  //     b c
  //   e f g h
  //   i j k l
  //     n o
  vec3 sB = tap(i + ivec2(0, -1)), sC = tap(i + ivec2(1, -1));
  vec3 sE = tap(i + ivec2(-1, 0)), sF = tap(i), sG = tap(i + ivec2(1, 0)), sH = tap(i + ivec2(2, 0));
  vec3 sI = tap(i + ivec2(-1, 1)), sJ = tap(i + ivec2(0, 1)), sK = tap(i + ivec2(1, 1)), sL = tap(i + ivec2(2, 1));
  vec3 sN = tap(i + ivec2(0, 2)), sO = tap(i + ivec2(1, 2));
  float bL = lumaOf(sB), cL = lumaOf(sC), eL = lumaOf(sE), fL = lumaOf(sF), gL = lumaOf(sG), hL = lumaOf(sH);
  float iL = lumaOf(sI), jL = lumaOf(sJ), kL = lumaOf(sK), lL = lumaOf(sL), nL = lumaOf(sN), oL = lumaOf(sO);
  vec2 dir = vec2(0.0);
  float len = 0.0;
  edge(dir, len, (1.0 - f.x) * (1.0 - f.y), bL, eL, fL, gL, jL);
  edge(dir, len, f.x * (1.0 - f.y), cL, fL, gL, hL, kL);
  edge(dir, len, (1.0 - f.x) * f.y, fL, iL, jL, kL, nL);
  edge(dir, len, f.x * f.y, gL, jL, kL, lL, oL);
  // (no edge to speak of: along x)
  float dirSq = dot(dir, dir);
  bool flat_ = dirSq < 1.0 / 32768.0;
  dir.x = flat_ ? 1.0 : dir.x;
  dir *= flat_ ? 1.0 : inversesqrt(max(dirSq, 1.0 / 32768.0));
  len = len * 0.5;
  len *= len;
  // (stretched along the edge, by up to the diagonal's √2; narrowed across it)
  float stretch = dot(dir, dir) / max(abs(dir.x), abs(dir.y));
  vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
  // (the negative lobe: strong where it's flat, less on an edge)
  float lob = 0.5 + (1.0 / 4.0 - 0.04 - 0.5) * len;
  float clp = 1.0 / lob;
  vec3 sum = vec3(0.0);
  float total = 0.0;
  lanczos(sum, total, vec2(0.0, -1.0) - f, dir, len2, lob, clp, sB);
  lanczos(sum, total, vec2(1.0, -1.0) - f, dir, len2, lob, clp, sC);
  lanczos(sum, total, vec2(-1.0, 0.0) - f, dir, len2, lob, clp, sE);
  lanczos(sum, total, vec2(0.0, 0.0) - f, dir, len2, lob, clp, sF);
  lanczos(sum, total, vec2(1.0, 0.0) - f, dir, len2, lob, clp, sG);
  lanczos(sum, total, vec2(2.0, 0.0) - f, dir, len2, lob, clp, sH);
  lanczos(sum, total, vec2(-1.0, 1.0) - f, dir, len2, lob, clp, sI);
  lanczos(sum, total, vec2(0.0, 1.0) - f, dir, len2, lob, clp, sJ);
  lanczos(sum, total, vec2(1.0, 1.0) - f, dir, len2, lob, clp, sK);
  lanczos(sum, total, vec2(2.0, 1.0) - f, dir, len2, lob, clp, sL);
  lanczos(sum, total, vec2(0.0, 2.0) - f, dir, len2, lob, clp, sN);
  lanczos(sum, total, vec2(1.0, 2.0) - f, dir, len2, lob, clp, sO);
  vec3 lo = min(min(sF, sG), min(sJ, sK));
  vec3 hi = max(max(sF, sG), max(sJ, sK));
  gl_FragColor = vec4(clamp(sum / max(total, 1e-5), lo, hi), 1.0);
}`;

// The dither both last passes add after the sRGB encode (lighting engine v2): triangular (TPDF), two reads of
// the blue noise a tile apart summed, a step either way at most, so a dark gradient's banding goes with no
// noise that follows the picture's level; and none on black, faded in over the first step, so space's vacuum
// floor stays nought where the rectangular dither before it lifted a speckle of 1/255.
const TPDF = `
vec3 tpdf(sampler2D noiseTex, float size, vec3 c) {
  float n = texture2D(noiseTex, (gl_FragCoord.xy + vec2(5.0, 11.0)) / size).r + texture2D(noiseTex, (gl_FragCoord.xy + vec2(37.0, 19.0)) / size).r - 1.0;
  return vec3(n / 255.0) * clamp(max(c.r, max(c.g, c.b)) * 255.0, 0.0, 1.0);
}`;

// RCAS (FSR 1's robust contrast-adaptive sharpening) over EASU's picture,
// at the canvas's own pixels: the four round a pixel weighed against it by
// as much as the pixel's own contrast can take without clipping, so a hard
// edge isn't haloed and a flat sky isn't made noisy. The dither after it,
// as the grade's: the canvas is 8 bits. (Its divisions are kept off zero:
// space is mostly black, and 0/0 there would be a NaN.)
const RCAS = `
uniform sampler2D tDiffuse;
uniform vec2 uIn;
uniform float uSharp;
uniform sampler2D tNoise;
uniform float uNoiseSize;
varying vec2 vUv;
${TPDF}
vec3 at(ivec2 p) { return texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 e = at(p);
  vec3 b = at(p + ivec2(0, -1));
  vec3 d = at(p + ivec2(-1, 0));
  vec3 f = at(p + ivec2(1, 0));
  vec3 h = at(p + ivec2(0, 1));
  vec3 mn4 = min(min(b, d), min(f, h));
  vec3 mx4 = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn4, e) / max(4.0 * mx4, vec3(1e-5));
  vec3 hitMax = (1.0 - max(mx4, e)) / min(4.0 * mn4 - 4.0, vec3(-1e-5));
  vec3 lobeRGB = max(-hitMin, hitMax);
  float lobe = max(-(0.25 - 1.0 / 16.0), min(max(lobeRGB.r, max(lobeRGB.g, lobeRGB.b)), 0.0)) * uSharp;
  // Use the same five taps for diagonal coverage. EASU can leave a stair
  // at a one-pixel silhouette. Ease that step before amplifying contrast.
  // Opposite taps agree for an isolated point star, giving zero coverage.
  const vec3 Y = vec3(.2126, .7152, .0722);
  vec2 pair = abs(vec2(dot(b - h, Y), dot(d - f, Y)));
  float across = max(pair.x, pair.y);
  float diagonal = smoothstep(.18, .81, min(pair.x, pair.y) / max(across, .001));
  float coverage = diagonal * smoothstep(.052, .26, across);
  lobe *= 1.0 - coverage;
  vec3 ring = b + d + f + h;
  vec3 c = (lobe * ring + e) / (4.0 * lobe + 1.0);
  c = mix(c, .25 * ring, .24 * coverage);
  c += tpdf(tNoise, uNoiseSize, c);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// The last pass, which with an upscale to do (`up`, set each frame) works
// the grade out into an 8-bit picture at the scene's size and brings that
// up to the canvas through EASU and RCAS; without one it's the grade, as
// ever. Its two materials are its own (easu, rcas), so the shaders made
// before the first frame (lib/three/renderer's precompilePasses) are these too.
class FinishPass extends ShaderPass {
  constructor(shader) {
    super(shader);
    this.up = null; // { graded, wide }: the grade's picture and EASU's, while bringing up
    this.easu = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uIn: { value: new THREE.Vector2(1, 1) } }, vertexShader: QUAD_VERT, fragmentShader: EASU, depthTest: false, depthWrite: false });
    this.rcas = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uIn: { value: new THREE.Vector2(1, 1) }, uSharp: { value: 2 ** -RCAS_STOPS }, tNoise: { value: null }, uNoiseSize: { value: 64 } },
      vertexShader: QUAD_VERT,
      fragmentShader: RCAS,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.easu);
  }

  render(renderer, writeBuffer, readBuffer, dt, mask) {
    const up = this.up;
    if (!up) return super.render(renderer, writeBuffer, readBuffer, dt, mask);
    const toScreen = this.renderToScreen;
    this.renderToScreen = false;
    super.render(renderer, up.graded, readBuffer, dt, mask);
    this.renderToScreen = toScreen;
    this.easu.uniforms.tDiffuse.value = up.graded.texture;
    this.easu.uniforms.uIn.value.set(up.graded.width, up.graded.height);
    this.quad.material = this.easu;
    renderer.setRenderTarget(up.wide);
    this.quad.render(renderer);
    this.rcas.uniforms.tDiffuse.value = up.wide.texture;
    this.rcas.uniforms.uIn.value.set(up.wide.width, up.wide.height);
    this.quad.material = this.rcas;
    renderer.setRenderTarget(toScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

// an 8-bit picture the finish brings up (texelFetch reads it, so no filtering)
const picture = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });

// NaN and infinity both have every exponent bit set; tested on the bits,
// since a compiler allowed fast maths may drop isnan(). The boolean mix()
// picks a side without arithmetic (a NaN times nought is still NaN).
const FINITE = `
vec3 finite(vec3 c) {
  bvec3 bad = equal(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u));
  return clamp(mix(c, vec3(0.0), bad), 0.0, 64.0);
}`;

const FINAL = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 0.07 },
    uSat: { value: 1.06 },
    uVignette: { value: 0.3 },
    uAspect: { value: 16 / 9 },
    uRush: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    ...rushUniforms(),
    uHit: { value: 0 },
    // the finish (all of it as it was, by default: the galaxy's picture)
    tNoise: { value: null },
    uFrame: { value: new THREE.Vector2() }, // (texels the noise is moved this frame, so the grain moves)
    uNoiseSize: { value: 64 },
    uGrain: { value: 0 },
    uAberration: { value: 0 },
    uExposure: { value: 1 },
    // the lens (the universe map's: off by default)
    uToe: { value: new THREE.Vector2(0, 0) },
    uDefocus: { value: 0 },
    uTexel: { value: new THREE.Vector2(1, 1) }, // (a pixel of what's read, as uv)
    uFoldTexel: { value: new THREE.Vector2() }, // (a canvas pixel, when folding the map down)
    // a game's grading LUT (lib/three/gameLut.js), over the finished colour
    // as the game grades its own: off (mix 0) unless a world has one
    tLut: { value: null },
    uLutSize: { value: 2 },
    uLutMix: { value: 0 },
    // the key star's light in the dust (lib/three/light/shafts.js's picture,
    // times this colour): nothing, and not read, unless a scene asks (`shafts`)
    tShafts: { value: null },
    uShaft: { value: new THREE.Vector3() },
    // the halation (LENS_V2): the bloom's first level, a texel of it, the strength (0: off, not read), the glow
    // the scene's `core` makes there (haloLine), and the warm the streak takes
    tGlow: { value: null },
    uGlowTexel: { value: new THREE.Vector2(1, 1) },
    uHalo: { value: 0 },
    uHaloLine: { value: 1 },
    uHaloTint: { value: new THREE.Vector4(1, 0.42, 0.22, 0.6) },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast, uSat, uVignette, uAspect, uRush, uHit;
    uniform vec2 uCenter;
    uniform sampler2D tNoise;
    uniform vec2 uFrame;
    uniform float uNoiseSize, uGrain, uAberration, uExposure;
    uniform vec2 uToe, uTexel;
    uniform vec2 uFoldTexel;
    uniform float uDefocus;
    uniform highp sampler3D tLut;
    uniform float uLutSize, uLutMix;
    uniform sampler2D tShafts;
    uniform vec3 uShaft;
    uniform sampler2D tGlow;
    uniform vec2 uGlowTexel;
    uniform float uHalo, uHaloLine;
    uniform vec4 uHaloTint;
    varying vec2 vUv;
    // the blue noise at this pixel, moved by shift texels (0…1)
    float noise(vec2 shift) { return texture2D(tNoise, (gl_FragCoord.xy + shift) / uNoiseSize).r; }
    ${FINITE}
    vec3 shoulder(vec3 c) {
      float peak = max(c.r, max(c.g, c.b));
      if (peak < 0.8) return c;
      float top = 1.0 - 0.04 / (peak - 0.6);
      c *= top / peak;
      return mix(c, vec3(top), 1.0 - 1.0 / (0.15 * (peak - top) + 1.0));
    }
    #ifdef MAP_FILM
    ${FILM_GLSL}
    #elif defined(AGX)
    ${AGX_GLSL}
    #endif
    ${TPDF}
    #ifndef HALO_TAPS
    #define HALO_TAPS ${LENS_V2.halation.taps}
    #endif
    // the halation: what passed the core, read off the bloom's first level either side, falling away from the
    // middle; warmed toward the film's red-orange by its share of the warm
    vec3 halation(vec2 uv) {
      vec3 sum = vec3(0.0);
      float total = 0.0;
      for (int i = -HALO_TAPS; i <= HALO_TAPS; i++) {
        float w = exp(-0.45 * abs(float(i)));
        vec3 g = texture2D(tGlow, uv + vec2(float(i) * ${LENS_V2.halation.spread.toFixed(1)} * uGlowTexel.x, 0.0)).rgb;
        float gl = dot(g, vec3(0.2126, 0.7152, 0.0722));
        sum += g * (max(gl - uHaloLine, 0.0) / max(gl, 1e-4)) * w;
        total += w;
      }
      sum /= total;
      return mix(sum, uHaloTint.rgb * dot(sum, vec3(0.2126, 0.7152, 0.0722)), uHaloTint.a) * uHalo;
    }
    vec3 srgb(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }
    vec3 scene(vec2 uv) { return finite(texture2D(tDiffuse, uv).rgb); }
    #ifndef RUSH_TAPS
    #define RUSH_TAPS ${RUSH.taps.high}
    #endif
    ${RUSH_GLSL}
    #ifdef UNIVERSE_FOLD
    // A fractional supersample can cover three texels per axis. Combine the
    // first two with hardware filtering, then blend in the third texel
    // using its area. This keeps thin details steady as they cross pixels.
    vec3 foldScene(vec2 uv) {
      vec2 size = vec2(textureSize(tDiffuse, 0));
      vec2 width = clamp(size * uFoldTexel, 1.0, 2.0);
      vec2 start = uv * size - 0.5 * width;
      vec2 cell = floor(start);
      vec2 first = 1.0 - fract(start);
      vec2 second = min(width - first, 1.0);
      vec2 last = max(width - first - second, 0.0) / width;
      vec2 near = (cell + 0.5 + second / (first + second)) / size;
      vec2 far = (cell + 2.5) / size;
      vec3 nearNear = scene(near);
      if (last.x + last.y < 0.001) return nearNear;
      vec3 nearRow = mix(nearNear, scene(vec2(far.x, near.y)), last.x);
      vec3 farRow = mix(scene(vec2(near.x, far.y)), scene(far), last.x);
      return mix(nearRow, farRow, last.y);
    }
    #endif
    void main() {
      vec2 uv = vUv;
      if (uHazeK > 0.001) uv = hazed(uv);
      #ifdef UNIVERSE_FOLD
      vec3 lin = uFoldTexel.x > 0.0 ? foldScene(uv) : scene(uv);
      #else
      vec3 lin = scene(uv);
      #endif
      if (uAberration > 0.0) {
        // red and blue read a little apart, out from the middle, nothing at it
        vec2 q0 = uv - 0.5;
        vec2 off = q0 * uAberration * smoothstep(0.15, 0.75, length(q0 * vec2(uAspect, 1.0)));
        lin.r = scene(uv + off).r;
        lin.b = scene(uv - off).b;
      }
      if (uDefocus > 0.0) {
        // the soft edge: four more reads 1.5 px round, only where it shows
        // (out past the middle), mixed in toward the corners
        vec2 qd = (vUv - 0.5) * vec2(uAspect, 1.0);
        float w = uDefocus * smoothstep(0.55, 1.0, length(qd) / (0.5 * length(vec2(uAspect, 1.0))));
        if (w > 0.0) {
          vec2 o = uTexel * 1.5;
          vec3 soft = lin + (scene(uv + vec2(o.x, 0.0)) + scene(uv - vec2(o.x, 0.0)) + scene(uv + vec2(0.0, o.y)) + scene(uv - vec2(0.0, o.y)));
          lin = mix(lin, soft / 5.0, w);
        }
      }
      // the Edge rush (./rush.js): the edges poured back toward where the ship is going
      if (uRush > 0.001) lin = rushed(uv, lin);
      // the star's light in the dust, over the scene and its glow: light added, under the exposure
      if (uShaft.r + uShaft.g + uShaft.b > 0.0) lin += uShaft * texture2D(tShafts, vUv).r;
      // the halation: light added, as the glow is, under the exposure
      if (uHalo > 0.0) lin += halation(uv);
      lin *= uExposure;
      // grain: on the light, before the tone map, moving each frame; triangular (two reads of the noise), so
      // it reads as a stock's fine grain, not a screen's; times the light, so black stays black
      if (uGrain > 0.0) lin *= 1.0 + (noise(uFrame) + noise(uFrame + vec2(29.0, 7.0)) - 1.0) * uGrain;
      // the toe: the colour scaled by its luminance's share, so its hue holds
      if (uToe.y > 0.0) lin *= smoothstep(uToe.x, uToe.y, dot(lin, vec3(0.2126, 0.7152, 0.0722)));
      #ifdef MAP_FILM
      // the map's film (lib/three/filmTone.js): a toe, a straight middle and a shoulder that goes to white
      vec3 c = srgb(film(lin));
      #elif defined(AGX)
      // lighting engine v2's tone (LENS_V2): AgX, Punchy, its middle grey where the shoulder had it (AGX_GREY)
      vec3 c = srgb(agx(lin * ${AGX_GREY.toFixed(2)}));
      #else
      vec3 c = srgb(clamp(shoulder(lin), 0.0, 1.0));
      #endif
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(l), c, uSat), 0.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      if (uLutMix > 0.0) {
        // (read at the texels' middles, so 0 and 1 land on the cube's ends)
        vec3 uvw = (c * (uLutSize - 1.0) + 0.5) / uLutSize;
        c = mix(c, texture(tLut, uvw).rgb, uLutMix);
      }
      vec2 q = vUv - 0.5;
      q.x *= uAspect;
      c *= 1.0 - min(uVignette + uRush * ${(RUSH.vignette / RUSH.full).toFixed(3)}, ${RUSH.darkest.toFixed(3)}) * smoothstep(0.35 - uRush * ${(RUSH.close / RUSH.full).toFixed(3)}, 1.1, length(q) * 1.25);
      // a hit: the edges flash red
      // the dither: a step of the 8 bits it's written at, triangular, so a dark
      // gradient's steps don't show as bands (TPDF: none on black)
      c += tpdf(tNoise, uNoiseSize, c);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

// The cockpit's cover, before the scene: the buffer cleared, then its big
// opaque parts drawn to the depth at the near plane (lib/three/depthMask),
// so the scene after it, drawn without a clear of its own, is never shaded
// there. `over` is the pass that draws the cockpit, its scene and camera.
class CoverPass extends Pass {
  constructor(mask) {
    super();
    this.mask = mask;
    this.over = null;
    this.needsSwap = false;
  }
  render(renderer, writeBuffer, readBuffer) {
    const was = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    renderer.clear();
    this.mask.draw(renderer, this.over.scene, this.over.camera, { near: true });
    renderer.autoClear = was;
  }
}

// The cockpit over the scene, with a fresh depth: its big opaque parts first
// to the depth alone, at their own (the cover's), then the whole of it, so
// each pixel is shaded once by what's in front. As three's RenderPass with
// clearDepth, and no clear, otherwise.
class OverPass extends Pass {
  constructor(scene, camera, mask) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.mask = mask;
    this.covering = true;
    this.needsSwap = false;
  }
  render(renderer, writeBuffer, readBuffer) {
    const was = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    if (this.covering) this.mask.draw(renderer, this.scene, this.camera);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = was;
  }
}

// bloom: a scene's own (its look.js's): { threshold, strength, radius } and,
// each optional, knee and peak (the house bright pass's, lib/three/bloom),
// falloff (the five mips' weights, sharpest first, over the house's by the
// radius), flareMax (the most a flare scales it by) and cap (the bloom's
// first level's long side, at most).
// ratio: the most the scene will draw at, where it isn't the renderer's
// now (a world made on the runtime's renderer while the one before it
// still draws there, at that world's ratio). upscale: the finish above
// (FSR 1 up to the canvas, the multisampling by the sharpness drawn at),
// with top() the most the scene may be drawn at, the canvas's own ratio
// where it gives none. tone: 'agx-punchy' (lighting engine v2's lens, LENS_V2: AgX Punchy, the selective
// bloom, the grain) or 'neutral' (the shoulder, the scene's own bloom, no grain till asked: the picture as it
// was before v2); the map's `film` is its own either way. Every scene gets the halation and the TPDF dither.
export function createPost(renderer, scene, camera, { small = false, bloom: look = null, ratio = renderer.getPixelRatio(), upscale = false, top = null, chain = null, hole = Boolean(chain), smaa: smaaAsked = Boolean(chain), shafts = false, film = false, temporal = false, tone = 'agx-punchy' } = {}) {
  // multisampled below a pixel ratio of about 2; at 2 the pixels are too
  // small for jagged edges to show, and on a half-float target four samples
  // a pixel cost more than the rest of the frame put together. (With its
  // depth, for the black hole's lens to tell what's in front of it.) With
  // the finish, by the sharpness it's drawn at, as that moves (samplesAt).
  let samplesCap = Infinity;
  // SMAA where the finish takes no samples because the pixels are small
  // (lib/three/finish's edgesAt: 1.75 and over, a retina screen), so the
  // map's hulls and rails against space aren't left with stairs: on High
  // and Ultra, after the grade, and only while the scene isn't brought up
  // (FSR 1's RCAS is the edge then). Made the first time it's wanted.
  // (`smaa`: the universe map's, with its chain; the galaxy's is its own to ask)
  const smaaOk = upscale && smaaAsked && budget().tier === 'high';
  const smaaPass = smaaOk ? new SMAAPass() : null;
  if (smaaPass) smaaPass.enabled = false;
  let smaaAdded = false;
  const samples = upscale ? samplesAt(ratio, { small }) : ratio >= 1.75 ? 0 : small ? 2 : 4;
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(1, 1) });
  const composer = new EffectComposer(renderer, target);
  // the cockpit's walls, before the scene: drawn to the depth alone at the
  // near plane, so the map is never shaded where they'll cover it; and at
  // their own depth before the cockpit, so it shades each of its pixels once
  // (lib/three/depthMask)
  const cover = createDepthMask();
  let covering = true;
  const covered = new CoverPass(cover);
  composer.addPass(covered);
  const main = new RenderPass(scene, camera);
  composer.addPass(main);
  // a room's contact shade, for a place that asks (occlusion(): a station's own rooms, places/dockScene.js's
  // occlusion()): lib/three/stageOcclusion over the scene as drawn, made the first time it is asked for, off
  // in space and while another scene is drawn in the first's place
  let occlusion = null;
  let occluding = false;
  const syncOcclusion = () => {
    if (occlusion) occlusion.enabled = occluding && !viewing;
  };
  // the key star's light in the dust (lib/three/light/shafts.js), for a scene that asks: marched small off
  // the scene's own depth, straight after it is drawn (the hole's trace and the cockpit each leave a depth of
  // their own behind), into a picture of its own the last pass adds; off, and no draw, until it is aimed
  const shaftsPass = shafts ? new ShaftsPass() : null;
  if (shaftsPass) composer.addPass(shaftsPass);
  // the black hole traced round (holeLens.js): over the scene, under the cockpit and the bloom. The universe
  // map's, with its chain; and a scene with black holes of its own and the house's bloom asks for it (`hole`:
  // the galaxy's, galaxy/holeDraw.js)
  const holePass = hole ? new HoleTracePass() : null;
  let holeWarmed = false;
  if (holePass) composer.addPass(holePass);
  let viewing = false; // (another scene drawn in the first's place: no hole in it)
  // the temporal resolve (lib/three/temporalResolve.js), for a scene that asks: the scene's pass jittered by it
  const resolve = temporal ? createTemporalResolve({ cheap: temporalCheap({ tier: budget().tier, small }) }) : null;
  if (resolve) {
    resolve.camera = camera;
    jittered(main, resolve);
    composer.addPass(resolve);
  }
  // (on as lib/three/finish's temporalOn has it, and not while another scene is drawn in the first's place)
  let temporalHeld = false; // (held off by a check, for its before: holdTemporal())
  const syncTemporal = () => {
    if (!resolve) return;
    const want = !viewing && !temporalHeld && temporalOn({ cap: samplesCap });
    if (want && !resolve.enabled) resolve.reset();
    resolve.enabled = want;
  };
  syncTemporal();
  // whatever's drawn over the scene (the cockpit), with a fresh depth
  const over = new OverPass(scene, camera, cover);
  over.enabled = false;
  composer.addPass(over);
  covered.over = over;
  // (the scene's own clear is the cover's while there's a cockpit over it)
  const coverNow = () => {
    covered.enabled = covering && over.enabled;
    main.clear = !covered.enabled;
  };
  // (a scene that asks for the chain, the universe map's: its numbers,
  // ./look.js's CHAIN unless it brings its own; the rest the house's pass)
  const CH = chain ? { ...CHAIN, ...(chain === true ? null : chain) } : null;
  // (under v2's lens the house's bloom is the selective one: the scene's knee-less numbers kept, its line and
  // strength v2's; the chain's are the map's, its line where its film runs out)
  const agx = !film && tone !== 'neutral';
  const BLOOM = CH ? { ...CH } : { ...LOOK.bloom, ...look, ...(agx ? LENS_V2.bloom : null) };
  // the lens's bloom (lib/three/bloomChain): a mip chain down and up, a
  // veil of all the light and a glare of what's over the line, the light
  // kept; or the house's (lib/three/bloomPass). finite() and the soft knee
  // are each one's own.
  const bloom = CH ? new ChainBloomPass(new THREE.Vector2(256, 256), CH) : new HouseBloomPass(new THREE.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold, { knee: BLOOM.knee, peak: BLOOM.peak, falloff: BLOOM.falloff });
  composer.addPass(bloom);
  const grade = upscale ? new FinishPass(FINAL) : new ShaderPass(FINAL);
  const coverageResolve = upscale && CH;
  if (coverageResolve) grade.material.defines.UNIVERSE_FOLD = 1;
  grade.material.defines.RUSH_TAPS = small ? RUSH.taps.small : RUSH.taps.high;
  // (`film`, the universe map's: the last pass maps light through lib/three/filmTone.js's curve in place of the
  // shoulder, and the lens's glare starts where that film is all but white at the exposure it is held at)
  if (film) grade.material.defines.MAP_FILM = 1;
  else if (agx) {
    grade.material.defines.AGX = 1;
    grade.material.defines.AGX_PUNCHY = 1;
  }
  composer.addPass(grade);
  // the halation's glow: the bloom's first level, sideways-blurred (three's pass: its first horizontal
  // target) or the chain's second level, read again each resize (the chain makes its levels then)
  const HALO = LENS_V2.halation;
  grade.uniforms.uHaloTint.value.set(...HALO.tint, HALO.warm);
  const glowTarget = () => (CH ? bloom.downs[Math.min(1, bloom.downs.length - 1)] : bloom.renderTargetsHorizontal[0]);
  let exposureNow = 1;
  const syncHalo = () => {
    const u = grade.uniforms;
    u.uHalo.value = glow && bloom.enabled ? HALO.strength : 0;
    u.uHaloLine.value = CH
      ? haloLine({ chain: true, threshold: bloom.threshold, strength: bloom.strength * bloom.scale, veil: bloom.veil * bloom.scale, exposure: exposureNow })
      : haloLine({ threshold: bloom.threshold, peak: bloom.peak, exposure: exposureNow });
  };
  if (agx) grade.uniforms.uGrain.value = LENS_V2.grain;
  // (a smaller tile on a small screen: made once, in a few ms rather than tens)
  const noiseSize = small ? 32 : 64;
  grade.uniforms.tNoise.value = blueNoiseTexture(noiseSize, 1);
  grade.uniforms.uNoiseSize.value = noiseSize;
  if (upscale) {
    grade.rcas.uniforms.tNoise.value = grade.uniforms.tNoise.value;
    grade.rcas.uniforms.uNoiseSize.value = noiseSize;
  }
  // (the finish's buffers are the frame's, whatever their size against the
  // canvas's, to the renderer's frame guard: what isn't ready yet is left out
  // of the frame and readied behind it, as it is for a composer the canvas's
  // size, rather than made in the middle of a frame drawn sharper or softer)
  const unframe = upscale ? (guardOf(renderer)?.frames((t) => t === composer.renderTarget1 || t === composer.renderTarget2) ?? null) : null;
  // the finish's two pictures, made the first time it brings one up
  let up = null;
  const dropUp = () => {
    up?.graded.dispose();
    up?.wide.dispose();
    up = null;
    grade.up = null;
  };
  const most = () => (upscale && top ? top() : renderer.getPixelRatio());
  const drawnAt = (full) => (upscale ? drawnRatio(most(), sharp) : Math.min(full, Math.max(SOFTEST, full * sharp)));
  // (the composer's two buffers sampled anew: a buffer made again, as a resize makes it)
  const resample = (n) => {
    if (composer.renderTarget1.samples === n) return;
    for (const t of [composer.renderTarget1, composer.renderTarget2]) {
      t.samples = n;
      t.dispose();
    }
  };
  let frame = 0;
  let level = 0; // lib/three/pace's step
  let aberrationWant = 0;
  let houseGrade = null; // (the house's contrast and saturation, while a game's LUT stands in)

  let on = true;
  let glow = true; // bloom, until lite() takes it off
  let glowAmount = 1;
  let flareScale = 1;
  let placeGlow = 1; // (a place's own share of the glare: place())
  const syncBloom = () => {
    const scale = glowAmount * flareScale * placeGlow;
    if (CH) bloom.scale = scale;
    else bloom.strength = BLOOM.strength * scale;
    syncHalo();
  };
  syncHalo();
  let folding = true; // the finish brings a softer scene up to the canvas (upscale), until lite({ fold: false })
  let sharp = 1; // a share of the renderer's pixel ratio the passes are drawn at
  // what the passes were last sized for: the scene's size and sharpness, and the canvas's drawing
  // buffer, which the bring-up's wide picture is the size of (it can come to its size after the
  // first frame, the canvas's own 300 × 150 till then, with nothing else changed)
  const at = { w: 0, h: 0, ratio: 0, full: 0, bw: 0, bh: 0 };
  const buffer = new THREE.Vector2();
  const setFolding = (want) => {
    if (want === folding) return;
    folding = want;
    if (!want) dropUp();
    at.w = -1;
  };
  const render = (w, h) => {
    if (!on) {
      // (drawn at the screen's own pixels: the maps' mip bias is none)
      setSpatialScale(1);
      if (!over.enabled) {
        renderer.render(main.scene, main.camera);
        return;
      }
      const was = renderer.autoClear;
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.autoClear = false;
      if (covering) cover.draw(renderer, over.scene, over.camera, { near: true });
      renderer.render(main.scene, main.camera);
      renderer.clearDepth();
      if (covering) cover.draw(renderer, over.scene, over.camera);
      renderer.render(over.scene, over.camera);
      renderer.autoClear = was;
      return;
    }
    coverNow();
    const full = renderer.getPixelRatio();
    const ratio = drawnAt(full);
    renderer.getDrawingBufferSize(buffer);
    if (w !== at.w || h !== at.h || ratio !== at.ratio || full !== at.full || buffer.x !== at.bw || buffer.y !== at.bh) {
      Object.assign(at, { w, h, ratio, full, bw: buffer.x, bh: buffer.y });
      // (the finish's multisampling by the sharpness drawn at, before the
      // buffers are sized: made again either way)
      const edges = edgesAt(ratio, { small, cap: samplesCap, smaa: smaaOk });
      if (upscale) resample(samplesFor(edges.samples, w * ratio, h * ratio));
      // (drawn at the canvas's own pixels: neither brought up, where RCAS
      // is the edge, nor folded down, where the extra pixels are)
      const smaaOn = edges.smaa && !upscaling(ratio, full) && !upscaling(full, ratio);
      if (smaaOn && smaaPass && !smaaAdded) {
        smaaAdded = true;
        composer.addPass(smaaPass);
      }
      if (smaaPass) smaaPass.enabled = smaaOn;
      composer._width = w;
      composer._height = h;
      composer.setPixelRatio(ratio);
      // (drawn under the screen and brought up: the ship's maps sampled as
      // sharp as the screen wants, lib/three/mipBias.js's spatialBias)
      setSpatialScale(full > 0 ? ratio / full : 1);
      // the glow is a blur: worked out at the page's own pixels, not the
      // screen's, it looks the same on every screen and costs a quarter
      // as much on a sharp one
      const [bw, bh] = bloomSize(w * ratio, h * ratio, { small, cap: BLOOM.cap });
      // (three's pass halves what it's given for its first level; the chain doesn't)
      if (CH) bloom.setSize(bw, bh);
      else bloom.setSize(bw * 2, bh * 2);
      // (the halation reads the bloom's first level: its texture and a texel of it, after the bloom is sized)
      const gt = glowTarget();
      grade.uniforms.tGlow.value = gt.texture;
      grade.uniforms.uGlowTexel.value.set(1 / Math.max(1, gt.width), 1 / Math.max(1, gt.height));
      grade.uniforms.uAspect.value = w / h;
      grade.uniforms.uTexel.value.set(1 / Math.max(1, w * ratio), 1 / Math.max(1, h * ratio));
      const fold = coverageResolve && upscaling(full, ratio) && buffer.x > 0 && buffer.y > 0;
      grade.uniforms.uFoldTexel.value.set(fold ? 1 / buffer.x : 0, fold ? 1 / buffer.y : 0);
      // brought up to the canvas (FSR 1) when it's sharper than the scene:
      // the grade's picture at the scene's size, EASU's at the canvas's
      if (upscale && folding && upscaling(ratio, full)) {
        up ??= { graded: picture(), wide: picture() };
        const read = composer.readBuffer;
        up.graded.setSize(Math.max(1, Math.round(read.width)), Math.max(1, Math.round(read.height)));
        up.wide.setSize(Math.max(1, buffer.x), Math.max(1, buffer.y));
        // (sharpened as hard as it was brought up: lib/three/finish's rcasStops)
        grade.rcas.uniforms.uSharp.value = 2 ** -rcasStops(ratio / full);
        grade.up = up;
      } else if (upscale) grade.up = null;
    }
    // the scene draws into the composer's read buffer, and the last pass reads it there
    // (the grain somewhere else in the tile each frame; the dither keeps its place)
    frame = (frame + 1) % 997;
    grade.uniforms.uFrame.value.set((frame * 37) % noiseSize, (frame * 23) % noiseSize);
    composer.render();
  };
  return {
    get on() {
      return on;
    },
    // where the scene is drawn: the post's own target, or the canvas once it's off
    get target() {
      return on ? composer.readBuffer : null;
    },
    // (for making its passes' shaders before the first frame)
    composer,
    // the pixel ratio the scene is drawn at now: the renderer's, softened
    // by the pace (for what's sized in the page's own pixels, like a dither)
    get ratio() {
      const full = renderer.getPixelRatio();
      return on ? drawnAt(full) : full;
    },
    // how sharp to draw, 0…1 of the renderer's pixel ratio (lib/three/pace)
    get sharpness() {
      return sharp;
    },
    set sharpness(k) {
      sharp = k;
    },
    // draw a frame (the renderer's pixel ratio can change under us, when the
    // watchdog trades sharpness for speed)
    render,
    // warm-draw the chain at the viewport's size rather than allocating 64×64
    // render targets only to resize them straight away
    warmDraw(w = 0, h = 0) {
      let tw = w;
      let th = h;
      if (!(tw > 0 && th > 0)) {
        const full = renderer.getPixelRatio() || 1;
        renderer.getDrawingBufferSize(buffer);
        tw = at.w > 0 ? at.w : buffer.x > 0 ? Math.max(1, Math.round(buffer.x / full)) : 64;
        th = at.h > 0 ? at.h : buffer.y > 0 ? Math.max(1, Math.round(buffer.y / full)) : 64;
      }
      return render(tw, th);
    },
    // another scene drawn in the first's place, from `cam` (null: the first again)
    view(s, cam) {
      main.scene = s ?? scene;
      main.camera = cam ?? camera;
      viewing = Boolean(s);
      if (resolve) resolve.camera = main.camera;
      syncOcclusion();
      syncTemporal();
    },
    // the object the camera follows (the flown ship), or null: inside its bounds the temporal resolve reprojects
    // in its own frame. The same object again is no change; remeasure: its bounds again (a finer cut mounted)
    follow(object, { remeasure = false } = {}) {
      resolve?.follow(object);
      if (remeasure) resolve?.remeasure();
    },
    // the temporal resolve's history dropped (a cut: the camera put somewhere new)
    resetHistory() {
      resolve?.reset();
    },
    // (for a check: the temporal resolve held off, so the same build measures its before; false lets it be)
    holdTemporal(off) {
      temporalHeld = Boolean(off);
      syncTemporal();
    },
    // a scene drawn over the first, from `cam` (null: nothing)
    overlay(s, cam) {
      over.enabled = Boolean(s);
      over.scene = s ?? scene;
      over.camera = cam ?? camera;
    },
    // the cockpit's walls kept out of the scene behind and drawn to the depth
    // first (on by default; off for a check to compare): how many parts it has
    cover: {
      get on() {
        return covering;
      },
      set on(v) {
        covering = Boolean(v);
        over.covering = covering;
      },
      get size() {
        return cover.size;
      },
    },
    // the bloom's numbers, for the ?debug panel (lib/three/bloom's
    // bloomGroups): the strength is the flare's base, so a flare scales
    // what's set; and the soft knee, which both passes have
    bloom: {
      get threshold() {
        return bloom.threshold;
      },
      set threshold(v) {
        bloom.threshold = v;
        syncHalo();
      },
      get knee() {
        return bloom.knee;
      },
      set knee(v) {
        bloom.knee = v;
      },
      get strength() {
        return BLOOM.strength;
      },
      set strength(v) {
        BLOOM.strength = v;
        if (CH || glow) bloom.strength = v;
        if (glow) syncBloom();
      },
      get radius() {
        return bloom.radius;
      },
      set radius(v) {
        bloom.radius = v;
      },
    },
    // bloom's strength, for a moment's flare (a boost, an arrival): k times
    // the base, k no more than the bloom's flareMax
    flare(k) {
      if (!glow) return;
      flareScale = Math.min(k, BLOOM.flareMax ?? Infinity);
      syncBloom();
    },
    // Scale both glare and veil independently of brief flashes.
    bloomAmount(amount) {
      glowAmount = Number.isFinite(amount) ? Math.max(0, amount) : 1;
      if (glow) syncBloom();
    },
    // A place's own glare, a share of the map's (1: the map's). Space is black with a few hot points, and its
    // glare is set for that; a lit room exposed for its lamps has a sun's patch on its floor many times over the
    // line, and under the map's glare that patch is a white pool (a home station's own hangar: places/dockScene.js's glare()).
    place(k = 1) {
      const to = Number.isFinite(k) ? Math.max(0, k) : 1;
      if (to === placeGlow) return;
      placeGlow = to;
      if (glow) syncBloom();
    },
    // A place's own contact shade (lib/three/stageOcclusion's numbers, `share` its size against the frame's,
    // `hide` what it leaves out), or null for none: space has no corners. The same object again is no change.
    occlusion(opts = null) {
      if (opts && opts !== occluding) {
        if (!occlusion) composer.insertPass((occlusion = createOcclusion(scene, camera, opts)), composer.passes.indexOf(main) + 1);
        else occlusion.tune(opts);
      }
      occluding = opts || false;
      syncOcclusion();
    },
    // the boost's rush, 0…1 (./rush.js): still round (x, y) on the canvas
    // (0…1, y up), poured back toward (vx, vy), where the flight heads; the
    // ship's own disc there, `r` its radius as a share of the height, never
    // smeared (0: none)
    rush(k, x = 0.5, y = 0.5, vx = x, vy = y, r = 0) {
      grade.uniforms.uRush.value = k;
      grade.uniforms.uCenter.value.set(x, y);
      grade.uniforms.uVanish.value.set(vx, vy);
      grade.uniforms.uShip.value.set(x, y, Number.isFinite(r) && r > 0 ? r : 0);
    },
    // the heat haze behind boosting engines (./rush.js), 0…1: a band on the
    // canvas from [ax, ay] (the stern) to [bx, by] (the flame's end), `width`
    // its half-width at the stern as a share of the canvas's height; `t` the
    // scene's clock, in seconds
    haze(k, [ax, ay] = [0.5, 0.5], [bx, by] = [0.5, 0.5], width = 0.01, t = 0) {
      const u = grade.uniforms;
      u.uHazeK.value = k;
      u.uHaze.value.set(ax, ay, bx, by);
      u.uHazeW.value = Math.max(1e-4, width);
      u.uTime.value = t % 1000;
    },
    // a hit, 0…1: the fringe it adds is the scene's (aberrationFor); it no longer reddens the picture (the owner, 2026-12-17)
    hit(k) {
      grade.uniforms.uHit.value = k;
    },
    // the vignette drawn in by k over the chain's own 0.3 (uVignette's value above): the fight's critical state's,
    // lib/feel/film.js
    vignette(k) {
      grade.uniforms.uVignette.value = 0.3 + k;
    },
    // film grain, 0 for none (lib/three/noise's grainFor)
    grain(k) {
      grade.uniforms.uGrain.value = k;
    },
    // how far red and blue read apart at the edges (aberrationFor), held at
    // none while the pace is at step 3 or softer
    aberration(k) {
      aberrationWant = k;
      grade.uniforms.uAberration.value = level >= 3 ? 0 : k;
    },
    // the exposure, a multiplier before the tone map (lib/three/exposure)
    exposure(k) {
      grade.uniforms.uExposure.value = k;
      exposureNow = k;
      if (film && CH) bloom.threshold = glareLine(k);
      syncHalo();
    },
    // a game's grade: its LUT (a Data3DTexture of size³, sRGB in and out)
    // over the finished colour; the house's own contrast and saturation
    // step aside while it's on, the LUT carrying the game's. null: off, and
    // the house's back.
    grading(g) {
      const u = grade.uniforms;
      if (g?.lut) {
        houseGrade ??= { contrast: u.uContrast.value, sat: u.uSat.value };
        u.tLut.value = g.lut;
        u.uLutSize.value = g.size;
        u.uLutMix.value = g.mix ?? 1;
        u.uContrast.value = 0;
        u.uSat.value = 1;
      } else {
        u.tLut.value = null;
        u.uLutMix.value = 0;
        if (houseGrade) {
          u.uContrast.value = houseGrade.contrast;
          u.uSat.value = houseGrade.sat;
          houseGrade = null;
        }
      }
    },
    // the toe: under lo to black, over hi as drawn (hi 0: off, the default)
    setToe(lo, hi) {
      grade.uniforms.uToe.value.set(lo, hi);
    },
    // the grade's contrast (0.07 by default)
    contrast(k) {
      grade.uniforms.uContrast.value = k;
    },
    // the optional soft edge, 0…1
    defocus(k) {
      grade.uniforms.uDefocus.value = k;
    },
    // lib/three/pace's step: what's dropped as frames run long, and back
    setLevel(l) {
      level = l;
      grade.uniforms.uAberration.value = level >= 3 ? 0 : aberrationWant;
    },
    // whether the scene's sun flare is wanted at this pace
    get flareOn() {
      return level < 2;
    },
    // a black hole traced round (holeLens.js's aimHole: { camera, at, n, u,
    // r, inner, outer, bound, mix, steps, time, disk, glint }), or null for
    // none. Its steps come down with the pace (TRACE_PACE). True if it's
    // drawn: the post's on, the map's own scene in view, and a trace asked for (`hole`)
    hole(o) {
      if (!holePass) return false;
      if (!o || !on || viewing) return aimHole(holePass, null);
      const active = aimHole(holePass, { ...o, steps: (o.steps ?? 120) * (TRACE_PACE[Math.min(level, TRACE_PACE.length - 1)] ?? 1) });
      if (active && !holeWarmed && holePass.material && typeof renderer.compile === 'function') {
        holeWarmed = true;
        const quad = new THREE.PlaneGeometry(2, 2);
        quad.deleteAttribute('normal');
        const stage = new THREE.Scene();
        stage.add(new THREE.Mesh(quad, holePass.material));
        Promise.resolve(precompile(renderer, stage, main.camera, stage, composer.readBuffer)).finally(() => quad.dispose());
      }
      return active;
    },
    // The key star's light in the dust (lib/three/light/shafts.js), or null for none: { ndc, size, dist,
    // radius } the star on the frame and in the scene, `detail` the level of detail its reads go by (fewer at
    // the pace's first step, none from its second), `colour` ([r, g, b], linear) the dust's light at the
    // star's limb. True if it's drawn: a scene that asked for it, the post on, its own scene in view.
    shafts(o) {
      if (!shaftsPass) return false;
      const u = grade.uniforms;
      const taps = o && on && !viewing ? tapsAt(o.detail, level) : 0;
      const lit = taps > 0 && o.colour[0] + o.colour[1] + o.colour[2] > 0;
      if (!lit || !shaftsPass.aim({ camera: main.camera, ndc: o.ndc, size: o.size, dist: o.dist, radius: o.radius, taps })) {
        shaftsPass.aim(null);
        u.uShaft.value.set(0, 0, 0);
        return false;
      }
      u.tShafts.value = shaftsPass.texture;
      u.uShaft.value.set(o.colour[0], o.colour[1], o.colour[2]);
      return true;
    },
    off() {
      if (!on) return;
      on = false;
      composer.dispose();
      dropUp();
    },
    // a lighter post, short of none: the bloom goes (its blur is most of the
    // post's cost) and the grade stays, so the picture keeps its tone map and
    // colour; flare() then does nothing. Harmless to call again.
    lite({ fold = true } = {}) {
      glow = false;
      bloom.enabled = false;
      syncHalo();
      // (fold: false, and the finish's bring-up goes too, its two passes:
      // the grade draws the scene up to the canvas as it is, softer; the
      // universe map's floor, where only the grade is kept)
      if (!fold) setFolding(false);
    },
    restoreUpscaling() {
      setFolding(true);
    },
    // the bloom off and back on (the visitor's video settings); lite() is
    // this, off
    glowing(want) {
      glow = Boolean(want);
      bloom.enabled = glow;
      bloom.strength = BLOOM.strength;
      flareScale = 1;
      syncBloom();
    },
    // the most samples a pixel the finish multisamples with (the visitor's
    // video settings; Infinity: as samplesAt has it), taken at the next frame
    maxSamples(n) {
      const cap = Number.isFinite(n) ? Math.max(0, n) : Infinity;
      if (cap === samplesCap) return;
      samplesCap = cap;
      at.ratio = 0;
      syncTemporal();
    },
    // the finish's shaders made before the first frame, as the composer's
    // are (lib/three/renderer's precompilePasses makes them for the canvas):
    // the grade into its 8-bit picture and EASU into its own, which the
    // renderer makes apart from the ones that draw to the canvas. The black
    // hole's trace waits until hole() turns it on.
    precompileFinish(cam = camera) {
      if (!upscale) return Promise.resolve();
      // (a position and a uv, no normal, as three's full-screen quad: whether
      // a mesh has normals is part of its shader)
      const quad = new THREE.PlaneGeometry(2, 2);
      quad.deleteAttribute('normal');
      const stage = new THREE.Scene();
      stage.add(new THREE.Mesh(quad, grade.material), new THREE.Mesh(quad, grade.easu));
      if (shaftsPass) stage.add(new THREE.Mesh(quad, shaftsPass.material)); // (and the shafts' march, off till a star's on the frame)
      if (resolve) {
        stage.add(new THREE.Mesh(quad, resolve.material)); // (and the temporal resolve)
        if (resolve.copyMaterial) stage.add(new THREE.Mesh(quad, resolve.copyMaterial));
      }
      if (smaaPass) {
        for (const m of [smaaPass._materialEdges, smaaPass._materialWeights, smaaPass._materialBlend]) {
          if (m) stage.add(new THREE.Mesh(quad, m));
        }
      }
      return Promise.resolve(precompile(renderer, stage, cam, stage, composer.readBuffer)).finally(() => quad.dispose());
    },
    // (for a check: whether the last frame was brought up, and its samples)
    get finish() {
      return { up: Boolean(grade.up), samples: composer.renderTarget1.samples, cap: samplesCap, smaa: Boolean(smaaPass?.enabled), ...(resolve ? { temporal: resolve.enabled } : null) };
    },
    dispose() {
      composer.dispose();
      cover.dispose();
      holePass?.dispose();
      shaftsPass?.dispose();
      occlusion?.dispose();
      smaaPass?.dispose();
      resolve?.dispose();
      bloom.dispose();
      grade.material.dispose();
      grade.easu?.dispose();
      grade.rcas?.dispose();
      grade.uniforms.tNoise.value?.dispose();
      dropUp();
      unframe?.();
    },
  };
}
