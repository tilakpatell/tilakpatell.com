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
// The near walls take their finest detail from a long streak map made ahead
// from the same solve (scripts/houdini/ships/hyperspace_streaks.py): the
// solve's turbulence carried past its voxel at the slope of its own spectrum,
// and exposed along its travel, one picture of the wall unrolled, 8192 round
// (laid twice round the tube) by 1024 down a quarter of the solve's period.
// The cube's cells by the edge of a 4K frame are hundreds of pixels across;
// the map's are about one. The march reads it at two depths out through the
// shell, so it has the walls' parallax, and multiplies the gas by it (its
// mean is 1: the solve's masses keep their light). The walls' motion is
// uniform in the tunnel's coordinates, so the map's own blur down the tube is
// every pixel's motion blur. Its mip level comes from the unwrapped angle's
// slope (textureGrad), so atan's seam draws no line.
//
// volumeOf(level) → { size, steps, url, meta }; volumeUniforms() → the uniforms
// (a 1-voxel stand-in bound until the cube comes); TUNNEL_VOLUME_GLSL;
// segmentOf(depth01, segments, size) → where a depth reads (tested, as the GLSL);
// streaksOf(level) → { w, url, meta }; streakAt(ang, depth, time, look) → the
// map's [round, down] where a ray meets the wall at `depth` (tested, as the GLSL);
// loadTunnelVolume(uniforms, opts) → { cancel, dispose }: fetches the device's
// cube (from the bucket, lib/assetBase.js) and its scales, and its streak map,
// decoded off the main thread, and binds them; on any failure of the cube the
// noise walls stay, and of the map the cube's walls draw without it.

import * as THREE from 'three';
import { assetUrl } from '../../lib/assetBase';
import { device } from '../../lib/device';
import { loadSliceAtlas } from '../../lib/three/sliceAtlas';

// the bake's numbers (hyperspace_bake.py's PERIOD, R_IN, R_OUT, SEGMENTS)
export const BAKE = Object.freeze({ period: 24, rhoIn: 0.5, rhoOut: 1.2, segments: 4 });

// by the device's level: the cube's size and the march's steps out through the shell
export const LEVELS = Object.freeze({
  low: { size: 128, steps: 8 },
  mid: { size: 128, steps: 12 },
  high: { size: 256, steps: 16 },
  ultra: { size: 256, steps: 24 },
});
export const STEPS_MOST = 24;

// the streak map (hyperspace_streaks.py's PERIOD and REPEAT): tube radii down it before it repeats,
// and times round the tube it is laid; by the device's level, its width (its height an eighth)
export const STREAKS = Object.freeze({ period: 6, repeat: 2 });
export const STREAK_LEVELS = Object.freeze({ low: 2048, mid: 4096, high: 8192, ultra: 8192 });

export function streaksOf(level) {
  const w = STREAK_LEVELS[level] ?? STREAK_LEVELS.mid;
  return { w, url: `/hyperspace/streaks-${w}.webp`, meta: '/hyperspace/streaks.json' };
}

// Where a ray at angle `ang` meets the wall `depth` radii down the tube, at `time`, on the map:
// round it as the cube turns (the helix and the turn), down it as the cube travels, both in maps
export function streakAt(ang, depth, time, look) {
  const TAU = Math.PI * 2;
  return [((ang + depth * look.wind + time * look.turn) / TAU) * STREAKS.repeat, (depth * 0.8 + time * look.flow * 0.3) / STREAKS.period];
}

export function volumeOf(level) {
  const { size, steps } = LEVELS[level] ?? LEVELS.mid;
  return { size, steps, url: `/hyperspace/tunnel-${size}.webp`, meta: `/hyperspace/tunnel-${size}.json` };
}

