// The bench's one stage, shared by the reference renderer (scripts/light/)
// and the real-time page (scripts/preview/light-bench.html), so both draw a
// subject from the same eye under the same light. Pure, no three: a scene is
// numbers, and each side builds its own from them.
//
// A subject is centred on its box and scaled to 1 at its longest side. The
// eye looks at it from a three-quarter view a little above, the whole subject
// in frame; the star is a disc of its true angular size off the eye's right
// shoulder, so the lit side faces the eye and the shadows fall across it;
// the planet, when there is one, is a lit sphere below and behind.
//
// LIGHTS: { deep, planet, sky }: the lights the bench draws under (deep space: the star alone; near a world:
//   the star and the world's lit face; sky: a known sky and no star, for what a hull mirrors)
// VIEWS: { three, front, side, below, shade }: where the eye is, a unit direction from the subject (shade: from
//   the far side of the star, the unlit side and a lit sliver)
// FRAMES: { edge, plate }: a closer look than the whole subject, { at, across, from, up } in the subject's own
//   units (the eye `from` the point `at`, the picture `across` wide there)
// skyAt(dir) → the known sky's radiance along a direction, [r, g, b]; skyMap(w, h) → { w, h, data }: the same
//   as an equirectangular map laid out as three reads one (+x at the middle column), rows from the top
// stageOf({ box, view, light, aspect, fov, frame }) → { centre, scale, eye, target, up, fov, star, planet, sky }:
//   `box` [[minX, minY, minZ], [maxX, maxY, maxZ]] of the subject as its file has it; positions after
//   (p − centre) · scale are the stage's; `star` { dir, irradiance, colour, radius } (linear colour, the
//   angular radius in radians); `planet` { centre, radius, albedo, colour } or null
// starRadiance(star) → the disc's radiance a channel, [r, g, b]
// planetRadiance(planet, star, normal) → the planet's radiance where its outward normal is `normal`

import { MATERIALS, SPACE, discOf } from './physics.js';

// the key's full strength, lib/three/pictureRules.js's SUN (benchScene.test.js holds them equal: that module
// reads the device's table, which plain Node cannot load, and the reference runs in plain Node)
export const BENCH_SUN = 2.35;

const unit = ([x, y, z]) => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

// the key's colour (universe/scene.js's '#fff8f0', linear)
const STAR_COLOUR = Object.freeze([1, 0.938, 0.871]);
const STAR_DIR = unit([0.1, 0.72, 0.69]);

export const LIGHTS = Object.freeze({
  deep: Object.freeze({ planet: null }),
  sky: Object.freeze({ planet: null, sky: true, star: 0 }),
  // a world like the Earth from low orbit: its disc 70° across (from 400 km the Earth is 140°; a world
  // that fills half the sky is near), Bond albedo 0.3, a little blue
  planet: Object.freeze({ planet: Object.freeze({ dir: unit([-0.35, -0.85, -0.4]), across: (70 * Math.PI) / 180, albedo: SPACE.albedo.earth, colour: Object.freeze([0.82, 0.92, 1]) }) }),
});

export const VIEWS = Object.freeze({
  three: unit([-0.62, 0.32, 0.72]),
  front: unit([0, 0.12, 1]),
  side: unit([-1, 0.08, 0.05]),
  below: unit([-0.4, -0.55, 0.73]),
  shade: unit([-0.5, -0.5, -0.7]),
});

// The known sky: a band of light round a great circle (a galaxy's plane, tilted), a warm heart in it, a cool
// cloud off it, and a floor between. Smooth, so a few dozen samples find it, and lopsided every way, so a
// reflection turned, flipped or mislaid reads wrong. Its level is of the order of a lit hull's (the bench
// compares light for light; the real sky is thousands of times under the star and both sides scale alike).
const SKY_POLE = unit([0.35, 0.8, -0.48]);
const SKY_HEART = unit([0.84, 0.12, 0.53]);
const SKY_CLOUD = unit([-0.55, 0.6, 0.58]);
export function skyAt(d) {
  const dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  const band = Math.exp(-((dot(SKY_POLE) / 0.22) ** 2));
  const heart = Math.exp(-(1 - dot(SKY_HEART)) / 0.08);
  const cloud = Math.exp(-(1 - dot(SKY_CLOUD)) / 0.06);
  return [0.02 + 0.3 * band + 0.9 * heart + 0.25 * cloud, 0.02 + 0.3 * band + 0.7 * heart + 0.45 * cloud, 0.03 + 0.34 * band + 0.4 * heart + 0.8 * cloud];
}
export function skyMap(w = 256, h = 128) {
  const data = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const lat = (0.5 - (y + 0.5) / h) * Math.PI;
    const lon = ((x + 0.5) / w - 0.5) * 2 * Math.PI;
    data.set(skyAt([Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]), (y * w + x) * 3);
  }
  return { w, h, data };
}

