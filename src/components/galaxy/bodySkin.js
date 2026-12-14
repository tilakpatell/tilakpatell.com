// The game's planet skins (src/data/planetSkins.json, made by
// scripts/bf2017-planets.mjs) on the galaxy's bodies: the shader's part, and
// the rule for how much of the skin shows. From orbit a skinned world wears
// the game's colour, relief and clouds; as the ship comes down into its air
// the skin gives way to the procedural ground and the scans, so the close
// ground stays the site's. A body without a skin compiles exactly the shader
// it did before: withSkin is only spliced in for one with a skin.
//
// The game lays its planet maps on as three lays a map on a sphere: its
// planet meshes (levels/space/*/planet/planet_*_mesh, objects/planets/
// _planetmeshes/planet_01_mesh) carry UVs once round (u) and pole to pole once
// (v), and the maps, though stored square, are seamless round the planet. So
// the shader works out those UVs on the unit sphere itself (no mesh UVs:
// the site's sphere is its own), `tiles` times round for a gas giant's bands.

// The same chunk wears a generated planet's or moon's orbit map: the planet
// flight's bake of its own ground, colour and relief, so what shows from
// orbit is the ground you'd walk on (bodies.js's `orbit`). Its rows run from
// the north pole and its alpha is 0 under water, so it is turned over for
// the skin (skinBytes, skinRelief). The 4K workers already do this in
// each strip (skinReady). Its relief is a normal map's tilt, which
// SKIN_NORMAL's decode turns into the height's own gradient.
//
// skinMixAt(dist, atmoTop) → 0..1: 1 from atmoTop × 1.5 radii out, 0 at atmoTop
// withSkin(frag, { glow, fine, hd, icy }) → the surface shader with the SKIN chunk and its
//   two calls; with glow a number, the wet part glows in its own colour that
//   many times over (an orbit map's lava); with fine, the land under the map
//   wears a grain as fine as the pixel (an orbit map's: SKIN_FINE, and its
//   uniform uSkinTexel, a texel in uv); with fine and hd, High and Ultra's work
//   under an orbit map too (SKIN_HD); without them, the text it always was
// SKIN_FINE: { f: the grain's coarsest frequency a radius (about a texel of
//   the smallest map), colour and relief: its strength in each, jitter: how
//   far the lookup moves, in texels, at: the frequency that moves it, patch:
//   the frequency its strength comes and goes at, warp and warpAt: the wide
//   bends, in texels, and their frequency }
// skinFile(stem, tier, kind) → the tier's file for a map's stem, or null (low: none)
// SKIN_FRAG: the chunk (#ifdef SKIN; SKIN_NORMAL, SKIN_CLOUDS, SKIN_SEAS)
// ORBIT_SKIN: an orbit map's fade in (seconds), relief strength, the alpha
//   it is wet over, and its lava's glow
// skinBytes(map) → Uint8Array: an orbit map's colour as the skin's texture
// skinRelief(map) → Uint8Array | null: its relief the same way, or null with none

// (smoothstep: no step where the skin starts to give way)
export function skinMixAt(dist, atmoTop = 1.05) {
  const t = Math.min(1, Math.max(0, (dist - atmoTop) / (atmoTop * 0.5)));
  return t * t * (3 - 2 * t);
}

// the tiers the import writes (scripts/lib/bf2017-planets.mjs's sizesFor): the
// ultra colour and normal UASTC, everything else WebP; rings one size
const TIERS = ['mid', 'high', 'ultra'];
export function skinFile(stem, tier, kind = 'color') {
  if (!stem || !TIERS.includes(tier)) return null;
  if (kind === 'rings') return `${stem}-mid.webp`;
  return `${stem}-${tier}.${tier === 'ultra' && (kind === 'color' || kind === 'normal') ? 'ktx2' : 'webp'}`;
}

