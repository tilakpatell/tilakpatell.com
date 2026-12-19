// A temporal resolve for a classic (GLSL) post chain: the universe map's
// (components/universe/post.js's `temporal`). A lip, a trench line or a rail
// thinner than a pixel lands on other pixels as the camera turns, whatever
// the samples inside one frame, and crawls. Drawn a sub-pixel apart each
// frame (jittered(): Halton 2, 3, lib/three/finish's temporalJitter) and
// averaged over frames, it holds still.
//
// Each frame, a pixel's last colour is found where its point was a frame
// ago: its depth taken back to the camera's space (the projection without
// the jitter), then through matrices worked out here in doubles, so the
// shader never holds the map's big world coordinates:
//   - the world held still: the camera's motion alone;
//   - inside a followed object's bounds (follow(): the flown ship), that
//     object's own frame, so a hull flying under a following camera keeps
//     its history (by the camera's motion alone the whole hull would seem to
//     move by the ship's speed, and its history be thrown away).
// The depth is the nearest of five round the pixel, so an edge goes with the
// thing in front. The history is read with five taps of a Catmull-Rom (it
// stays sharp frame after frame where a bilinear read would blur it), then
// clipped to the box of this frame's 3 × 3 neighbourhood (YCoCg, its mean
// give or take its spread: what's new, a ship crossing, a bolt, a hit, is
// taken as it is drawn), and blended in at 1 − TEMPORAL.blend. When the
// reprojection barely moved (under STILL.hi texels), the box widens smoothly
// and the frame blend drops so all eight Halton phases settle into steady
// stillness; moving pixels snap back to the tight box and full blend. All of
// it on light compressed as c / (1 + max(c)), so a hot pixel (a sun's limb,
// an engine) weighs no more than a lit one and doesn't smear; finite() as the
// grade has it, so a NaN can't enter the history and stay.
//
// A camera turned further in one frame than flight turns it (cuts(): a cut,
// a jump's arrival, a new view) drops the history, as a resize does.
//
// The picture is written to a history of its own (two targets, turn about)
// and copied on to the chain, sharpened (RCAS, TEMPORAL.sharpen stops: the
// history itself is kept unsharpened, so it never compounds), since the passes after it draw over their
// buffer (the cockpit, the bloom).
//
//   createTemporalResolve({ cheap }) → the pass (cheap: the history in one bilinear read): follow(object | null), reset(),
//     jitter(frame) → [x, y] the offset set for this frame, dispose()
//   jittered(pass, resolve) → the scene's pass, drawn with the resolve's
//     offset in its camera's projection (and put back after)
//   reprojection({ camera, prevViewProjection, anchor }) → the matrices (pure, for the test)

import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { TEMPORAL, temporalJitter } from './finish';

