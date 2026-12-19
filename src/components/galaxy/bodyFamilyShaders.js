// The planets' families of ground for the surface shader (./bodyShaders.js):
// desert, ice, lush, city, lava, gas and moon, each a GLSL surface(P, s) that
// fills in albedo, relief, water, light of its own and clouds. Split out of
// ./bodyShaders.js to keep it in one read; the node renderer's twin is
// ./nodes/bodyFamilies.js.
//
//   FAMILIES[family] → the family's GLSL text

// ── The families: each a surface(P, s) filling in albedo, relief, water,
// light of its own, clouds. P is the point on the unit sphere in the
// planet's own frame; every gradient is with respect to P, in radii. ──

// Broken rock, for every family with bare ground: crags (the gaps between the
// two nearest of the points jittered in the 8 cells round p, so blocks with
// flat tops, bevelled edges and sharp crevices) and ridges (a ridged
// multifractal, the finer octave only on the crests of the coarser). Each
// tilts G where \`mask\` says the ground is rock, and is gone before it
// would alias.
const CRAG = /* glsl */ `
// .x f2 - f1, .yzw its gradient
vec4 crag(vec3 p) {
  vec3 base = floor(p - 0.5);
  float f1 = 9.0;
  float f2 = 9.0;
  vec3 g1 = vec3(0.0);
  vec3 g2 = vec3(0.0);
  for (int k = 0; k < 8; k++) {
    vec3 cell = base + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    vec3 dv = p - (cell + 0.5 + (hash33(cell) - 0.5) * 0.6);
    float d = length(dv);
    vec3 dir = dv / max(d, 1e-5);
    if (d < f1) {
      f2 = f1;
      g2 = g1;
      f1 = d;
      g1 = dir;
    } else if (d < f2) {
      f2 = d;
      g2 = dir;
    }
  }
  return vec4(f2 - f1, g2 - g1);
}
// crags at frequency f: the blocks' edges tilted by amp; returns the crevices between them, 0..1
float crags(vec3 P, float f, float amp, float mask, inout vec3 G) {
  float k = mask * fade(f * 2.0);
  if (k <= 0.0) return 0.0;
  vec4 c = crag(P * f + 4.7);
  if (c.x < 0.35) G += c.yzw * (amp * k);
  return (1.0 - smoothstep(0.0, 0.14, c.x)) * k;
}
void ridges(vec3 P, float f, float amp, float mask, inout vec3 G) {
  float k = mask * fade(f);
  if (k <= 0.0) return;
  vec4 a = noised2(P * f + 3.7);
  vec4 b = noised2(P * (f * 2.7) + 9.3);
  float ra = 1.0 - abs(a.x);
  float rb = 1.0 - abs(b.x);
  float fb = fade(f * 2.7);
  vec3 ga = 2.0 * ra * -sign(a.x) * a.yzw;
  vec3 gb = 2.0 * rb * -sign(b.x) * b.yzw;
  G += (ga * (1.0 + 0.5 * rb * rb * fb) + 1.35 * ra * ra * fb * gb) * (amp * k);
}
`;