// Closer looks. edge: straight down on the +x edge of the shadow the `edge` subject's caster throws on its
// plate (the caster's edge at x 0.15, 0.3 over the plate, carried along the star's ray), a twentieth of the
// plate across, so the disc's soft edge is tens of pixels wide.
const EDGE_GAP = 0.3;
export const FRAMES = Object.freeze({
  edge: Object.freeze({ at: Object.freeze([0.15 - (STAR_DIR[0] / STAR_DIR[1]) * EDGE_GAP, 0, -(STAR_DIR[2] / STAR_DIR[1]) * EDGE_GAP]), across: 0.05, from: Object.freeze([0, 1, 0]), up: Object.freeze([0, 0, -1]) }),
});
// the soft edge's true width on the `edge` subject's plate, across the edge (the gap along the ray, the plate
// level): benchScene.test.js holds the reference's picture to it
export const EDGE = Object.freeze({ gap: EDGE_GAP, along: EDGE_GAP / STAR_DIR[1] });

export function stageOf({ box, view = 'three', light = 'deep', aspect = 16 / 9, fov = 30, frame = null } = {}) {
  const [lo, hi] = box;
  const centre = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2);
  const size = [0, 1, 2].map((i) => hi[i] - lo[i]);
  const scale = 1 / Math.max(1e-9, ...size);
  // (the subject's sphere in frame along the narrower of the two angles)
  const r = (0.5 * Math.hypot(...size)) * scale;
  const half = (fov * Math.PI) / 360;
  const narrow = aspect >= 1 ? half : Math.atan(Math.tan(half) * aspect);
  const dist = (r / Math.sin(narrow)) * 0.72;
  const dir = VIEWS[view] ?? VIEWS.three;
  const lit = LIGHTS[light] ?? LIGHTS.deep;
  const p = lit.planet;
  const wide = aspect >= 1 ? Math.atan(Math.tan(half) * aspect) : half;
  const target = frame ? frame.at.map((v, i) => (v - centre[i]) * scale) : [0, 0, 0];
  const from = frame ? unit(frame.from) : dir;
  const away = frame ? (frame.across * scale) / 2 / Math.tan(wide) : dist;
  let planet = null;
  if (p) {
    // (a sphere of the stated angular size, far enough that the subject is a point to it)
    const radius = 50;
    const d = radius / Math.sin(p.across / 2);
    planet = { centre: p.dir.map((v) => v * d), radius, albedo: p.albedo, colour: p.colour };
  }
  return {
    centre,
    scale,
    eye: from.map((v, i) => target[i] + v * away),
    target,
    up: frame?.up ? [...frame.up] : [0, 1, 0],
    fov,
    aspect,
    star: { dir: STAR_DIR, irradiance: lit.star ?? BENCH_SUN, colour: STAR_COLOUR, radius: SPACE.sunRadius },
    planet,
    sky: Boolean(lit.sky),
  };
}

export const starRadiance = (star) => star.colour.map((c) => c * discOf({ irradiance: star.irradiance, radius: star.radius }));

export function planetRadiance(planet, star, normal) {
  const cos = Math.max(0, normal[0] * star.dir[0] + normal[1] * star.dir[1] + normal[2] * star.dir[2]);
  return planet.colour.map((c, i) => (planet.albedo * c * star.colour[i] * star.irradiance * cos) / Math.PI);
}

