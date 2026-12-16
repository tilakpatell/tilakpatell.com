// Snow as a material, for groundLook.js's ground where its scan is snow
// (Hoth, and the generated ice worlds that wear its look). Spliced in as the
// SNOW program, so no other ground's shader changes.
//
// What a snowfield does that a pale colour does not (photographs of real
// snowfields, sastrugi and spindrift: docs/superpowers/evidence/astra-snow/README.md):
//
//   - glints: snow is ice crystals, and the few faces turned just between the
//     sun and the eye flash. Each cell of the ground holds one crystal at a
//     random spot with a random tilt; the cells are anchored to the ground
//     (they twinkle as the eye or the sun moves, never as a pattern crawls)
//     and sized to the pixel, two sizes blended, so a glint is never smaller
//     than a pixel and does not shimmer at 4K or at 720p: the same picture
//     at every level, by the pixel's size, not by a switch. They take the
//     sun's light after its shadow (in shade, none), and a ship's lamps too.
//   - wind-carved relief close to: sastrugi (flat-topped ridges a few metres
//     long, along the wind, with sharp edges) and fine ripples across it,
//     in the light, each fading out by the size of the pixel before it
//     shimmers rather than by distance, so a 4K frame holds them further.
//   - ice's colour: light that goes into snow comes back out bluer, its red
//     absorbed by the ice on the way. Past the sun's terminator the lit
//     side's light wraps round, blue; and the troughs, packed and deeper,
//     are a little bluer than the crests. The snow's albedo itself is near
//     white, so the blue of its shade is the sky's light, and its sunlit
//     side is the sun's colour.
//   - snow lies on the rock: on the ground's own rock (the steep slopes),
//     the strata's ledges and the gentler faces hold snow; only the
//     steepest faces stay bare.
//
//   snowOf(site) → { strength, relief, translucency } or null (not a snow ground)
//   SNOW_PARS, SNOW_DIRECT, SNOW_COLOUR, SNOW_LEDGE, SNOW_NORMAL: the GLSL groundLook.js splices in

export function snowOf(site) {
  const g = site?.ground;
  if (!g || g.detail !== 'snow') return null;
  const p = g.palette ?? {};
  // (the glints' brightness against the sun's light: a crystal's flash is many times the snow's own)
  return { strength: 16 * (p.sparkle ?? 0.6), relief: p.snowRelief ?? 1, translucency: p.translucency ?? 0.55 };
}

// declarations: the glints' two cells, worked out once a pixel and read in the light's loop
export const SNOW_PARS = /* glsl */ `
#ifdef SNOW
uniform vec3 uSnow;
vec3 gSnowFacet0, gSnowFacet1;
float gSnowGlint0, gSnowGlint1;
vec2 gSnowTilt;
#endif
`;

// the light: three's own, then the ice's translucency and the glints, for every light that reaches the snow
export const SNOW_DIRECT = /* glsl */ `
#ifdef SNOW
void RE_Direct_Snow(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  // light into the ice comes out again past the terminator, its red taken on the way
  float wrap = max(0.0, (nl + 0.4) / 1.4 - max(nl, 0.0));
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(0.32, 0.64, 1.0) * wrap * uSnow.z * RECIPROCAL_PI;
  // a crystal's face turned halfway between the light and the eye flashes (a lobe of about 3 degrees)
  vec3 hv = normalize(directLight.direction + geometryViewDir);
  vec3 f0 = normalize((viewMatrix * vec4(gSnowFacet0, 0.0)).xyz);
  vec3 f1 = normalize((viewMatrix * vec4(gSnowFacet1, 0.0)).xyz);
  float g = gSnowGlint0 * exp((max(dot(hv, f0), 0.0) - 1.0) * 900.0) + gSnowGlint1 * exp((max(dot(hv, f1), 0.0) - 1.0) * 900.0);
  reflectedLight.directSpecular += directLight.color * g * uSnow.x * step(0.0, nl);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Snow
#endif
`;