// Deserts (Tatooine, Geonosis, and Mandalore's glassed crust): sand seas of
// sharp-crested dunes bent by the land, rock country terraced into mesas and
// cut by canyons, salt pans (or glass) in the low ground, craters, scars.
// pal: sand, sand2, rock, dark, salt, crest
// uP0 = (dunes, rock threshold, craters, salt), uP1 = (scars, dune frequency, canyons, mesas)
const DESERT = /* glsl */ `${CRAG}
uniform vec3 uDir;
void surface(vec3 P, inout Surf s) {
  float o = octs(2.2);
  vec4 b = fbmd(P * 2.2, o, 0.47);
  vec4 reg = fbmd(P * 1.3 + 5.3, min(o, 4.0), 0.5);
  float rocky = smoothstep(-0.07, 0.07, reg.x + b.x * 0.3 - uP0.y);
  float sand = 1.0 - rocky;
  // mesas: the rock country in flat-topped steps with cliffs between
  float x = b.x * 3.2 + 3.0;
  float st = clamp((fract(x) - 0.55) / 0.3, 0.0, 1.0);
  float terr = (floor(x) + st * st * (3.0 - 2.0 * st)) / 3.2 - 1.0;
  float dst = 6.0 * st * (1.0 - st) / 0.3;
  float hr = mix(b.x, terr, uP1.w);
  vec3 gr = b.yzw * 2.2 * mix(1.0, dst, uP1.w);
  // gullies and canyons cut through it (Beggar's Canyon), two sizes of crease
  vec4 n1 = noised2(P * 9.0 + vec3(b.x * 0.5) + 9.1);
  vec4 n2 = noised2(P * 31.0 + vec3(b.x) + 2.7);
  float k1 = max(0.08, gFoot * 9.0 * 2.5);
  float k2 = max(0.08, gFoot * 31.0 * 2.5);
  float r1 = 1.0 - abs(n1.x);
  float r2 = 1.0 - abs(n2.x);
  float a1 = min(1.0, 0.08 / k1);
  float a2 = min(1.0, 0.08 / k2) * 0.35 * fade(31.0 * 2.0);
  float can1 = smoothstep(1.0 - k1, 1.0 - k1 * 0.25, r1) * a1;
  float can2 = smoothstep(1.0 - k2, 1.0 - k2 * 0.25, r2) * a2;
  float cm = uP1.z * smoothstep(0.3, 0.8, rocky);
  float can = max(can1, can2) * cm;
  vec3 gcan = cm * (dss(1.0 - k1, 1.0 - k1 * 0.25, r1) * a1 * -sign(n1.x) * n1.yzw * 9.0 + dss(1.0 - k2, 1.0 - k2 * 0.25, r2) * a2 * -sign(n2.x) * n2.yzw * 31.0);
  // salt pans in the lowest sand
  float salt = uP0.w * smoothstep(-0.3, -0.42, b.x + reg.x * 0.2) * sand;
  float h = mix(b.x * 0.35, hr, rocky) - can * 0.5;
  vec3 g = (mix(b.yzw * 2.2 * 0.35, gr, rocky) - gcan * 0.12) * (1.0 - salt * 0.9);
  vec3 G = g * uBump;
  // dunes: crests across the sand seas, the wind's way, bent by the land,
  // in fields and chains with flat sand between. Two sets of crests at right
  // angles, each taking over round the other's poles (where its crests
  // would close into rings)
  float F = uP1.y;
  vec3 D2 = normalize(cross(uDir, vec3(0.3, 0.1, -0.95)));
  float wd = smoothstep(0.55, 0.85, abs(dot(P, uDir)));
  vec3 D = normalize(mix(uDir, D2, wd));
  float bend = 0.22 * reg.x + 0.05 * b.x;
  vec3 gbend = 0.22 * reg.yzw * 1.3 + 0.05 * b.yzw * 2.2;
  float phiA = F * (dot(P, uDir) + bend);
  float phiB = F * (dot(P, D2) + bend) + 0.37;
  float spA = fract(phiA);
  float spB = fract(phiB);
  float duneA = spA < 0.75 ? spA / 0.75 : (1.0 - spA) / 0.25;
  float duneB = spB < 0.75 ? spB / 0.75 : (1.0 - spB) / 0.25;
  vec3 gA = F * (uDir + gbend) * (spA < 0.75 ? 1.0 / 0.75 : -1.0 / 0.25);
  vec3 gB = F * (D2 + gbend) * (spB < 0.75 ? 1.0 / 0.75 : -1.0 / 0.25);
  float dune = mix(duneA, duneB, wd);
  vec3 gdune = mix(gA, gB, wd);
  float field = noise(P * F * 0.16 + 3.0) * 0.7 + noise(P * F * 0.05 + 7.0) * 0.5;
  float damp = uP0.x * sand * (1.0 - salt) * smoothstep(-0.25, 0.25, field + 0.1) * smoothstep(-0.5, 0.1, -reg.x - b.x * 0.3);
  float fd = fade(F * 3.0);
  G += gdune * (0.15 / F) * damp * fd;
  // and ripples on them, up close
  float phi2 = mix(phiA, phiB, step(0.5, wd)) * 9.0 + noise(P * 300.0) * 2.0;
  float sp2 = fract(phi2);
  G += D * F * 9.0 * (sp2 < 0.7 ? 1.0 / 0.7 : -1.0 / 0.3) * (0.04 / (F * 9.0)) * uP0.x * sand * (1.0 - salt) * fade(F * 12.0);
  // a second, finer band of sedimentary steps through the rock
  float x2 = hr * 11.0;
  float s2 = fract(x2);
  float bed = fade(48.0) * rocky;
  G += gr * uBump * (dss(0.62, 0.92, s2) - 1.0) * 0.45 * bed;
  // and the rock broken: sharp ridges, then crags, the sharpest where it's steep
  float firm = smoothstep(0.5, 0.95, rocky) * (1.0 - salt);
  float steep = smoothstep(0.02, 0.16, length(G - P * dot(G, P)));
  float broke = firm * (0.45 + 0.55 * steep);
  ridges(P, 5.0, 0.07, broke, G);
  float crev = crags(P, 22.0, 0.12, broke, G);
  crev = max(crev, crags(P, 70.0, 0.09, broke, G) * 0.8);
  #ifdef CRATERS
  vec4 c1 = craters(P * 6.0, 0.5 * uP0.z, 0.05 / 6.0);
  vec4 c2 = craters(P * 17.0 + 3.0, 0.45 * uP0.z, 0.05 / 17.0) * fade(17.0 * 3.0);
  G += c1.yzw * 6.0 + c2.yzw * 17.0;
  h += (c1.x + c2.x) * 30.0;
  #endif
  // colour: sand mottled paler and darker; rock in strata, darker down the cliffs and gullies
  float mott = fbm(P * 8.0 + 2.0, min(octs(8.0), 4.0));
  vec3 sandC = mix(SAND, SAND2, smoothstep(-0.4, 0.45, reg.x * 0.9 + mott * 0.7 + b.x * 0.4));
  sandC *= 1.0 + (dune - 0.6) * 0.3 * damp * fd;
  sandC = mix(sandC, CREST, smoothstep(0.1, 0.5, field) * damp * 0.25);
  float cliff = uP1.w * smoothstep(0.1, 0.6, st * (1.0 - st) * 4.0);
  vec3 rockC = mix(ROCK, DARK, clamp(cliff * 0.5 + 0.35 * (0.5 + 0.5 * sin(h * 24.0 + mott * 3.0)) - 0.12, 0.0, 1.0));
  rockC = mix(rockC, SAND2, smoothstep(0.2, 0.6, mott) * 0.35);
  rockC *= 0.88 + 0.24 * mott;
  rockC *= 1.0 + (smoothstep(0.62, 0.92, s2) - 0.5) * 0.16 * bed;
  vec3 alb = mix(sandC, rockC, rocky);
  // the talus heaped at the cliffs' feet, warmer and darker than the flats
  float apron = uP1.w * rocky * smoothstep(0.3, 0.53, fract(x)) * (1.0 - smoothstep(0.55, 0.64, fract(x)));
  alb = mix(alb, mix(ROCK, SAND2, 0.5) * vec3(0.95, 0.85, 0.76), apron * 0.5);
  alb *= 1.0 - crev * 0.28;
  alb = mix(alb, DARK * 0.85, can * 0.7);
  alb = mix(alb, SALT * (0.93 + 0.1 * mott), salt);
  // the salt crust, cracked into plates
  float plates = salt * fade(90.0);
  if (plates > 0.0) {
    float kp = max(0.06, gFoot * 90.0);
    float line = (1.0 - smoothstep(kp * 0.3, kp, crag(P * 45.0 + 8.3).x)) * (0.06 / kp);
    alb = mix(alb, DARK, line * plates * 0.4);
  }
  #ifdef CRATERS
  alb = mix(alb, DARK, clamp(-(c1.x * 6.0 + c2.x * 17.0) / 0.05, 0.0, 1.0) * 0.35);
  #endif
  #ifdef SCARS
  // where the bombs fell: a long dark gouge ploughed into the ground, a crater at its end
  vec3 sq = P * 9.0;
  vec3 base = floor(sq - 0.5);
  float scar = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 cell = base + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
    vec3 hh = hash33(cell + 41.0);
    if (hh.x > 0.3 * uP1.x) continue;
    vec3 c = cell + 0.5 + (hh - 0.5) * 0.4;
    vec3 e = normalize(hash33(cell + 77.0) - 0.5);
    vec3 dv = sq - c;
    float al = dot(dv, e);
    float ac = length(dv - e * al);
    float len = 0.2 + 0.25 * hh.y;
    float w0 = 0.012 + 0.03 * hh.z * clamp(1.0 + al / len, 0.0, 1.0);
    float w = max(w0, gFoot * 9.0 * 1.5);
    float gouge = (1.0 - smoothstep(w * 0.5, w, ac)) * smoothstep(-len, -len * 0.7, al) * step(al, 0.0) * (w0 / w);
    float r0 = 0.05 + 0.04 * hh.z;
    float rw = max(r0, gFoot * 9.0 * 1.5);
    float pit = (1.0 - smoothstep(rw * 0.6, rw, length(dv))) * (r0 / rw);
    scar = max(scar, max(gouge, pit));
  }
  alb = mix(alb, DARK * 0.55, scar * 0.9);
  #endif
  s.alb = alb;
  s.grad = G;
}`;

