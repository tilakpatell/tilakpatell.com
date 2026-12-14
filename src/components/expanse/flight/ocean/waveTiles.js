// The sea's wave tiles, drawn: one square texture a cascade (./spectrum.js), redrawn as the sea
// moves, each texel the sum of its cascade's 64 waves: its height in red, its slope in green and
// blue, and in alpha its foam, which is where the surface folds over itself (the Jacobian of the
// crests' squeeze) and which lingers after the wave has gone on, read back from the frame before.
// Each tile wraps exactly and carries its own mips, so far water reads the waves already averaged.
// After Astra's `waveFields` (astra-universe, src/ocean.js). Each wave's phase is taken here in
// doubles and wrapped, so an hour's flying keeps the same precision as the first second.
//
//   waveTiles(level, switches?) → { textures: [swell, sea, chop] (null until first drawn), metres: [3],
//       unpackH: [3], unpackG: [3], bias, slopeVar: [3], variance: the table as a texture, sea: for ./spectrum.js's heightAt,
//       update(state, t), draw(renderer), dispose() }
//   breakOf(switches, state, cover, slopeVar, short) → [start, whole]: Astra's own rule or the wind's (./switches.js)
//   thresholdOf(cover, slopeVar, short?) → the squeeze a crest breaks at, for that share of the sea to be breaking
//   PACK: how a tile without float targets packs height and slope into a byte

import * as THREE from 'three';
import { FOAM_MOST, foamCover, probit } from './seaState';
import { CASCADES, MODES, PHASE_STEP, VARIANCE_K, lattice, metresOf, shapeModes, varianceTable } from './spectrum';
import { SEA_OWN } from './switches';

const TAU = 2 * Math.PI;
// (height's and slope's scale into 0…1 about a half, where a float target isn't to be had)
export const PACK = Object.freeze({ swell: [0.5, 6], sea: [0.23, 1.36], chop: [1.8, 1.36] });
// how long a cascade's foam lingers, seconds
export const LINGER = Object.freeze({ swell: 2, sea: 1.23, chop: 0.38 });

// How hard a crest must be squeezed before it breaks, so that the share `cover` of the sea is
// breaking: the squeeze (one less the Jacobian) is near enough a bell whose width is 2.1 times the
// cascade's own root mean square slope, so the threshold is that width times the bell's quantile.
// A sea with no wind to break it gets a threshold nothing reaches.
export function thresholdOf(cover, slopeVar, short = false) {
  if (!(cover > 1e-6) || !(slopeVar > 0)) return 1e6;
  return Math.max(0.02, 2.1 * (short ? 0.64 : 1) * Math.sqrt(slopeVar) * probit(1 - cover));
}

