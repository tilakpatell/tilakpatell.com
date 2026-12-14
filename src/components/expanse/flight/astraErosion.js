// Astra's erosion field on the flight's ground (Astra's erosion.js and the
// bump it adds at terrain.js's surface): the 4096 × 4096 tile of
// hydraulically eroded relief in public/astra/relief.webp (red a height,
// green bare rock, blue drainage against sediment), laid on the planet's own
// sphere at Astra's true size, 12.288 km a tile (3 m a texel of the master)
// and 287 m from its lowest to its highest, with Astra's turn, seeded offset
// and bends, read from the three axes. Its height leans the light (a bump:
// the worker's triangles, and so walking and landing, are untouched), its
// rock shows bare on the spurs, its channels hold silt and run dark.
//
// The orbit view (galaxy/astraShell.js's astraRelief) draws the same tile
// 3.2 to 15 times a radius, a grain for a disc a few hundred pixels across;
// on a ground sphere of 15 to 60 km that is a tile of 1.3 to 2.8 km and
// valleys a few metres deep, a texture and not a landform (measured,
// 2026-12-14). So the ground keeps Astra's metres and does not try to match
// the orbit's streaks, which are under a pixel from there.
//
// A fragment's place on the sphere is worked out from its place on the chart
// (lib/land/flight/sphere.js's chartOf, the same exponential map the worker
// makes the ground by), so no vertex carries it, a coarse leaf is as exact
// as a fine one, and the field stays where it is on the planet whichever
// spot a flight is charted round.
//
// As in Astra it is a far layer: in from 220 to 870 m, where the scans and
// the close relief give way, and out to the fog. Every level draws it
// (the owner, 2026-12-14): the master on High and Ultra, the orbit view's
// own copies at 2048 on Mid and by touch and 1024 on Low
// (scripts/astra-relief-tiers.mjs), read through a smooth (cubic) filter so
// a coarse copy leans the light in curves, never in the facets of its texels.
//
//   reliefFor(spec, scans) → the map's name under public/astra/, the orbit view's for that level | null
//   erosionFrame(spec) → { globe: [east, up, north] (9 numbers, by column), radius (m),
//     periods (a radius), metres (the height's whole range), phase: [x, y, z] }
//   placeOn(frame, x, z) → the atlas's 3D place for a chart point (the shader's sum, in JS, for the tests)
//   erosionFunctions, erosionPatch: the GLSL ./astraStone.js splices in

import { frameAt } from '../../../lib/land/flight/sphere';

// The map a level draws is the one the orbit view holds for it (galaxy/astraOrbit.js's ASTRA_MAPS:
// the master on High and Ultra, relief-sm at 2048 on Mid, relief-xs at 1024 on Low), so a planet
// seen from orbit and then flown is one texture and one download; a tablet takes Mid's, as its
// scans do. Told from the scans' own copy (./astraSurface.js's scanFor).
const HELD = { '': 'relief', '-md': 'relief-sm', '-sm': 'relief-xs' };
export function reliefFor(spec, scans) {
  if (!spec.astra || spec.soft || !spec.round || !scans) return null;
  return HELD[/-(md|sm)$/.exec(scans[0])?.[0] ?? ''];
}

const f32 = Math.fround;
const fract = (v) => v - Math.floor(v);
// Astra's atlas: 12.288 km a tile, and its height at most 287 m end to end,
// less on a body under 160 km across (erosion.js: min(.0018 R, .287 km), R
// the world's own radius, not the ground sphere it is flown on)
export const TILE = 12288;
export const RANGE = 287;

export function erosionFrame(spec) {
  const { at, radius } = spec.round;
  const { up, east, north } = frameAt(at);
  const periods = radius / TILE;
  // (the offset in the shader's own single precision)
  const seed = f32(spec.astra.seed);
  const phase = [0.113, 0.547, 0.731].map((k) => fract(f32(seed * f32(k))));
  const metres = Math.min(1.8 * spec.astra.radiusKm, RANGE);
  return { globe: [...east, ...up, ...north], radius, periods, metres, phase };
}

// the same place the shader reads, for a point of the chart (metres from its spot)
export function placeOn(frame, x, z) {
  const [ex, ey, ez, ux, uy, uz, nx, ny, nz] = frame.globe;
  const d = Math.hypot(x, z);
  const t = d / frame.radius;
  const k = t > 1e-4 ? Math.sin(t) / d : 1 / frame.radius;
  const c = Math.cos(t);
  const n = [ux * c + (ex * x - nx * z) * k, uy * c + (ey * x - ny * z) * k, uz * c + (ez * x - nz * z) * k];
  // (erosionField's two turns, about y then about x)
  let q = [0.8 * n[0] - 0.6 * n[2], n[1], 0.6 * n[0] + 0.8 * n[2]];
  q = [q[0], 0.96 * q[1] - 0.28 * q[2], 0.28 * q[1] + 0.96 * q[2]];
  const p = q.map((v, i) => v * frame.periods + frame.phase[i]);
  const bend = [0, 1, 2].map((i) => Math.sin(1.73 * p[(i + 2) % 3] + 0.48 * Math.sin(p[(i + 1) % 3] * 2.11)));
  return { dir: n, q, p: p.map((v, i) => v + 0.13 * bend[i] + 0.041 * Math.sin(3.41 * p[(i + 1) % 3] + 0.7 * bend[(i + 2) % 3])) };
}