// Ice (Hoth): snow plains, blue glacial ice and crevasses, dark rock ranges.
// pal: snow, ice, rock, deep
// uP0 = (ice, mountains, crevasses, -)
const ICE = /* glsl */ `${CRAG}
uniform vec3 uDir;
void surface(vec3 P, inout Surf s) {
  float o = octs(2.4);
  vec4 b = fbmd(P * 2.4, o, 0.48);
  // mountain ranges: long spines along the crests of a ridged field
  vec4 r1 = noised2(P * 2.6 + 17.0);
  vec4 r2 = noised2(P * 5.3 + 4.0);
  float rv = (1.0 - abs(r1.x)) * 0.7 + (1.0 - abs(r2.x)) * 0.3;
  vec3 grv = -sign(r1.x) * r1.yzw * 2.6 * 0.7 - sign(r2.x) * r2.yzw * 5.3 * 0.3;
  float zone = smoothstep(-0.15, 0.25, noise(P * 1.4 + 8.0)) * uP0.y;
  float spine = smoothstep(0.7, 0.95, rv) * zone;
  float mtn = zone * smoothstep(0.55, 0.9, rv);
  float h = b.x * 0.35 + spine * 0.9;
  vec3 G = (b.yzw * 2.4 * 0.35 + grv * dss(0.7, 0.95, rv) * zone * 0.9) * uBump;
  float rock = smoothstep(0.3, 0.55, spine) * (0.55 + 0.45 * smoothstep(-0.2, 0.25, b.x));
  G += b.yzw * 2.4 * spine * 1.8 * uBump;
  // glaciers in the low ground, streaming along the wind
  vec3 sq = P * 6.0 - uDir * dot(P, uDir) * 4.5;
  float flow = fbm(sq + 4.0, min(octs(6.0), 5.0));
  float ice = uP0.x * smoothstep(0.05, -0.3, b.x + flow * 0.35) * (1.0 - rock);
  // crevasses: thin dark-blue cracks across the ice and the snow round the ranges
  vec4 cv = noised2(P * 38.0 + vec3(flow * 2.0));
  float kc = max(0.04, gFoot * 38.0 * 2.5);
  float crev = smoothstep(1.0 - kc, 1.0 - kc * 0.3, 1.0 - abs(cv.x)) * min(1.0, 0.04 / kc) * uP0.z * clamp(ice * 1.5 + mtn * 0.6, 0.0, 1.0);
  vec4 cv2 = noised(P * 160.0 + 3.0);
  crev = max(crev, smoothstep(0.96, 0.99, 1.0 - abs(cv2.x)) * fade(160.0 * 3.0) * uP0.z * clamp(ice * 1.5 + mtn, 0.0, 1.0));
  // sastrugi: wind ripples in the snow, up close
  float sp = fract(dot(P, uDir) * 420.0 + flow * 6.0);
  G += uDir * (sp < 0.75 ? 1.0 / 0.75 : -1.0 / 0.25) * 0.012 * fade(420.0 * 1.5) * (1.0 - rock);
  // drifts: the snow heaped and scoured, close up
  vec4 dr = noised2(P * 120.0 - uDir * dot(P, uDir) * 80.0 + 3.0);
  G += dr.yzw * 120.0 * 0.0007 * fade(120.0) * (1.0 - rock);
  // the bare peaks broken into ridges and crags; the snowfields left smooth
  ridges(P, 9.0, 0.07, rock, G);
  float crag1 = crags(P, 22.0, 0.11, rock, G);
  crag1 = max(crag1, crags(P, 70.0, 0.08, rock, G) * 0.8);
  float sparkle = noise(P * 700.0) * fade(700.0);
  vec3 snow = mix(SNOW * (0.93 + 0.07 * flow + 0.04 * sparkle), ICE, smoothstep(0.1, 0.7, -dr.x) * 0.3 * fade(120.0));
  vec3 alb = mix(snow, ICE, ice * (0.65 + 0.35 * smoothstep(-0.3, 0.3, flow)));
  alb = mix(alb, mix(ICE, DEEP, 0.3), smoothstep(0.1, 0.5, flow) * ice * 0.5);
  vec3 rockC = mix(ROCK, ROCK * 1.5, smoothstep(-0.3, 0.5, flow));
  // snow lies on the ledges, the rock shows on the steep faces
  float steep = smoothstep(0.08, 0.25, length(G - P * dot(G, P)));
  alb = mix(alb, rockC, rock * mix(0.6, 1.0, steep));
  alb = mix(alb, mix(SNOW, ROCK, 0.25), mtn * (1.0 - rock) * 0.5);
  alb *= 1.0 - crag1 * 0.3;
  alb = mix(alb, DEEP, crev * 0.85);
  s.alb = alb;
  s.grad = G;
}`;

