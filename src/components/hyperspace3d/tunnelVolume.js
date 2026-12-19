// The tunnel's walls as a volume made ahead in Houdini (scripts/houdini/ships/
// hyperspace_bake.py): a Pyro solve of gas swirling round a tube, its light
// from the tunnel's heart baked in, read in the tunnel's own coordinates
// (round it, down it, out from its axis) and streamed as one slice atlas
// (lib/three/sliceAtlas.js). tunnel.js marches it where its walls were drawn
// from noise: a ray from the eye on the axis, out at the pixel's angle, meets
// radius rho at the depth 0.5 rho / r (r its distance from the middle of the
// view, in half-heights), so the march walks out through the shell, inner gas
// first, the walls behind seen through it.
//
// The cube holds the walls' whole period down the tube in SEGMENTS: depth
// block k is the k-th run of RHO_N voxels along its third axis. Round it
// wraps (the texture repeats); down it, a segment's end is mixed into the
// next one's start by hand, so the walls come on for ever.
//
// Every level draws the same walls (docs/health/RULES.md, Low and Mid are the
// same picture): a smaller cube and fewer steps out through the shell, never
// the noise in their place. Until the cube is here, tunnel.js draws its noise
// walls, so a jump is never held for it.
//
// No streak map on the near walls: one was tried (fine filaments blurred down
// the tube) and read as white streaks. The owner, 2026-12-17: “I don't like
// the white streaks”.
//
// volumeOf(level) → { size, steps, url, meta }; volumeUniforms() → the uniforms
// (a 1-voxel stand-in bound until the cube comes); TUNNEL_VOLUME_GLSL;
// segmentOf(depth01, segments, size) → where a depth reads (tested, as the GLSL);
// loadTunnelVolume(uniforms, opts) → { cancel, dispose }: fetches the device's
// cube (from the bucket, lib/assetBase.js) and its scales, and binds them; on
// any failure the noise walls stay.

import * as THREE from 'three';
import { assetUrl } from '../../lib/assetBase';
import { device } from '../../lib/device';
import { loadSliceAtlas } from '../../lib/three/sliceAtlas';

// the bake's numbers (hyperspace_bake.py's PERIOD, R_IN, R_OUT, SEGMENTS)
export const BAKE = Object.freeze({ period: 24, rhoIn: 0.5, rhoOut: 1.2, segments: 4 });

// by the device's level: the cube's size and the march's steps out through the shell
export const LEVELS = Object.freeze({
  low: { size: 128, steps: 8 },
  mid: { size: 128, steps: 10 },
  high: { size: 256, steps: 12 },
  ultra: { size: 256, steps: 16 },
});
export const STEPS_MOST = 16;

// The near walls' detail (scripts/houdini/ships/hyperspace_detail.py): a block of billows and wisps
// `size` cells a side that tiles every way, read near the camera only (where the cube's cells are
// hundreds of pixels across at 4K), at two sizes, carried round and down with the walls, eating
// into the gas's edges. `block` is a block's side in tube radii (about one cell a pixel at the edge
// of a 4K frame); `wide` how much bigger its second read is, so no repeat shows. Puffs and wisps,
// never streaks. `ready`: kept false until detail-128 assets are verified in R2.
export const DETAIL = Object.freeze({ size: 128, block: 0.06, wide: 4.3, ready: true, url: '/hyperspace/detail-128.webp', meta: '/hyperspace/detail-128.json' });

// whole blocks round the wall at the shell's middle, so the angle's wrap meets itself
export const detailRound = (rhoMid = (BAKE.rhoIn + BAKE.rhoOut) / 2, block = DETAIL.block) => Math.max(1, Math.round((2 * Math.PI * rhoMid) / block));

export function volumeOf(level) {
  const { size, steps } = LEVELS[level] ?? LEVELS.mid;
  return { size, steps, url: `/hyperspace/tunnel-${size}.webp`, meta: `/hyperspace/tunnel-${size}.json` };
}

// Where a point a share `d` (0..1) of the way down the period reads: the
// segment, the row index in it (0..size, voxel centre at y + 0.5), and the
// next segment's mix across the 1-voxel boundary [size - 1, size].
export function segmentOf(d, segments, size) {
  const shift = d - 0.5 / (segments * size);
  const t = (((shift % 1) + 1) % 1) * segments;
  const seg = Math.min(segments - 1, Math.floor(t));
  const y = (t - seg) * size; // voxel coordinates, 0..size
  const next = Math.min(1, Math.max(0, y - (size - 1))); // across the 1-voxel boundary [size - 1, size]: 0 -> 1
  return { seg, y, next, after: (seg + 1) % segments };
}

function standIn() {
  const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}

