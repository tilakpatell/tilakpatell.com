// A planet's map as seen from orbit: an equirectangular image of the very
// ground the flight flies over, so what you see from space is what you walk
// on. Each texel is the ground at the chart's middle there (its height, its
// biome, its slope read across the texel: the flight's own field, as a leaf
// with a texel between its vertices would carry it), coloured by the
// flight's ground rule (lib/three/groundLook.js) as seen from far off:
// height between the palette's low and high, its accent, leaned toward the
// biome's tint on a round planet (./biomeTint.js), rock where it is steep, wet by the
// water's edge, and the water over it, as the shader draws them with its
// noises at their mean. The one part averaged rather than matched is the
// accent: the shader lays it in patches by its noise, a texel takes it at
// half its cover, the share of the land those patches take on the whole.
// The shader's fine grain and scans, close-up texture, aren't in a texel.
//
// A round spec reads Astra's heights (./hosted.js) or the site's field (./sphereField.js);
// a gas giant (bands, as a cloud deck's plane is one colour); any other plane
// (an authored world: a window around the flight's origin, its edges not
// meeting, which is accepted).
//
// The layout is ./sphere.js's (the landings', three's SphereGeometry): u from
// −x round toward +z, v 0 at the north pole. Bytes are sRGB, mixed in linear
// light; alpha is 0 under water, 255 elsewhere. Never stored: ./orbitMaps.js
// keeps a few in memory.
//
// The relief is the same heights' slope, so mountains read from orbit by the
// field they stand on: a normal map's tilt, as the galaxy's painted skins
// keep theirs. R is east and G north, each 128 − 127 × the slope that way
// (times RELIEF_GAIN, held to ±1), so ground rising east is an R under 128;
// B is 128 and A 255. The skin's decode turns that minus back into the
// height's own gradient, which the body's shader lights (stored as the slope
// itself, every ridge would be lit as a hollow). East wraps round a sphere;
// north is one-sided on the first and last rows, and so is east at a plane
// window's edges, which don't meet. A gas giant's bands have no height, so
// its relief is flat. Each texel's height is the one its colour was sampled
// at: nothing is sampled twice.
//
// Pure: runs in Node and in a worker.
//
//   ORBIT_MAP_SIZE, ORBIT_MAP_FIRST, hasFirstMap, orbitMapSize: ./orbitMapSize.js's, re-exported
//   PLANE_WINDOW → metres across u of a plane planet's window (half that across v)
//   RELIEF_GAIN → the relief's gain: a slope of 1 / RELIEF_GAIN is a full tilt
//   groundColour(spec, { h, slope, tint? }) → { rgb: [r, g, b] (0…255 sRGB), water: boolean }
//     (tint: ./biomeTint.js's [r, g, b, k], the palette's colour, its accent in, leaned k toward
//     it in linear light, before the rock and the water's edge)
//   bakeOrbitMap(spec, { width = 256, height = 128 }) → { width, height,
//     rgba: Uint8ClampedArray, biome: Uint8Array, relief: Uint8Array (width × height × 4) }
//   bakeOrbitStrip(spec, { width, height, start, rows, skinReady }) → the same
//     buffers for rows [start, start + rows) of a solid body's 4K map. With
//     skinReady, write from south to north with 255 under water, ready to upload.

import { LINEAR, byteOf, linearOf } from '../../colour.js';
import { planetField } from './field.js';
import { heightOn } from './hosted.js';
import { hostedMapColour } from './hostedMap.js';
import { paintOf, soilPalette } from './biomeTint.js';
import { noise3For } from './fnl.js';
import { dirOfUv } from './sphere.js';
import { SLOPE_STEP, sphereField } from './sphereField.js';
import { WATER_LOOKS } from './planetTables.js';
import { seeded } from '../../seeded.js';

export { ORBIT_MAP_FIRST, ORBIT_MAP_SIZE, hasFirstMap, orbitMapSize } from './orbitMapSize.js';
export const PLANE_WINDOW = 40000;
export const RELIEF_GAIN = 6;