// Where a point a share `d` (0..1) of the way down the period reads: the
// segment, the row in it (0..size), and the next segment's mix at its end.
export function segmentOf(d, segments, size) {
  const t = (((d % 1) + 1) % 1) * segments;
  const seg = Math.min(segments - 1, Math.floor(t));
  const y = (t - seg) * size; // voxel rows, 0..size
  const next = Math.min(1, Math.max(0, y - (size - 0.5))); // past the last row's centre: into the next segment
  return { seg, y, next, after: (seg + 1) % segments };
}

function standIn() {
  const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}

function standIn2D() {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

export function volumeUniforms() {
  return {
    uStreak: { value: standIn2D() },
    uStreakOn: { value: 0 }, // 0 until the map is here: then the near walls take their detail from it
    uStreakMap: { value: new THREE.Vector4(STREAKS.period, STREAKS.repeat, 1, 1) }, // period, times round, top, amount
    uVol: { value: standIn() },
    uVolOn: { value: 0 }, // 0 until the cube is here: then the walls are it
    uVolSize: { value: 1 },
    uVolSteps: { value: 16 },
    uVolTop: { value: new THREE.Vector2(1, 1) }, // densityMax, lightMax
    uVolShell: { value: new THREE.Vector4(BAKE.rhoIn, BAKE.rhoOut, BAKE.segments, BAKE.period) },
  };
}

// Fetch the device's cube and bind it: round the tube it repeats, down and out
// it is read by hand (volAt). `load` and `json` are the slice atlas's loader and
// a JSON fetch (tests give their own).
export function loadTunnelVolume(u, { level = device().detail, load = loadSliceAtlas, json = fetchJson, url = assetUrl, bitmap = fetchBitmap } = {}) {
  const v = volumeOf(level);
  const job = load(url(v.url), v.size);
  let texture = null;
  let streaks = null;
  let gone = false;
  // the near walls' streak map: its own fetch, its own failure (the cube's walls draw without it)
  const st = streaksOf(level);
  const aborter = typeof AbortController === 'undefined' ? null : new AbortController();
  const streaked = Promise.all([bitmap(url(st.url), aborter?.signal), json(url(st.meta))])
    .then(([img, meta]) => {
      if (gone) return img.close?.();
      const t = new THREE.Texture(img);
      t.flipY = false; // (an ImageBitmap is never flipped: the map reads top row first, as written)
      t.colorSpace = THREE.NoColorSpace; // (data, not a colour)
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 8; // (it is read stretched hundreds of times one way by the edges of the frame)
      t.needsUpdate = true;
      streaks = t;
      u.uStreak.value = t;
      u.uStreakMap.value.set(meta.period ?? STREAKS.period, meta.repeat ?? STREAKS.repeat, meta.top ?? 1, 1);
      u.uStreakOn.value = 1;
    })
    .catch(() => {}); // (the cube's walls stay, without it)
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
    done: Promise.all([done, streaked]),
    cancel: () => {
      job.cancel?.();
      aborter?.abort();
    },
    dispose() {
      gone = true;
      job.cancel?.();
      aborter?.abort();
      texture?.dispose();
      streaks?.dispose();
      u.uVolOn.value = 0;
      u.uStreakOn.value = 0;
    },
  };
}