// uSkinK = (times round, normal strength, the normal's green sign, the
// colour's alpha at which the ground is water); uSkinC = (the clouds' times
// round, the coverage under which there's no cloud, -, -)
export const SKIN_FRAG = /* glsl */ `
#ifdef SKIN
uniform sampler2D uSkinColor;
uniform sampler2D uSkinNormal;
uniform sampler2D uSkinClouds;
uniform float uSkinMix; // 1 from orbit .. 0 in the air (and 0 until the colour's in)
uniform vec4 uSkinK;
uniform vec4 uSkinC;
// three's sphere UVs for a point on the unit sphere (u from the seam at -x,
// v up), and their slopes across the pixel: the u that doesn't jump at the
// seam lends its slope, so the seam's pixels take the mip their neighbours
// do (worked out before any branch: a derivative needs every pixel to reach it)
vec2 gSkinUv;
vec2 gSkinDx;
vec2 gSkinDy;
vec2 skinUv(vec3 P) {
  return vec2(atan(P.z, -P.x) / 6.2831853, 1.0 - acos(clamp(P.y, -1.0, 1.0)) / 3.14159265);
}
void skinUvs(vec3 P) {
  gSkinUv = skinUv(P);
  float a = gSkinUv.x;
  float b = fract(a + 0.5);
  vec2 ua = vec2(dFdx(a), dFdy(a));
  vec2 ub = vec2(dFdx(b), dFdy(b));
  vec2 du = dot(ua, ua) < dot(ub, ub) ? ua : ub;
  gSkinDx = vec2(du.x, dFdx(gSkinUv.y));
  gSkinDy = vec2(du.y, dFdy(gSkinUv.y));
}
// a map at uv, n times round, turned that much of the way round
vec4 skinAt(sampler2D t, vec2 uv, float turn, float n) {
  vec2 k = vec2(n, 1.0);
  return textureGrad(t, (uv + vec2(turn, 0.0)) * k, gSkinDx * k, gSkinDy * k);
}
void skin(vec3 P, inout Surf s) {
  skinUvs(P);
  float k = uSkinMix;
  if (k <= 0.0) return;
  vec4 c = skinAt(uSkinColor, gSkinUv, 0.0, uSkinK.x);
  s.alb = mix(s.alb, c.rgb, k);
  #ifdef SKIN_SEAS
  // (the game's smoothness, kept in the alpha: its seas are the smooth part)
  s.wet = mix(s.wet, smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a), k);
  #else
  s.wet *= 1.0 - k;
  #endif
  s.emit *= 1.0 - k;
  vec3 g = vec3(0.0);
  #ifdef SKIN_NORMAL
  // the map's tilt along the map's east and north (east: the way u grows)
  vec3 n = skinAt(uSkinNormal, gSkinUv, 0.0, uSkinK.x).xyz * 2.0 - 1.0;
  vec3 east = normalize(vec3(P.z, 0.0, -P.x) + vec3(1e-5, 0.0, 0.0));
  g = -(east * n.x + cross(P, east) * n.y * uSkinK.z) * uSkinK.y;
  #endif
  s.grad = mix(s.grad, g, k);
}
// the game's clouds as the cover (their light stays the site's), drifting
// at the look's own rate, and their shadow a little toward the sun
void skinClouds(vec3 P, inout Surf s, inout float thick) {
  #ifdef SKIN_CLOUDS
  float k = uSkinMix;
  if (k <= 0.0) return;
  float turn = uTime * uCloud.z / 6.2831853;
  float cov = smoothstep(uSkinC.y, 1.0, skinAt(uSkinClouds, gSkinUv, turn, uSkinC.x).r);
  s.cloud = mix(s.cloud, cov, k);
  s.shade = mix(s.shade, smoothstep(uSkinC.y, 1.0, skinAt(uSkinClouds, skinUv(normalize(P + gSunObj * 0.015)), turn, uSkinC.x).r) * 0.7, k);
  thick = mix(thick, cov, k);
  #endif
}
#endif`;

