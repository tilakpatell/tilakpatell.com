// The city's light and materials, in GLSL: what a ray that met the city (glsl.js's
// walk) shows. Facades by style with recessed windows traced as true boxes, rooms
// behind the glass by interior mapping, glass by Fresnel mirroring the sky and its
// neighbours, the sun with a GGX highlight and its shadow, the sky's light cut by
// the canyon, bounce off the street and the facing wall, wear by cause, roofs and
// their plant, streets with their lamps, wet after rain; and the sky and the air.
// Used by scripts/city-shot.mjs now and by Astra's march later. Linear radiance in
// units of the sun: a white wall square to a noon sun is about 1.
// WebGL2 (GLSL ES 3.00); comes after cityWalkGLSL(count) and far.js's cityFarGLSL().
import { KINDS, LAWS } from './districts.js';
import { HUB_SLOTS, TRENCH_SLOTS } from './hubs.js';
import { LAMPS } from './lights.js';

const f = (x) => (Number.isInteger(x) ? `${x}.` : `${x}`);
const v3 = (a) => `vec3(${a.map(f).join(', ')})`;

// What a kind's buildings are like from afar, by the kind's place in KINDS.
const MEDIAN = KINDS.map((k) => (LAWS[k].built ? LAWS[k].median : 0));
const SHOPS = KINDS.map((k) => (['core', 'high', 'mid'].includes(k) ? 1 : 0));
// A kind's street grid, for the far city: its block sizes (up to three, as w, d), how many, and its streets.
const BLOCKS = KINDS.flatMap((k) => [0, 1, 2].map((n) => (LAWS[k].blocks?.[n] ? [LAWS[k].blocks[n][1], LAWS[k].blocks[n][0]] : [100, 100])));
const BLOCK_COUNT = KINDS.map((k) => LAWS[k].blocks?.length ?? 1);
const STREETS = KINDS.map((k) => (LAWS[k].built ? [LAWS[k].local, LAWS[k].collector, LAWS[k].every] : [20, 30, 4]));

// The air: an urban haze (visibility about 40 km at the street) thinning with a
// scale height, over the gas's own blue (Rayleigh, per metre at the surface).
export const AIR = Object.freeze({ haze: 1.0e-4, hazeHeight: 1000, rayleigh: [5.8e-6, 1.35e-5, 3.31e-5], rayleighHeight: 8000 });
// The sky's vertical optical depth, gas and haze, at the surface.
export const SKY = Object.freeze({ gas: [0.045, 0.1, 0.24], haze: 0.06, g: 0.76 });

// Exposure by the sun's height (its sine): a day frame at 1, night some eleven
// stops up, so the city's own light carries a night frame as a camera's does.
export function exposureOf(sunSine) {
  const night = Math.min(1, Math.max(0, (0.12 - sunSine) / 0.3));
  const s = night * night * (3 - 2 * night);
  return Math.exp(Math.log(1.15) * (1 - s) + Math.log(2400) * s);
}