export function volumeUniforms() {
  return {
    uVol: { value: standIn() },
    uVolOn: { value: 0 }, // 0 until the cube is here: then the walls are it
    uVolSize: { value: 1 },
    uVolSteps: { value: 16 },
    uVolTop: { value: new THREE.Vector2(1, 1) }, // densityMax, lightMax
    uVolShell: { value: new THREE.Vector4(BAKE.rhoIn, BAKE.rhoOut, BAKE.segments, BAKE.period) },
    uDetail: { value: standIn() },
    uDetailOn: { value: 0 }, // 0 until the block is here: then the near walls take their fine detail from it
    uDetailMap: { value: new THREE.Vector4(detailRound(), 1 / DETAIL.block, 1, DETAIL.wide) }, // blocks round, blocks a radius, 1 / mean, how much wider the second read
  };
}

// Fetch the device's cube and bind it: round the tube it repeats, down and out
// it is read by hand (volAt). `load` and `json` are the slice atlas's loader and
// a JSON fetch (tests give their own).
export function loadTunnelVolume(u, { level = device().detail, load = loadSliceAtlas, json = fetchJson, url = assetUrl, detail = DETAIL } = {}) {
  const v = volumeOf(level);
  const job = load(url(v.url), v.size);
  let texture = null;
  let fine = null;
  let gone = false;
  // the near walls' detail: its own fetch, its own failure (the cube's walls draw without it)
  const fineJob = detail.ready ? load(url(detail.url), detail.size) : null;
  const fined = fineJob
    ? Promise.all([fineJob.promise, json(url(detail.meta))])
        .then(([tex, meta]) => {
          if (gone) return tex.dispose();
          fine = tex;
          tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
          tex.needsUpdate = true;
          u.uDetail.value = tex;
          const mean = meta.mean > 0 ? (meta.mean > 1 && meta.top > 0 ? meta.mean / meta.top : meta.mean) : 1;
          u.uDetailMap.value.z = mean > 0 ? 1 / mean : 1;
          u.uDetailOn.value = 1;
        })
        .catch(() => {})
    : Promise.resolve();
  const done = Promise.all([job.promise, json(url(v.meta))])
    .then(([tex, meta]) => {
      if (gone) return tex.dispose();
      texture = tex;
      tex.wrapS = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      u.uVol.value = tex;
      u.uVolSize.value = v.size;
      u.uVolSteps.value = v.steps;
      u.uVolTop.value.set(meta.densityMax, meta.lightMax);
      u.uVolShell.value.set(meta.rhoIn ?? BAKE.rhoIn, meta.rhoOut ?? BAKE.rhoOut, meta.segments ?? BAKE.segments, meta.period ?? BAKE.period);
      u.uVolOn.value = 1;
    })
    .catch(() => {}); // (the noise walls stay)
  return {
    done: Promise.all([done, fined]),
    cancel: () => {
      job.cancel?.();
      fineJob?.cancel?.();
    },
    dispose() {
      gone = true;
      job.cancel?.();
      fineJob?.cancel?.();
      texture?.dispose();
      fine?.dispose();
      u.uVolOn.value = 0;
      u.uDetailOn.value = 0;
    },
  };
}

async function fetchJson(href) {
  const r = await fetch(href);
  if (!r.ok) throw new Error(`tunnel volume: ${r.status}`);
  return r.json();
}