// where the two calls go in the surface shader's main (bodyShaders.js)
const AFTER_SURFACE = '  surface(P, s);\n';
const BEFORE_LIGHT = '  vec3 Gt = s.grad - P * dot(s.grad, P);\n  vec3 N = normalize';
const MAIN = 'void main() {\n  vec3 P = normalize(vObj);';

// the skin's emission line, and the one an orbit map's lava glows by: the
// wet part (alpha over uSkinK.w) in its own colour, `glow` times over
const EMIT = '  s.emit *= 1.0 - k;\n';
const glowing = (glow) => `  s.emit = mix(s.emit, c.rgb * smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a) * ${Number.isInteger(glow) ? glow.toFixed(1) : String(glow)}, k);\n`;

// An orbit map is a few hundred texels round its world, so on a body that
// fills the screen a texel is a blur many pixels wide. With `fine`, the land
// under each texel wears a grain of its own: the body's noise (its own
// stretch of it, by the look's seed), worked as fine as the pixel it lands
// in, in the colour the map gave and in the relief, so from a parking orbit
// it reads as ground and not as a map held up to a ball; and the lookup is
// moved (skinJit), so neither the texels' own grid nor the blocks the bake
// lays a biome out in ever show as squares or stairs. None of it on water, which stays smooth for its glint. A painted
// skin has the pixels for its own grain and never takes it.
const SKIN_FN = 'void skin(vec3 P, inout Surf s) {\n';
const COLOUR = '  vec4 c = skinAt(uSkinColor, gSkinUv, 0.0, uSkinK.x);\n';
const NORMAL = '  vec3 n = skinAt(uSkinNormal, gSkinUv, 0.0, uSkinK.x).xyz * 2.0 - 1.0;\n';
const GRAD = '  s.grad = mix(s.grad, g, k);\n';
export const SKIN_FINE = Object.freeze({ f: 28, colour: 0.24, relief: 0.2, jitter: 0.8, at: 40, patch: 5, warp: 5, warpAt: 7 });
const num = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const FINE_FN = /* glsl */ `uniform vec2 uSkinTexel; // a texel of the orbit map, in its uv
// the lookup moved: always by a few texels in wide, slow bends, so a
// biome's edge (the bake lays its ground out in blocks of texels) runs as a
// coast does and never as a wall; and by up to a texel more, finely, once a
// texel is a few pixels wide. The bends are the same from any distance, so
// nothing swims as the camera comes in.
vec2 skinJit(vec3 P) {
  vec3 r = P * ${num(SKIN_FINE.warpAt)};
  vec2 o = (vec2(noise(r + 1.3), noise(r + 6.1)) + vec2(noise(r * 2.7 + 4.4), noise(r * 2.7 + 8.2)) * 0.4) * ${num(SKIN_FINE.warp)};
  float j = fade(${num(SKIN_FINE.at)});
  if (j > 0.0) {
    vec3 q = P * ${num(SKIN_FINE.at)};
    o += vec2(noise(q + 3.1), noise(q + 9.7)) * (${num(SKIN_FINE.jitter)} * j);
  }
  return o * uSkinTexel;
}
`;
// (from far off the grain is finer than a pixel: none of it, and none of its cost)
const FINE_GRAD = /* glsl */ `  float fineK = fade(${num(SKIN_FINE.f)}) * (1.0 - smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a));
  if (fineK > 0.0) {
    // (rough country and smooth, in patches a good deal wider than the grain)
    fineK *= 0.7 + 0.3 * noise(P * ${num(SKIN_FINE.patch)} + 4.7);
    vec4 fine = fbmd(P * ${num(SKIN_FINE.f)} + 17.3, octs(${num(SKIN_FINE.f)}), 0.55);
    g += fine.yzw * (${num(SKIN_FINE.f)} * uBump * ${num(SKIN_FINE.relief)} * fineK);
    s.alb *= 1.0 + fine.x * ${num(SKIN_FINE.colour)} * fineK * k;
  }
`;
const finer = (chunk) => {
  for (const at of [SKIN_FN, COLOUR, NORMAL, GRAD]) if (chunk.split(at).length !== 2) throw new Error(`the skin's chunk has moved: no one place for ${JSON.stringify(at.slice(0, 24))}`);
  return chunk
    .replace(SKIN_FN, `${FINE_FN}${SKIN_FN}`)
    .replace(COLOUR, COLOUR.replace('gSkinUv', 'gSkinUv + skinJit(P)'))
    .replace(NORMAL, NORMAL.replace('gSkinUv', 'gSkinUv + skinJit(P)'))
    .replace(GRAD, `${FINE_GRAD}${GRAD}`);
};