// ── colour, in linear light (lib/colour.js's) ──
const cache = new Map();
function lin(hex) {
  let c = cache.get(hex);
  if (!c) {
    c = linearOf(hex);
    cache.set(hex, c);
  }
  return c;
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const bytes = (c) => c.map(byteOf);
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// a spec with no colours of its own (a hand-made one) bakes grey rather than throwing
const GREY = { low: '#6f6a64', high: '#a39383', rock: '#5c544c', accent: '#8a7f73' };

// The flight's liquidContact.js measures the bed down to twelve metres.
// Bake liquidSurface.js's calm, overhead view. Waves, light and runoff
// belong to the live view. Cache the deep limit for the open ocean.
const BED_LIMIT = 12;
function waterLook({ water, round }, accent) {
  const w = water && WATER_LOOKS[water.kind];
  if (!w) return null;
  const sea = round && (water.kind === 'sea' || water.kind === 'lake') && water.shallow && water.deep;
  const colour = mix(lin(sea ? water.shallow : water.colour ?? w.color), lin(accent), 0.15);
  const level = water.level;
  if (!sea) return { level, colour, opacity: w.opacity, glow: w.glow ? lin(w.glow) : null };
  const opacity = water.clear ?? w.opacity;
  const extinction = 0.23 + 0.59 * smoothstep(0.78, 0.95, opacity);
  const deep = mix(colour, lin(water.deep), 1 - smoothstep(0.5, 0.85, colour[1]));
  return { level, colour, deep, extinction, through: Math.exp(-BED_LIMIT * extinction), bed: 1 - 0.28 * opacity };
}

function looksOf(spec) {
  const palette = { ...GREY, ...(spec.palette ?? {}) };
  const p = soilPalette(spec, { ...palette, ...(spec.ground?.palette ?? { hLow: 0, hHigh: 120 }) });
  return {
    low: lin(p.low),
    high: lin(p.high),
    rock: lin(p.rock).map((v) => v * 0.98),
    accent: p.accent ? lin(p.accent) : null,
    hLow: p.hLow ?? 0,
    hHigh: p.hHigh ?? 30,
    rockAt: p.rockAt ?? 0.42,
    cover: p.accentCover ?? 0,
    wet: p.wet ? { level: p.wet.level, band: p.wet.band ?? 1.5, colour: lin(p.wet.color ?? '#000000') } : null,
    water: waterLook(spec, palette.accent),
  };
}

function colourWith(L, h, slope, tint) {
  let c = mix(L.low, L.high, smoothstep(L.hLow, L.hHigh, h));
  // (the accent's patches, as much of the texel as they cover on the whole)
  if (L.accent && L.cover > 0.001) c = mix(c, L.accent, L.cover * 0.5);
  // (the biome's tint, ./biomeTint.js: a round planet's only, as its ground's vertices carry it;
  // over the accent, as the ground's shader leans it, where a forest's patches cover most of the land)
  if (tint && tint[3] > 0) c = mix(c, [LINEAR[tint[0]], LINEAR[tint[1]], LINEAR[tint[2]]], tint[3]);
  c = mix(c, L.rock, smoothstep(L.rockAt, L.rockAt + 0.14, slope));
  if (L.wet) c = mix(c, L.wet.colour, (1 - smoothstep(L.wet.level, L.wet.level + L.wet.band, h)) * 0.75);
  const w = L.water;
  if (w && h < w.level) {
    if (w.deep) {
      const depth = w.level - h;
      const t = depth >= BED_LIMIT ? w.through : Math.exp(-depth * w.extinction);
      c = mix(mix(w.deep, w.colour, t), c, t * w.bed);
    } else c = w.glow ? mix(w.colour, w.glow, 0.6) : mix(c, w.colour, w.opacity);
    return { rgb: bytes(c), water: true };
  }
  return { rgb: bytes(c), water: false };
}

const looks = new WeakMap();
const looksFor = (spec) => {
  let L = looks.get(spec);
  if (!L) looks.set(spec, (L = looksOf(spec)));
  return L;
};

export const groundColour = (spec, { h, slope, tint = null }) => spec.hosted ? hostedMapColour(spec, h) : colourWith(looksFor(spec), h, slope, tint);

function bands(spec) {
  const n = noise3For(spec.seed, { frequency: 2.2, octaves: 4, warp: 0.25 });
  const B = 6 + seeded(spec.seed ^ 0x6a09e667)() * 5;
  const p = { ...GREY, ...(spec.palette ?? {}) };
  const low = lin(p.low);
  const high = lin(p.high);
  const accent = lin(p.accent);
  return (dir) => {
    const v = n(dir[0], dir[1], dir[2]);
    const t = Math.sin((dir[1] * B + 0.6 * v) * Math.PI);
    const c = Math.abs(v) > 0.55 ? accent : mix(low, high, 0.5 * t + 0.5);
    return { rgb: bytes(c), water: false, biome: 0, h: 0 };
  };
}

function planeWindow(spec) {
  const g = planetField(spec);
  const s = SLOPE_STEP;
  return (dir, u, v) => {
    const x = (u - 0.5) * PLANE_WINDOW;
    const z = (v - 0.5) * (PLANE_WINDOW / 2);
    const h = g.heightAt(x, z);
    const gx = (g.heightAt(x + s, z) - g.heightAt(x - s, z)) / (2 * s);
    const gz = (g.heightAt(x, z + s) - g.heightAt(x, z - s)) / (2 * s);
    return { ...groundColour(spec, { h, slope: 1 - 1 / Math.hypot(1, gx, gz) }), biome: g.biomeAt(x, z), h };
  };
}

// (a texel is `grain` metres of ground: its slope is read across it, never finer than the
// flight's own 32 m, and a mark finer than it fades as it does on a far leaf, so a texel
// that happens on a cliff isn't rock beside one that missed it)
function sphereOf(spec, grain) {
  const f = sphereField(spec);
  const step = Math.max(SLOPE_STEP, grain / 2);
  return (dir) => {
    const s = f.sample(dir, step, grain);
    return { ...groundColour(spec, { h: s.h, slope: s.slope, tint: paintOf(spec, s.w, s.rock, s.sed) }), biome: s.biome, h: s.h };
  };
}

// metres between texel centres, east (on row j) and north
function spacingOf(spec, width, height) {
  if (spec.round) {
    const R = spec.round.radius;
    // (row j's circle of latitude, its radius R·cos(lat), and never quite 0 at a pole)
    const east = (j) => (2 * Math.PI * R * Math.max(Math.sin(((j + 0.5) / height) * Math.PI), 1e-3)) / width;
    return { east, north: (Math.PI * R) / height, wraps: true };
  }
  return { east: () => PLANE_WINDOW / width, north: PLANE_WINDOW / (2 * height), wraps: false };
}

const tiltByte = (g) => Math.round(128 - 127 * Math.min(1, Math.max(-1, g * RELIEF_GAIN)));

// A close world has over eight million samples. Read the field once per
// texel and reuse its neighbours for the rock mask and normal, instead of
// also asking for four off-grid heights at each point. Workers share no
// state. A spare latitude on either side gives them the same differences
// at their joins as if one worker had drawn the whole globe.
export function bakeOrbitStrip(spec, { width, height, start, rows, skinReady = false }) {
  const top = Math.max(0, start - 1);
  const end = start + rows;
  const bottom = Math.min(height, end + 1);
  const heights = new Float32Array((bottom - top) * width);
  const biome = new Uint8Array(rows * width);
  const rgba = skinReady ? new Uint8Array(rows * width * 4) : new Uint8ClampedArray(rows * width * 4);
  const relief = new Uint8Array(rows * width * 4);
  // Invert the address of the destination only. The height gradient must
  // still point north, whether the consumer reads a chart or a texture.
  const rowAt = (j) => (skinReady ? end - 1 - j : j - start) * width;
  const wet = skinReady ? 255 : 0;
  const { east, north, wraps } = spacingOf(spec, width, height);
  const land = spec.hosted ? null : wraps ? sphereField(spec) : planetField(spec);
  const look = spec.hosted ? null : looksFor(spec);
  for (let j = top; j < bottom; j++) {
    const v = (j + 0.5) / height;
    const border = j < start || j >= end;
    const offset = rowAt(j);
    for (let i = 0; i < width; i++) {
      const u = (i + 0.5) / width;
      const index = (j - top) * width + i;
      const k = offset + i;
      if (spec.hosted) {
        // (a texel's own width at the equator: relief finer than the map can show would only alias into it)
        heights[index] = heightOn(spec.hosted, dirOfUv(u, v), (Math.PI * spec.hosted.radiusKm * 1000) / height);
      } else if (wraps) {
        const g = land.groundAt(dirOfUv(u, v), north);
        heights[index] = g.h;
        if (border) continue;
        let best = 0;
        for (let a = 1; a < g.w.length; a++) if (g.w[a] > g.w[best]) best = a;
        biome[k] = best;
        // Store the biome paint in the colour buffer until its slope is known.
        const t = paintOf(spec, g.w, g.rock, g.sed);
        rgba[k * 4] = t[0];
        rgba[k * 4 + 1] = t[1];
        rgba[k * 4 + 2] = t[2];
        rgba[k * 4 + 3] = Math.round(255 * t[3]);
      } else {
        const x = (u - 0.5) * PLANE_WINDOW;
        const z = (v - 0.5) * (PLANE_WINDOW / 2);
        heights[index] = land.heightAt(x, z);
        if (!border) biome[k] = land.biomeAt(x, z);
      }
    }
  }
  const tint = wraps && !spec.hosted ? [0, 0, 0, 0] : null;
  for (let j = start; j < end; j++) {
    const dE = east(j);
    const offset = rowAt(j);
    const above = j > 0 ? -width : 0;
    const below = j < height - 1 ? width : 0;
    for (let i = 0; i < width; i++) {
      const q = (j - top) * width + i;
      const k = (offset + i) * 4;
      const right = i < width - 1 ? 1 : wraps ? 1 - width : 0;
      const left = i > 0 ? -1 : wraps ? width - 1 : 0;
      const gx = (heights[q + right] - heights[q + left]) / ((left && right ? 2 : 1) * dE);
      const gz = (heights[q + above] - heights[q + below]) / ((above && below ? 2 : 1) * north);
      relief[k] = tiltByte(gx);
      relief[k + 1] = tiltByte(gz);
      relief[k + 2] = 128;
      relief[k + 3] = 255;
      if (tint) {
        tint[0] = rgba[k];
        tint[1] = rgba[k + 1];
        tint[2] = rgba[k + 2];
        tint[3] = rgba[k + 3] / 255;
      }
      const { rgb, water } = spec.hosted ? hostedMapColour(spec, heights[q]) : colourWith(look, heights[q], 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz), tint);
      rgba[k] = rgb[0];
      rgba[k + 1] = rgb[1];
      rgba[k + 2] = rgb[2];
      rgba[k + 3] = water ? wet : 255 - wet;
    }
  }
  return { width, height, start, rows, skinReady, rgba, biome, relief };
}