// (sampler3D needs WebGL 2: the overlay's renderer is one; tunnel.js declares the uniforms)
export const TUNNEL_VOLUME_GLSL = /* glsl */ `
uniform sampler3D uVol;
uniform float uVolOn;
uniform float uVolSize;
uniform float uVolSteps;
uniform vec2 uVolTop;
uniform vec4 uVolShell; // rho in, rho out, segments, period
uniform sampler3D uDetail;
uniform float uDetailOn;
uniform vec4 uDetailMap; // blocks round, blocks a radius, 1 / mean, how much wider the second read

// the near walls' detail where the ray meets the wall at (ang, depth, rho) (mean 1): the block at two
// sizes, turning and travelling with the walls; gx and gy are its coordinates' slopes across the
// pixel (the angle's unwrapped across atan's seam), so its mips never draw a line there
float detailAt(float ang, float depth, float rho, float time, vec3 gx, vec3 gy, float near) {
  vec3 q = vec3((ang + depth * uWind + time * uTurn) / TAU * uDetailMap.x, (depth * 0.8 + time * uFlow * 0.3) * uDetailMap.y, rho * uDetailMap.y);
  float a = textureGrad(uDetail, q, gx, gy).r * uDetailMap.z;
  if (near <= 0.15) return a;
  float w = 1.0 / uDetailMap.w;
  float b = textureGrad(uDetail, q * w + vec3(0.37, 0.61, 0.13), gx * w, gy * w).r * uDetailMap.z;
  return mix(a, a * b, smoothstep(0.15, 0.35, near));
}

// one read of the cube: u round (wraps), d down the period (0..1 wraps), rho out
vec3 volAt(float u, float d, float rho) {
  float segs = uVolShell.z;
  float t = fract(d - 0.5 / (segs * uVolSize)) * segs;
  float seg = min(segs - 1.0, floor(t));
  float y = (t - seg) * uVolSize;
  float next = clamp(y - (uVolSize - 1.0), 0.0, 1.0);
  float after = mod(seg + 1.0, segs);
  // out from the axis, held half a voxel inside its own block (no bleed into the next)
  float n = uVolSize / segs;
  float k = clamp((rho - uVolShell.x) / (uVolShell.y - uVolShell.x) * n, 0.5, n - 0.5);
  float half_ = 0.5 / uVolSize;
  vec3 a = texture(uVol, vec3(u, clamp((y + 0.5) / uVolSize, half_, 1.0 - half_), (seg * n + k) / uVolSize)).rgb;
  if (next > 0.001) {
    vec3 b = texture(uVol, vec3(u, half_, (after * n + k) / uVolSize)).rgb;
    return mix(a, b, next);
  }
  return a;
}

// the walls along a pixel's ray: rgb their light (palette mixed by the gas's
// heat and how lit it is), a how much they hide what is behind them
vec4 tunnelVolume(float ang, float r, float time, vec3 deep, vec3 body, vec3 lit, vec3 hot, vec3 pale) {
  float rin = uVolShell.x;
  float rout = uVolShell.y;
  float dr = (rout - rin) / uVolSteps;
  float rr = max(r, 0.012);
  float slope = 0.5 / rr; // depth down the tube per unit out from it, along this ray
  float ds = dr * sqrt(1.0 + slope * slope); // the ray's length through one step
  vec3 acc = vec3(0.0);
  float T = 1.0;
  // each pixel starts its steps a different share of a step out (interleaved gradient noise), so
  // the steps don't band into rings round the middle; the pattern moves on every frame (a fresh
  // offset from the clock), so it reads as the film's grain and never as a woven cloth held still
  vec2 jp = gl_FragCoord.xy + 5.588238 * floor(time * 60.0);
  float jitter = fract(52.9829189 * fract(dot(jp, vec2(0.06711056, 0.00583715))));
  // the near walls' detail: widened smoothly so no bright outer ring forms around a dark center
  float near = uDetailOn * smoothstep(0.18, 0.85, rr);
  vec2 dAng = vec2(dFdx(ang), dFdy(ang));
  dAng -= TAU * floor(dAng / TAU + 0.5);
  vec2 dR = vec2(dFdx(rr), dFdy(rr));
  for (int i = 0; i < ${STEPS_MOST}; i++) {
    if (float(i) >= uVolSteps || T < 0.02) break;
    float rho = rin + (float(i) + jitter) * dr;
    float depth = slope * rho;
    float around = (ang + depth * uWind + time * uTurn) / TAU;
    float down = (depth * 0.8 + time * uFlow * 0.3) / uVolShell.w; // (drawn out down the tube, as the films' walls stream)
    vec3 s = volAt(around, down, rho);
    float dens = s.r * s.r * uVolTop.x;
    float light = s.g * s.g * uVolTop.y;
    if (near > 0.01 && s.r > 0.06) {
      // (depth = 0.5 rho / r: its slope across the pixel is -0.5 rho / r^2 times r's)
      vec2 dD = -0.5 * rho / (rr * rr) * dR;
      vec3 gx = vec3((dAng.x + dD.x * uWind) / TAU * uDetailMap.x, dD.x * 0.8 * uDetailMap.y, 0.0);
      vec3 gy = vec3((dAng.y + dD.y * uWind) / TAU * uDetailMap.x, dD.y * 0.8 * uDetailMap.y, 0.0);
      float fine = clamp(detailAt(ang, depth, rho, time, gx, gy, near), 0.25, 2.1);
      dens *= mix(1.0, fine, near * 0.72);
      light *= mix(1.0, mix(0.68, 1.24, clamp(fine * 0.5, 0.0, 1.0)), near);
    }
    // its colour: luminous deep ultramarine billows, dark only in deep occluded folds,
    // brightest cloud clearly blue with only the heart white
    float l = clamp(light / max(uVolTop.y, 1e-4), 0.0, 1.0);
    vec3 c = mix(deep * 1.4, body, smoothstep(0.02, 0.16, l));
    c = mix(c, lit, smoothstep(0.14, 0.58, l));
    c = mix(c, pale, smoothstep(0.62, 1.0, l) * 0.65);
    c = mix(c, hot, smoothstep(0.55, 0.95, s.b) * 0.42);
    float a = 1.0 - exp(-dens * ds * 22.0);
    float lum = 0.28 + 2.15 * pow(l, 0.75);
    acc += T * (c * lum + deep * 0.22) * a;
    T *= 1.0 - a;
  }
  // a soft shoulder: the brightest gas burns toward white as film does, never clips flat
  acc = 1.18 * (1.0 - exp(-acc * 0.92));
  return vec4(acc + T * deep, 1.0 - T);
}
`;
