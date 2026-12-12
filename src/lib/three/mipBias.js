// The texture mip bias the picture is drawn at (GPU-first lane N2): one
// value for every sampled map of the game material, following the post
// chain's internal scale, so a picture drawn under the screen and brought
// up by the upscaler samples its maps as sharp as the screen's pixels
// want, not a whole mip blurrier. three r186's Texture has no mip bias of
// its own: the material reads this through a uniform at its samples
// (TSL's texture().bias()). Pure, and free of three, so the runtime's
// quality can set it without loading three.
//
// biasFor(scale, { temporal, classic }) → log2(scale) − 1 under an
//   upscaler (scale < 1); −0.5 at native under TRAA; 0 otherwise, and
//   always 0 on the classic renderer
// spatialBias(scale) → log2(scale) under a spatial upscaler (scale < 1:
//   the classic renderer's FSR1, which has no history to sharpen from, so
//   no FSR2 −1), 0 at native or above, never below SPATIAL_FLOOR. The
//   classic map's shaders read it at their samples (texture2D(map, uv,
//   bias)): three r186's Texture has no bias and WebGL no sampler one. At
//   render scale s a texel's footprint is 1/s times the screen's, its mip
//   log2(1/s) higher; the bias takes that back (proofs/Proofs/MipBias.lean)
// SPATIAL: { value }, the classic map's bias now, a uniform as three takes
//   one (livery.js's uMipBias); setSpatialScale(s) sets it to spatialBias(s)
//   (universe/post.js, as it sizes the picture: drawn ÷ screen pixels)
// setMipState({ scale, temporal, classic }): what the bias follows, each
//   part from the one place that knows it (src/runtime/quality.js the scale
//   and the renderer, src/runtime/webgpu.js whether the chain it built is
//   temporal); the bias is biasFor of the parts so far
// setMipBias(b): the bias given outright (the fixture); mipBias() → b;
// onMipBias(fn) → undo

// FSR2's manual (GPUOpen, “mip bias = log2(render ÷ display) − 1”) and
// Godot's −0.75…0 at native under TAA, as the research note reads them
export const MIP_BIAS = { native: -0.5, _source: 'GPUOpen FSR2 manual; Godot’s TAA guidance (docs/research/2026-10-11-ue5-on-webgpu-gpu-first-renderer.md)' };

export function biasFor(scale = 1, { temporal = false, classic = false } = {}) {
  if (classic) return 0;
  if (scale > 0 && scale < 1) return Math.log2(scale) - 1;
  return temporal ? MIP_BIAS.native : 0;
}

// (a quarter of the screen's pixels at the least: the pace's floor is a half)
export const SPATIAL_FLOOR = -2;

export function spatialBias(scale = 1) {
  if (!(scale > 0) || scale >= 1) return 0;
  return Math.max(SPATIAL_FLOOR, Math.log2(scale));
}

export const SPATIAL = { value: 0 };

export function setSpatialScale(scale) {
  SPATIAL.value = spatialBias(scale);
}

let bias = 0;
const listeners = new Set();
const state = { scale: 1, temporal: false, classic: false };

export function setMipState(parts = {}) {
  for (const k of Object.keys(state)) if (parts[k] !== undefined) state[k] = parts[k];
  setMipBias(biasFor(state.scale, state));
}

export function setMipBias(b) {
  const next = Number.isFinite(b) ? b : 0;
  if (next === bias) return;
  bias = next;
  for (const fn of listeners) fn(bias);
}

export const mipBias = () => bias;

export function onMipBias(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