const VERT = /* glsl */ `in vec3 position; out vec2 uv; void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const FRAG = /* glsl */ `precision highp float;
in vec2 uv; out vec4 result;
uniform vec4 uModes[${MODES}];
uniform highp sampler2D uPrevious;
uniform float uWave, uShort, uSkew, uPersistence, uAmplitude;
uniform vec2 uBreak;
uniform vec3 uPack;
void main() {
  float h = 0.; vec2 grad = vec2(0.); vec3 strain = vec3(0.);
  for (int i = 0; i < ${MODES}; i++) {
    vec4 mode = uModes[i];
    float phase = 6.283185307 * dot(uv, mode.xy) - mode.z;
    float s = sin(phase) * mode.w, c = cos(phase) * mode.w;
    vec2 d = mode.xy * uWave;
    h += s; grad += c * d;
    strain += s * vec3(d.x * d.x, d.y * d.y, d.x * d.y) / length(d);
  }
  strain *= uAmplitude;
  // (under a steepening crest the surface is squeezed sideways: where that folds, it breaks)
  float J = (1. - 2.1 * strain.x) * (1. - 2.1 * strain.y) - 4.41 * strain.z * strain.z;
  float compression = (1. - J) * mix(1., .64, uShort) + .051 * h * uAmplitude * mix(1., 7., uShort);
  // (the squeeze it starts to break at and the squeeze it is wholly broken at: ./waveTiles.js's breakOf)
  float fresh = smoothstep(uBreak.x, uBreak.y, compression);
  float old = uPersistence > 0. ? textureLod(uPrevious, uv, 0.).a * uPersistence : 0.;
  grad *= 1. + 2. * h * uSkew;
  h += uSkew * h * h;
  result = vec4(uPack.z + h * uPack.x, uPack.z + grad * uPack.y, max(old, fresh));
}`;

// The two squeezes a crest starts and ends breaking between. Astra's own (ocean.js:113-114): about
// .443 less .194 of the state's `breaking`. The sea's: about the threshold the wind's cover sets.
export function breakOf(switches, state, cover, slopeVar, short) {
  if (switches.foam === 'astra') {
    const threshold = 0.443 - 0.194 * state.breaking;
    return [threshold - 0.072, threshold + 0.087];
  }
  const threshold = thresholdOf(cover, slopeVar, short);
  return [0.86 * threshold, 1.16 * threshold];
}

export function waveTiles(level, switches = SEA_OWN) {
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const uniforms = { uModes: { value: null }, uPrevious: { value: null }, uWave: { value: 1 }, uShort: { value: 0 }, uSkew: { value: 0 },
    uPersistence: { value: 0 }, uBreak: { value: new THREE.Vector2(1, 2) }, uAmplitude: { value: 1 }, uPack: { value: new THREE.Vector3(1, 1, 0) } };
  const material = new THREE.RawShaderMaterial({ uniforms, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: FRAG });
  material.name = 'flight-wave-tile';
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  // (four numbers a wave, as the shader reads them: cycles x, cycles y, its phase now, its amplitude)
  const modes = CASCADES.map(() => new Float32Array(MODES * 4));
  const out = {
    textures: [null, null, null], metres: [0, 0, 0], unpackH: [1, 1, 1], unpackG: [1, 1, 1], bias: 0, slopeVar: [0, 0, 0],
    sea: CASCADES.map((cascade, i) => ({ cascade, modes: null, metres: 0, index: i })),
  };
  // (the slope variance past each cut-off wavenumber, for the sheet's glint: a row of half floats)
  const table = new Float32Array(VARIANCE_K.n);
  const packed = new Uint16Array(VARIANCE_K.n);
  out.variance = new THREE.DataTexture(packed, VARIANCE_K.n, 1, THREE.RedFormat, THREE.HalfFloatType);
  out.variance.minFilter = out.variance.magFilter = THREE.LinearFilter;
  out.variance.name = 'flight-waves-variance';
  out.table = table;
  let targets = null, float = true, bases = null, shaped = null, seed = null, shape = '', cover = 0, sea = null;
  // (Astra's two tiles: the swell's tile is neither weighted nor drawn)
  const skip = (c) => switches.cascades === 2 && c.name === 'swell';
  let time = 0, drawn = null, ping = 0, frame = 0, dirty = false;

  function build(renderer) {
    const has = (name) => renderer.extensions.has(name);
    float = has('EXT_color_buffer_float') || has('EXT_color_buffer_half_float');
    targets = CASCADES.map((c) => [0, 1].map((k) => {
      const t = new THREE.WebGLRenderTarget(level.tile, level.tile, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
        generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, type: float ? THREE.HalfFloatType : THREE.UnsignedByteType });
      t.texture.name = `flight-waves-${c.name}-${k}`;
      t.texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      return t;
    }));
    CASCADES.forEach((c, i) => {
      const [h, g] = float ? [1, 1] : PACK[c.name];
      out.unpackH[i] = 1 / h;
      out.unpackG[i] = 1 / g;
    });
    out.bias = float ? 0 : 0.5;
  }

  out.update = (state, t) => {
    if (seed !== state.seed || !bases) {
      seed = state.seed;
      bases = CASCADES.map((c) => lattice(c, state));
      shaped = bases.map((b) => b.slice());
      shape = '';
    }
    // (the weights re-made only when the weather has moved them: phases never)
    const key = [state.windHeading, state.strength, state.roughness, state.windShare, state.waveLength].map((v) => Math.round(v * 200)).join('/') + state.fresh;
    if (key !== shape) {
      shape = key;
      CASCADES.forEach((c, i) => {
        shapeModes(bases[i], shaped[i], c, state);
        let variance = 0;
        for (let j = 0; j < MODES * 4; j += 4) variance += 0.5 * (shaped[i][j + 3] * (TAU / c.period) * Math.hypot(shaped[i][j], shaped[i][j + 1])) ** 2;
        out.metres[i] = skip(c) ? 0 : metresOf(c, state);
        out.slopeVar[i] = variance * out.metres[i] ** 2;
        out.sea[i].modes = shaped[i];
        out.sea[i].metres = out.metres[i];
      });
      varianceTable(out.sea, state.speed, table);
      for (let j = 0; j < table.length; j++) packed[j] = THREE.DataUtils.toHalfFloat(table[j]);
      out.variance.needsUpdate = true;
    }
    cover = foamCover(state);
    sea = state;
    time = t;
    dirty = true;
  };

  out.draw = (renderer) => {
    if (!dirty || !shaped) return false;
    dirty = false;
    // (a lighter device redraws its tiles every other frame; the first is always drawn)
    if (frame++ % level.every) return false;
    if (!targets) build(renderer);
    const dt = drawn == null ? Infinity : time - drawn;
    drawn = time;
    const before = renderer.getRenderTarget(), xr = renderer.xr.enabled, shadows = renderer.shadowMap.autoUpdate, counts = renderer.info.autoReset;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    // (the frame's own count of draws and triangles goes on through the tiles': three more draws, never a reset)
    renderer.info.autoReset = false;
    CASCADES.forEach((c, i) => {
      if (skip(c)) return;
      const m = modes[i], s = shaped[i];
      for (let j = 0, n = 0; j < MODES * 4; j += 4, n++) {
        m[j] = s[j];
        m[j + 1] = s[j + 1];
        m[j + 2] = (s[j + 2] * time - n * PHASE_STEP) % TAU;
        m[j + 3] = s[j + 3];
      }
      const [h, g] = float ? [1, 1] : PACK[c.name];
      uniforms.uModes.value = m;
      uniforms.uWave.value = TAU / c.period;
      uniforms.uShort.value = c.name === 'chop' ? 1 : 0;
      uniforms.uSkew.value = c.skew;
      uniforms.uAmplitude.value = out.metres[i];
      uniforms.uBreak.value.fromArray(breakOf(switches, sea, cover, out.slopeVar[i], c.name === 'chop'));
      uniforms.uPack.value.set(h, g, out.bias);
      uniforms.uPrevious.value = targets[i][1 - ping].texture;
      // (the harder it breaks the more air goes under, and the longer its foam lies on the water)
      uniforms.uPersistence.value = dt > 0 && dt < 3 ? Math.exp(-dt / (LINGER[c.name] * (switches.foam === 'astra' ? 1 : 1 + 2 * cover / FOAM_MOST))) : 0;
      renderer.setRenderTarget(targets[i][ping]);
      renderer.render(scene, camera);
      out.textures[i] = targets[i][ping].texture;
    });
    // (a tile not drawn reads as the sea's, weighted nothing, so no sampler is left unbound)
    if (!out.textures[0]) out.textures[0] = out.textures[1];
    ping = 1 - ping;
    renderer.info.autoReset = counts;
    renderer.xr.enabled = xr;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setRenderTarget(before);
    return true;
  };

  out.dispose = () => {
    for (const pair of targets ?? []) for (const t of pair) t.dispose();
    out.variance.dispose();
    targets = null;
    quad.geometry.dispose();
    material.dispose();
  };
  return out;
}