// a picture decoded off the main thread, as it is (no flip, no colour change, no premultiply)
async function fetchBitmap(href, signal) {
  const r = await fetch(href, { signal });
  if (!r.ok) throw new Error(`tunnel streaks: ${r.status}`);
  return createImageBitmap(await r.blob(), { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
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
uniform sampler2D uStreak;
uniform float uStreakOn;
uniform vec4 uStreakMap; // its period down the tube, times round, top, amount

// the near walls' fine streaks where the ray meets the wall at depth d (mean 1), as streakAt in JS;
// dAng and dD are the angle's and the depth's slopes across the pixel, for the mip level
float streakAt(float ang, float d, float time, vec2 dAng, vec2 dD) {
  float k = uStreakMap.y / TAU;
  vec2 uv = vec2((ang + d * uWind + time * uTurn) * k, (d * 0.8 + time * uFlow * 0.3) / uStreakMap.x);
  vec2 gx = vec2((dAng.x + dD.x * uWind) * k, dD.x * 0.8 / uStreakMap.x);
  vec2 gy = vec2((dAng.y + dD.y * uWind) * k, dD.y * 0.8 / uStreakMap.x);
  return textureGrad(uStreak, uv, gx, gy).g * uStreakMap.z;
}

// one read of the cube: u round (wraps), d down the period (0..1 wraps), rho out
vec3 volAt(float u, float d, float rho) {
  float segs = uVolShell.z;
  float t = fract(d) * segs;
  float seg = min(segs - 1.0, floor(t));
  float y = (t - seg) * uVolSize;
  float next = clamp(y - (uVolSize - 0.5), 0.0, 1.0);
  float after = mod(seg + 1.0, segs);
  // out from the axis, held half a voxel inside its own block (no bleed into the next)
  float n = uVolSize / segs;
  float k = clamp((rho - uVolShell.x) / (uVolShell.y - uVolShell.x) * n, 0.5, n - 0.5);
  float half_ = 0.5 / uVolSize;
  vec3 a = texture(uVol, vec3(u, clamp(y / uVolSize, half_, 1.0 - half_), (seg * n + k) / uVolSize)).rgb;
  vec3 b = texture(uVol, vec3(u, half_, (after * n + k) / uVolSize)).rgb;
  return mix(a, b, next);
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
  // the streaks at two depths out through the shell (the walls' parallax), the march between them
  vec2 dAng = vec2(dFdx(ang), dFdy(ang));
  dAng -= TAU * floor(dAng / TAU + 0.5); // (across atan's seam, its slope unwrapped)
  vec2 dR = vec2(dFdx(rr), dFdy(rr));
  float rhoA = mix(rin, rout, 0.3);
  float rhoB = mix(rin, rout, 0.72);
  float sA = 1.0;
  float sB = 1.0;
  if (uStreakOn > 0.5) {
    // (depth = 0.5 rho / r: its slope across the pixel is -0.5 rho / r^2 times r's)
    sA = streakAt(ang, slope * rhoA, time, dAng, -0.5 * rhoA / (rr * rr) * dR);
    sB = streakAt(ang, slope * rhoB, time, dAng, -0.5 * rhoB / (rr * rr) * dR);
  }
  for (int i = 0; i < ${STEPS_MOST}; i++) {
    if (float(i) >= uVolSteps || T < 0.02) break;
    float rho = rin + (float(i) + jitter) * dr;
    float depth = slope * rho;
    float around = (ang + depth * uWind + time * uTurn) / TAU;
    float down = (depth * 0.8 + time * uFlow * 0.3) / uVolShell.w; // (drawn out down the tube, as the films' walls stream)
    vec3 s = volAt(around, down, rho);
    float fine = mix(1.0, mix(sA, sB, smoothstep(rhoA, rhoB, rho)), uStreakMap.w);
    float dens = s.r * s.r * uVolTop.x * fine;
    float light = s.g * s.g * uVolTop.y * fine;
    // its colour: navy where the gas is unlit, ultramarine through azure to a white-blue as it is
    // lit, the hot gas lavender; and its light from near-black in the unlit folds to bright in the
    // lit, as the films' walls run (not one ultramarine all over)
    float l = clamp(light / max(uVolTop.y, 1e-4), 0.0, 1.0);
    vec3 c = mix(body, lit, smoothstep(0.06, 0.5, l));
    c = mix(c, pale, smoothstep(0.55, 1.0, l) * 0.8);
    c = mix(c, hot, smoothstep(0.55, 0.95, s.b) * 0.5);
    float a = 1.0 - exp(-dens * ds * 40.0);
    acc += T * (c * (0.22 + 2.8 * l * sqrt(l)) + deep * 0.15) * a;
    T *= 1.0 - a;
  }
  // a soft shoulder: the brightest gas burns toward white as film does, never clips flat
  acc = 1.25 * (1.0 - exp(-acc * 0.95));
  return vec4(acc + T * deep, 1.0 - T);
}
`;