export const cityShadeGLSL = (count = 1) => `
uniform vec3 uCsSun;     // toward the sun, in the visitor's frame (z up)
uniform vec4 uCsLit;     // share of windows lit in homes, in offices; wetness 0..1; seconds
uniform vec3 uCsGlow;    // the city's own light on its air at night
uniform float uCsMirror; // 1: glass and wet streets mirror their neighbours by one more walk
uniform float uCsPixel;  // the angle a pixel spans, radians
uniform float uCsRise;   // the world's height scale

const float CS_MEDIAN[${MEDIAN.length}] = float[](${MEDIAN.map(f).join(', ')});
const float CS_SHOPS[${SHOPS.length}] = float[](${SHOPS.map(f).join(', ')});
const vec2 CS_BLOCKS[${BLOCKS.length}] = vec2[](${BLOCKS.map((b) => `vec2(${f(b[0])}, ${f(b[1])})`).join(', ')});
const float CS_BLOCK_COUNT[${BLOCK_COUNT.length}] = float[](${BLOCK_COUNT.map(f).join(', ')});
const vec3 CS_STREETS[${STREETS.length}] = vec3[](${STREETS.map((b) => `vec3(${b.map(f).join(', ')})`).join(', ')});
uniform vec3 uCsEyeDir, uCsE1, uCsE2; // the visitor's place on the planet and its frame's axes (hubs.js frameAt)
const vec3 CS_GAS = ${v3(SKY.gas)};
const float CS_HAZE = ${f(SKY.haze)};
const float CS_PI = 3.14159265;
#ifdef CS_HEROES
// The street kit's buildings, drawn as meshes round the visitor (heroes.js): how far the nearest is on this
// pixel, their shadow, what the eye sees of them and of their glass.
float csHeroDist(); float csHeroShadow(vec3 p); vec3 csHeroAt(vec3 eye, vec3 d, float t); vec3 csHeroGlass(vec3 col, vec3 eye, vec3 d, float dist);
#endif

// ---- hashes and noise (shading only: the walk never hashes a pixel)
float csHash(float a, float b, float c) { uint h = ctMix(uint(a * 16777216.) ^ 0x9e3779b9u); h = ctMix(h ^ uint(int(b))) + 0x85ebca6bu; h = ctMix(h ^ uint(int(c))); return float(h >> 8) / 16777216.; }
float csCell(vec3 i) { uvec3 u = uvec3(ivec3(i) + 1048576); return float(ctMix(u.x ^ ctMix(u.y ^ ctMix(u.z + 0x51ed27u))) >> 8) / 16777216.; }
float csNoise(vec3 p) {
  vec3 i = floor(p), q = fract(p); q = q * q * (3. - 2. * q);
  return mix(mix(mix(csCell(i), csCell(i + vec3(1., 0., 0.)), q.x), mix(csCell(i + vec3(0., 1., 0.)), csCell(i + vec3(1., 1., 0.)), q.x), q.y),
             mix(mix(csCell(i + vec3(0., 0., 1.)), csCell(i + vec3(1., 0., 1.)), q.x), mix(csCell(i + vec3(0., 1., 1.)), csCell(i + vec3(1., 1., 1.)), q.x), q.y), q.z);
}
// Octaves finer than a pixel fade to their mean, so a far wall keeps its tone and loses no light.
float csFbm(vec3 p, float px) {
  float s = 0., a = .5, k = 1., norm = 0.;
  for (int i = 0; i < 5; i++) { float w = 1. - smoothstep(.35, 1., px * k); s += a * mix(.5, csNoise(p * k), w); norm += a; a *= .5; k *= 2.07; }
  return s / norm;
}
// A pattern's weight by how much of a period a pixel covers (lights.js filterWeight).
float csFade(float periods) { float x = clamp((periods - .25) / .5, 0., 1.); return x * x * (3. - 2. * x); }

// ---- the sky: single scattering of gas and haze, with a share for the light scattered more than once
float csAirmass(float z) { float e = clamp(z, -.05, 1.); float deg = degrees(asin(max(e, 0.))); return 1. / (max(e, 0.) + .50572 * pow(96.07995 - deg, -1.6364)); }
vec3 csTrans(float z) { return z < -.03 ? vec3(0.) : exp(-(CS_GAS + CS_HAZE) * csAirmass(z)) * smoothstep(-.03, .01, z); }
vec3 csSunLight() { return vec3(1., .985, .96) * 1.12 * csTrans(uCsSun.z); }
float csPhaseR(float mu) { return .0596831 * (1. + mu * mu); }
float csPhaseM(float mu, float g) { float g2 = g * g; return .0795775 * (1. - g2) / pow(max(1. + g2 - 2. * g * mu, 1e-4), 1.5); }
vec3 csSkyLit(vec3 d) {
  float z = max(d.z, .0), mu = dot(d, uCsSun);
  vec3 tauv = (CS_GAS + CS_HAZE) * csAirmass(z);
  vec3 sun = vec3(1., .985, .96) * csTrans(uCsSun.z + .012);
  vec3 scat = (CS_GAS * csPhaseR(mu) + CS_HAZE * csPhaseM(mu, ${f(SKY.g)})) / (CS_GAS + CS_HAZE);
  vec3 col = sun * scat * (1. - exp(-tauv)) * 5. * CS_PI;
  // Twilight: after the sun has set its light still reaches the high air, warm low toward it.
  float twi = smoothstep(-.16, .02, uCsSun.z) * (1. - smoothstep(.02, .14, uCsSun.z));
  float toward = .5 + .5 * dot(normalize(d.xy + 1e-5), normalize(uCsSun.xy + 1e-5));
  col += twi * (mix(vec3(.012, .02, .05), vec3(.09, .045, .02), toward * toward * (1. - z)) * (1. - .6 * z)) * smoothstep(-.16, -.02, uCsSun.z);
  // The sun's disc, a little wider than it is so a pixel holds it.
  col += vec3(1., .97, .92) * csTrans(uCsSun.z) * 900. * smoothstep(.99995, .999985, mu) * step(0., d.z);
  return col;
}
// The city's own light on its air, brightest low where the most of it is seen through.
vec3 csSky(vec3 d) { return csSkyLit(d) + uCsGlow * (.12 + 1.6 * pow(1. - max(d.z, 0.), 6.)); }
// The sky's light on a surface facing up (cosine-weighted mean of the sky), and on one facing the horizon.
vec3 csSkyUp() { return csSky(vec3(0., 0., 1.)) * .3 + (csSky(normalize(vec3(1., 0., .6))) + csSky(normalize(vec3(-1., 0., .6))) + csSky(normalize(vec3(0., 1., .6))) + csSky(normalize(vec3(0., -1., .6)))) * .175; }

// ---- the air between the eye and what it sees: extinction and in-scatter, thinning with height
// A height's two densities integrated over a step whose height runs linearly from za to zb: exact
// for a flat world, and per step along a curved one.
vec2 csAirStep(float za, float zb, float dt) {
  float hh = ${f(AIR.hazeHeight)}, hr = ${f(AIR.rayleighHeight)}, dz = zb - za;
  za = max(za, -3000.); zb = max(zb, -3000.);
  float haze = abs(dz) > 1e-3 ? hh * (exp(-za / hh) - exp(-zb / hh)) * dt / dz : exp(-za / hh) * dt;
  float gas = abs(dz) > 1e-3 ? hr * (exp(-za / hr) - exp(-zb / hr)) * dt / dz : exp(-za / hr) * dt;
  return vec2(haze, gas);
}
vec3 csAir(vec3 col, vec3 eye, vec3 d, float t) {
  vec2 depth;
  if (eye.z < 1500. && t < 20000.) depth = csAirStep(eye.z, eye.z + d.z * t, t);
  else {
    // A high eye or a long way: the height over the planet's curve, a step at a time.
    vec3 C = vec3(0., 0., -uCfRadius); depth = vec2(0.); float ta = 0., za = length(eye - C) - uCfRadius;
    for (int i = 1; i <= 24; i++) { float tb = t * float(i) / 24., zb = length(eye + d * tb - C) - uCfRadius; depth += csAirStep(za, zb, tb - ta); ta = tb; za = zb; }
  }
  vec3 tau = vec3(${f(AIR.haze)} * depth.x) + ${v3(AIR.rayleigh)} * depth.y;
  vec3 T = exp(-max(tau, 0.));
  // In-scatter: the sun's light scattered by gas and haze into the ray (by the angle between them, so a
  // ray straight down is as well defined as one to the horizon), lit by the sun as it stands where the
  // ray ends; the sun's forward glow through the haze; twilight low round the horizon; the city's glow.
  float mu = dot(d, uCsSun), el = dot(normalize(eye + d * t - vec3(0., 0., -uCfRadius)), uCsSun);
  vec3 sun = vec3(1., .985, .96) * csTrans(el + .012);
  vec3 scat = (CS_GAS * csPhaseR(mu) + CS_HAZE * csPhaseM(mu, ${f(SKY.g)})) / (CS_GAS + CS_HAZE);
  float twi = smoothstep(-.16, .02, el) * (1. - smoothstep(.02, .14, el)) * smoothstep(-.16, -.02, el) * length(d.xy);
  float toward = .5 + .5 * dot(normalize(d.xy + 1e-5), normalize(uCsSun.xy + 1e-5));
  vec3 inscat = sun * scat * 5. * CS_PI * .55 + twi * mix(vec3(.012, .02, .05), vec3(.09, .045, .02), toward * toward)
    + vec3(1., .985, .96) * csTrans(el) * csPhaseM(mu, .7) * 1.4 * CS_PI * .12 + uCsGlow * .7;
  return col * T + inscat * (1. - T);
}

// The sky from where the eye is: from the ground, csSky; higher, the air the ray still passes through,
// lit as the air below is, over the dark of space and the sun's own disc, so a limb glows from orbit.
vec3 csSkyFrom(vec3 eye, vec3 d) {
  float h = max(eye.z, 0.);
  if (h < 1500.) return csSky(d);
  vec3 C = vec3(0., 0., -uCfRadius), oc = eye - C; float top = uCfRadius + 100000., b = dot(oc, d), c = dot(oc, oc) - top * top;
  float tExit = -b + sqrt(max(b * b - c, 0.));
  vec3 space = vec3(1., .97, .92) * 900. * smoothstep(.99995, .999985, dot(d, uCsSun));
  return mix(csAir(space, eye, d, max(tExit, 0.)), csSky(d), exp(-(h - 1500.) / 6000.));
}

// ---- light on a surface
float csGGX(vec3 n, vec3 v, vec3 l, float rough) {
  vec3 h = normalize(v + l); float a = max(rough * rough, 2e-3), a2 = a * a;
  float nh = max(dot(n, h), 0.), nv = max(dot(n, v), 1e-3), nl = max(dot(n, l), 0.);
  float dd = nh * nh * (a2 - 1.) + 1., D = a2 / (CS_PI * dd * dd);
  float k = a * .5, G = nv / (nv * (1. - k) + k) * nl / (nl * (1. - k) + k);
  return D * G / (4. * nv);
}
float csFresnel(float cosv, float f0) { return f0 + (1. - f0) * pow(1. - clamp(cosv, 0., 1.), 5.); }

// The shares of what a vertical wall sees at height z in a long canyon of height H and width W: the sky
// (and what lies past a lower facing roof), the ground, and the facing wall, each half the difference of
// the sines of the angles that bound it. They sum to 1 (lights.js wallView, proofs/Proofs/CityWall.lean).
vec3 csWallView(float z, float H, float W) {
  float top = (H - z) / length(vec2(W, H - z)), foot = -z / length(vec2(W, max(z, 1e-3)));
  return vec3(.5 * (1. - top), .5 * (1. + foot), .5 * (top - foot));
}

// A material at a point.
struct CsMat { vec3 albedo; float rough; float metal; float f0; float glass; vec3 tint; vec3 behind; vec3 n; float occl; float sun; vec3 emit; };
CsMat csMat(vec3 albedo, float rough, vec3 n) { CsMat m; m.albedo = albedo; m.rough = rough; m.metal = 0.; m.f0 = .04; m.glass = 0.; m.tint = vec3(1.); m.behind = vec3(0.); m.n = n; m.occl = 1.; m.sun = 1.; m.emit = vec3(0.); return m; }

vec3 csLampColour(int k) { float c = uCtLook[k].z; return c < .5 ? ${v3(LAMPS.sodium)} : c < 1.5 ? ${v3(LAMPS.mercury)} : ${v3(LAMPS.led)}; }
float csLitShare(int k) { return mix(uCsLit.y, uCsLit.x, uCtLook[k].y); }

// ---- a room behind a window, by interior mapping: the ray from the glass into a box of the room's size.
// q: the glass point (u along the wall, v up, w = 0), r: the ray (w into the room); box: u0, v0, u1, v1; depth.
vec3 csRoom(vec3 q, vec3 r, vec4 box, float depth, float id, float lit, vec3 lamp, vec3 daylight, bool office) {
  r.z = max(r.z, 1e-3);
  float tx = r.x > 0. ? (box.z - q.x) / r.x : r.x < 0. ? (box.x - q.x) / r.x : 1e9;
  float ty = r.y > 0. ? (box.w - q.y) / r.y : r.y < 0. ? (box.y - q.y) / r.y : 1e9;
  float tz = depth / r.z, th = min(min(tx, ty), tz);
  vec3 h = q + r * th;
  float hu = (h.x - box.x) / (box.z - box.x), hv = h.y - box.y, hw = h.z;
  float paint = csHash(id, 41., 0.), floorTone = csHash(id, 42., 0.);
  vec3 wall = mix(vec3(.62, .6, .55), vec3(.48, .5, .52), paint) * (office ? .9 : 1.);
  if (!office) wall = mix(wall, vec3(.55, .42, .32), step(.7, paint));
  vec3 albedo; float faceLight;
  if (th == ty && r.y > 0.) { albedo = vec3(.72, .71, .68); faceLight = .35; }                     // ceiling
  else if (th == ty) { albedo = office ? mix(vec3(.22, .22, .23), vec3(.32, .3, .27), floorTone) : mix(vec3(.38, .25, .14), vec3(.5, .4, .3), floorTone); faceLight = 1.; } // floor
  else { albedo = wall; faceLight = .7; }
  // Furniture: a darker band to desk or sofa height along the walls, shelving on some back walls, a door.
  if (th != ty) {
    float band = 1. - step(.78, hv);
    albedo = mix(albedo, office ? vec3(.12, .12, .13) : vec3(.18, .14, .11), band * .8);
    if (th == tz && csHash(id, 43., 0.) < .4) albedo *= .6 + .4 * step(.5, fract(hu * 6.)) * step(hv, 2.1);
    if (th == tz && abs(hu - .2 - .6 * csHash(id, 44., 0.)) < .09 && hv < 2.1) albedo = vec3(.3, .22, .16);
  }
  // Light: a lamp at the ceiling's middle when lit, else the day coming in through the window and fading inward.
  vec3 lampAt = vec3(.5 * (box.x + box.z), box.w - .15, depth * .45);
  vec3 toL = lampAt - h; float dl = length(toL);
  vec3 lampLight = lamp * lit * (.003 / (1. + dl * dl * .08)) * mix(.6, 1., faceLight);
  vec3 dayLight = daylight * (.12 + .5 * exp(-hw / 2.5)) * faceLight;
  vec3 col = albedo * (lampLight + dayLight);
  // The lamp itself, seen on the ceiling.
  if (th == ty && r.y > 0.) col += lamp * lit * .02 * (office ? smoothstep(.45, .3, abs(fract(h.z / 1.8) - .5)) * step(abs(hu - .5), .4) : exp(-dot(h.xz - lampAt.xz, h.xz - lampAt.xz) / .08));
  return col;
}

// ---- a building's wall, by its style: 0 a curtain wall, 1 ribbon glass, 2 punched masonry.
// u: metres along the wall from its start, width: the wall's length, T: the way u grows (visitor's
// frame), face: a number for the wall, style: -1 to choose by the lot's hash, else the style.
CsMat csFacadeAt(vec3 p, vec3 d, vec3 n, vec3 T, float u, float width, float face, vec4 lot, int k, float t, int force) {
  vec3 rl = vec3(dot(d, T), d.z, -dot(d, n)); // the ray in (u, v, into the wall)
  vec3 sl = vec3(dot(uCsSun, T), uCsSun.z, dot(uCsSun, n)); // the sun, out of the wall
  float id = lot.x, height = max(lot.y, 3.), storeys = max(lot.z, 1.), z = p.z;
  float storey = storeys > 1.5 ? (height - 5.) / (storeys - 1.) : height, age = uCtLook[k].x;
  float px = t * uCsPixel / max(abs(dot(d, n)), .15); // metres a pixel covers on the wall
  float tall = smoothstep(25., 170., height), sty = csHash(id, 11., 0.);
  float pc = mix(.06, .72, tall) * (1. - .7 * age);
  int style = force >= 0 ? force : sty < pc ? 0 : sty < pc + .24 ? 1 : 2;
  bool office = uCtLook[k].y < .5 || style == 0;
  bool shop = CS_SHOPS[int(uCtLook[k].w)] > .5 && z < 5. && storeys > 1.5;
  // The storey: the ground floor is 5 m; above it, floors of storey metres.
  float fz = z < 5. ? z / 5. : (z - 5.) / storey, fl = z < 5. ? -1. : floor(fz), fy = fract(fz), sh = z < 5. ? 5. : storey;
  // Bays snapped to the wall so a wall ends with a whole pier.
  float module = style == 0 ? 1.5 : style == 1 ? mix(1.2, 1.8, csHash(id, 12., 0.)) : mix(3.1, 4.3, csHash(id, 12., 0.));
  if (shop) module = mix(4.5, 7.5, csHash(id, 13., 0.));
  float bays = max(1., floor(width / module + .5)), bay = width / bays, bx = u / bay, bi = floor(bx), fx = fract(bx);
  // The opening in the bay (share of bay, share of storey), its depth back from the face.
  vec4 open; float recess;
  if (shop) { open = vec4(.06, .08, .94, .74); recess = .25; }
  else if (style == 0) { float mull = .05 / bay, sp = mix(.9, 1.2, csHash(id, 14., 0.)) / sh; open = vec4(mull, sp, 1. - mull, 1. - .04 / sh); recess = .04; }
  else if (style == 1) { float sill = .9 / sh, head = min(.94, (.9 + mix(1.5, 2.1, csHash(id, 14., 0.))) / sh); open = vec4(.035 / bay * 2., sill, 1. - .035 / bay * 2., head); recess = .14; }
  else { float ww = min(.62, mix(1.1, 1.7, csHash(id, 14., 0.)) / bay), wh = min(.68, mix(1.45, 2.05, csHash(id, 15., 0.)) / sh); open = vec4(.5 - ww * .5, .3, .5 + ww * .5, .3 + wh); recess = mix(.16, .34, csHash(id, 16., 0.)); }
  if (z < 5. && !shop && style == 2) open.yw = vec2(.18, .18 + .5);
  // How much of the bay and the storey a pixel covers: past a period, the pattern gives way to its mean.
  float wsh = csFade(px / bay), wsv = csFade(px / sh), wfar = max(wsh, wsv);
  float inX = smoothstep(0., .5 * fwidth(fx) + 1e-4, fx - open.x) * smoothstep(0., .5 * fwidth(fx) + 1e-4, open.z - fx);
  float inY = smoothstep(0., .5 * fwidth(fy) + 1e-4, fy - open.y) * smoothstep(0., .5 * fwidth(fy) + 1e-4, open.w - fy);
  float inside = inX * inY, share = (open.z - open.x) * (open.w - open.y);
  // ---- the wall's own material
  float hue = csHash(id, 17., 0.), tone = .85 + .3 * csHash(id, 18., 0.);
  vec3 wallCol; float wallRough;
  if (style == 0) { wallCol = mix(vec3(.16, .17, .18), vec3(.42, .43, .44), step(.5, hue)); wallRough = .38; }
  else if (style == 1) { wallCol = mix(vec3(.4, .39, .36), vec3(.27, .28, .29), hue); wallRough = .82; }
  else {
    wallCol = hue < .3 ? vec3(.28, .15, .1) : hue < .55 ? vec3(.4, .36, .3) : hue < .8 ? vec3(.31, .3, .29) : vec3(.42, .39, .35);
    wallRough = .9;
  }
  wallCol *= tone;
  // Panels and courses: a tone a panel, larger steps far off.
  float panel = csHash(id, floor(u / mix(1.5, 3., hue)), fl + 300.) - .5;
  float macro = csFbm(vec3(u, z, id * 97.) / 9., px / 9.) - .5;
  wallCol *= 1. + panel * .1 * (1. - wfar) + macro * .22;
  // Wear by cause: streaks run down under every sill, a splashed and dirtier foot, soot from the top edge.
  float streakNoise = csFbm(vec3(u * 2.2, z * .18, id * 31.), px * 2.2);
  float underSill = step(open.x - .05, fx) * step(fx, open.z + .05) * (1. - step(open.y, fy)) * smoothstep(0., open.y, fy);
  float streak = (style == 2 ? .5 : .25) * underSill * smoothstep(.3, .7, streakNoise) * (.4 + .8 * age);
  float topSoot = smoothstep(height - 3. - 6. * streakNoise, height, z) * .35 * (.3 + age);
  float foot = (1. - smoothstep(.2, 1.6 + streakNoise, z)) * .35;
  // Run-off from the roof's edge: long vertical stains a metre or three wide, seen from far off as the wall's tone.
  float runoff = smoothstep(.5, .78, csFbm(vec3(u * .45, z * .035, id * 13.), max(px * .45, px * .035))) * (.25 + .5 * age) * smoothstep(0., 12., height - z + 12.);
  float dirt = clamp(mix(streak, (age * .5 + .2) * streakNoise * .5, wfar) + topSoot + foot + runoff * .6, 0., .85);
  wallCol *= 1. - dirt * .6;
  wallRough = min(1., wallRough + dirt * .2);
  // A masonry wall's string course at each floor, a lighter band a little proud of it.
  if (style == 2 && fl >= 0. && csHash(id, 25., 0.) < .6) wallCol = mix(wallCol, wallCol * 1.25 + .03, step(fy, .22 / sh) * (1. - wsv));
  CsMat mt = csMat(wallCol, wallRough, n);
  if (style == 0) mt.metal = step(.5, hue) * .9; // anodised frames and spandrel caps
  // A curtain wall's spandrel is glass too, opaque behind: the floor's slab and its insulation.
  float spandrel = style == 0 ? (1. - inY) * step(z, height - .6) : 0.;
  // ---- the window: glass at the back of a recess, traced as a box
  float lit = step(csHash(id, bi + 4096. * face, fl), csLitShare(k));
  // Offices are lit a floor's zone at a time (about fifteen metres of it), homes a window at a time.
  if (office && !shop) lit = step(csHash(id, floor(u / 15.) + 4096. * face, fl), csLitShare(k));
  if (shop) lit = step(csHash(id, bi, 77.), .8);
  vec3 lamp = office ? mix(vec3(1., .93, .84), vec3(.88, .94, 1.), csHash(id, 19., 0.)) : mix(vec3(1., .74, .46), vec3(1., .84, .64), csHash(id, bi, fl + 9.));
  vec3 glassTint = style == 0 ? (hue < .25 ? vec3(.5, .66, .7) : hue < .5 ? vec3(.46, .5, .52) : hue < .75 ? vec3(.62, .52, .4) : vec3(.72, .78, .78)) : vec3(.86, .9, .89);
  float glassF0 = style == 0 ? mix(.08, .22, csHash(id, 20., 0.)) : .04;
  vec3 daylight = csSkyUp() * .9 + csSunLight() * max(uCsSun.z, 0.) * .25;
  if (inside > 0. && wfar < .999) {
    // The ray enters the opening at (u, v) and travels into the recess.
    vec3 q = vec3(fx * bay, fy * sh, 0.), r = vec3(rl.x, rl.y, max(rl.z, 1e-3));
    vec4 o = vec4(open.x * bay, open.y * sh, open.z * bay, open.w * sh);
    float tb = recess / r.z;
    float tu = r.x > 0. ? (o.z - q.x) / r.x : r.x < 0. ? (o.x - q.x) / r.x : 1e9;
    float tv = r.y > 0. ? (o.w - q.y) / r.y : r.y < 0. ? (o.y - q.y) / r.y : 1e9;
    float th = min(min(tb, tu), tv);
    vec3 h = q + r * th;
    // Is the point lit by the sun, or in the shadow of the opening's edges?
    float sunIn = 0.;
    if (sl.z > 1e-3) { float to = h.z / sl.z; vec2 e = h.xy + sl.xy * to; float soft = .02 + .01 * to; sunIn = smoothstep(-soft, soft, min(min(e.x - o.x, o.z - e.x), min(e.y - o.y, o.w - e.y))); }
    CsMat win;
    if (th == tb) {
      // Glass, and behind it the room; a blind drawn part way on some.
      win = csMat(vec3(0.), .02, n);
      win.glass = 1.; win.f0 = glassF0; win.tint = glassTint;
      float blind = csHash(id, bi + 17., fl) < (office ? .35 : .5) ? mix(.15, .85, csHash(id, bi + 19., fl)) : 0.;
      float rv = (h.y - o.y) / (o.w - o.y);
      vec3 room = csRoom(vec3(h.x, h.y - o.y, 0.), r, vec4(o.x, -o.y + (fl < 0. ? 0. : 0.), o.z, sh - o.y), office ? mix(6., 12., csHash(id, 21., 0.)) : mix(3.5, 6., csHash(id, bi, fl + 21.)), id + bi * .0137 + fl * .00071, lit, lamp, daylight, office);
      if (rv > 1. - blind) room = (office ? vec3(.62, .62, .6) : mix(vec3(.7, .66, .58), vec3(.45, .3, .2), csHash(id, bi, fl + 23.))) * (daylight * .35 + lamp * lit * .001);
      if (shop) room = mix(room, lamp * lit * .003 * (.6 + .4 * csNoise(vec3(h.x * 2., h.y * 2., bi))), .7);
      win.behind = room * glassTint;
      // The window's own frame round the glass, a mullion down a wide one and a transom across a tall one.
      if (style != 0 && !shop) {
        float fw = .065, gu = h.x - o.x, gv = h.y - o.y, wu = o.z - o.x, wv = o.w - o.y;
        float frame = 1. - step(fw, gu) * step(fw, wu - gu) * step(fw, gv) * step(fw, wv - gv);
        if (wu > 1.25) frame = max(frame, step(abs(gu - wu * .5), fw * .6));
        if (style == 2 && wv > 1.6) frame = max(frame, step(abs(gv - wv * .72), fw * .6));
        if (frame > .5) { vec3 paint = csHash(id, 24., 0.) < .55 ? vec3(.62, .6, .56) : vec3(.07, .07, .075); win = csMat(paint * (1. - .25 * dirt), .55, n); win.sun = sunIn; }
      }
      // Glass is not quite flat: each pane tilts a little, so the reflections break pane by pane.
      float pane = csHash(id, bi * 7. + 3., fl + 5.), pane2 = csHash(id, bi * 7. + 4., fl + 5.);
      float bow = style == 0 ? .012 : .006;
      win.n = normalize(n + T * (pane - .5) * bow + vec3(0., 0., 1.) * (pane2 - .5) * bow);
      win.sun = sunIn;
    } else {
      // A reveal: a jamb, the sill (catching light and dirt) or the head (in shade).
      vec3 rn = th == tu ? (r.x > 0. ? -T : T) : th == tv && r.y > 0. ? vec3(0., 0., -1.) : vec3(0., 0., 1.);
      win = csMat(wallCol * (th == tv && r.y < 0. ? .85 : 1.), wallRough, rn);
      win.sun = sunIn;
      win.occl = .55;
      if (style == 0) win.metal = mt.metal;
    }
    // Blend at the opening's edge (a pixel can straddle it).
    mt.albedo = mix(mt.albedo, win.albedo, inside); mt.rough = mix(mt.rough, win.rough, inside); mt.metal = mix(mt.metal, win.metal, inside);
    mt.glass = win.glass * inside; mt.f0 = win.glass > 0. ? glassF0 : mt.f0; mt.tint = win.tint; mt.behind = win.behind;
    mt.n = inside > .5 ? win.n : n; mt.sun = mix(1., win.sun, inside); mt.occl = mix(1., win.occl, inside);
  }
  if (spandrel > 0. && wfar < .999) { mt.glass = max(mt.glass, spandrel); mt.behind = mix(mt.behind, daylight * .02 * glassTint, spandrel); mt.f0 = glassF0; mt.tint = glassTint; if (inside < .5) mt.n = normalize(n + T * (csHash(id, bi, fl + 50.) - .5) * .014); }
  // Far off, the wall is the mean of all this: its glass share, its rooms' light, its reveals' shade.
  if (wfar > 0.) {
    float gs = style == 0 ? .96 : share;
    // A room's light keeps its own pattern until the room itself is under a pixel, then its share.
    float roomW = style == 0 ? bay * 4. : bay, litFar = mix(lit, csLitShare(k), max(csFade(px / roomW), csFade(px / sh)));
    vec3 roomMean = (lamp * litFar * .0005 + daylight * .16) * glassTint;
    mt.albedo = mix(mt.albedo, wallCol * (1. - (style == 0 ? 0. : share)) * (1. - .12 * float(style == 2)), wfar);
    mt.glass = mix(mt.glass, gs, wfar); mt.f0 = style == 0 ? glassF0 : mix(mt.f0, .04, wfar); mt.tint = glassTint;
    mt.behind = mix(mt.behind, roomMean * (style == 0 ? (1. - (1. - share) * .9) : 1.), wfar);
    mt.n = normalize(mix(mt.n, n, wfar)); mt.sun = mix(mt.sun, 1. - .25 * share * float(style != 0), wfar); mt.occl = mix(mt.occl, 1. - .2 * share * float(style != 0), wfar);
  }
  return mt;
}
// A box's wall: its place along the wall from the box's rectangle in the district's grid frame.
CsMat csFacade(vec3 p, vec3 d, vec3 n, vec4 lot, vec4 rect, int k, float t) {
  vec4 m = uCtTurn[k];
  vec2 pg = vec2(m.x * p.x + m.y * p.y + uCtAt[k].x, m.z * p.x + m.w * p.y + uCtAt[k].y), ng = vec2(m.x * n.x + m.y * n.y, m.z * n.x + m.w * n.y);
  bool alongY = abs(ng.x) > abs(ng.y);
  float u = alongY ? pg.y - rect.y : pg.x - rect.x, width = max(alongY ? rect.w - rect.y : rect.z - rect.x, 1.);
  vec2 tg = alongY ? vec2(0., 1.) : vec2(1., 0.);
  return csFacadeAt(p, d, n, vec3(m.x * tg.x + m.z * tg.y, m.y * tg.x + m.w * tg.y, 0.), u, width, step(.5, abs(ng.x)), lot, k, t, -1);
}
// A megatower's tier: a curtain wall round its axis; its place along the wall is the arc.
CsMat csTowerWall(vec3 p, vec3 d, vec3 n, vec4 lot, vec4 rect, float t) {
  vec2 q = p.xy - rect.xy; float a = atan(q.y, q.x);
  return csFacadeAt(p, d, n, vec3(-n.y, n.x, 0.), (a + CS_PI) * rect.z, 2. * CS_PI * rect.z, rect.w, lot, 0, t, 0);
}
// A tier's top: a deck with its coping ring, plant and stains.
CsMat csTowerTop(vec3 p, vec3 n, vec4 rect, float t, vec3 d) {
  float r = length(p.xy - rect.xy), edge = rect.z - r, px = t * uCsPixel / max(abs(d.z), .15);
  vec3 col = vec3(.3, .3, .29) * (.8 + .4 * csFbm(vec3(p.xy * .05, rect.w), px * .05));
  col = mix(col, vec3(.4, .39, .37), 1. - smoothstep(1., 1.5 + px, edge));
  // Plant in rows on the broad decks: louvred housings, darker.
  vec2 c = fract(p.xy / 24.); col *= 1. - .35 * step(.15, c.x) * step(c.x, .55) * step(.2, c.y) * step(c.y, .7) * step(8., edge) * (1. - csFade(px / 24.));
  return csMat(col, .85, n);
}

// ---- a roof and what stands on it (roofs.js), and a block's solid or a bridge
CsMat csRoof(vec3 p, vec3 n, vec4 lot, vec4 rect, int k, float t, vec3 d) {
  vec4 m = uCtTurn[k];
  vec2 pg = vec2(m.x * p.x + m.y * p.y + uCtAt[k].x, m.z * p.x + m.w * p.y + uCtAt[k].y);
  float id = lot.x, px = t * uCsPixel / max(abs(d.z), .15), kind = csHash(id, 31., 0.);
  vec3 base = kind < .4 ? vec3(.13, .125, .12) : kind < .7 ? vec3(.3, .3, .29) : kind < .82 ? vec3(.52, .52, .5) : kind < .9 ? vec3(.07, .1, .05) : vec3(.24, .16, .12);
  float rough = kind < .7 ? .9 : .7;
  float edge = min(min(pg.x - rect.x, rect.z - pg.x), min(pg.y - rect.y, rect.w - pg.y));
  float coping = 1. - smoothstep(.35, .45 + px * .5, edge);
  float patchy = csFbm(vec3(pg * .25, id * 53.), px * .25);
  float stain = smoothstep(.55, .8, csFbm(vec3(pg * .08, id * 7.), px * .08));
  vec3 col = base * (.82 + .36 * patchy) * (1. - .35 * stain);
  col = mix(col, vec3(.38, .37, .35), coping);
  CsMat mt = csMat(col, rough, n);
  // Photovoltaic rows on some larger roofs: dark glass that glints.
  float big = step(14., min(rect.z - rect.x, rect.w - rect.y));
  if (kind > .2 && kind < .4 && big > .5 && edge > 2.5 && lot.w < lot.y + .1) {
    vec2 c = fract(pg / vec2(2.1, 1.25)); float cell = step(.06, c.x) * step(c.x, .96) * step(.12, c.y) * step(c.y, .88);
    float w = csFade(px / 1.25);
    float pv = mix(cell, .7, w);
    mt.albedo = mix(mt.albedo, vec3(.025, .03, .045), pv); mt.rough = mix(mt.rough, .12, pv); mt.f0 = mix(.04, .05, pv);
  }
  return mt;
}
CsMat csPlant(vec3 p, vec3 n, vec4 lot, vec4 rect, vec2 span, int k, float t, vec3 d) {
  vec4 m = uCtTurn[k];
  vec2 pg = vec2(m.x * p.x + m.y * p.y + uCtAt[k].x, m.z * p.x + m.w * p.y + uCtAt[k].y), ng = vec2(m.x * n.x + m.y * n.y, m.z * n.x + m.w * n.y);
  float id = lot.x + rect.x * .001, px = t * uCsPixel / max(abs(dot(d, n)), .15), h = span.y - span.x;
  bool mast = h > 12. && max(rect.z - rect.x, rect.w - rect.y) < 2.;
  vec3 col = mast ? vec3(.5, .5, .5) : mix(vec3(.4, .4, .38), vec3(.28, .29, .3), csHash(id, 33., 0.));
  CsMat mt = csMat(col, mast ? .45 : .6, n);
  if (mast) { mt.metal = .8; return mt; }
  if (n.z > .5) {
    // A unit's top: fan shrouds in a row.
    float wdt = rect.z - rect.x, dep = rect.w - rect.y;
    if (h < 4. && min(wdt, dep) > 1.6) { vec2 c = pg - rect.xy; float fan = min(wdt, dep) * .32; vec2 at = vec2(wdt < dep ? wdt * .5 : (floor(c.x / (fan * 2.4)) + .5) * fan * 2.4, wdt < dep ? (floor(c.y / (fan * 2.4)) + .5) * fan * 2.4 : dep * .5);
      float r = length(c - at) / fan; mt.albedo *= mix(1., .25 + .2 * step(.8, r), (1. - smoothstep(.95, 1.05, r)) * (1. - csFade(px / fan))); }
    mt.albedo *= .8;
    return mt;
  }
  // Walls of the plant: louvred panels, streaked below.
  float along = abs(ng.x) > abs(ng.y) ? pg.y : pg.x, z = p.z - span.x;
  float louvre = mix(step(.5, fract(z / .16)), .5, csFade(px / .16)) * step(.4, z) * step(z, h - .4) * step(.5, csHash(id, 34., 0.));
  mt.albedo *= 1. - .35 * louvre;
  mt.albedo *= 1. - .25 * (1. - smoothstep(0., .6, z)) - .2 * smoothstep(.5, .8, csFbm(vec3(along * 2., z * .3, id), px * 2.));
  return mt;
}
CsMat csSolid(vec3 p, vec3 n, float kind, int k, float t, vec3 d) {
  float px = t * uCsPixel / max(abs(dot(d, n)), .15);
  vec3 col = (kind > 1.5 ? vec3(.34, .34, .35) : vec3(.27, .265, .26)) * (.8 + .4 * csFbm(p * .1, px * .1));
  float sunk = max(0., -p.z);
  col *= .55 + .45 * exp(-sunk / 200.);
  CsMat mt = csMat(col, .85, n);
  if (n.z < .5) {
    // A level's lit strip and its lamp-lit windows, down a canyon's wall.
    float pitchL = max(uCtStack[k].x, 1.), fy = fract(-p.z / pitchL);
    mt.emit = vec3(1., .82, .62) * .003 * smoothstep(.03, 0., abs(fy - .04)) * step(.5, sunk);
    if (kind < 1.5) {
      vec4 m = uCtTurn[k]; vec2 pg = vec2(m.x * p.x + m.y * p.y + uCtAt[k].x, m.z * p.x + m.w * p.y + uCtAt[k].y), ng = vec2(m.x * n.x + m.y * n.y, m.z * n.x + m.w * n.y);
      float along = abs(ng.x) > abs(ng.y) ? pg.y : pg.x; vec2 c = vec2(along / 3.2, p.z / 3.4), fc = fract(c);
      float win = step(abs(fc.x - .5), .3) * step(abs(fc.y - .5), .28) * step(.5, sunk), w = csFade(max(px / 3.2, px / 3.4));
      float litW = step(csHash(.37, floor(c.x), floor(c.y)), .45);
      mt.emit += mix(win * litW, .3 * .28 * 4. * .45 * step(.5, sunk), w) * mix(vec3(1., .62, .26), vec3(.8, .9, 1.), csHash(.11, floor(c.x), floor(c.y))) * .006;
      mt.albedo *= 1. - .8 * mix(win, .3, w);
    }
  }
  return mt;
}

// ---- the light a material at p gets and gives toward the eye
// env: (sky view, street view, facing wall view); street: the street's light; wall: the facing wall's.
vec3 csLight(CsMat mt, vec3 p, vec3 v, float shadow, vec3 env, vec3 skyUp, vec3 street, vec3 wall, vec3 refl) {
  vec3 sun = csSunLight();
  vec3 n = mt.n;
  float nl = max(dot(n, uCsSun), 0.), nv = max(dot(n, v), 1e-3);
  vec3 diff = mt.albedo * (1. - mt.metal);
  vec3 spec0 = mix(vec3(mt.f0), mt.albedo, mt.metal);
  float F = csFresnel(nv, mt.f0);
  vec3 Fv = mix(vec3(F), mt.albedo, mt.metal);
  // The sun, through the canyon's own shadow (the walk) and the recess's (the facade).
  vec3 col = sun * shadow * mt.sun * nl * (diff * (1. - mt.glass) + spec0 * csGGX(n, v, uCsSun, mt.rough) * CS_PI * mix(1., 1., mt.glass));
  // The sky, the street and the facing wall, as much of each as the point sees (env sums to 1).
  vec3 amb = skyUp * env.x + street * env.y + wall * env.z;
  col += diff * (1. - mt.glass) * amb * mt.occl * (1. - F * .5);
  // What a surface mirrors: glass sharply, the rest by its roughness toward the light round it.
  float shine = (1. - mt.rough) * (1. - mt.rough);
  col += (1. - mt.glass) * Fv * mix(amb * .5, refl, shine) * mt.occl;
  col += mt.glass * (Fv * mt.tint * refl + (1. - F) * mt.behind);
  return col + mt.emit;
}

// ---- what a mirrored ray sees, cheaply: the neighbour's tone, its glass share, its lit windows
vec3 csCheap(vec3 p, vec3 n, vec4 lot, float kind, int k, float t, vec3 d) {
  vec3 sun = csSunLight(), skyUp = csSkyUp();
  if (kind > .5 && kind < 2.5) return vec3(.3) * (sun * max(dot(n, uCsSun), 0.) * .5 + skyUp * .6);
  float id = lot.x, hue = csHash(id, 17., 0.), sty = csHash(id, 11., 0.), height = max(lot.y, 3.);
  float pc = mix(.06, .72, smoothstep(25., 170., height)) * (1. - .7 * uCtLook[k].x);
  bool curtain = sty < pc, wallUp = n.z > .5;
  vec3 wall = wallUp ? vec3(.3) : curtain ? vec3(.2) : mix(vec3(.45, .32, .25), vec3(.55, .52, .48), hue);
  float glass = wallUp ? 0. : curtain ? .9 : .32;
  vec3 col = wall * (1. - glass) * (sun * max(dot(n, uCsSun), 0.) + skyUp * (wallUp ? 1. : .6));
  col += glass * (csSky(reflect(d, n)) * .15 + (vec3(1., .85, .65) * csLitShare(k) * .0008 + skyUp * .05));
  return col;
}

// ---- the street, the ground of an open block, a canyon's floor
// gp: the point in district k's grid frame; lo: its signed distance into its block (< 0 in the street).
vec3 csLampsAt(vec3 pf, vec2 gp, int k, vec3 v, float rough, out vec3 specOut) {
  // Lamps every 28 m down both sides of each street the point is in, 8 m up, 1 m in from the kerb.
  specOut = vec3(0.);
  vec4 grid = uCtGrid[k]; vec2 pitch = grid.xy + grid.z, cell = floor(gp / pitch), at = gp - cell * pitch;
  float wx0 = mod(cell.x, uCtRange[k].x) == 0. ? grid.w : grid.z, wx1 = mod(cell.x + 1., uCtRange[k].x) == 0. ? grid.w : grid.z;
  float wy0 = mod(cell.y, uCtRange[k].x) == 0. ? grid.w : grid.z, wy1 = mod(cell.y + 1., uCtRange[k].x) == 0. ? grid.w : grid.z;
  vec3 e = vec3(0.);
  for (int axis = 0; axis < 2; axis++) for (int side = 0; side < 2; side++) {
    float c = axis == 0 ? (side == 0 ? cell.x : cell.x + 1.) * pitch.x : (side == 0 ? cell.y : cell.y + 1.) * pitch.y;
    float w = axis == 0 ? (side == 0 ? wx0 : wx1) : (side == 0 ? wy0 : wy1);
    float across = axis == 0 ? gp.x : gp.y, along = axis == 0 ? gp.y : gp.x;
    if (abs(across - c) > w * .5 + 6.) continue;
    for (int row = 0; row < 2; row++) {
      float lx = c + (row == 0 ? -1. : 1.) * (w * .5 - 2.2), stagger = row == 0 ? 0. : 14.;
      float n0 = floor((along - stagger) / 28.);
      for (int j = -1; j <= 1; j++) {
        float ly = (n0 + float(j) + .5) * 28. + stagger;
        vec2 lg = axis == 0 ? vec2(lx, ly) : vec2(ly, lx);
        vec2 dl = lg - gp; float s2 = dot(dl, dl);
        float r2 = s2 + 64., inv = 1. / r2;
        e += vec3(8. * inv * sqrt(inv));
        // Its highlight on a wet street: the lamp as a point light through the street's roughness.
        vec4 m = uCtTurn[k];
        vec2 dv = vec2(m.x * dl.x + m.z * dl.y, m.y * dl.x + m.w * dl.y);
        vec3 l = normalize(vec3(dv, 8.));
        specOut += vec3(csGGX(vec3(0., 0., 1.), v, l, rough) * inv * l.z);
      }
    }
  }
  return e;
}

// The floor under the ray, where the walk met nothing first: the street, an open block, a canyon's floor, a shaft.
// Returns t (or -1) and sets the shading inputs.
// csFloorKind: 0 a district's ground, 1 a hub's basin, 2 a trench's floor, 3 a trench's wall; for the
// last three csFloorK is the hub's or the trench's slot and csFloorG the point in its own frame.
float csFloorT; int csFloorK; vec2 csFloorG; float csFloorShaft; vec3 csFloorN; float csFloorKind;
void csFloor(vec3 eye, vec3 d) {
  csFloorT = -1.; csFloorK = 0; csFloorG = vec2(0.); csFloorShaft = 0.; csFloorN = vec3(0., 0., 1.); csFloorKind = 0.;
  // The planet under the visitor: its sphere, for what lies past the near districts and for a high eye.
  vec3 C = vec3(0., 0., -uCfRadius), oc = eye - C;
  float b = dot(oc, d), c2 = dot(oc, oc) - uCfRadius * uCfRadius, disc = b * b - c2, tSphere = disc > 0. ? -b - sqrt(disc) : -1.;
  if (d.z >= 0. && tSphere <= 0.) return;
  vec3 p0 = d.z < 0. ? eye + d * (-eye.z / d.z) : eye + d * tSphere; float nearest = 1.e30; int gk = 0;
  bool near = false;
  for (int i = 0; i < ${count}; i++) { vec4 m = uCtTurn[i]; vec2 q = vec2(m.x * p0.x + m.y * p0.y + uCtAt[i].x, m.z * p0.x + m.w * p0.y + uCtAt[i].y); if (length(q) < uCtDirSize[i].w * .5) near = true; }
  if (!near || d.z >= 0.) { if (tSphere > 0.) { csFloorT = tSphere; csFloorKind = 4.; } return; }
  // A hub's basin: open ground at the surface round its megatower.
  for (int h = 0; h < ${HUB_SLOTS}; h++) {
    vec4 hb = uCtHubB[h];
    if (hb.x > 0. && length(p0.xy - uCtHub[h].xy) < hb.x) { csFloorT = -eye.z / d.z; csFloorK = h; csFloorG = p0.xy - uCtHub[h].xy; csFloorKind = 1.; return; }
  }
  // A trench: the ray goes in at the surface and meets a wall or the floor.
  for (int j = 0; j < ${TRENCH_SLOTS}; j++) {
    vec4 tw = uCtTrenchW[j];
    if (tw.x <= 0.) continue;
    vec4 tr = uCtTrench[j]; vec2 ab = tr.zw - tr.xy; float len = length(ab); vec2 dir = ab / len, nrm = vec2(-dir.y, dir.x);
    float along = dot(p0.xy - tr.xy, dir), across = dot(p0.xy - tr.xy, nrm);
    if (along < 0. || along > len || abs(across) >= tw.x) continue;
    float s0 = dot(eye.xy - tr.xy, nrm), ds = dot(d.xy, nrm), tTop = -eye.z / d.z, tFloor = -(eye.z + tw.y) / d.z;
    float tWall = abs(ds) > 1.e-9 ? ((ds > 0. ? tw.x : -tw.x) - s0) / ds : 1.e30;
    if (tWall > tTop && tWall < tFloor) { csFloorT = tWall; csFloorKind = 3.; csFloorN = vec3(-sign(ds) * nrm, 0.); }
    else { csFloorT = tFloor; csFloorKind = 2.; }
    vec3 pt = eye + d * csFloorT; csFloorG = vec2(dot(pt.xy - tr.xy, dir), dot(pt.xy - tr.xy, nrm)); csFloorK = j;
    return;
  }
  for (int i = 0; i < ${count}; i++) { vec4 m = uCtTurn[i]; vec2 q = vec2(m.x * p0.x + m.y * p0.y + uCtAt[i].x, m.z * p0.x + m.w * p0.y + uCtAt[i].y); float r = dot(q, q); if (r < nearest) { nearest = r; gk = i; } }
  vec4 m = uCtTurn[gk], st = uCtStack[gk];
  float tg = -(eye.z + st.x * st.y) / d.z;
  vec3 pf = eye + d * tg; vec2 gp = vec2(m.x * pf.x + m.y * pf.y + uCtAt[gk].x, m.z * pf.x + m.w * pf.y + uCtAt[gk].y);
  if (st.z > 0. && length(gp - uCtShaft[gk]) < st.z) {
    vec2 og = vec2(m.x * eye.x + m.y * eye.y + uCtAt[gk].x, m.z * eye.x + m.w * eye.y + uCtAt[gk].y) - uCtShaft[gk], dg = vec2(m.x * d.x + m.y * d.y, m.z * d.x + m.w * d.y);
    float A = dot(dg, dg), B = dot(og, dg), C = dot(og, og) - st.z * st.z, te = A > 1.e-9 ? (-B + sqrt(max(B * B - A * C, 0.))) / A : 1.e30;
    if (eye.z + d.z * te > -st.w) { tg = te; csFloorShaft = 1.; vec2 ng = -(og + dg * te) / st.z; csFloorN = vec3(m.x * ng.x + m.z * ng.y, m.y * ng.x + m.w * ng.y, 0.); }
    else { tg = -(eye.z + st.w) / d.z; csFloorShaft = 2.; }
    pf = eye + d * tg; gp = vec2(m.x * pf.x + m.y * pf.y + uCtAt[gk].x, m.z * pf.x + m.w * pf.y + uCtAt[gk].y);
  }
  csFloorT = tg; csFloorK = gk; csFloorG = gp;
}

float csWide(float n, int k) { return mod(n, uCtRange[k].x) == 0. ? uCtGrid[k].w : uCtGrid[k].z; }

// ---- the city past the near districts, on the planet's curve: each district its mean, drawn on its own
// street grid (the far twin, far.js), its blocks' roofs by tone, their cast shadows, their lights at night.
vec3 csFarGround(vec3 eye, vec3 d, float t) {
  vec3 p = eye + d * t, C = vec3(0., 0., -uCfRadius), up = normalize(p - C);
  vec3 dir = normalize(uCsEyeDir * uCfRadius + p.x * uCsE1 + p.y * uCsE2 + (p.z) * uCsEyeDir);
  CfDistrict r = cfDistrict(dir);
  // The sun as it stands over that place, not over the visitor: from orbit the day ends across the world.
  float el = dot(up, uCsSun), px = t * uCsPixel / max(dot(-d, up), .05), lampsOn = 1. - smoothstep(-.05, .12, el);
  vec3 sun = vec3(1., .985, .96) * 1.12 * csTrans(el), skyUp = csSkyUp() * clamp((el + .1) / (uCsSun.z + .1 + 1e-3), 0., 3.);
  // Past a district under a pixel, its band's mean; a district's own grid when it is larger.
  float wd = csFade(px / 4700.), tone = mix(cfTone(r), cfMeanTone(r), wd), sunN = max(el, 0.);
  vec3 albedo = vec3(tone * 1.05, tone, tone * .95);
  float lit = mix(cfLights(r, uCsLit.xy), cfMeanLights(r, uCsLit.xy), wd) * lampsOn, shade = 1.;
  if (r.on < .5 && CF_MEDIAN[r.kind] > 0. && wd < .999) {
    // Its street grid: the district's own angle and block, closed form (districts.js, streets.js).
    uint ph = cfStep(cfStart(), r.hid); ph = cfStep(ph, ${32}u);
    float angle = cfUnit(cfStep(ph, 2u)) * 1.5707963, q = dot(dir, r.centre);
    int bk = r.kind * 3 + int(ctMix(cfStep(ph, 1u)) % uint(CS_BLOCK_COUNT[r.kind]));
    vec2 blk = CS_BLOCKS[bk]; vec3 st = CS_STREETS[r.kind];
    vec2 xy = vec2(dot(dir, r.e1), dot(dir, r.e2)) / q * uCfRadius;
    vec2 g = vec2(xy.x * cos(angle) + xy.y * sin(angle), -xy.x * sin(angle) + xy.y * cos(angle));
    vec2 pitch = blk + st.x, cell = floor(g / pitch), at = g - cell * pitch;
    float wx0 = mod(cell.x, st.z) == 0. ? st.y : st.x, wx1 = mod(cell.x + 1., st.z) == 0. ? st.y : st.x;
    float wy0 = mod(cell.y, st.z) == 0. ? st.y : st.x, wy1 = mod(cell.y + 1., st.z) == 0. ? st.y : st.x;
    float lo = min(min(at.x - wx0 * .5, pitch.x - wx1 * .5 - at.x), min(at.y - wy0 * .5, pitch.y - wy1 * .5 - at.y));
    float bh = csHash(r.id, cell.x, cell.y), H = CF_MEDIAN[r.kind] * uCsRise * (.5 + bh);
    // Streets are asphalt and in shadow when the buildings toward the sun stand higher than the sun is steep.
    float street = 1. - smoothstep(-.5 - px * .5, .5 + px * .5, lo);
    vec2 sg = vec2(dot(uCsSun.xy, vec2(cos(angle), sin(angle))), dot(uCsSun.xy, vec2(-sin(angle), cos(angle))));
    float reach = el > .02 ? H / el * length(sg) : 1e4;
    vec2 back = at + normalize(sg + 1e-5) * min(reach, 60.);
    float shadowed = street * step(0., min(min(back.x - wx0 * .5, pitch.x - wx1 * .5 - back.x), min(back.y - wy0 * .5, pitch.y - wy1 * .5 - back.y)));
    vec3 roof = albedo * (.75 + .5 * bh) * mix(vec3(1.), vec3(1.08, .96, .88), step(.7, bh));
    albedo = mix(roof, vec3(.09, .09, .095), street);
    // Far off, the grid is its mean: a share of street, a share of roof, and the walls' shade between.
    float wfar = csFade(px / min(pitch.x, pitch.y));
    float streetShare = 1. - blk.x * blk.y / (pitch.x * pitch.y);
    albedo = mix(albedo, mix(vec3(tone * 1.05, tone, tone * .95), vec3(.09), streetShare) * .9, wfar);
    shade = mix(1. - shadowed, 1. - streetShare * clamp(H / max(el, .05) / pitch.x, 0., 1.) * .8, wfar);
    lit *= mix(.4 + 1.2 * step(.4, csHash(r.id, cell.x + 9., cell.y)) + 2. * street, 1., wfar);
  }
  // Inside a district, ground at the scale of a few blocks (yards, parks, a denser street); on its border,
  // the arterial; both read from 60 km, where a district alone would be one flat tile.
  float macro = csFbm(dir * uCfRadius / 900., px / 900.);
  albedo *= .82 + .36 * macro;
  float art = (1. - smoothstep(20., 20. + px, r.edge)) * step(r.on, .5);
  albedo = mix(albedo, vec3(.085, .085, .09), art * (1. - csFade(px / 40.)) + art * .5 * csFade(px / 40.) * clamp(40. / px, 0., 1.));
  lit *= 1. + 3. * art;
  vec3 col = albedo * (sun * sunN * shade + skyUp * .8) + vec3(1., .8, .58) * lit;
  return col;
}

// ---- the far city's relief: a coarse walk past the near districts, each block one box at a height
// hashed round its district's median, so the far city has a skyline. Steps grow with distance; a step
// finds its district through the far twin, kept while the lattice cell is the same.
float csFarTop; vec3 csFarN; float csFarKind; float csFarId; float csFarBlock;
float csFarBlockAt(vec3 p, CfDistrict r, out vec2 gg, out vec2 face) {
  // The height of the block under p (0 in a street or an open block); gg its place in the block, face its edge.
  vec3 dir = normalize(uCsEyeDir * (uCfRadius + p.z) + p.x * uCsE1 + p.y * uCsE2);
  uint ph = cfStep(cfStep(cfStart(), r.hid), ${32}u);
  float angle = cfUnit(cfStep(ph, 2u)) * 1.5707963, q = dot(dir, r.centre);
  int bk = r.kind * 3 + int(ctMix(cfStep(ph, 1u)) % uint(CS_BLOCK_COUNT[r.kind]));
  vec2 blk = CS_BLOCKS[bk]; vec3 st = CS_STREETS[r.kind];
  vec2 xy = vec2(dot(dir, r.e1), dot(dir, r.e2)) / q * uCfRadius;
  vec2 g = vec2(xy.x * cos(angle) + xy.y * sin(angle), -xy.x * sin(angle) + xy.y * cos(angle));
  vec2 pitch = blk + st.x, cell = floor(g / pitch), at = g - cell * pitch;
  float wx0 = mod(cell.x, st.z) == 0. ? st.y : st.x, wx1 = mod(cell.x + 1., st.z) == 0. ? st.y : st.x;
  float wy0 = mod(cell.y, st.z) == 0. ? st.y : st.x, wy1 = mod(cell.y + 1., st.z) == 0. ? st.y : st.x;
  vec4 e = vec4(at.x - wx0 * .5, pitch.x - wx1 * .5 - at.x, at.y - wy0 * .5, pitch.y - wy1 * .5 - at.y);
  float lo = min(min(e.x, e.y), min(e.z, e.w));
  float bh = csHash(r.id, cell.x, cell.y);
  csFarBlock = bh; gg = at;
  // The nearest edge, as a direction in the grid: for a wall's normal.
  face = e.x == lo ? vec2(-1., 0.) : e.y == lo ? vec2(1., 0.) : e.z == lo ? vec2(0., -1.) : vec2(0., 1.);
  face = vec2(face.x * cos(angle) - face.y * sin(angle), face.x * sin(angle) + face.y * cos(angle));
  if (lo <= 0. || csHash(r.id, cell.x + 7., cell.y) < .04) return 0.;
  return CF_MEDIAN[r.kind] * uCsRise * (.45 + 1.2 * bh * bh);
}
float csFarRelief(vec3 eye, vec3 d, float tEnd) {
  vec3 C = vec3(0., 0., -uCfRadius), oc = eye - C;
  float hmax = 420. * uCsRise, b = dot(oc, d), top = uCfRadius + hmax, c = dot(oc, oc) - top * top, disc = b * b - c;
  if (disc <= 0.) return -1.;
  float t = max(-b - sqrt(disc), 1.), tPrev = t;
  vec3 lastCell = vec3(-1.); CfDistrict r; bool have = false; float above = 1.;
  for (int n = 0; n < 160; n++) {
    if (t >= tEnd) break;
    vec3 p = eye + d * t; float alt = length(p - C) - uCfRadius;
    bool near = false;
    for (int i = 0; i < ${count}; i++) { vec4 m = uCtTurn[i]; vec2 q = vec2(m.x * p.x + m.y * p.y + uCtAt[i].x, m.z * p.x + m.w * p.y + uCtAt[i].y); if (length(q) < uCtDirSize[i].w * .5) near = true; }
    if (!near && alt < hmax) {
      vec3 dir = normalize(uCsEyeDir * (uCfRadius + p.z) + p.x * uCsE1 + p.y * uCsE2);
      vec3 cell = cfFace(dir, uCfNs * 32.); cell.yz = floor(cell.yz);
      if (!have || cell != lastCell) { r = cfDistrict(dir); lastCell = cell; have = true; }
      vec2 gg, face;
      float H = r.on < .5 ? csFarBlockAt(p, r, gg, face) : 0.;
      // A district's cell can hold a basin or a trench: the point itself must be in neither.
      if (alt < H && cfDistrict(dir).on > .5) H = 0.;
      if (alt < H) {
        // Back to where it went in, a few halvings.
        float a = tPrev, z = t;
        for (int k = 0; k < 5; k++) { float m = .5 * (a + z); vec3 pm = eye + d * m; vec2 g2, f2; float hm = csFarBlockAt(pm, r, g2, f2); if (length(pm - C) - uCfRadius < hm) z = m; else a = m; }
        vec3 ph = eye + d * z; vec2 g3, f3; float hh = csFarBlockAt(ph, r, g3, f3);
        float altH = length(ph - C) - uCfRadius;
        vec3 up = normalize(ph - C);
        // A roof when it came down through the top, else the wall of the nearest edge.
        vec3 planetN = altH > hh - 1.5 ? vec3(0.) : f3.x * r.e1 + f3.y * r.e2;
        vec3 vn = vec3(dot(planetN, uCsE1), dot(planetN, uCsE2), dot(planetN, uCsEyeDir));
        csFarN = altH > hh - 1.5 ? up : normalize(vn); csFarTop = hh; csFarKind = float(r.kind); csFarId = r.id;
        return z;
      }
    }
    tPrev = t;
    t += max(12., t * .006);
  }
  return -1.;
}
// A far building, lit: its walls a mean of the kind's facades and their windows, its roof a roof.
vec3 csFarBuilding(vec3 eye, vec3 d, float t) {
  vec3 p = eye + d * t, C = vec3(0., 0., -uCfRadius), up = normalize(p - C), n = csFarN;
  float el = dot(up, uCsSun), lampsOn = 1. - smoothstep(-.05, .12, el), bh = csFarBlock;
  vec3 sun = vec3(1., .985, .96) * 1.12 * csTrans(el), skyUp = csSkyUp() * clamp((el + .1) / (uCsSun.z + .1 + 1e-3), 0., 3.);
  int kind = int(csFarKind + .5);
  bool roof = dot(n, up) > .5;
  vec3 wall = bh < .3 ? vec3(.28, .16, .11) : bh < .6 ? vec3(.38, .35, .3) : bh < .85 ? vec3(.3, .3, .3) : vec3(.18, .2, .22);
  vec3 albedo = roof ? vec3(.2, .2, .19) * (.8 + .4 * bh) : wall * .8;
  float ln = max(dot(n, uCsSun), 0.);
  vec3 col = albedo * (sun * ln + skyUp * (roof ? 1. : .5) * (roof ? 1. : .5 + .5 * smoothstep(0., 60., csFarTop)));
  // Windows: their glass gives back the sky by day; by night the hour's share of them is lit.
  if (!roof) {
    float share = mix(uCsLit.y, uCsLit.x, CF_HOMES[kind]);
    col = mix(col, csSky(reflect(d, n)) * .12, .3) + vec3(1., .82, .6) * share * .3 * 5.e-4 * lampsOn;
  }
  return col;
}

// A hub's basin, a trench's floor or its wall.
vec3 csHubGround(vec3 eye, vec3 d, float t, out float shadowOut) {
  vec3 p = eye + d * t, v = -d, sun = csSunLight(), skyUp = csSkyUp(), n = vec3(0., 0., 1.);
  float px = t * uCsPixel / max(abs(d.z), .08), wet = uCsLit.z, lampsOn = 1. - smoothstep(-.05, .12, uCsSun.z);
  vec2 q = csFloorG;
  vec3 albedo, emit = vec3(0.); float seen = 1., lampE = 0., rough = .8, rim = 1.;
  if (csFloorKind < 1.5) {
    // Paving in rings round the tower, joints radial and round; lamps on rings every 60 m.
    float r = length(q), a = atan(q.y, q.x) * r;
    vec2 j = abs(fract(vec2(r / 3., a / 3.)) - .5);
    albedo = vec3(.36, .35, .33) * (.85 + .3 * csFbm(vec3(q * .3, 3.), px * .3)) * (1. - .25 * mix(smoothstep(.45, .5, max(j.x, j.y)), .08, csFade(px / 3.)));
    float ring = (fract(r / 60.) - .5) * 60., arc = (fract(a / 30.) - .5) * 30.;
    lampE = 8. / pow(ring * ring + arc * arc + 64., 1.5); rough = .7;
  } else {
    vec4 tw = uCtTrenchW[csFloorK];
    float half_ = tw.x, depth = tw.y, along = q.x, across = q.y;
    if (csFloorKind < 2.5) {
      // A motorway down the trench: lanes of 3.75 m, dashed, lamps down both sides every 40 m.
      albedo = vec3(.08, .08, .085) * (.78 + .44 * csFbm(vec3(q * .3, 9.), px * .3));
      float lane = abs(fract(across / 3.75 + .5) - .5) * 3.75, dash = step(lane, .08) * step(fract(along / 12.), .4);
      albedo = mix(albedo, vec3(.6, .6, .57), mix(dash, .02, csFade(px / 2.)));
      for (int side = 0; side < 2; side++) { float c = (side == 0 ? -1. : 1.) * (half_ - 6.), dx = across - c, dy = (fract(along / 40.) - .5) * 40.; lampE += 12. / pow(dx * dx + dy * dy + 144., 1.5); }
      seen = 2. * half_ / length(vec2(2. * half_, 2. * depth));
      // The sun reaches the floor only past the trench's rim.
      if (uCsSun.z > 0.) { vec4 tr = uCtTrench[csFloorK]; vec2 ab = normalize(tr.zw - tr.xy), nrm = vec2(-ab.y, ab.x); float off = across + dot(uCsSun.xy, nrm) * depth / uCsSun.z; rim = step(abs(off), half_); }
      rough = mix(.8, .25, wet);
    } else {
      // A trench's wall: concrete, each deck's lit strip every 30 m down it, windows in its face.
      n = csFloorN;
      float z = p.z, fy = fract(-z / 30.), win = step(abs(fract(along / 4.) - .5), .3) * step(abs(fract(z / 3.6) - .5), .28) * step(2., -z);
      albedo = vec3(.3, .29, .28) * (.8 + .4 * csFbm(vec3(along * .1, z * .1, 4.), px * .1));
      float w = csFade(max(px / 4., px / 3.6)), lit = step(csHash(tw.z, floor(along / 4.), floor(z / 3.6)), .4);
      emit = vec3(1., .82, .6) * (.003 * smoothstep(.03, 0., abs(fy - .04)) + .0007 * mix(win * lit, .25 * .4, w)) * step(1., -z);
      albedo *= 1. - .8 * mix(win, .25, w);
      vec3 wv = csWallView(z + depth, depth, 2. * half_); seen = wv.x;
      if (uCsSun.z > 0.) { vec4 tr = uCtTrench[csFloorK]; vec2 ab = normalize(tr.zw - tr.xy), nrm = vec2(-ab.y, ab.x); float off = across + dot(uCsSun.xy, nrm) * (-z) / uCsSun.z; rim = step(abs(off), half_ + .01); }
    }
  }
  albedo *= mix(1., .55, wet);
  float s = 1.;
  if (uCsSun.z > 0. && rim > 0.) { int keep = ctDistrict; s = ctHit(p + n * .05, uCsSun, 4000.) >= 0. ? 0. : 1.; ctDistrict = keep; }
  s *= rim; shadowOut = s;
  vec3 walls = vec3(.3, .29, .28) * (sun * max(uCsSun.z, 0.) * .35 + skyUp * .5);
  vec3 col = albedo * (sun * s * max(dot(n, uCsSun), 0.) + skyUp * seen + walls * (1. - seen));
  // The lamps are on at night, and by day where the floor sees little sky; LED, for the hubs are new.
  float on = max(lampsOn, 1. - smoothstep(.15, .35, seen));
  col += albedo * lampE * vec3(1., .88, .74) * 6.e-4 * on * 8.;
  return col + emit;
}

vec3 csGround(vec3 eye, vec3 d, float t, out float shadowOut) {
  if (csFloorKind > 3.5) { shadowOut = 1.; return csFarGround(eye, d, t); }
  if (csFloorKind > .5) return csHubGround(eye, d, t, shadowOut);
  int k = csFloorK; vec2 gp = csFloorG; vec3 p = eye + d * t, v = -d;
  float px = t * uCsPixel / max(abs(d.z), .08);
  bool inside = length(gp) < uCtDirSize[k].w * .5;
  float deep = max(0., -p.z), wet = uCsLit.z;
  vec4 grid = uCtGrid[k]; vec2 pitch = grid.xy + grid.z, cell = floor(gp / pitch), at = gp - cell * pitch;
  float wx0 = csWide(cell.x, k), wx1 = csWide(cell.x + 1., k), wy0 = csWide(cell.y, k), wy1 = csWide(cell.y + 1., k);
  float lx = min(at.x - wx0 * .5, pitch.x - wx1 * .5 - at.x), ly = min(at.y - wy0 * .5, pitch.y - wy1 * .5 - at.y), lo = min(lx, ly);
  vec2 a2 = cell - uCtRange[k].yz;
  float flags = 0.;
  if (a2.x >= 0. && a2.y >= 0. && a2.x < uCtDirSize[k].x && a2.y < uCtDirSize[k].y) flags = texelFetch(uCtDir, ivec2(a2) + ivec2(0, int(uCtDirSize[k].z)), 0).w;
  bool open = mod(flags, 2.) > .5, park = flags >= 4.;
  vec3 albedo; float rough, puddle = 0.;
  float grain = csFbm(vec3(gp * .35, 7.), px * .35), big = csFbm(vec3(gp * .03, 3.), px * .03);
  if (lo < 0.) {
    // The street: kerb, pavement with its joints, asphalt with its patches, wear down the lanes and paint.
    float pave = 3.2;
    float lxs = -lx, lys = -ly; // how far into the street on each axis
    // The pavement runs along the blocks; a junction is all road.
    bool walk = lx < 0. && ly >= 0. ? lxs < pave : ly < 0. && lx >= 0. ? lys < pave : false;
    if (walk) {
      vec2 j = abs(fract(gp / 1.5) - .5); float joint = mix(smoothstep(.47, .5, max(j.x, j.y)), .08, csFade(px / 1.5));
      albedo = vec3(.32, .31, .29) * (.85 + .3 * grain) * (1. - .3 * joint); rough = .85;
      float kerb = lx < 0. ? lxs : lys; albedo = mix(albedo, vec3(.42, .41, .39), smoothstep(pave - .35, pave - .2, kerb) * (1. - csFade(px / .3)));
    } else {
      albedo = vec3(.085, .085, .09) * (.78 + .44 * grain) * (.85 + .3 * big); rough = .8;
      // Paint: a dashed centre line on a wide street and stop lines and crossings at the junctions.
      float wAx = lx < 0. ? (at.x < pitch.x * .5 ? wx0 : wx1) : (at.y < pitch.y * .5 ? wy0 : wy1);
      float across = lx < 0. ? lxs : lys, along = lx < 0. ? gp.y : gp.x;
      float centre = step(abs(across - wAx * .5), .08) * step(.5, fract(along / 9.)) * step(14., wAx);
      float junction = lx < 0. && ly < 0. ? 1. : 0.;
      // Crossings: stripes across the street a little back from each junction.
      float cw = lx < 0. ? step(min(at.y - wy0 * .5, pitch.y - wy1 * .5 - at.y), 4.5) * step(1.2, min(at.y - wy0 * .5, pitch.y - wy1 * .5 - at.y)) : step(min(at.x - wx0 * .5, pitch.x - wx1 * .5 - at.x), 4.5) * step(1.2, min(at.x - wx0 * .5, pitch.x - wx1 * .5 - at.x));
      float stripes = cw * step(.5, fract(across / 1.1)) * step(pave + .5, across) * step(across, wAx - pave - .5);
      float paint = mix(max(centre * (1. - junction), stripes), .04, csFade(px / 1.));
      albedo = mix(albedo, vec3(.6, .6, .57) * (.7 + .3 * grain), paint * (1. - .35 * big));
      // Tyres polish the lanes and oil darkens their middles.
      float lane = fract(across / 3.5);
      albedo *= 1. - .12 * smoothstep(.3, .5, lane) * smoothstep(.7, .5, lane);
      puddle = smoothstep(.56, .64, csFbm(vec3(gp * .16, 11.), px * .16)) * smoothstep(.2, .9, wet);
    }
  } else if (open) {
    if (park) {
      // Grass and the canopy's shade, paths across.
      float canopy = smoothstep(.45, .62, csFbm(vec3(gp * .07, 21.), px * .07));
      albedo = mix(vec3(.07, .1, .04) * (.8 + .4 * grain), vec3(.03, .05, .025), canopy); rough = .95;
      vec2 c = abs(fract(gp / 40.) - .5) * 40.; albedo = mix(albedo, vec3(.3, .28, .25), step(min(c.x, c.y), 1.5) * (1. - canopy) * (1. - csFade(px / 3.)));
    } else {
      vec2 j = abs(fract(gp / 1.2) - .5); albedo = vec3(.36, .34, .31) * (.85 + .3 * grain) * (1. - .25 * mix(smoothstep(.46, .5, max(j.x, j.y)), .08, csFade(px / 1.2))); rough = .75;
    }
  } else { albedo = vec3(.2, .195, .19) * (.8 + .4 * grain); rough = .85; }
  if (!inside) { albedo = vec3(.14, .14, .145) * (.8 + .4 * big); rough = .85; }
  // Wet: porous ground darkens, water lies in the low places and turns to a mirror.
  albedo *= mix(1., .55, wet);
  rough = mix(rough, mix(.3, .04, puddle), wet);
  float s = 1.;
  if (inside && uCsSun.z > 0. && csFloorShaft < .5) { int keep = ctDistrict; s = ctHit(p + vec3(0., 0., .05), uCsSun, 2500.) >= 0. ? 0. : 1.; ctDistrict = keep; }
#ifdef CS_HEROES
  if (s > 0. && uCsSun.z > 0.) s *= csHeroShadow(p + vec3(0., 0., .05));
#endif
  shadowOut = s;
  vec3 sun = csSunLight(), skyUp = csSkyUp();
  // A canyon's floor sees a sliver of the sky (lights.js skyShare).
  float H = CS_MEDIAN[int(uCtLook[k].w)] * uCsRise * 1.1 + deep, Wd = lo < 0. ? grid.z : 40.;
  float seen = Wd / length(vec2(Wd, 2. * H));
  seen = mix(seen, 1., lo < 0. ? 0. : .5);
  if (!inside) seen = 1.;
  // The rest of what the floor sees is the canyon's walls, lit by the sun on one side and the sky on both.
  vec3 walls = vec3(.34, .32, .29) * (sun * max(uCsSun.z, 0.) * .45 + skyUp * .5);
  vec3 col = albedo * (sun * s * max(uCsSun.z, 0.) + skyUp * seen + walls * (1. - seen));
  // The lamps: pools by the inverse square, on at dusk, or by day down a deep canyon.
  float lampsOn = max(1. - smoothstep(-.05, .12, uCsSun.z), 1. - smoothstep(.06, .14, seen));
  vec3 lampSpec;
  vec3 lampE = inside ? csLampsAt(p, gp, k, v, max(rough, .04), lampSpec) : vec3(0.);
  vec3 lampCol = csLampColour(k) * 6.0e-4 * lampsOn;
  col += albedo * lampE * lampCol / 8. * 64.;
  col += lampSpec * lampCol * 64. * (.04 + .5 * wet) * 0.5;
  // Shops' light spilling onto the pavement at night.
  if (lo < 0. && lo > -4. && CS_SHOPS[int(uCtLook[k].w)] > .5) col += albedo * vec3(1., .78, .5) * 1.e-4 * exp(lo / 1.5) * lampsOn;
  // The far city, beyond the near districts: its mean tone and its mean light at night.
  if (!inside) col += vec3(1., .8, .58) * 4.e-5 * (.4 + 1.2 * smoothstep(.4, .7, csFbm(vec3(gp * .002, 5.), px * .002))) * lampsOn;
  // A shaft: a ring of light at every level down its wall, a dim floor.
  if (csFloorShaft > .5) {
    float pitchL = max(uCtStack[k].x, 1.), fy = fract(deep / pitchL);
    albedo = vec3(.16, .16, .17) * (.4 + .6 * exp(-deep / 500.));
    float ring = csFloorShaft < 1.5 ? smoothstep(.05, .0, abs(fy - .06)) * 1.4 + .25 * step(csHash(.5, floor(atan(gp.y - uCtShaft[k].y, gp.x - uCtShaft[k].x) * 40.), floor(deep / 4.)), .2) : .12;
    float shaftSeen = uCtStack[k].z * 2. / length(vec2(uCtStack[k].z * 2., 2. * deep));
    col = albedo * skyUp * shaftSeen + vec3(1., .56, .16) * ring * .002;
  }
  return col;
}

// ---- the mirror: a second walk along the reflected ray, shaded cheaply, through its own air
vec3 csMirror(vec3 p, vec3 r, float reach) {
  vec3 m = r;
  if (uCsMirror > .5) {
    int keepK = ctDistrict; vec4 keepLot = ctLot; float keepKind = ctKind; vec3 keepN = ctNormal; vec4 keepRect = ctRect; vec2 keepSpan = ctSpan;
    vec2 keepLanes = ctLanes;
    float t = ctHit(p, r, reach);
    vec3 col;
    if (t >= 0.) { col = csCheap(p + r * t, ctNormal, ctLot, ctKind, ctDistrict, t, r); col = csAir(col, p, r, t); }
    else if (r.z < 0.) { float tg = -p.z / r.z; col = csAir(vec3(.1) * (csSunLight() * max(uCsSun.z, 0.) * .5 + csSkyUp()), p, r, tg); }
    else col = csSky(r);
    ctDistrict = keepK; ctLot = keepLot; ctKind = keepKind; ctNormal = keepN; ctRect = keepRect; ctSpan = keepSpan; ctLanes = keepLanes;
    return col;
  }
  return r.z > 0. ? csSky(r) : csSkyUp() * .3;
}

// ---- a material at p in district k, lit: the sun through its shadow s, the sky, the street and the facing
// wall as much of each as it sees (env), what it mirrors (a second walk when mirror is set). H and W: the
// canyon's height and width there.
vec3 csLitIn(CsMat mt, vec3 p, vec3 d, float s, vec3 env, float H, float W, int k, bool mirror) {
  vec3 sun = csSunLight(), skyUp = csSkyUp();
  // The street's light and the facing wall's, as each is lit at this hour.
  float street = clamp(1. - H / max(W * tan(asin(clamp(uCsSun.z, 0., 1.))) + 1e-3, 1e-3), 0., 1.);
  vec3 streetL = vec3(.16, .155, .15) * mix(1., .55, uCsLit.z) * (sun * max(uCsSun.z, 0.) * (.25 + .5 * street) + skyUp * .5);
  vec3 wallL = vec3(.36, .34, .31) * (sun * max(uCsSun.z, 0.) * .35 + skyUp * .45) + vec3(1., .82, .6) * csLitShare(k) * .00014;
  // At night the street's lamps and the shops light the walls from below.
  float lampsOn = 1. - smoothstep(-.05, .12, uCsSun.z);
  streetL += csLampColour(k) * 2.e-5 * lampsOn * mix(1., 2.2, uCsLit.z);
  vec3 r = reflect(d, mt.n), refl = vec3(0.);
  if (mirror) refl = csMirror(p + mt.n * .1, r, 3000.);
  else refl = r.z > 0. ? csSky(r) * mix(.4, 1., env.x) : streetL;
  return csLight(mt, p, -d, s, env, skyUp, streetL, wallL, refl);
}

// ---- a ray from the eye through the city: what it meets, lit, through the air. dist: how far, or -1 for the sky.
// ---- what the walk met (ctHit), lit, before the air: a building's wall or roof, its plant, a block's
// solid, a bridge, a megatower. Astra's march calls this and puts its own air over it.
vec3 csBuilt(vec3 eye, vec3 d, float t, vec3 n, vec4 lot, vec4 rect, vec2 span, float kind, int k) {
  vec3 p = eye + d * t, v = -d;
  vec3 sun = csSunLight(), skyUp = csSkyUp();
  CsMat mt;
  bool wall = abs(n.z) < .5;
  if (kind > .5 && kind < 2.5) mt = csSolid(p, n, kind, k, t, d);
  else if (kind > 3.5 && wall) mt = csTowerWall(p, d, n, lot, rect, t);
  else if (kind > 3.5) mt = csTowerTop(p, n, rect, t, d);
  else if (kind > 2.5) mt = csPlant(p, n, lot, rect, span, k, t, d);
  else if (!wall) mt = csRoof(p, n, lot, rect, k, t, d);
  else mt = csFacade(p, d, n, lot, rect, k, t);
  // The sun's shadow: a second walk toward it.
  float nl = dot(mt.n, uCsSun), s = 0.;
  if (nl > 0. && uCsSun.z > 0. && mt.sun > .001) {
    vec3 q = p + n * .08; int keepK = ctDistrict; s = ctHit(q, uCsSun, 2500.) >= 0. ? 0. : 1.; ctDistrict = keepK;
#ifdef CS_HEROES
    if (s > 0.) s *= csHeroShadow(q);
#endif
  }
  // What the point sees round it: sky, street and the facing wall, by the canyon's height.
  float H = CS_MEDIAN[int(uCtLook[k].w)] * uCsRise * 1.15, W = uCtGrid[k].z;
  // A megatower stands alone in its basin: its walls see the sky over the city's roofs.
  if (kind > 3.5) { H = CS_MEDIAN[int(uCtLook[k].w)] * uCsRise; W = 1000.; }
  vec3 env = wall ? csWallView(p.z, H, W) : vec3(1., 0., 0.);
  if (kind > .5 && kind < 2.5) { float sky = uCtGrid[k].z / length(vec2(uCtGrid[k].z, 2. * max(-p.z, 0.) + H)); env = vec3(sky, .5 - .5 * sky, .5 - .5 * sky); }
  // Aviation lights: red at a mast's head after dark, slowly blinking.
  float lampsOn = 1. - smoothstep(-.05, .12, uCsSun.z);
  if (kind > 2.5 && span.y - span.x > 12. && p.z > span.y - 1.2) mt.emit += vec3(1., .05, .02) * .4 * lampsOn * step(.5, fract(uCsLit.w * .5 + lot.x * 7.));
  return csLitIn(mt, p, d, s, env, H, W, k, mt.glass > .02 || (mt.rough < .2 && !wall));
}

vec3 csShade(vec3 eye, vec3 d, out float dist) {
  ctLanes = vec2(0.);
  float reach = 14000.;
#ifdef CS_HEROES
  float th = csHeroDist();
  reach = min(reach, th);
#endif
  float t = ctHit(eye, d, reach);
  vec3 n = ctNormal; vec4 lot = ctLot, rect = ctRect; vec2 span = ctSpan; float kind = ctKind; int k = ctDistrict; vec2 lanes = ctLanes;
  csFloor(eye, d);
  float tg = csFloorT;
  vec3 col; dist = -1.;
  vec3 sun = csSunLight(), skyUp = csSkyUp();
  bool built = t >= 0. && (tg < 0. || t < tg);
#ifdef CS_HEROES
  bool hero = th < 1e8 && (t < 0. || th < t) && (tg <= 0. || th < tg);
  if (hero) built = false;
#else
  bool hero = false;
#endif
  // Past the near districts the far city stands up from its ground.
  float tf = !built && !hero && tg > 0. && csFloorKind > 3.5 ? csFarRelief(eye, d, tg) : -1.;
  if (built) {
    dist = t;
    col = csBuilt(eye, d, t, n, lot, rect, span, kind, k);
    col = csAir(col, eye, d, t);
#ifdef CS_HEROES
  } else if (hero) {
    dist = th;
    col = csAir(csHeroAt(eye, d, th), eye, d, th);
#endif
  } else if (tf > 0.) {
    dist = tf; col = csAir(csFarBuilding(eye, d, tf), eye, d, tf);
  } else if (tg > 0.) {
    dist = tg; vec3 p = eye + d * tg;
    float s;
    col = csGround(eye, d, tg, s);
    if (uCsLit.z > .05 && csFloorShaft < .5 && csFloorKind < .5 && length(csFloorG) < uCtDirSize[csFloorK].w * .5) {
      // A wet street mirrors what stands over it: sharp in the puddles, smeared where it is only damp.
      float F = csFresnel(max(-d.z, 0.), .02);
      vec3 r = reflect(d, vec3(0., 0., 1.));
      vec3 refl = csMirror(p + vec3(0., 0., .05), r, 2500.);
      vec2 gpp = csFloorG; float puddle = smoothstep(.56, .64, csFbm(vec3(gpp * .16, 11.), tg * uCsPixel / max(abs(d.z), .08) * .16));
      col += F * uCsLit.z * refl * mix(.35, 1., puddle);
    }
    col = csAir(col, eye, d, tg);
  } else { col = csSkyFrom(eye, d); }
  // The lanes passed on the way: white coming, red going (not over the far city).
  float dusk = 1. - .8 * clamp(uCsSun.z * 3., 0., 1.);
  if (tf <= 0.) col += (vec3(1., .95, .85) * lanes.x + vec3(1., .12, .05) * lanes.y) * .012 * dusk;
#ifdef CS_HEROES
  col = csHeroGlass(col, eye, d, dist);
#endif
  return col;
}
`;