// High and Ultra under an orbit map (`hd`, on the fine path only). A map's
// texel is still a blur on a world parked beside, so under it:
//   the family's own ground (the relief and tone its surface() worked out,
//     as fine as the pixel, before the map took over: dunes, ridges, craters)
//     comes back in as a texel grows from `from` to `to` pixels across, on land;
//   the lookup moves by an fbm about three texels wide and finer, to the pixel
//     (skinWander), so the texels' grid never stairs a coast or a biome's edge;
//   the coast is the map's, worked fractal at the pixel (skinCoast: its alpha,
//     filtered across a texel, moved by an fbm where it is neither land nor sea),
//     its edge as soft as the alpha's own step across the pixel (cw), so it never stairs;
//   ice, wet shore and sea take a GGX highlight (skinGgx; roughness by kind,
//     `gloss` how much), dry land none; ice is pale bright ground, and on an
//     ice world (`icy`, its family's) all its land;
//   the clouds take a shade of their own body (skinCloudBody: darker where
//     more cloud lies toward the sun), and a finer octave.
// SKIN_HD: { wander: how far the lookup moves at a texel's own size and finer, in texels,
//   relief, tone: the family's relief and tone under the map, from, to:
//   the texel's pixels it comes in over, coast: the coast's wander (of the alpha),
//   iceLum: the linear brightness ice starts at, gloss and rough: { ice, wet, sea },
//   cloudShade: the deepest of the clouds' own shade }
export const SKIN_HD = Object.freeze({ wander: 1.5, relief: 0.7, tone: 0.35, from: 0.7, to: 2.5, coast: 0.55, iceLum: 0.35, gloss: Object.freeze({ ice: 1, wet: 0.6, sea: 0.6 }), rough: Object.freeze({ ice: 0.3, wet: 0.25, sea: 0.16 }), cloudShade: 0.32 });
const HD_FN = /* glsl */ `vec2 skinWander(vec3 P) {
  float f = 0.35 / (3.14159265 * uSkinTexel.y);
  float w = fade(f);
  if (w <= 0.0) return vec2(0.0);
  float o = octs(f);
  return vec2(fbm(P * f + 3.7, o), fbm(P * f + 11.3, o)) * (${num(SKIN_HD.wander)} * w) * uSkinTexel;
}
float gGloss = 0.0; // how much of a GGX highlight this pixel takes (0: dry land)
float gRough = 0.5;
// the map's alpha (0 land … 1 sea, filtered across a texel) moved where it
// is between the two by an fbm about a texel wide and finer, to the pixel
float skinCoast(vec3 P, float a) {
  float edge = a * (1.0 - a) * 4.0;
  float f = 0.5 / (3.14159265 * uSkinTexel.y);
  float w = fade(f);
  if (edge <= 0.0 || w <= 0.0) return a;
  return a + fbm(P * f + 23.1, octs(f)) * ${num(SKIN_HD.coast)} * edge * w;
}
// a GGX highlight (Smith's visibility as one mix, Schlick's Fresnel off water's 0.02), a sun's worth
float skinGgx(vec3 N, vec3 L, vec3 V, float r) {
  vec3 H = normalize(L + V);
  float nl = max(dot(N, L), 0.0);
  float nv = max(dot(N, V), 1e-3);
  float nh = max(dot(N, H), 0.0);
  float a = r * r;
  float a2 = a * a;
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float vis = 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 1e-4);
  float fr = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  return a2 / (3.14159265 * d * d) * vis * fr * nl;
}
// a cloud's own shade: deeper where more cloud lies toward the sun than here
float skinCloudBody(float shade, float cloud) {
  return 1.0 - ${num(SKIN_HD.cloudShade)} * clamp(shade / 0.7 - cloud, 0.0, 1.0);
}
`;
const WET_A = 'smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a)';
const FINE_COLOUR = '  vec4 c = skinAt(uSkinColor, gSkinUv + skinJit(P), 0.0, uSkinK.x);\n';
const HD_UNDER = /* glsl */ `  float landK = 1.0 - smoothstep(uSkinK.w - cw, uSkinK.w + cw, ca);
  float under = smoothstep(${num(SKIN_HD.from)}, ${num(SKIN_HD.to)}, 3.14159265 * uSkinTexel.y / gFoot) * landK;
  g += famG * (${SKIN_HD.relief.toFixed(2)} * under);
  vec3 lumW = vec3(0.2126, 0.7152, 0.0722);
  float lum = dot(c.rgb, lumW);
  s.alb *= mix(1.0, clamp(sqrt(dot(famA, lumW) / max(lum, 0.02)), 0.7, 1.4), under * k * ${num(SKIN_HD.tone)});
  // (the highlight: the sea, the shore a texel's wander in from it, and ice, bright and pale)
  float seaK = 1.0 - landK;
  float shore = smoothstep(0.06, 0.3, ca) * landK;
  float mx = max(c.r, max(c.g, c.b));
  float ice = smoothstep(${num(SKIN_HD.iceLum)}, ${num(SKIN_HD.iceLum + 0.2)}, lum) * (1.0 - smoothstep(0.45, 0.65, (mx - min(c.r, min(c.g, c.b))) / max(mx, 1e-3))) * landK;
  ICY_LINE
  gGloss = k * (seaK * ${num(SKIN_HD.gloss.sea)} + max(ice * ${num(SKIN_HD.gloss.ice)}, shore * ${num(SKIN_HD.gloss.wet)}));
  gRough = mix(mix(${num(SKIN_HD.rough.wet)}, ${num(SKIN_HD.rough.ice)}, ice / (ice + shore + 1e-3)), ${num(SKIN_HD.rough.sea)}, seaK);
`;
// the light's own lines, which the highlight and the clouds' body ride on
const SUN_LINE = '    col += sunC * lit * (1.0 - s.shade) * (s.alb * ndl + s.wet * spec);\n';
const CLOUD_LINE = 'ccol * (0.62 + 0.38 * thick)';
const CLOUD_OCT = 'uMaxOct > 6.0 ? 6.0 : 4.0';
// (an ice world's land is ice, whatever its colour: its family's, handed in as `icy`)
const ICY = '  ice = max(ice, landK * 0.8);\n';
const sharper = (chunk, icy) => {
  for (const at of [FINE_COLOUR, GRAD, SKIN_FN]) if (chunk.split(at).length !== 2) throw new Error(`the skin's chunk has moved: no one place for ${JSON.stringify(at.slice(0, 24))}`);
  return chunk
    .replace(SKIN_FN, `${HD_FN}${SKIN_FN}`)
    .replace(FINE_COLOUR, `  vec3 famG = s.grad;\n  vec3 famA = s.alb;\n  vec2 gJ = skinJit(P) + skinWander(P);\n${FINE_COLOUR.replace('skinJit(P)', 'gJ')}  float ca = skinCoast(P, c.a);\n  float cw = max(0.06, fwidth(ca) * 0.75);\n`)
    .replaceAll(WET_A, 'smoothstep(uSkinK.w - cw, uSkinK.w + cw, ca)')
    .replace(NORMAL.replace('gSkinUv', 'gSkinUv + skinJit(P)'), NORMAL.replace('gSkinUv', 'gSkinUv + gJ'))
    .replace(GRAD, `${HD_UNDER.replace('  ICY_LINE\n', icy ? ICY : '')}${GRAD}`);
};
const sharperMain = (frag) => {
  for (const at of [SUN_LINE, CLOUD_LINE, CLOUD_OCT]) if (frag.split(at).length !== 2) throw new Error(`the surface shader has moved: no one place for ${JSON.stringify(at.slice(0, 24))}`);
  return frag
    .replace(SUN_LINE, SUN_LINE.replace('s.wet * spec);', 's.wet * spec + gGloss * skinGgx(N, L, V, gRough));'))
    .replace(CLOUD_LINE, `${CLOUD_LINE} * skinCloudBody(s.shade, s.cloud)`)
    .replace(CLOUD_OCT, 'uMaxOct > 6.0 ? 7.0 : 4.0');
};

