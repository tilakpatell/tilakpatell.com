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
// LIGHTS: { deep, planet }: the two lights the bench draws under (deep space: the star alone; near a world:
//   the star and the world's lit face)
// VIEWS: { three, side, below }: where the eye is, a unit direction from the subject
// stageOf({ box, view, light, aspect, fov }) → { centre, scale, eye, target, up, fov, star, planet }:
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
  // a world like the Earth from low orbit: its disc 70° across (from 400 km the Earth is 140°; a world
  // that fills half the sky is near), Bond albedo 0.3, a little blue
  planet: Object.freeze({ planet: Object.freeze({ dir: unit([-0.35, -0.85, -0.4]), across: (70 * Math.PI) / 180, albedo: SPACE.albedo.earth, colour: Object.freeze([0.82, 0.92, 1]) }) }),
});

export const VIEWS = Object.freeze({
  three: unit([-0.62, 0.32, 0.72]),
  front: unit([0, 0.12, 1]),
  side: unit([-1, 0.08, 0.05]),
  below: unit([-0.4, -0.55, 0.73]),
});

export function stageOf({ box, view = 'three', light = 'deep', aspect = 16 / 9, fov = 30 } = {}) {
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
  const p = (LIGHTS[light] ?? LIGHTS.deep).planet;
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
    eye: dir.map((v) => v * dist),
    target: [0, 0, 0],
    up: [0, 1, 0],
    fov,
    aspect,
    star: { dir: STAR_DIR, irradiance: BENCH_SUN, colour: STAR_COLOUR, radius: SPACE.sunRadius },
    planet,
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
// partsOf(subject) → [{ kind: 'sphere' | 'plate', name, at, size, normal?, material: { base, metal, rough, f0?, emissive? } }]
export const ROUGH = Object.freeze([0.05, 0.2, 0.35, 0.5, 0.7, 1]);
const NAMED = Object.freeze(['aluminium', 'steel', 'titanium', 'gunmetal', 'paintWhite', 'paintGrey']);

export function partsOf(subject) {
  if (subject === 'shadow') {
    return [
      { kind: 'plate', name: 'plate', at: [0, 0, 0], size: 1, normal: [0, 1, 0], material: { base: [0.8, 0.8, 0.8], metal: 0, rough: 0.9 } },
      { kind: 'sphere', name: 'caster', at: [0, 0.25, 0], size: 0.08, material: { base: [0.8, 0.8, 0.8], metal: 0, rough: 0.9 } },
    ];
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
    const rough = (m.roughness[0] + m.roughness[1]) / 2;
    const material = m.metal ? { base: [...m.f0], metal: 1, rough } : { base: [...m.albedo], metal: 0, rough };
    parts.push({ kind: 'sphere', name, at: [x0 + i * step, -step, 0], size: 0.07, material });
  });
  return parts;
}