// the colour stage (after the palette's colour, before the marks): the relief's height and slope, the
// troughs' blue, and the glints' cells, all from the pixel's own size on the ground
export const SNOW_COLOUR = /* glsl */ `
#ifdef SNOW
  {
    vec2 sq = vGround.xz;
    vec2 fwq = fwidth(sq);
    float foot = max(max(fwq.x, fwq.y), 1e-5);
    // the wind's frame: along it (sastrugi run this way) and across it
    vec2 wd = vec2(uRipple.z, uRipple.w);
    vec2 wp = vec2(-wd.y, wd.x);
    float flatS = smoothstep(0.42, 0.9, vGroundN.y);
    // three sizes of wind-carved relief, each fading by the pixel's size rather than by distance:
    // drifts (ridges tens of metres along the wind, a few across, a third of a metre high), sastrugi
    // (flat-topped, sharp-edged, about six metres along and under a metre across) and ripples across
    // the wind (a gentle windward face, a steep lee); their height (m) at three points for the slope
    float kD = (1.0 - smoothstep(0.12, 0.9, foot)) * flatS * uSnow.y;
    float kS = (1.0 - smoothstep(0.03, 0.3, foot)) * flatS * uSnow.y;
    float kR = (1.0 - smoothstep(0.008, 0.06, foot)) * flatS * uSnow.y;
    vec2 e = vec2(0.05, 0.0);
    vec3 hs;
    float lift = 0.0;
    for (int i = 0; i < 3; i++) {
      vec2 at = sq + (i == 1 ? e.xy : i == 2 ? e.yx : vec2(0.0));
      vec2 w = vec2(dot(at, wd), dot(at, wp));
      float d = smoothstep(0.38, 0.72, gTex(w / vec2(170.0, 13.0)).g) * 0.34;
      float n = gTex(w / vec2(52.0, 5.5)).g * 0.7 + gTex(w / vec2(17.0, 2.1)).b * 0.3;
      float s = smoothstep(0.5, 0.6, n) * 0.13;
      float ph = 6.2831853 * (w.x / 0.21 + gTex(w / vec2(3.1, 4.3)).a * 3.0);
      float r = (sin(ph) + 0.35 * sin(2.0 * ph)) * 0.005 * (1.0 - smoothstep(0.55, 0.65, n));
      hs[i] = d * kD + s * kS + r * kR;
      if (i == 0) lift = d / 0.34 * kD * 0.6 + s / 0.13 * kS * 0.4;
    }
    gSnowTilt = vec2(hs.y - hs.x, hs.z - hs.x) / e.x;
    // the troughs, packed and deeper, a little bluer than the crests
    c *= mix(vec3(1.0), vec3(0.92, 0.96, 1.0), (1.0 - lift) * max(kD, kS));
    // wind streaks: long bands of wind-packed snow along the wind, a shade greyer and bluer than the
    // fresh, the texture a snowfield keeps from the air (gone only where a pixel covers metres)
    vec2 ws = vec2(dot(sq, wd), dot(sq, wp));
    float streak = gTex(ws / vec2(420.0, 26.0)).b * 0.6 + gTex(ws / vec2(150.0, 9.0)).a * 0.4;
    c *= mix(vec3(1.0), vec3(0.9, 0.935, 0.97), smoothstep(0.5, 0.72, streak) * (1.0 - smoothstep(2.0, 8.0, foot)) * flatS);
    // the glints' cells: one crystal a cell at a random spot and tilt; cells at least three pixels
    // across, two sizes blended so none pops, anchored to the ground
    float lv = max(0.0, log2(foot * 3.0 / 0.01));
    float l0 = floor(lv);
    float lt = lv - l0;
    for (int k = 0; k < 2; k++) {
      float size = 0.01 * exp2(l0 + float(k));
      vec2 q = sq / size;
      vec2 id = floor(q) + float(k) * 157.0 + l0 * 311.0;
      vec2 spot = vec2(gHash(id + 1.7), gHash(id + 5.3)) * 0.6 + 0.2;
      float aa = foot / size;
      float pin = 1.0 - smoothstep(0.2 - aa, 0.2 + aa, length(fract(q) - spot));
      float held = step(0.5, gHash(id + 9.1));
      float tilt = sqrt(-2.0 * log(max(gHash(id + 13.9), 1e-4))) * 0.34;
      float az = 6.2831853 * gHash(id + 21.4);
      vec3 facet = normalize(vec3(cos(az) * sin(tilt), cos(tilt), sin(az) * sin(tilt)) + (normalize(vGroundN) - vec3(0.0, 1.0, 0.0)));
      float wgt = (k == 0 ? 1.0 - lt : lt) * pin * held * (1.0 - 0.7 * smoothstep(0.08, 1.5, foot));
      if (k == 0) { gSnowFacet0 = facet; gSnowGlint0 = wgt; } else { gSnowFacet1 = facet; gSnowGlint1 = wgt; }
    }
  }
#endif
`;

// after the rock's mask: snow on the strata's ledges and the gentler rock, the steepest faces bare
export const SNOW_LEDGE = /* glsl */ `
#ifdef SNOW
  {
    float bed = gTex(vec2(vGround.x * 0.0037 + vGround.z * 0.0029, vGround.y * 0.11)).g;
    float ledge = smoothstep(0.48, 0.62, bed + (nFine - 0.5) * 0.25) * (1.0 - smoothstep(uHeights.z + 0.22, uHeights.z + 0.42, slope));
    rock *= 1.0 - ledge;
  }
#endif
`;

// the relief stage: the sastrugi's and ripples' slope tilts the light
export const SNOW_NORMAL = /* glsl */ `
#ifdef SNOW
  normal = normalize(normal - (viewMatrix * vec4(gSnowTilt.x, 0.0, gSnowTilt.y, 0.0)).xyz);
#endif
`;