function reliefOf(spec, heights, width, height) {
  const relief = new Uint8Array(width * height * 4);
  const { east, north, wraps } = spacingOf(spec, width, height);
  const h = (i, j) => heights[j * width + i];
  for (let j = 0; j < height; j++) {
    const dE = east(j);
    for (let i = 0; i < width; i++) {
      const k = (j * width + i) * 4;
      let gE;
      if (wraps) gE = (h((i + 1) % width, j) - h((i - 1 + width) % width, j)) / (2 * dE);
      else if (width === 1) gE = 0;
      else if (i === 0) gE = (h(1, j) - h(0, j)) / dE;
      else if (i === width - 1) gE = (h(i, j) - h(i - 1, j)) / dE;
      else gE = (h(i + 1, j) - h(i - 1, j)) / (2 * dE);
      // (row j − 1 is further north)
      let gN;
      if (height === 1) gN = 0;
      else if (j === 0) gN = (h(i, 0) - h(i, 1)) / north;
      else if (j === height - 1) gN = (h(i, j - 1) - h(i, j)) / north;
      else gN = (h(i, j - 1) - h(i, j + 1)) / (2 * north);
      relief[k] = tiltByte(gE);
      relief[k + 1] = tiltByte(gN);
      relief[k + 2] = 128;
      relief[k + 3] = 255;
    }
  }
  return relief;
}

export function bakeOrbitMap(spec, { width = 256, height = 128 } = {}) {
  if (spec.hosted) {
    const { rgba, biome, relief } = bakeOrbitStrip(spec, { width, height, start: 0, rows: height });
    return { width, height, rgba, biome, relief };
  }
  const at = spec.round ? sphereOf(spec, (Math.PI * spec.round.radius) / height) : spec.type === 'gas' || spec.type === 'ringed' ? bands(spec) : planeWindow(spec);
  const rgba = new Uint8ClampedArray(width * height * 4);
  const biome = new Uint8Array(width * height);
  const heights = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    const v = (j + 0.5) / height;
    for (let i = 0; i < width; i++) {
      const u = (i + 0.5) / width;
      const t = at(dirOfUv(u, v), u, v);
      const k = j * width + i;
      rgba[k * 4] = t.rgb[0];
      rgba[k * 4 + 1] = t.rgb[1];
      rgba[k * 4 + 2] = t.rgb[2];
      rgba[k * 4 + 3] = t.water ? 0 : 255;
      biome[k] = t.biome;
      heights[k] = t.h;
    }
  }
  return { width, height, rgba, biome, relief: reliefOf(spec, heights, width, height) };
}