// Static-pixel relaxation, in texels of reprojected motion: under `lo` a pixel
// is wholly still (widening its neighbourhood box to `stillBox` σ and dropping
// its frame blend by `blendScale` so the 8 Halton phases average flat); past
// `hi` it snaps straight back to the tight `box` σ + [lo, hi] clamp and full
// blend so moving edges never ghost.
export const STILL = Object.freeze({ lo: 0.02, hi: 0.35, box: 1.25, stillBox: 2.75, blendScale: 0.45 });

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const stillWeight = (motion) => 1 - smoothstep(STILL.lo, STILL.hi, motion);
export function resolveBox({ lo, hi, mean, spread, blend = TEMPORAL.blend, motion = 0 }) {
  const still = stillWeight(motion);
  const k = STILL.box + (STILL.stillBox - STILL.box) * still;
  const tightMin = Math.max(lo, mean - spread * STILL.box);
  const tightMax = Math.min(hi, mean + spread * STILL.box);
  return {
    still,
    k,
    min: tightMin + (mean - spread * k - tightMin) * still,
    max: tightMax + (mean + spread * k - tightMax) * still,
    blend: blend + (blend * STILL.blendScale - blend) * still,
  };
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

const FRAG = `
uniform sampler2D tColor;
uniform sampler2D tHistory;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uBlend;
uniform float uFresh;
uniform mat4 uInvProj;
uniform mat4 uToPrev;
uniform mat4 uToPrevAnchor;
uniform mat4 uToLocal;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform float uAnchored;
varying vec2 vUv;

vec3 finite(vec3 c) {
  bvec3 bad = equal(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u));
  return clamp(mix(c, vec3(0.0), bad), 0.0, 64.0);
}
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 unsquash(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1.0 / 65.0); }
vec3 toYCoCg(vec3 c) { return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
vec3 fromYCoCg(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 tap(vec2 uv) { return toYCoCg(squash(finite(texture2D(tColor, uv).rgb))); }

// the history, as a Catmull-Rom over 4 × 4 texels in five bilinear reads (the corners' weights are small and left out);
// cheaper (Mid, Low, a small screen: CHEAP), one bilinear read
vec3 history(vec2 uv) {
#ifdef CHEAP
  return max(texture2D(tHistory, uv).rgb, 0.0);
#endif
  vec2 size = 1.0 / uTexel;
  vec2 p = uv * size;
  vec2 c = floor(p - 0.5) + 0.5;
  vec2 f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 t0 = (c - 1.0) * uTexel;
  vec2 t3 = (c + 2.0) * uTexel;
  vec2 t12 = (c + w2 / w12) * uTexel;
  vec3 s = texture2D(tHistory, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y)
    + texture2D(tHistory, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
    + texture2D(tHistory, t12).rgb * (w12.x * w12.y)
    + texture2D(tHistory, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y)
    + texture2D(tHistory, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
  float w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(s / w, 0.0);
}

void main() {
  // this frame's 3 × 3, and its mean and spread
  vec3 c = tap(vUv);
  vec3 m1 = c, m2 = c * c, lo = c, hi = c;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    if (i == 0 && j == 0) continue;
    vec3 s = tap(vUv + vec2(float(i), float(j)) * uTexel);
    m1 += s;
    m2 += s * s;
    lo = min(lo, s);
    hi = max(hi, s);
  }
  if (uFresh > 0.5) {
    gl_FragColor = vec4(unsquash(fromYCoCg(c)), 1.0);
    return;
  }
  // the nearest depth of five, so an edge reprojects with what's in front of it
  float d = texture2D(tDepth, vUv).x;
  d = min(d, texture2D(tDepth, vUv + vec2(uTexel.x, 0.0)).x);
  d = min(d, texture2D(tDepth, vUv - vec2(uTexel.x, 0.0)).x);
  d = min(d, texture2D(tDepth, vUv + vec2(0.0, uTexel.y)).x);
  d = min(d, texture2D(tDepth, vUv - vec2(0.0, uTexel.y)).x);
  vec4 view = uInvProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  view /= view.w;
  vec4 prev = uToPrev * view;
  if (uAnchored > 0.5) {
    vec3 local = (uToLocal * view).xyz;
    if (all(greaterThanEqual(local, uBoxMin)) && all(lessThanEqual(local, uBoxMax))) prev = uToPrevAnchor * view;
  }
  vec2 was = prev.xy / max(prev.w, 1e-6) * 0.5 + 0.5;
  if (prev.w <= 0.0 || any(lessThan(was, vec2(0.0))) || any(greaterThan(was, vec2(1.0)))) {
    gl_FragColor = vec4(unsquash(fromYCoCg(c)), 1.0);
    return;
  }
  vec3 mean = m1 / 9.0;
  vec3 spread = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
  float motion = length((was - vUv) / uTexel);
  float still = 1.0 - smoothstep(${STILL.lo.toFixed(2)}, ${STILL.hi.toFixed(2)}, motion);
  float k = mix(${STILL.box.toFixed(2)}, ${STILL.stillBox.toFixed(2)}, still);
  vec3 bmin = mix(max(lo, mean - spread * ${STILL.box.toFixed(2)}), mean - spread * k, still);
  vec3 bmax = mix(min(hi, mean + spread * ${STILL.box.toFixed(2)}), mean + spread * k, still);
  vec3 h = toYCoCg(squash(finite(history(was))));
  // clipped toward the box's middle (not clamped per channel, which shifts its hue)
  vec3 mid = 0.5 * (bmax + bmin);
  vec3 ext = 0.5 * (bmax - bmin) + 1e-5;
  vec3 v = h - mid;
  vec3 a = abs(v / ext);
  float most = max(a.x, max(a.y, a.z));
  if (most > 1.0) h = mid + v / most;
  float blend = mix(uBlend, uBlend * ${STILL.blendScale.toFixed(2)}, still);
  vec3 outC = mix(h, c, blend);
  gl_FragColor = vec4(unsquash(fromYCoCg(outC)), 1.0);
}`;

// The copy on to the chain, sharpened as FSR 1's RCAS sharpens (universe/post.js's own): the four round a pixel
// weighed against it by as much as its own contrast allows without clipping, on the light compressed as above (so
// it holds in 0…1 as RCAS wants), so the averaging's softness is given back without a halo or the crawl
const COPY = `
uniform sampler2D tDiffuse;
uniform vec2 uIn;
uniform float uSharp;
varying vec2 vUv;
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 unsquash(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1.0 / 65.0); }
vec3 at(ivec2 p) { return squash(texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 e = at(p);
  if (uSharp <= 0.0) {
    gl_FragColor = vec4(unsquash(e), 1.0);
    return;
  }
  vec3 b = at(p + ivec2(0, -1)), d = at(p + ivec2(-1, 0)), f = at(p + ivec2(1, 0)), h = at(p + ivec2(0, 1));
  vec3 mn4 = min(min(b, d), min(f, h));
  vec3 mx4 = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn4, e) / max(4.0 * mx4, vec3(1e-5));
  vec3 hitMax = (1.0 - max(mx4, e)) / min(4.0 * mn4 - 4.0, vec3(-1e-5));
  vec3 lobeRGB = max(-hitMin, hitMax);
  float lobe = max(-(0.25 - 1.0 / 16.0), min(max(lobeRGB.r, max(lobeRGB.g, lobeRGB.b)), 0.0)) * uSharp;
  vec3 c = (lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0);
  gl_FragColor = vec4(unsquash(clamp(c, 0.0, 0.999)), 1.0);
}`;

// A cut, by the camera's turn in one frame: more than CUT_TURN radians (20°; a quick flight turn at 30 fps is a few)
export const CUT_TURN = (20 * Math.PI) / 180;
export const cuts = (before, now) => before.angleTo(now) > CUT_TURN;

const historyTarget = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

const m4 = () => new THREE.Matrix4();
const invScratch = m4();

/**
 * The matrices the resolve reprojects by, from the camera's view space now
 * (unjittered) to last frame's clip space: `toPrev` with the world held still,
 * `toPrevAnchor` with the anchor's own frame held still, `toLocal` into the
 * anchor's frame (for its bounds). prevViewProjection: last frame's
 * projection × view (unjittered); anchor: { now, prev } its matrixWorld then
 * and now, or null.
 */
export function reprojection({ camera, prevViewProjection, anchor = null }, out = { toPrev: m4(), toPrevAnchor: m4(), toLocal: m4() }) {
  const camWorld = camera.matrixWorld;
  out.toPrev.multiplyMatrices(prevViewProjection, camWorld);
  if (anchor) {
    invScratch.copy(anchor.now).invert();
    out.toLocal.multiplyMatrices(invScratch, camWorld);
    out.toPrevAnchor.multiplyMatrices(prevViewProjection, anchor.prev).multiply(out.toLocal);
  }
  return out;
}

export function createTemporalResolve({ cheap = false } = {}) {
  const uniforms = {
    tColor: { value: null },
    tHistory: { value: null },
    tDepth: { value: null },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uBlend: { value: TEMPORAL.blend },
    uFresh: { value: 1 },
    uInvProj: { value: m4() },
    uToPrev: { value: m4() },
    uToPrevAnchor: { value: m4() },
    uToLocal: { value: m4() },
    uBoxMin: { value: new THREE.Vector3() },
    uBoxMax: { value: new THREE.Vector3() },
    uAnchored: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
  if (cheap) material.defines.CHEAP = 1;
  const copy = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uIn: { value: new THREE.Vector2(1, 1) }, uSharp: { value: 2 ** -TEMPORAL.sharpen } }, vertexShader: VERT, fragmentShader: COPY, depthTest: false, depthWrite: false });
  const quad = new FullScreenQuad(material);
  let read = historyTarget();
  let write = historyTarget();
  let fresh = true;
  let frame = 0;
  const prevViewProjection = m4();
  const prevQuaternion = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const viewProjection = m4();
  const mats = { toPrev: uniforms.uToPrev.value, toPrevAnchor: uniforms.uToPrevAnchor.value, toLocal: uniforms.uToLocal.value };
  let followed = null;
  const anchor = { now: m4(), prev: m4(), box: new THREE.Box3(), ok: false };
  const corner = new THREE.Vector3();
  const inv = m4();

  // the followed object's bounds in its own frame, a tenth wider (its world box's corners taken back into it)
  const measure = () => {
    anchor.ok = false;
    if (!followed) return;
    followed.updateWorldMatrix(true, true);
    const world = new THREE.Box3().setFromObject(followed);
    if (world.isEmpty()) return;
    inv.copy(followed.matrixWorld).invert();
    anchor.box.makeEmpty();
    for (let i = 0; i < 8; i++) anchor.box.expandByPoint(corner.set(i & 1 ? world.max.x : world.min.x, i & 2 ? world.max.y : world.min.y, i & 4 ? world.max.z : world.min.z).applyMatrix4(inv));
    const grow = anchor.box.getSize(corner).multiplyScalar(0.05);
    anchor.box.min.sub(grow);
    anchor.box.max.add(grow);
    uniforms.uBoxMin.value.copy(anchor.box.min);
    uniforms.uBoxMax.value.copy(anchor.box.max);
    anchor.prev.copy(followed.matrixWorld);
    anchor.ok = true;
  };

  class TemporalResolvePass extends Pass {
    constructor() {
      super();
      this.camera = null;
      this.depth = null; // (set by jittered(): the scene's depth this frame)
      this.offset = [0, 0];
    }

    // this frame's offset (scene pixels), for the scene's pass to draw with
    jitter() {
      this.offset = temporalJitter(frame);
      return this.offset;
    }

    follow(object) {
      if (object === followed) return;
      followed = object ?? null;
      measure();
    }

    // bounds measured again (a ship's finer cut mounted)
    remeasure() {
      measure();
    }

    reset() {
      fresh = true;
    }

    setSize(w, h) {
      if (read.width === w && read.height === h) return;
      read.setSize(w, h);
      write.setSize(w, h);
      fresh = true;
    }

    render(renderer, writeBuffer, readBuffer) {
      const camera = this.camera;
      this.setSize(readBuffer.width, readBuffer.height);
      camera.updateMatrixWorld();
      // (a cut: the camera turned further in a frame than any flight turns it, so its history is another view's)
      turn.setFromRotationMatrix(camera.matrixWorld);
      if (cuts(prevQuaternion, turn)) fresh = true;
      prevQuaternion.copy(turn);
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      let anchored = false;
      if (followed && anchor.ok) {
        followed.updateWorldMatrix(true, false);
        anchor.now.copy(followed.matrixWorld);
        anchored = true;
      }
      reprojection({ camera, prevViewProjection, anchor: anchored ? anchor : null }, mats);
      uniforms.uAnchored.value = anchored ? 1 : 0;
      uniforms.uFresh.value = fresh ? 1 : 0;
      uniforms.tColor.value = readBuffer.texture;
      uniforms.tDepth.value = this.depth ?? readBuffer.depthTexture;
      uniforms.tHistory.value = read.texture;
      uniforms.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
      quad.material = material;
      renderer.setRenderTarget(write);
      quad.render(renderer);
      copy.uniforms.tDiffuse.value = write.texture;
      copy.uniforms.uIn.value.set(write.width, write.height);
      quad.material = copy;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      quad.render(renderer);
      [read, write] = [write, read];
      prevViewProjection.copy(viewProjection);
      if (anchored) anchor.prev.copy(anchor.now);
      fresh = false;
      frame++;
    }

    dispose() {
      read.dispose();
      write.dispose();
      material.dispose();
      copy.dispose();
      quad.dispose();
    }
  }
  const pass = new TemporalResolvePass();
  pass.material = material; // (for making its shader before the first frame)
  pass.copyMaterial = copy; // (for precompiling the RCAS copy pass before the first frame)
  return pass;
}

/**
 * The scene's pass, drawn with the resolve's sub-pixel offset in its
 * camera's projection, the projection put back after (so the resolve, the
 * cockpit and the passes after it see it as it was). Off (resolve.enabled
 * false), drawn as ever.
 */
export function jittered(pass, resolve) {
  const own = pass.render.bind(pass);
  pass.render = (renderer, writeBuffer, readBuffer, ...rest) => {
    const camera = pass.camera;
    if (!resolve.enabled || !camera?.isPerspectiveCamera) return own(renderer, writeBuffer, readBuffer, ...rest);
    // (the scene's own depth, for the resolve: a pass between them may swap the buffers)
    resolve.depth = readBuffer.depthTexture ?? null;
    const [x, y] = resolve.jitter();
    const e = camera.projectionMatrix.elements;
    const was8 = e[8];
    const was9 = e[9];
    // (a shift of the image by x, y pixels: the projection's off-centre terms, in NDC)
    e[8] -= (2 * x) / readBuffer.width;
    e[9] -= (2 * y) / readBuffer.height;
    try {
      return own(renderer, writeBuffer, readBuffer, ...rest);
    } finally {
      e[8] = was8;
      e[9] = was9;
    }
  };
  return pass;
}
