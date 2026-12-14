// The ground's relief per pixel, up close: where ./astraStone.js lays a scan
// on the flight's ground, the eye's ray is followed down into the scan's own
// height until it meets the surface (parallax occlusion), so a stone stands
// proud of the soil round it and hides what is behind it, and from the
// point seen a second ray is followed toward the sun, so the stone throws
// its shadow across the soil. The mesh does not move: depth is measured
// down from the worker's triangles, a share of a tile and never more than a
// few centimetres to a hand's width, so walking, landing and rubble meet
// the ground they always met.
//
// The height is the scan's own, measured: Poly Haven publishes the
// displacement of both ground scans (Rocks Ground 06, Forest Ground 01),
// packed by scripts/astra-scan-heights.mjs; the molten scan carries its
// height in its red. How deep a tile's relief is was read from the maps:
// the depth at which the height's slopes are the shipped normal map's
// (0.0498 of a tile for the rock, 0.0204 for the forest floor; a 3 m and a
// 2 m scan, so 15 and 4 cm at life size).
//
// The search runs in the three turned cells asStone blends, with their
// weights held where the fragment is, so the relief is continuous across
// the lattice; it costs three reads a step. Every level draws it (the
// owner, 2026-12-14): the steps and the range fall with the level, the
// feature does not.
//
//   DEPTH: by the scan, { share (of a tile), most (metres) }
//   REACH: by the level, { range (m), steps (the eye's), shade (the sun's) }
//   deepFor(spec, tier, scans) → { height: a map's name | null (the scan's own red), share, most, range, steps, shade } | null
//   parallaxFunctions: the GLSL ./astraStone.js splices in (AS_DEEP)

export const DEPTH = {
  lava: { share: 0.03, most: 0.2 },
  forest: { share: 0.0204, most: 0.08 },
  rock: { share: 0.0498, most: 0.2 },
};
export const REACH = {
  low: { range: 14, steps: 4, shade: 3 },
  mid: { range: 24, steps: 6, shade: 4 },
  high: { range: 40, steps: 10, shade: 6 },
  ultra: { range: 60, steps: 16, shade: 8 },
};
// the least of the surface's lean toward the eye the search divides by: past it a grazing ray's
// run is held (a ray never runs more than 1 / LEAST of the depth along the ground)
export const LEAST = 0.22;

export function deepFor(spec, tier, scans) {
  if (!spec.astra || spec.soft || !scans) return null;
  const tag = /-(md|sm)$/.exec(scans[0])?.[0] ?? '';
  const kind = spec.type === 'lava' ? 'lava' : spec.type === 'forest' ? 'forest' : 'rock';
  const height = kind === 'lava' ? null : (kind === 'forest' ? 'forestheight' : 'strataheight') + tag;
  return { height, ...DEPTH[kind], ...(REACH[tier] ?? REACH.mid) };
}

export const parallaxFunctions = /* glsl */ `
#ifdef AS_DEEP
uniform sampler2D asHeight;
uniform vec4 asDeep; // the relief's depth as a share of a tile, the most of it (m), its range (m), the eye's steps
uniform vec4 asSun;  // the way to the sun in the world, and the steps of its shadow

// The relief's height, 0 its floor and 1 its top, a shift (in tiles) from the
// fragment's own place: the three turned cells, weighed as the fragment is.
float asHigh(vec2 s, vec3 w, vec2 uv[3], mat2 turn[3], vec2 gx[3], vec2 gy[3]) {
  return w.x * textureGrad(asHeight, uv[0] + turn[0] * s, gx[0], gy[0]).r
       + w.y * textureGrad(asHeight, uv[1] + turn[1] * s, gx[1], gy[1]).r
       + w.z * textureGrad(asHeight, uv[2] + turn[2] * s, gx[2], gy[2]).r;
}

// Where the eye's ray meets the relief. lean: the ray's run along the ground
// for a unit of depth; sun: the sun's the same, and whether it is up over
// this face; deep: the depth, in tiles. Stepped down from the top until the
// ray is under the surface, the crossing then placed between the last two
// steps by their gaps. Leaves how far down the point seen lies (sunk, 0 the
// top) and how much of the sun reaches it (lit).
vec2 asDig(vec2 lean, vec3 sun, float deep, vec3 w, vec2 uv[3], mat2 turn[3], vec2 gx[3], vec2 gy[3], out float sunk, out float lit) {
  vec2 run = -lean * deep;
  float before = 0.;
  float gapBefore = 1. - asHigh(vec2(0.), w, uv, turn, gx, gy);
  float hit = 0.;
  if (gapBefore > 0.) {
    hit = 1.;
    for (float i = 1.; i <= asDeep.w; i += 1.) {
      float t = i / asDeep.w;
      float gap = (1. - t) - asHigh(run * t, w, uv, turn, gx, gy);
      if (gap <= 0.) {
        hit = mix(before, t, gapBefore / (gapBefore - gap));
        break;
      }
      before = t;
      gapBefore = gap;
    }
  }
  sunk = hit;
  lit = 1.;
  vec2 shift = run * hit;
  if (sun.z > .5) {
    // from the point seen up toward the sun: whatever stands over the ray shades it, the more the nearer
    float here = 1. - hit, shade = 0.;
    for (float i = 1.; i <= asSun.w; i += 1.) {
      float s = i / (asSun.w + 1.);
      float up = here + (1. - here) * s;
      shade = max(shade, (asHigh(shift + sun.xy * (deep * (up - here)), w, uv, turn, gx, gy) - up) * (1. - s));
    }
    lit = 1. - clamp(shade * 9., 0., 1.);
  }
  return shift;
}
#endif
`;