// Living worlds (Endor, Yavin 4, Kashyyyk, Dagobah, Naboo, Scarif, Kamino,
// Lothal, Sorgan): oceans deep and shallow, coasts bent by a warp, forest and
// grassland by how wet it is, mountains, snow, polar caps; Scarif's island
// chains, Dagobah's pools and Sorgan's ponds, Yavin's and Lothal's rivers; a
// settled generated world's towns by night (LIGHTS).
// pal: deep, shallow, forest, grass, rock, snow, beach, murk
// uP0 = (sea level, forest, mountains, polar caps), uP1 = (island chains, swamp, rivers, scale)
const LUSH = /* glsl */ `${CRAG}
void surface(vec3 P, inout Surf s) {
  float F = uP1.w;
  float o = octs(F);
  vec3 wq = P * F * 0.45;
  vec3 warp = vec3(noise(wq + 1.7), noise(wq + 9.2), noise(wq + 4.4)) * 0.4;
  vec4 b = fbmd(P * F + warp, o, 0.5);
  float h = b.x;
  vec3 g = b.yzw * F;
  #ifdef ISLANDS
  // chains of islands strung along the crests of a ridged field
  vec4 ch = noised2(P * 3.2 + 3.3 + warp * 1.4);
  float chain = 1.0 - abs(ch.x);
  vec4 bead = noised2(P * 16.0 + warp * 2.0 + 1.0);
  h = h * 0.45 + uP1.x * ((chain * chain - 0.55) * 0.9 + 0.3 * bead.x * chain);
  g = g * 0.45 + uP1.x * (0.9 * 2.0 * chain * -sign(ch.x) * ch.yzw * 3.2 + 0.3 * chain * bead.yzw * 16.0);
  #endif
  float sea = uP0.x;
  float depth = sea - h;
  float cw = max(0.006, gFoot * length(g) * 1.2);
  float land = smoothstep(-cw, cw, -depth);
  float alt = max(-depth, 0.0);
  float moist = fbm(P * 3.7 + 11.0, min(o, 4.0));
  float detail = fbm(P * 40.0 + 2.0, min(octs(40.0), 4.0));
  // the land: forest where it's wet, grass or savanna where it isn't
  vec3 landC = mix(GRASS, FOREST, smoothstep(-0.2, 0.2, moist + uP0.y - 0.5 + detail * 0.15));
  landC *= 0.88 + 0.24 * detail;
  // seen from orbit, a forest isn't one green: deep stands darker and
  // bluer, clearings and ridges lighter, in patches bigger than the detail
  // above and smaller than the continents
  float mott = fbm(P * F * 3.0 + warp * 2.0 + 3.0, min(octs(F * 3.0), 5.0));
  float mott2 = noise(P * F * 14.0 + 7.0);
  float leafy = smoothstep(0.15, 0.6, uP0.y + moist * 0.3);
  float stand = smoothstep(-0.2, 0.35, mott + moist * 0.3 + mott2 * 0.15) * leafy;
  float clearing = smoothstep(0.1, 0.5, -mott - mott2 * 0.2) * leafy;
  landC = mix(landC, landC * vec3(0.55, 0.7, 0.62), stand * 0.75);
  landC = mix(landC, landC * vec3(1.3, 1.25, 0.9), clearing * 0.55);
  float canopy = noise(P * 1100.0) * fade(1100.0);
  landC *= 1.0 + canopy * 0.18;
  float rockK = smoothstep(0.16, 0.34, alt * uP0.z + detail * 0.04);
  landC = mix(landC, ROCK * (0.85 + 0.3 * detail), rockK);
  landC = mix(landC, SNOW, smoothstep(0.4, 0.5, alt * uP0.z + detail * 0.05));
  landC = mix(BEACH, landC, smoothstep(0.0, 0.025, alt));
  vec3 G = g * uBump * (0.15 + 0.85 * smoothstep(0.0, 0.1, alt)) * land;
  float wet = 1.0 - land;
  #ifdef RIVERS
  // rivers winding to the sea through the lowlands
  vec4 rv = noised2(P * 7.0 + warp * 2.0 + 21.0);
  float kr = max(0.025, gFoot * 7.0 * 2.5);
  float river = smoothstep(1.0 - kr, 1.0 - kr * 0.3, 1.0 - abs(rv.x)) * min(1.0, 0.025 / kr) * land * (1.0 - smoothstep(0.1, 0.3, alt)) * uP1.z;
  landC = mix(landC, SHALLOW * 0.7, river);
  wet = max(wet, river);
  #endif
  #ifdef SWAMP
  // Dagobah, Sorgan: the low ground all pools and channels of murky water
  float pz = noise(P * 30.0 + warp * 3.0) * 0.6 + noise(P * 110.0) * 0.4 * fade(110.0);
  float pool = smoothstep(0.05, 0.2, pz) * (1.0 - smoothstep(0.05, 0.25, alt)) * uP1.y * land;
  landC = mix(landC, MURK, pool);
  wet = max(wet, pool * 0.6);
  G *= 1.0 - pool;
  #endif
  // the mountains' bare rock broken into ridges and crags; snow, water and lowlands left smooth
  float bare = rockK * (1.0 - smoothstep(0.4, 0.5, alt * uP0.z + detail * 0.05)) * (1.0 - clamp(wet, 0.0, 1.0));
  ridges(P, 9.0, 0.07, bare, G);
  float crev = crags(P, 22.0, 0.11, bare, G);
  crev = max(crev, crags(P, 70.0, 0.08, bare, G) * 0.8);
  landC *= 1.0 - crev * 0.3;
  // the sea: shallow over the shelves, deep beyond
  float shelf = 0.06 + 0.25 * uP1.x;
  vec3 seaC = mix(SHALLOW, DEEP, smoothstep(0.0, shelf, depth));
  seaC = mix(seaC, DEEP * 0.8, smoothstep(shelf, shelf * 4.0, depth) * 0.6);
  // waves, up close
  vec4 wv = noised(P * 700.0 + vec3(uTime * 0.6, 0.0, uTime * 0.4));
  vec4 sw = noised(P * 90.0 + vec3(0.0, uTime * 0.05, uTime * 0.04));
  G += (wv.yzw * 700.0 * 0.000012 * fade(700.0) + sw.yzw * 90.0 * 0.00012 * fade(90.0)) * (1.0 - land);
  vec3 alb = mix(seaC, landC, land);
  // polar caps over land and sea alike
  float cap = smoothstep(1.0 - uP0.w - 0.02, 1.0 - uP0.w + 0.02, abs(P.y) + moist * 0.06 + detail * 0.02) * step(0.001, uP0.w);
  alb = mix(alb, SNOW, cap);
  wet *= 1.0 - cap;
  #ifdef LIGHTS
  // a settled world's towns by night (a generated one, lib/space/planetLook.js): the settled
  // countries a low noise picks, how much of the land its own; in them, towns clustered, thicker
  // along the coasts; up close, each a scatter of lit points, from further off their soft
  // average; warm and pale, on land only, coming on across the terminator; none on the caps
  float lit = 0.3 + 0.2 * hash13(vec3(3.0, 9.0, 1.0));
  float region = smoothstep(lit, lit + 0.35, fbm(P * 5.0 + warp * 2.0 + 51.0, min(o, 3.0)) * 0.5 + 0.5);
  float coast = 1.0 - smoothstep(0.0, 0.08, alt);
  float towns = smoothstep(0.45, 0.9, noise(P * 38.0 + 9.0) * 0.5 + 0.5);
  float dense = region * (0.15 + 0.85 * towns * towns) * (0.55 + 0.45 * coast);
  // (points at two sizes, each fading to its own mean as it gets finer than the pixel: a world
  // in the sky glows in its towns' soft shapes, one close below shows their lit streets)
  // (each the sum of two noises at sizes not a whole multiple apart, so no point sits on a grid)
  float d1 = mix(1.0, smoothstep(0.6, 0.78, (noise(P * 90.0 + 3.0) * 0.6 + noise(P * 137.0 + 11.0) * 0.4) * 0.5 + 0.5) / 0.3, fade(90.0));
  float d2 = mix(1.0, smoothstep(0.6, 0.75, (noise(P * 260.0 + 5.0) * 0.6 + noise(P * 391.0 + 7.0) * 0.4) * 0.5 + 0.5) / 0.3, fade(260.0));
  s.emit = vec3(1.0, 0.74, 0.45) * dense * d1 * d2 * land * land * (1.0 - cap) * (1.0 - smoothstep(0.1, 0.4, alt)) * gNight * gNight * 0.55;
  #endif
  s.alb = alb;
  s.grad = G;
  s.wet = wet;
}`;