export const erosionFunctions = /* glsl */ `
#ifdef AS_ERODED
uniform sampler2D asRelief;
uniform mat3 asGlobe;   // the chart's own spot: east, up, north
uniform vec4 asErode;   // radius (m), periods a radius, the height's range (m), how far in it has come
uniform vec3 asErodeAt; // the atlas's seeded offset
uniform vec2 asSpot;    // the floating origin on the whole chart, metres

// A cubic B-spline in four bilinear taps, at a level between two mips: the
// height it gives has no crease at a texel's edge, at any magnification.
vec3 asReliefTap(vec2 uv, float lod) {
  float size = float(textureSize(asRelief, 0).x) * exp2(-lod);
  vec2 st = uv * size - .5;
  vec2 i = floor(st), f = st - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (3. * f3 - 6. * f2 + 4.) / 6.;
  vec2 w3 = f3 / 6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i + w1 / g0 - .5) / size, b = (i + w3 / g1 + 1.5) / size;
  return g0.y * (g0.x * textureLod(asRelief, a, lod).rgb + g1.x * textureLod(asRelief, vec2(b.x, a.y), lod).rgb)
       + g1.y * (g0.x * textureLod(asRelief, vec2(a.x, b.y), lod).rgb + g1.x * textureLod(asRelief, b, lod).rgb);
}

// the field at a point of the chart (metres from the floating origin): the
// height in metres, bare rock, drainage, sediment. px is metres a pixel.
vec4 asErosion(vec2 local, float px) {
  vec2 chart = local + asSpot;
  float d = length(chart), t = d / asErode.x;
  float k = t > 1.e-4 ? sin(t) / d : 1. / asErode.x;
  vec3 n = asGlobe * vec3(chart.x * k, cos(t), -chart.y * k);
  vec3 q = n;
  q.xz = mat2(.8, .6, -.6, .8) * q.xz;
  q.yz = mat2(.96, .28, -.28, .96) * q.yz;
  vec3 w = q * q; w = w * w * w; w /= w.x + w.y + w.z;
  vec3 p = q * asErode.y + asErodeAt;
  vec3 bend = sin(1.73 * p.zxy + .48 * sin(p.yzx * 2.11));
  p += .13 * bend + .041 * sin(3.41 * p.yzx + .7 * bend.zxy);
  float lod = log2(max(1., px / asErode.x * asErode.y * float(textureSize(asRelief, 0).x)));
  // (a plane that carries under a hundredth of the sum is not read)
  vec3 c = vec3(0.);
  float sum = 0.;
  if (w.x > .01) { c += asReliefTap(p.yz, lod) * w.x; sum += w.x; }
  if (w.y > .01) { c += asReliefTap(p.zx, lod) * w.y; sum += w.y; }
  if (w.z > .01) { c += asReliefTap(p.xy, lod) * w.z; sum += w.z; }
  c /= sum;
  return vec4((c.r - .5) * asErode.z, c.g, smoothstep(.51, .91, c.b), smoothstep(.025, .43, .5 - c.b));
}
#endif
`;

// Spliced into ./astraStone.js's patch once the ground's colour (base), its
// rock (ridge), its sea (seaHeight) and its footprint (px, asDx, asDy,
// distanceM) are known. Leaves asWorn, the lean it adds to the normal.
export const erosionPatch = /* glsl */ `
  vec3 asWorn = vec3(0.);
  #ifdef AS_ERODED
  if (asErode.w > .001) {
    // Read at the mean of the footprint's two axes: at a grazing angle its long axis alone (px) would
    // blur a valley 30 m wide out of the picture a kilometre off.
    vec4 er = asErosion(vGround.xz, sqrt(max(1.e-8, length(asDx) * length(asDy))));
    // Astra's erosionWeight: by the family, more on high ground, and only
    // past the reach of the close material.
    // (a world with no sea keeps its level far below: measured from the lowland then)
    float lift = clamp((vGround.y - max(asClimate.w, -150.)) / 900., 0., 1.);
    float high = smoothstep(.035, .38, lift);
    #if defined(AS_FOREST) || defined(AS_COAST)
      float exposed = smoothstep(.012, .078, lift) * mix(.19, 1., high);
    #elif defined(AS_ICE)
      float exposed = .28;
    #elif defined(AS_ROCK)
      float exposed = .42;
    #elif defined(AS_LAVA)
      float exposed = .18 * mix(.49, .86, high);
    #else
      float exposed = mix(.49, .86, high);
    #endif
    float ew = asErode.w * exposed * smoothstep(220., 870., distanceM) * smoothstep(-.25, .65, seaHeight);
    // the lean of a height known per pixel, in the world's frame (the
    // surface gradient of Mikkelsen's bump, from screen derivatives)
    vec3 r1 = cross(asDy, worldN), r2 = cross(worldN, asDx);
    float det = dot(asDx, r1);
    vec3 grad = (r1 * dFdx(er.x) + r2 * dFdy(er.x)) * sign(det) / max(abs(det), 1.e-9);
    asWorn = -grad * ew * inversesqrt(1. + .25 * dot(grad, grad));
    // erosionMaterial: stone on the bare spurs, silt in the channel floors, damp along the drainage
    float bare = smoothstep(.32, .96, er.y) * ew * (1. - er.w);
    float silt = er.w * ew * (1. - er.y);
    vec3 stone = mix(max(uRock, vec3(.11, .087, .069)), vec3(.196, .166, .135), .5);
    base = mix(base, stone * (1. + .3 * seams.b), .46 * bare);
    base = mix(base, mix(base, vec3(.273, .201, .121), .6) * 1.05, .34 * silt);
    base *= 1. - vec3(.4, .28, .22) * er.z * ew;
    ridge = max(ridge, bare);
    asAmbient *= 1. - .16 * er.z * ew;
  }
  #endif
`;