// ── the subjects made of spheres and plates ──
// spheres: a row of bare metal (white, F0 1) and a row of white paint (albedo 0.8), each across roughness
// 0.05 … 1, and a row of the named materials at the middle of their ranges; the box is the rows'
// shadow: a sphere held over a white plate, the star's disc casting its soft edge across it
// gloss: every named metal and paint twice, polished (the smooth end of its range) over worn (the rough end):
//   where a glint's place, size and strength are read a material
// edge: a square slab held 0.3 over a white plate, for a close look at one straight edge of its shadow (FRAMES.edge)
// sky: four metal balls from polished to rough and two of paint, for what each mirrors of the known sky
// plateFor(box) → the white plate a ship's shadow falls on, in the ship's own units: square to the star, behind
//   the ship along the star's ray, wide enough to take the whole shadow
// partsOf(subject) → [{ kind: 'sphere' | 'plate', name, at, size, normal?, material: { base, metal, rough, f0?, emissive? } }]
export const ROUGH = Object.freeze([0.05, 0.2, 0.35, 0.5, 0.7, 1]);
const NAMED = Object.freeze(['aluminium', 'steel', 'titanium', 'gunmetal', 'paintWhite', 'paintGrey']);
export const GLOSS = Object.freeze(['aluminium', 'steel', 'stainless', 'titanium', 'gunmetal', 'paintWhite', 'paintGrey', 'paintDark']);
const WHITE = Object.freeze({ base: [0.8, 0.8, 0.8], metal: 0, rough: 0.9 });
const materialOf = (name, rough) => {
  const m = MATERIALS[name];
  return m.metal ? { base: [...m.f0], metal: 1, rough } : { base: [...m.albedo], metal: 0, rough };
};

export function plateFor(box) {
  const [lo, hi] = box;
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const centre = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2);
  return { kind: 'plate', name: 'plate', at: centre.map((v, i) => v - STAR_DIR[i] * size * 0.75), size: size * 2.4, normal: [...STAR_DIR], material: { ...WHITE } };
}

export function partsOf(subject) {
  if (subject === 'shadow') {
    return [
      { kind: 'plate', name: 'plate', at: [0, 0, 0], size: 1, normal: [0, 1, 0], material: { ...WHITE } },
      { kind: 'sphere', name: 'caster', at: [0, 0.25, 0], size: 0.08, material: { ...WHITE } },
    ];
  }
  if (subject === 'edge') {
    return [
      { kind: 'plate', name: 'plate', at: [0, 0, 0], size: 1, normal: [0, 1, 0], material: { ...WHITE } },
      // (a slab, not a sheet: three draws a shadow's casters from their far side, and a sheet facing the star has none)
      { kind: 'plate', name: 'caster', at: [0, EDGE_GAP, 0], size: 0.3, normal: [0, -1, 0], material: { ...WHITE } },
      { kind: 'plate', name: 'caster top', at: [0, EDGE_GAP + 0.0005, 0], size: 0.3, normal: [0, 1, 0], material: { ...WHITE } },
    ];
  }
  if (subject === 'gloss') {
    const out = [];
    const gap = 0.13;
    const left = -((GLOSS.length - 1) * gap) / 2;
    GLOSS.forEach((name, i) => {
      const [least, most] = MATERIALS[name].roughness;
      out.push({ kind: 'sphere', name: `${name} polished`, at: [left + i * gap, gap / 2, 0], size: 0.055, material: materialOf(name, least) });
      out.push({ kind: 'sphere', name: `${name} worn`, at: [left + i * gap, -gap / 2, 0], size: 0.055, material: materialOf(name, most) });
    });
    return out;
  }
  if (subject === 'sky') {
    const gap = 0.26;
    const balls = [
      ['mirror', { base: [1, 1, 1], metal: 1, rough: 0.05 }],
      ['polished', { base: [1, 1, 1], metal: 1, rough: 0.2 }],
      ['brushed', { base: [1, 1, 1], metal: 1, rough: 0.45 }],
      ['rough', { base: [1, 1, 1], metal: 1, rough: 0.8 }],
      ['gloss paint', { base: [0.8, 0.8, 0.8], metal: 0, rough: 0.2 }],
      ['flat paint', { base: [0.8, 0.8, 0.8], metal: 0, rough: 0.8 }],
    ];
    return balls.map(([name, material], i) => ({ kind: 'sphere', name, at: [((i % 3) - 1) * gap, (i < 3 ? 0.5 : -0.5) * gap, 0], size: 0.11, material }));
  }
  const parts = [];
  const step = 0.17;
  const x0 = -((ROUGH.length - 1) * step) / 2;
  ROUGH.forEach((rough, i) => {
    parts.push({ kind: 'sphere', name: `metal ${rough}`, at: [x0 + i * step, step, 0], size: 0.07, material: { base: [1, 1, 1], metal: 1, rough } });
    parts.push({ kind: 'sphere', name: `paint ${rough}`, at: [x0 + i * step, 0, 0], size: 0.07, material: { base: [0.8, 0.8, 0.8], metal: 0, rough } });
  });
  NAMED.forEach((name, i) => {
    const m = MATERIALS[name];
    parts.push({ kind: 'sphere', name, at: [x0 + i * step, -step, 0], size: 0.07, material: materialOf(name, (m.roughness[0] + m.roughness[1]) / 2) });
  });
  return parts;
}