// The city that covers a world (Coruscant): blocks, streets and avenues on a
// grid (laid on a cube's faces, so it's square everywhere), districts darker
// and lighter, plazas; at night the streets a web of light.
// pal: steel, brown, dark, plaza, warm, white
// uP0 = (lights, -, districts, plazas)
const CITY = /* glsl */ `
// blocks of frequency f raised between streets (street: their width, of a
// cell): .x the height 0..1, .yz its gradient in uv; id: the block's hash
vec3 blocks(vec2 uv, float f, float street, float seed, out float id) {
  vec2 q = uv * f;
  vec2 e = fract(q) - 0.5;
  id = hash13(vec3(floor(q), seed));
  vec2 ae = abs(e);
  float d = 0.5 - max(ae.x, ae.y);
  float tall = 0.25 + 0.75 * id * id;
  float hgt = smoothstep(0.0, street, d) * tall;
  vec2 gd = ae.x > ae.y ? vec2(-sign(e.x), 0.0) : vec2(0.0, -sign(e.y));
  return vec3(hgt, gd * dss(0.0, street, d) * tall * f);
}
// a grid's lines: 1 on a street, 0 on a block; their average when too fine to draw
float streets(vec3 b, float f, float street) {
  float line = 1.0 - smoothstep(0.0, 0.5, b.x / (0.25 + 0.75 * 0.5));
  return mix(line, 2.0 * street, smoothstep(0.25, 0.9, gFoot * f * 1.5));
}
void surface(vec3 P, inout Surf s) {
  // the grid's laid on a cube's faces: which face, its uv, which way u and v run
  vec3 a = abs(P);
  vec2 uv;
  vec3 U;
  vec3 V;
  float k;
  float face;
  if (a.x > a.y && a.x > a.z) { uv = P.yz / a.x; U = vec3(0.0, 1.0, 0.0); V = vec3(0.0, 0.0, 1.0); k = a.x; face = sign(P.x); }
  else if (a.y > a.z) { uv = P.xz / a.y; U = vec3(1.0, 0.0, 0.0); V = vec3(0.0, 0.0, 1.0); k = a.y; face = 3.0 + sign(P.y); }
  else { uv = P.xy / a.z; U = vec3(1.0, 0.0, 0.0); V = vec3(0.0, 1.0, 0.0); k = a.z; face = 6.0 + sign(P.z); }
  float o = octs(3.0);
  float dist = fbm(P * 3.0 + 7.0, min(o, 5.0));
  float dist2 = fbm(P * 11.0 + 1.0, min(octs(11.0), 4.0));
  // districts between the avenues, blocks between the streets, towers on the blocks
  float i1;
  float i2;
  float i3;
  float i4;
  vec3 b1 = blocks(uv, 9.0, 0.04, face, i1);
  vec3 b2 = blocks(uv, 70.0, 0.1, face + 10.0, i2);
  vec3 b3 = blocks(uv, 480.0, 0.16, face + 20.0, i3);
  vec3 b4 = blocks(uv, 2600.0, 0.22, face + 30.0, i4);
  float f2 = fade(70.0 * 1.4);
  float f3 = fade(480.0 * 1.4);
  float f4 = fade(2600.0 * 1.4);
  float av = streets(b1, 9.0, 0.04);
  float st = streets(b2, 70.0, 0.1);
  float bl = streets(b3, 480.0, 0.16);
  vec2 gu = b2.yz * 0.0016 * f2 + b3.yz * 0.0005 * f3 + b4.yz * 0.00008 * f4;
  vec3 G = (gu.x * U + gu.y * V) / k;
  // by day: steel and brown, districts darker and lighter, each block and tower its own tone
  vec3 alb = mix(STEEL, BROWN, smoothstep(-0.3, 0.3, dist2 + (i2 - 0.5) * 0.5 * f2));
  alb *= 0.85 + 0.3 * mix(0.5, i2, f2);
  alb *= 0.8 + 0.4 * mix(0.5, i3, f3);
  alb *= 0.9 + 0.2 * mix(0.5, i4, f4);
  alb = mix(alb, DARK, smoothstep(0.05, 0.35, dist) * uP0.z * 0.75);
  float plaza = step(i3, 0.02 * uP0.w) * step(0.5, i2) * f3;
  alb = mix(alb, PLAZA, plaza * 0.7);
  alb *= 1.0 - av * 0.3 - st * 0.25 - bl * 0.2;
  // by night: avenues and streets lit, windows in the towers, districts brighter and dimmer
  float dens = smoothstep(-0.25, 0.35, -dist + dist2 * 0.7);
  dens = dens * dens * (0.3 + 0.7 * smoothstep(-0.3, 0.3, noise(P * 24.0 + 3.0)));
  float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + i4 * 3.0) + i4 * 40.0);
  float artery = av * smoothstep(-0.2, 0.4, noise(P * 40.0 + 9.0)) * 1.3;
  float lights = artery + st * 1.0 * mix(0.6, step(0.25, i2), f2) + bl * 0.6 * mix(0.5, step(0.35, i3), f3);
  lights += mix(0.12, step(0.72, i4) * 1.4 * twinkle, f4) * (1.0 - bl);
  lights += plaza * 1.2;
  vec3 lc = mix(WARM, WHITE, smoothstep(0.2, 0.9, i2 * 0.6 + dist2 + 0.25));
  s.emit = lc * lights * dens * gNight * uP0.x;
  s.alb = alb;
  s.grad = G;
  s.wet = plaza * 0.15;
}`;