export function withSkin(frag, { glow = null, fine = false, hd = false, icy = false } = {}) {
  for (const at of [AFTER_SURFACE, BEFORE_LIGHT, MAIN]) if (frag.split(at).length !== 2) throw new Error(`the surface shader has moved: no one place for ${JSON.stringify(at.slice(0, 24))}`);
  const lit = typeof glow === 'number' ? SKIN_FRAG.replace(EMIT, glowing(glow)) : SKIN_FRAG;
  const sharp = fine && hd;
  const chunk = fine ? (sharp ? sharper(finer(lit), icy) : finer(lit)) : lit;
  return (sharp ? sharperMain(frag) : frag)
    .replace(MAIN, `${chunk}\n${MAIN}`)
    .replace(AFTER_SURFACE, `${AFTER_SURFACE}  #ifdef SKIN\n  skin(P, s);\n  #endif\n`)
    .replace(BEFORE_LIGHT, `  #ifdef SKIN\n  skinClouds(P, s, thick);\n  #endif\n${BEFORE_LIGHT}`);
}

// An orbit map's own numbers. It fades in over `fade` seconds once it is in
// and never gives way with distance: the procedural ground under it isn't
// the planet's. Its relief is drawn at `normal` strength, it is wet where
// its alpha is over `seas` (skinBytes turns the bake's water to 255), and a
// lava planet's lava glows `glow` times its colour: a bake writes every
// lava at 0.672 red in linear light, so 3.5 puts it at 2.35, over the
// universe's bloom threshold (1.7), as the lava family's own melt is
export const ORBIT_SKIN = Object.freeze({ fade: 0.6, normal: 0.35, seas: 0.5, glow: 3.5 });

// a map's rows turned over: the bake's row 0 is the north pole, a texture's
// the bottom, which skinUv's v = 0 (the south pole) reads
const turnedOver = (bytes, width, height) => {
  const out = new Uint8Array(width * height * 4);
  const row = width * 4;
  for (let j = 0; j < height; j++) out.set(bytes.subarray(j * row, (j + 1) * row), (height - 1 - j) * row);
  return out;
};

// the planet flight's baked orbit map as the skin's colour: turned over, and
// its alpha (0 under water) turned round, so water is 255 and SKIN_SEAS
// reads it as wet
export function skinBytes(map) {
  if (map.skinReady) return map.rgba;
  const out = turnedOver(map.rgba, map.width, map.height);
  for (let k = 3; k < out.length; k += 4) out[k] = 255 - out[k];
  return out;
}

// its relief as the skin's normal map: turned over the same way (the bytes
// are already a tilt the skin decodes), or null for a map with none
export function skinRelief(map) {
  if (!map.relief) return null;
  return map.skinReady ? map.relief : turnedOver(map.relief, map.width, map.height);
}