// Volcanic (Mustafar, Nevarro): black crust, rivers and lakes of lava
// glowing through it, the crust beside them lit red.
// pal: crust, ash, hot, lava, ember
// uP0 = (rivers, lakes, glow, pulse)
const LAVA = /* glsl */ `${CRAG}
void surface(vec3 P, inout Surf s) {
  float o = octs(2.6);
  vec4 b = fbmd(P * 2.6, o, 0.5);
  vec4 rough = noised(P * 260.0 + 5.0);
  vec3 G = b.yzw * 2.6 * uBump + rough.yzw * 260.0 * 0.00004 * fade(260.0);
  vec4 r1 = noised2(P * 4.0 + vec3(b.x * 0.7));
  vec4 r2 = noised2(P * 13.0 + vec3(b.x * 1.3) + 5.0);
  float k1 = max(0.03, gFoot * 4.0 * 3.0);
  float k2 = max(0.025, gFoot * 13.0 * 3.0);
  float v1 = 1.0 - abs(r1.x);
  float v2 = 1.0 - abs(r2.x);
  float riv = smoothstep(1.0 - k1, 1.0 - k1 * 0.3, v1) * min(1.0, 0.03 / k1);
  riv = max(riv, smoothstep(1.0 - k2, 1.0 - k2 * 0.3, v2) * min(1.0, 0.025 / k2) * smoothstep(0.6, 0.9, v1 + b.x * 0.3) * 0.9);
  riv *= uP0.x;
  float lake = smoothstep(-0.44, -0.5, b.x) * uP0.y;
  // and cracks in the crust glowing through, seen close
  vec4 r3 = noised2(P * 70.0 + vec3(b.x * 2.0) + 11.0);
  float k3 = max(0.04, gFoot * 70.0 * 3.0);
  float crack = smoothstep(1.0 - k3, 1.0 - k3 * 0.3, 1.0 - abs(r3.x)) * min(1.0, 0.04 / k3) * smoothstep(0.55, 0.9, v1 + b.x * 0.2) * 0.8;
  float lava = max(max(riv, lake), crack * uP0.x);
  // the lava's skin: crusted rafts drifting on it
  float skin = noise(P * 60.0 + vec3(uTime * 0.03, 0.0, uTime * 0.02)) * 0.5 + noise(P * 220.0 - vec3(uTime * 0.05)) * 0.5 * fade(220.0);
  // the crust between: basalt ridges and broken obsidian
  float cold = 1.0 - smoothstep(0.0, 0.3, lava);
  ridges(P, 9.0, 0.06, cold, G);
  float crev = crags(P, 22.0, 0.11, cold, G);
  crev = max(crev, crags(P, 70.0, 0.08, cold, G) * 0.8);
  float core = smoothstep(0.0, 0.7, lava) * (0.75 + 0.25 * skin);
  float pulse = 1.0 + uP0.w * 0.25 * sin(uTime * 1.3 + noise(P * 5.0) * 6.0);
  vec3 crust = mix(CRUST, ASH, smoothstep(-0.2, 0.5, fbm(P * 18.0 + 4.0, min(octs(18.0), 5.0)) + b.x * 0.3));
  float near = smoothstep(0.7, 0.96, v1) * uP0.x + smoothstep(-0.18, -0.3, b.x) * uP0.y;
  crust = mix(crust, EMBER * 0.4, clamp(near, 0.0, 1.0) * 0.28);
  s.alb = mix(crust * (1.0 - crev * 0.35), EMBER * 0.3, lava);
  s.emit = mix(LAVA, HOT, core * core) * lava * (1.9 + 1.2 * core) * pulse * uP0.z;
  s.emit += EMBER * clamp(near, 0.0, 1.0) * 0.1 * pulse * uP0.z;
  s.grad = G * (1.0 - lava);
}`;

// Gas giants (Yavin, Endor's giant, Bespin): bands at their own speeds,
// turbulent where they meet, a great storm. A generated giant wears more of
// its own (lib/space/planetLook.js), packed into its one spare param: a chain
// of white ovals along a band, a hexagonal jet round its north pole, and its
// bands' widths wandering. 0 on every canon giant, and at 0 nothing here moves.
// pal: a, b, c, d, e (the bands), storm
// uP0 = (bands, turbulence, flow, fine), uP1 = (storm size, storm latitude, storm longitude,
//   pack: ovals in the chain (0–5) + 10 × the pole's hexagon (0, 1) + 100 × the bands' wander (0–9))
const GAS = /* glsl */ `
vec3 bandCol(float x) {
  float v = clamp(0.5 + 0.26 * sin(x) + 0.16 * sin(x * 2.31 + 1.7) + 0.08 * sin(x * 5.13 + 0.3), 0.0, 0.999) * 4.0;
  int i = int(v);
  float t = smoothstep(0.15, 0.85, fract(v));
  return mix(uPal[i], uPal[i + 1], t);
}
void surface(vec3 P, inout Surf s) {
  float chains = mod(uP1.w, 10.0);
  float hexed = mod(floor(uP1.w / 10.0), 10.0);
  float wander = floor(uP1.w / 100.0) / 9.0;
  float lat = P.y;
  vec3 q = spinY(P, uTime * uP0.z * (0.6 + 0.4 * sin(lat * 9.0)));
  float sl = uP1.y;
  vec3 S = vec3(cos(sl) * cos(uP1.z), sin(sl), cos(sl) * sin(uP1.z));
  float storm = 0.0;
  if (uP1.x > 0.0) {
    q = whirl(q, S, uP1.x, 5.0);
    storm = exp(-(1.0 - dot(normalize(q), S)) / (uP1.x * 0.5));
  }
  float o = octs(4.0);
  vec3 sq = q * vec3(2.0, 10.0, 2.0);
  vec3 w = vec3(noise(sq + 4.0), noise(sq + 8.0), noise(sq * 1.3 + 2.0));
  float turb = fbm(q * vec3(3.0, 12.0, 3.0) + w * 0.9, min(o, 6.0));
  float x = q.y * uP0.x + turb * uP0.y;
  // (the bands' widths wandering: the latitude bent before they are laid, some broad, some narrow)
  if (wander > 0.0) x = (q.y + wander * (0.12 * sin(q.y * 7.3 + 1.1) + 0.06 * sin(q.y * 17.0 + 2.3))) * uP0.x + turb * uP0.y;
  vec3 alb = bandCol(x);
  vec4 fine = fbmd(q * vec3(9.0, 30.0, 9.0) + w * 1.5, max(o - 1.5, 1.0), 0.5);
  alb *= 1.0 + fine.x * 0.18 * uP0.w;
  // close to, the cloud tops billow
  vec4 puff = fbmd(q * 45.0 + w * 3.0 + vec3(0.0, uTime * 0.01, 0.0), clamp(octs(45.0), 1.0, uMaxOct - 3.0), 0.42);
  float fp = fade(45.0);
  alb *= 1.0 + puff.x * 0.3 * fp;
  alb = mix(alb, STORM, smoothstep(0.35, 0.9, storm) * (0.75 + 0.25 * fine.x));
  alb = mix(alb, alb * 0.75, smoothstep(0.2, 0.4, storm) * (1.0 - smoothstep(0.4, 0.6, storm)));
  vec3 pq = normalize(q);
  // a chain of white ovals one after another along a band of its own: each a bright core in a
  // soft halo a little darker than the band, stretched along the flow (twice as long as tall)
  if (chains > 0.0) {
    float cl = sl + (sl > 0.0 ? -0.35 : 0.35);
    for (int i = 0; i < 5; i++) {
      if (float(i) >= chains) break;
      float lon = uP1.z + 1.4 + float(i) * 0.55;
      vec3 Cc = vec3(cos(cl) * cos(lon), sin(cl), cos(cl) * sin(lon));
      vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), Cc));
      vec3 dv = pq - Cc;
      // (each oval its own: its size and its core's whiteness a seeded ±20 %, from its place in the chain)
      float hs = fract(float(i + 1) * 0.618034 + uP1.z * 0.1591549);
      float hb = fract(float(i + 1) * 0.7548777 + uP1.z * 0.2449);
      float k = 0.8 + 0.4 * hs;
      float de = dot(dv, east) / (0.12 * k);
      float dn = dot(dv, cross(Cc, east)) / (0.06 * k);
      float oval = exp(-(de * de + dn * dn));
      alb = mix(alb, alb * 0.8, smoothstep(0.08, 0.45, oval) * (1.0 - smoothstep(0.45, 0.75, oval)));
      alb = mix(alb, mix(BAND2, vec3(1.0), 0.36 + 0.18 * hb), smoothstep(0.5, 0.9, oval));
    }
  }
  // a hexagon round the north pole: a jet a few degrees wide, a tone darker than the cap, its
  // edges a pixel or so soft and its course six-sided; the cap inside it its own tone. Gone as
  // the jet gets finer than the pixel
  if (hexed > 0.0 && pq.y > 0.7) {
    float th = atan(pq.z, pq.x);
    float rr = length(pq.xz);
    float seg = mod(th + 0.5235988, 1.0471976) - 0.5235988;
    float rh = 0.31 / cos(seg);
    float aa = gFoot * 1.5;
    float pole = smoothstep(0.7, 0.8, pq.y) * fade(18.0);
    float jet = 1.0 - smoothstep(0.028 - aa, 0.028 + aa, abs(rr - rh));
    // inside it a round, calm vortex over the bands (their turbulence at the pole read as a stain):
    // its tone soft from the middle out, never the hexagon's edge; three slow arms winding in,
    // gone where they get finer than the pixel; a small dark eye
    float vort = 1.0 - smoothstep(0.18, 0.3, rr);
    float arms = (0.5 + 0.5 * sin(3.0 * th - 50.0 * rr)) * smoothstep(0.02, 0.07, rr) * (1.0 - smoothstep(0.3, 0.7, 50.0 * gFoot));
    float eye = 1.0 - smoothstep(0.012, 0.03 + aa, rr);
    alb = mix(alb, mix(BAND1, BAND3, 0.5) * (0.94 + 0.08 * fine.x), vort * 0.85 * pole);
    alb *= 1.0 + (arms - 0.5) * 0.22 * vort * pole;
    alb = mix(alb, alb * 0.6, eye * pole);
    alb = mix(alb, mix(alb, BAND4, 0.5), jet * 0.75 * pole);
  }
  s.alb = alb;
  s.grad = fine.yzw * vec3(9.0, 30.0, 9.0) * uBump + puff.yzw * 45.0 * 0.004 * fp;
}`;

// Moons: grey, ice, dust, rust; craters on craters, darker seas, cracks in the ice.
// A generated rock world or moon wears a face of its own on top
// (lib/space/planetLook.js): its craters bigger or smaller, a few young
// craters with bright rays, bands or terraces across it, its tint and its
// albedo spread over regions. Each of those is 0 on a look that doesn't
// ask (every canon moon), and at 0 the shader works out what it did.
// pal: base, dark, bright, crack
// uP0 = (craters, maria, cracks, crater size: log2 of how much bigger)
// uP1 = (rays, bands, tint spread, albedo spread)
const MOON = /* glsl */ `${CRAG}
void surface(vec3 P, inout Surf s) {
  float o = octs(2.0);
  vec4 b = fbmd(P * 2.0, o, 0.5);
  vec3 G = b.yzw * 2.0 * uBump;
  float d = uP0.x;
  // (exactly 1 when the look gives no size: the same craters as ever)
  float cf = uP0.w == 0.0 ? 1.0 : exp2(-uP0.w);
  vec4 c1 = craters(P * (3.0 * cf), 0.7 * d, 0.06 / 3.0);
  vec4 c2 = craters(P * (9.0 * cf) + 1.0, 0.6 * d, 0.05 / 9.0) * fade(9.0 * cf * 2.5);
  vec4 c3 = craters(P * (27.0 * cf) + 2.0, 0.5 * d, 0.05 / 27.0) * fade(27.0 * cf * 2.5);
  vec4 c4 = craters(P * (80.0 * cf) + 3.0, 0.5 * d, 0.05 / 80.0) * fade(80.0 * cf * 2.5);
  G += c1.yzw * (3.0 * cf) + c2.yzw * (9.0 * cf) + c3.yzw * (27.0 * cf) + c4.yzw * (80.0 * cf);
  float cr = c1.x / 0.02 + c2.x / (0.05 / 9.0) * 0.6 + c3.x / (0.05 / 27.0) * 0.4;
  float mar = smoothstep(0.05, -0.25, fbm(P * 1.6 + 3.0, min(o, 4.0))) * uP0.y;
  float mott = fbm(P * 12.0, min(octs(12.0), 4.0));
  // the highlands and the craters' rims broken rock; the seas left smooth
  float high = clamp(smoothstep(-0.05, 0.3, b.x) * 0.8 + cr, 0.0, 1.0) * (1.0 - mar);
  ridges(P, 9.0, 0.05, high, G);
  float crev = crags(P, 22.0, 0.11, high, G);
  crev = max(crev, crags(P, 70.0, 0.08, high, G) * 0.8);
  vec3 alb = mix(BASE, DARK, mar) * (0.9 + 0.2 * mott) * (1.0 - crev * 0.22);
  alb = mix(alb, BRIGHT, clamp(cr, 0.0, 1.0) * 0.35);
  alb *= 1.0 - clamp(-cr, 0.0, 1.0) * 0.15;
  vec4 ck = noised2(P * 5.0 + 2.0);
  float kk = max(0.018, gFoot * 5.0 * 2.5);
  float crack = smoothstep(1.0 - kk, 1.0 - kk * 0.3, 1.0 - abs(ck.x)) * min(1.0, 0.018 / kk);
  vec4 ck2 = noised2(P * 17.0 + 7.0);
  float kk2 = max(0.02, gFoot * 17.0 * 2.5);
  crack = max(crack, smoothstep(1.0 - kk2, 1.0 - kk2 * 0.3, 1.0 - abs(ck2.x)) * min(1.0, 0.02 / kk2) * 0.8);
  alb = mix(alb, CRACK, crack * uP0.z);
  // four young craters, bright, each its rays thrown out across the older ground: worked on the
  // sphere from its centre (a direction of its own), thin streaks fading out along the great circle
  // from it, the whole of one no wider than a fifth of the disc
  if (uP1.x > 0.0) {
    for (int i = 0; i < 4; i++) {
      vec3 h = hash33(vec3(float(i) * 13.0 + 5.0, 7.0, 3.0));
      vec3 C = normalize(h * 2.0 - 0.999);
      float cd = dot(P, C);
      float r = 0.024 + 0.016 * h.z;
      float reach = r * (4.0 + h.x);
      if (cd < cos(reach)) continue;
      float a = acos(min(cd, 1.0));
      vec3 t1 = normalize(cross(C, abs(C.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      vec3 Q = P - C * cd;
      // (the noise read round a wide circle, so its streaks are thin and have no seam where the angle wraps)
      float ang = atan(dot(Q, cross(C, t1)), dot(Q, t1));
      float streak = smoothstep(0.5, 0.8, noise(vec3(cos(ang) * 16.0, sin(ang) * 16.0, float(i) * 3.1)) * 0.5 + 0.5);
      float along = 1.0 - a / reach;
      float ray = streak * along * sqrt(along) * step(r, a);
      float halo = 1.0 - smoothstep(r * 0.7, r * 1.6, a);
      alb = mix(alb, mix(BRIGHT, vec3(1.0), 0.3) * 1.2, clamp(ray + halo * 0.8, 0.0, 1.0) * uP1.x);
    }
  }
  // strata or terraces across it, about an axis of its own: warped by a low noise, their spacing
  // wandering, each a tread a little lighter than the scarp below it, never stripes
  if (uP1.y > 0.0) {
    vec3 ax = normalize(hash33(vec3(31.0, 2.0, 9.0)) * 2.0 - 0.999);
    float t = dot(P, ax) * 5.0 + fbm(P * 1.4 + 4.0, min(o, 3.0)) * 1.6 + noise(P * 4.5 + 2.0) * 0.35;
    t += 0.4 * sin(t * 0.83 + 1.7);
    float f = fract(t);
    float tread = smoothstep(0.0, 0.35, f) * (1.0 - smoothstep(0.75, 1.0, f));
    alb *= mix(1.0, 0.85 + 0.26 * tread, uP1.y);
  }
  // its tint over regions in mineral hues only: rust and ochre one way, slate and blue-grey the
  // other, never green (a rock world's green is only ever its palette's, life's families' own)
  if (uP1.z > 0.0) {
    float m = noise(P * 1.3 + 17.0) * 0.7 + noise(P * 3.1 + 29.0) * 0.3;
    vec3 toward = m > 0.0 ? vec3(1.12, 0.98, 0.84) : vec3(0.92, 0.97, 1.08);
    alb *= mix(vec3(1.0), toward, min(1.0, abs(m) * 1.4) * uP1.z);
  }
  // and its albedo: whole regions brighter and darker
  if (uP1.w > 0.0) alb *= 1.0 + uP1.w * 0.8 * fbm(P * 1.1 + 23.0, min(o, 3.0));
  s.alb = alb;
  s.grad = G;
}`;

export const FAMILIES = { desert: DESERT, ice: ICE, lush: LUSH, city: CITY, lava: LAVA, gas: GAS, moon: MOON };
