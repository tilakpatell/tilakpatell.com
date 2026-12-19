// The nebula renderer's GLSL (./index.js makes the materials).
// One field, FIELD, is shared by the clouds and the sky's gas, so the
// wisps you fly through are the gas you saw from outside. A sample is
// taken in the map's axes (transpose(mat3(modelViewMatrix)) undoes the
// view's turn), which is why a cloud rolls with the stars and never with
// the camera. The light is emission and absorption, integrated per step
// (Beer–Lambert, step lengths in radii, so the picture doesn't depend on
// the step count or how far the cloud was pulled in). The steps are packed
// about the chord's middle, the ray's nearest point to the cloud's heart
// (rules.js's marchAt, Astra's spacing), and each is as long as the curve
// says, so they add up to the chord whatever their number. The gas stays
// under the bloom's threshold (look.js, 1.7); a young star may go over it.
//
// A near cloud is not marched in the frame's own pixels. index.js gives it
// a slot: a target of its own, the budget's share of the screen each way,
// which CLOUD_FRAG marches into when NEB_MARCH_PASS is defined; the frame's
// draw then reads the slot back (uMarch0, uMarch1) where the cloud's square
// is, and blends that over the scene as it blended the march. The far
// clouds, a few steps each and small on the screen, are marched in the
// frame as they were.

// the forms' numbers (rules.js's FORMS, as uniforms) and the field: the
// envelope is rules.js's envelope, line for line
import { MARCH_CORE, MARCH_NEWTON, MID_OUT, VORTEX } from './rules';
import { NURSERY } from './nursery';
import { SHAPE_GLSL } from './houdiniShapeMarch';
import { REACH_MID, REACH_SPAN, SHELL_GAPS, SHELL_SET, WAVES } from './outline';
import { ASTRA_SKY_LIGHT } from '../sky/astraLight';
import { NATURAL } from './tone';

// (exported: the sky's gas is marched by this same field, ../sky/gasPass.js)
export const FIELD = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uVolume;
uniform vec4 uForms[5];
uniform float uCore[5];
uniform float uTime;

// Living, never spinning (the owner's ask): the gas drifts through the
// cloud (its noise carried along a slow line, never turned) and the cloud
// swells and settles by a few per cent, each on its own beat, on the
// scene's clock, which stands still under reduced motion.
// A nebula's figure is a function of where in it a point is, and nothing else: its gas is still. It drifted (0.011 of
// the noise a second) and breathed (its reach 3.5 % in and out), so between two looks seconds apart its knots and gaps
// were not the same, and flown into it rearranged round the ship (the owner's flicker; the orchestrator, from the RTX
// 5090: "not the same cloud getting closer"). A real one does not change in a lifetime. (A spiral still turns: nebVortex.)
vec3 nebFlow(vec3 seed) { return 0.02 * sin(seed * 6.2832); }
float nebBreath(vec3 seed) { return 1.0; }
// The spirals (rules.js's vortex, form 3), the one form that turns: a point
// carried round its eye, the whole turning as one (so nothing smears however
// long it's watched) and twisted, the more the further in, so its gas lies
// along the arms; and how much of the gas an arm holds there (0.1 between
// the arms, 1 on one)
vec3 nebVortex(vec3 p) {
  float rho = length(p.xz) + 0.04;
  float a = ${VORTEX.spin.toFixed(4)} * 3.0 * uTime - 0.9 * log(rho);
  float c = cos(a), s = sin(a);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}
float nebArms(vec3 p, float rift) {
  // (the arms' pattern turns whole, at the spin a third of the way out; the gas sheared through it;
  // a rift's three and wound tighter)
  float th = atan(p.z, p.x) + ${VORTEX.wind.toFixed(4)} * (1.0 + 0.6 * rift) * log(length(p.xz) + 0.04) + ${VORTEX.spin.toFixed(4)} * 3.0 * uTime;
  float arm = 0.5 + 0.5 * cos((${VORTEX.arms.toFixed(1)} + rift) * th);
  return 0.1 + 0.9 * arm * arm;
}

// A cloud's own outline (outline.js's reachOf, line for line): how far its
// gas reaches toward p, a share of its bounding radius, from a few broad
// waves over the direction, their axes and phases from its seed.
float nebReach(vec3 p, vec3 seed) {
  float l2 = dot(p, p);
  if (l2 < 1e-16) return ${REACH_MID.toFixed(4)};
  vec3 d = p * inversesqrt(l2);
  vec3 s = 6.2831853 * seed;
  float sum = ${WAVES[0].weight.toFixed(4)} * sin(${WAVES[0].k.toFixed(4)} * dot(d, normalize(vec3(cos(s.x), .35, sin(s.x)))) + 1.7 * s.y)
            + ${WAVES[1].weight.toFixed(4)} * sin(${WAVES[1].k.toFixed(4)} * dot(d, normalize(vec3(.45, cos(s.y), sin(s.y)))) + 2.3 * s.z)
            + ${WAVES[2].weight.toFixed(4)} * sin(${WAVES[2].k.toFixed(4)} * dot(d, normalize(vec3(sin(s.z), cos(s.z), .6))) + 3.1 * s.x)
            + ${WAVES[3].weight.toFixed(4)} * sin(${WAVES[3].k.toFixed(4)} * dot(d, normalize(vec3(cos(s.x + s.y), sin(s.y + s.z), cos(s.z) + 1.2))) + s.y);
  return ${REACH_MID.toFixed(4)} + ${REACH_SPAN.toFixed(4)} * sum;
}
// A remnant's shell is broken: the blast wave ran into thinner and thicker
// gas each way, and swept up arcs with gaps between (the Veil's, the Cygnus
// Loop's), from a second set of the same waves (outline.js's shellArcs).
// (a seed's reach averaged over the sky: outline.js's reachMean)
float nebReachMean(vec3 seed) {
  vec3 s = 6.2831853 * seed;
  return ${REACH_MID.toFixed(4)} + ${REACH_SPAN.toFixed(4)} * (${(WAVES[0].weight * Math.sin(WAVES[0].k) / WAVES[0].k).toFixed(6)} * sin(1.7 * s.y) + ${(WAVES[1].weight * Math.sin(WAVES[1].k) / WAVES[1].k).toFixed(6)} * sin(2.3 * s.z) + ${(WAVES[2].weight * Math.sin(WAVES[2].k) / WAVES[2].k).toFixed(6)} * sin(3.1 * s.x) + ${(WAVES[3].weight * Math.sin(WAVES[3].k) / WAVES[3].k).toFixed(6)} * sin(s.y));
}
float nebArcs(vec3 p, vec3 seed) {
  vec3 turned = fract(seed.zxy + ${SHELL_GAPS.turn.toFixed(4)});
  return smoothstep(${SHELL_GAPS.from.toFixed(4)}, ${SHELL_GAPS.to.toFixed(4)}, nebReach(p, turned) - nebReachMean(turned));
}
// (and its sheets at their own depths: outline.js's shellSet)
float nebSet(vec3 p, vec3 seed) {
  vec3 turned = fract(seed.yzx + ${SHELL_SET.turn.toFixed(4)});
  return 1. + ${SHELL_SET.depth.toFixed(4)} * clamp((nebReach(p, turned) - nebReachMean(turned) - ${SHELL_SET.from.toFixed(4)}) / ${(SHELL_SET.to - SHELL_SET.from).toFixed(4)}, 0., 1.);
}

float nebEnvelope(int form, vec3 p) {
  vec4 f = uForms[form];
  float rho = length(vec3(p.x, p.y / f.w, p.z));
  if (rho >= 1.0) return 0.0;
  float rise = f.x < 0.0 ? 1.0 : smoothstep(f.x, f.y, rho);
  return (1.0 - smoothstep(f.y, f.z, rho)) * rise;
}

// the gas at p (radii, map axes): x its density, y the colour's mix,
// z its dust; fine adds a smaller tap where the cloud is near
vec3 nebField(int form, vec3 p, vec3 seed, float fine) {
  if (dot(p, p) >= 1.5) return vec3(0.0);
  float arms = 1.0;
  if (form >= 3) {
    arms = nebArms(p, float(form - 3));
    p = nebVortex(p);
  }
  vec3 flow = nebFlow(seed);
  vec2 n = texture(uVolume, p * 0.55 + seed + flow).rg;
  // the edge broken by the gas itself, so no cloud is a ball; breathing
  // (only ever drawn in, never out past the sphere that's marched: no hard rim)
  // (its own outline; a spiral's in its plane)
  float env = nebEnvelope(form, p * (form == 1 ? nebSet(p, seed) : 1.) * (1.04 + 0.4 * n.g) / (nebBreath(seed) * nebReach(form < 3 ? p : vec3(p.x, 0.0, p.z), seed)));
  if (form == 1) env *= nebArcs(p, seed);
  if (env <= 0.0) return vec3(0.0);
  float gas = smoothstep(0.35, 0.85, n.r);
  // filaments: the gas's ridges, sharper in a shell
  float ridge = 1.0 - abs(2.0 * texture(uVolume, p * 1.1 + seed.yzx + flow * 1.6).r - 1.0);
  gas *= mix(0.45, 1.25, ridge * ridge);
  if (fine > 0.0) gas *= mix(1.0, 0.55 + 0.9 * texture(uVolume, p * 2.6 + seed.zxy + flow * 2.4).r, fine);
  float dust = smoothstep(0.7, 0.85, n.g) * 0.8;
  return vec3(env * gas * arms, n.g, dust * env * arms);
}

// its colour at a sample: the first two mixed by the field, the third
// where the gas is thickest, the heart hotter by the form's core
vec3 nebColour(int form, vec3 p, vec3 f, vec3 c0, vec3 c1, vec3 c2) {
  vec3 c = mix(c0, c1, smoothstep(0.25, 0.75, f.y));
  c = mix(c, c2, smoothstep(0.55, 0.95, f.x));
  float heart = 1.0 - smoothstep(0.0, 0.45, length(p));
  return c * (1.0 + (uCore[form] - 1.0) * heart);
}

${NURSERY}
${ASTRA_SKY_LIGHT}
// (the gas as the eye takes it: tone.js's NATURAL, its light and its colour brought down, the cloud's shape kept)
vec4 nebNatural(vec4 c) {
  float y = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  return vec4(mix(vec3(y), c.rgb, ${NATURAL.sat.toFixed(3)}) * ${NATURAL.light.toFixed(3)}, c.a);
}
void nebSample(int form, vec3 p, vec3 seed, float detail, vec3 c0, vec3 c1, vec3 c2, out vec3 field, out vec3 colour) {
  #ifdef ASTRA_NURSERY
  if (form <= 2) {
    nebIonised(form, p, seed, c0, c1, c2, field, colour);
    #ifdef GAS_STEPS
    // The sky raises each density to a regional power (up to three).
    // Map the raw Astra volume to that pass's [0,1] range first, so
    // the brightest shell retains its filaments instead of clipping.
    field.x = field.x / (1. + field.x);
    float peak = max(colour.r, max(colour.g, colour.b));
    colour /= 1. + .55 * peak;
    #endif
    return;
  }
  #endif
  field = nebField(form, p, seed, detail);
  colour = nebColour(form, p, field, c0, c1, c2);
}

// interleaved gradient noise: the march's jitter, so too few steps read as
// grain, not as slices
float nebJitter(vec2 px) { return fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))); }
// where a sample at u (−1 … 1 over the chord) lies from the chord's middle,
// as a share of the half chord, and that curve's slope: rules.js's marchAt
// and marchSlope
float nebAt(float u) { return u * (${MARCH_CORE.toFixed(4)} + ${(1 - MARCH_CORE).toFixed(4)} * u * u); }
float nebSlope(float u) { return ${MARCH_CORE.toFixed(4)} + ${(3 * (1 - MARCH_CORE)).toFixed(4)} * u * u; }
`;

export const CLOUD_VERT = /* glsl */ `
#ifdef ASTRA_NURSERY
// (a star's dimming reads the gas between it and the eye, never its light)
#undef NEB_LIGHT_STEPS
${FIELD}
// Integrate extinction to the star, never through the gas behind it.
// Evaluate this per billboard corner as in Astra's point shader. Even a
// large diffraction halo has the same transmission across all its pixels.
vec3 nebStarTransmission(vec3 star, vec3 eye, vec4 key) {
  vec3 ray = eye - star;
  float dist = length(ray);
  float ds = min(dist, 2.) / float(NEB_STAR_STEPS);
  vec3 stepDir = ray * (ds / max(dist,.0001));
  float tau = 0.;
  for (int i=0; i<NEB_STAR_STEPS; i++) {
    vec3 field, unused;
    vec3 p = star + stepDir * (float(i)+.5);
    nebIonised(int(key.w+.5), p, key.xyz, vec3(0.), vec3(0.), vec3(0.), field, unused);
    tau += ds*(.54*field.x+3.4*field.z);
  }
  return exp(-tau*vec3(.65,.93,1.21)) * smoothstep(.005,.028,dist);
}
#endif
attribute vec3 aCentre;  // its middle less the camera, scaled (map axes)
attribute float aRadius; // scaled
attribute float aDist;   // its true distance
attribute float aDetail; // 0 far … 1 near
attribute float aKind;   // 0 cloud, 1 young star, 1.5 embedded, 2 ionising source
attribute vec3 aC0;
attribute vec3 aC1;
attribute vec3 aC2;
attribute vec4 aSeed;    // xyz the seed, w the form
attribute vec2 aSteps;   // x the steps; y a cloud's scale (under 1: pulled in), a star's size
attribute float aSlot;   // the target a near cloud is marched in (0, 1), or -1: marched in the frame
#ifdef NEB_SHAPE
attribute vec2 aBrick;  // the Houdini brick this cloud takes (houdiniShape.js), or -1, and its fill in this cloud (0: the bake's own)
varying vec2 vBrick;
#endif

uniform vec2 uViewport;
uniform float uScale;    // pixels a unit is at a distance of one

varying vec3 vView;
varying vec3 vCentre;
varying float vRadius;
varying float vDetail;
varying vec3 vC0;
varying vec3 vC1;
varying vec3 vC2;
varying vec4 vSeed;
varying float vSteps;
varying float vKind;
varying float vSlot;
varying vec2 vCorner;

void main() {
  vKind = aKind;
  vSlot = aSlot;
  #ifdef NEB_SHAPE
  vBrick = aBrick;
  #endif
  vC0 = aC0; vC1 = aC1; vC2 = aC2;
  vSeed = aSeed;
  vSteps = aSteps.x;
  vDetail = aDetail;
  vCorner = position.xy;
  vec3 c = (modelViewMatrix * vec4(aCentre, 1.0)).xyz;
  float unit = length(modelViewMatrix[0].xyz);
  float R = aRadius * unit;
  vCentre = c;
  vRadius = R;
  float near = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
  vec2 tanHalf = vec2(1.0 / projectionMatrix[0][0], 1.0 / projectionMatrix[1][1]);
  if (aKind > 0.5) {
    // a young star: a sprite at its place, sized as deepspace.js's sparks
    #ifdef ASTRA_NURSERY
    if (aKind > 1.25) vC0 *= nebStarTransmission(aC1, aC2, aSeed);
    #endif
    vec4 clip = projectionMatrix * vec4(c, 1.0);
    float px = clamp(aSteps.y * uScale / max(aDist, 0.1), 2.0, 30.0);
    if (aKind > 1.75) px = clamp(px * 4., 12., 112.);
    clip.xy += position.xy * px / uViewport * clip.w;
    vView = vec3(0.0);
    gl_Position = clip;
    return;
  }
  float D = length(c);
  if (D <= 1.02 * R) {
    // the camera in it (or at its skin): the whole screen, just past the near plane
    vec4 at = projectionMatrix * vec4(0.0, 0.0, -4.0 * near, 1.0);
    gl_Position = vec4(position.xy, at.z / at.w, 1.0);
    vView = vec3(position.xy * tanHalf, -1.0);
    return;
  }
  // a square facing the view that covers the sphere's silhouette, at its
  // front (or, pulled in past the far plane, at its middle: behind a day
  // landing's dome)
  vec3 dir = c / D;
  float plane = aSteps.y < 0.999 ? D : max(D - R, 4.0 * near);
  float h = plane * R / sqrt(D * D - R * R);
  vec3 ref = abs(dir.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(ref, dir));
  vec3 up = cross(dir, right);
  vec3 p = dir * plane + (right * position.x + up * position.y) * h;
  vView = p;
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;

const PAINT = /* glsl */ `
// From far off, a nebula is the painting the landmarks drew (landmarks.js's
// atlas, on main till lane 1): warped noise in its own colours, dark dust
// lanes across it, a few young stars, here painted per pixel on the plane
// through its middle square to the line of sight, in the map's upright
// axes (so it turns with the stars, never with the camera), and breathing
// a little on the scene's clock. Nearer, the volume takes over (CLOUD_FRAG).
float nebHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float nebNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(nebHash(i), nebHash(i + vec2(1.0, 0.0)), f.x), mix(nebHash(i + vec2(0.0, 1.0)), nebHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float nebFbm2(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 6; i++) {
    s += a * nebNoise2(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
// p in [-1, 1] across the cloud; returns premultiplied (light, dust's dimming)
vec4 nebPainted(vec2 p, vec3 c0, vec3 c1, vec3 c2, float cell) {
  float tt = uTime * 0.06 + cell;
  p += vec2(sin(p.y * 5.0 + tt) + sin(p.y * 2.3 - tt * 0.7), cos(p.x * 4.3 - tt * 0.8) + cos(p.x * 1.9 + tt * 0.5)) * 0.012;
  vec2 s = p * 2.2 + cell * 17.3;
  vec2 q = vec2(nebFbm2(s), nebFbm2(s + vec2(5.2, 1.3))) - 0.5;
  vec2 w = s + q * 2.4;
  float gas = nebFbm2(w);
  // its outline is its own, never a ball's (the owner's ask: on the sky a
  // far cloud read as a round bubble, its light still a quarter up where the
  // circle cut it): how far it reaches each way is a slow noise's, a half to
  // nearly the whole radius, so it has lobes and bays, and its light is gone
  // before the circle that bounds the drawing is reached
  float reach = 0.42 + 0.62 * nebFbm2(p * 1.25 + q * 0.8 + cell * 9.1);
  float rr = length(p + q * 0.45) / reach;
  float m = exp(-rr * rr * 1.5) * (1.0 - smoothstep(0.78, 1.0, length(p)));
  float body = smoothstep(0.22, 0.8, gas * (0.6 + 0.8 * m)) * m;
  float mixc = nebFbm2(w * 1.7 + 3.1);
  vec3 col = mix(c0, c1, smoothstep(0.35, 0.65, mixc));
  col = mix(col, c2, smoothstep(0.6, 0.85, nebFbm2(w * 2.3 + 8.0)) * 0.6);
  col = mix(col, vec3(dot(col, vec3(0.45))), body * body * 0.35);
  float dust = smoothstep(0.55, 0.78, nebFbm2(w * 3.1 + vec2(11.0, 4.0))) * m;
  vec3 light = col * body * 0.75 * (1.0 - dust * 0.8) + c0 * m * 0.05;
  // a few young stars in the thick of it
  float st = step(0.9985, nebHash(floor((p * 0.5 + 0.5) * 256.0) + cell * 91.0)) * body;
  light += vec3(1.4, 1.35, 1.25) * st;
  float glow = 0.94 + 0.06 * sin(uTime * 0.08 + cell * 4.1);
  // (the colours here are at full strength, brighter than the atlas's were: taken back to them)
  return vec4(light * glow * float(NEB_PAINT_LIGHT), dust * 0.9 * 0.6);
}

// A vortex far off (form 3: the two portals' spirals), painted as what it
// is, a flat disc seen from wherever you are: where the ray from the eye
// (o, d, in radii from its middle, the map's axes) crosses its plane, the
// arms wound round its eye (nebArms, turning), the gas along them, dust
// between, and a hot heart (c2) fading out to the arms' c0 and c1; seen
// edge on, thicker and brighter, as a disc of stars is
vec4 nebSpiral(vec3 o, vec3 d, vec3 c0, vec3 c1, vec3 c2, float cell, float rift, vec3 seed) {
  if (abs(d.y) < 1e-5) return vec4(0.0);
  float t = -o.y / d.y;
  if (t <= 0.0) return vec4(0.0);
  vec3 p = o + d * t;
  // (a rift lopsided, its edge wobbling as the show's portals' do)
  p.z *= 1.0 + 0.2 * rift;
  float ang = atan(p.z, p.x);
  float rho = length(p.xz) * (1.0 + rift * (0.05 * sin(ang * 3.0 + uTime * 0.4) + 0.03 * sin(ang * 7.0 - uTime * 0.7)));
  // (its own outline in its plane, as the volume's: outline.js's reachOf, no disc's rim)
  rho /= nebReach(vec3(p.x, 0.0, p.z), seed);
  if (rho >= 1.0) return vec4(0.0);
  vec3 q = nebVortex(p);
  float arms = nebArms(p, rift);
  vec2 s = q.xz * 3.2 + cell * 11.0;
  float gas = nebFbm2(s + vec2(nebFbm2(s * 1.7), nebFbm2(s * 1.7 + 4.1)) * 1.6) * 0.65 + nebFbm2(s * 3.7 + 2.3) * 0.35; // (and a finer tap: no brushstrokes)
  float fade = (1.0 - smoothstep(0.55, 1.0, rho)) * smoothstep(0.02, 0.09, rho);
  float lane = smoothstep(0.35, 0.75, nebFbm2(s * 2.4 + 7.0)) * (1.0 - arms) * 0.7;
  float body = arms * smoothstep(0.2, 0.75, gas) * fade;
  float heart = exp(-rho * rho * 48.0);
  vec3 col = mix(c0, c1, smoothstep(0.3, 0.8, gas * arms));
  col = mix(col, c2, heart);
  float tilt = clamp(1.0 / (abs(normalize(d).y) * 3.0 + 0.35), 1.0, 2.5);
  vec3 light = (col * body * 0.85 + c2 * heart * 1.4) * tilt;
  // where its stars are being born: pink knots strung along the arms
  float knot = smoothstep(0.78, 0.95, nebFbm2(s * 5.3 + 19.0)) * arms * fade * (1.0 - heart);
  light += vec3(1.0, 0.45, 0.6) * knot * 0.5;
  // its stars: thick along the arms, some brighter than the rest
  // (placed on its turn alone, not its twist, so each is a point, not a dash)
  float ra = ${VORTEX.spin.toFixed(4)} * 3.0 * uTime;
  vec2 sp = mat2(cos(ra), sin(ra), -sin(ra), cos(ra)) * p.xz;
  float h = nebHash(floor((sp * 0.5 + 0.5) * 520.0) + cell * 37.0);
  float st = step(0.991, h) * (0.4 + 2.6 * pow((h - 0.991) / 0.009, 3.0)) * (0.25 + arms) * fade;
  // (a rift's are the realities it walls in: every colour, not stars)
  vec3 hue = 0.6 + 0.4 * cos(6.2832 * (fract(h * 917.0) + vec3(0.0, 0.33, 0.67)));
  light += mix(vec3(1.2, 1.2, 1.15), hue * 1.6, rift) * st;
  // and its edge lit, the show's portal's bright rim
  light += c1 * rift * smoothstep(0.9, 0.96, rho) * (1.0 - smoothstep(0.96, 1.0, rho)) * 0.7;
  return vec4(light * float(NEB_PAINT_LIGHT), clamp(lane * fade + body * 0.25, 0.0, 0.8));
}
`;

export const CLOUD_FRAG = /* glsl */ `
uniform mat4 modelViewMatrix; // (three declares it in the vertex stage only)
uniform float uEmit;
uniform float uAbsorb;
${FIELD}
${PAINT}
${SHAPE_GLSL}
varying vec3 vView;
varying vec3 vCentre;
varying float vRadius;
varying float vDetail;
varying vec3 vC0;
varying vec3 vC1;
varying vec3 vC2;
varying vec4 vSeed;
varying float vSteps;
varying float vKind;
varying float vSlot;
varying vec2 vCorner;
#ifdef NEB_SHAPE
varying vec2 vBrick;
#endif
uniform float uStepCap; // the most steps this pass may take (a probe's capture takes fewer)
uniform float uGain;    // the eye's adaptation to the glow round it (1 far off, a half at a cloud's heart)
#ifdef NEB_MARCH_PASS
// The scene's depth (the frame target's), and the slot's own size: a slot's
// pixel covers several of the frame's, and its march ends at the farthest
// of them, so at a hull's edge the gas behind runs a slot's pixel over the
// hull (as all of it used to) and is never cut short against the sky.
uniform sampler2D uDepth;
uniform vec2 uNearFar;
uniform vec2 uSlotSize;
float nebSceneEnd(vec3 rd) {
  vec2 uv = gl_FragCoord.xy / uSlotSize;
  vec2 q = .25 / uSlotSize;
  float d = max(max(texture2D(uDepth, uv + vec2(-q.x, -q.y)).x, texture2D(uDepth, uv + vec2(q.x, -q.y)).x),
                max(texture2D(uDepth, uv + vec2(-q.x, q.y)).x, texture2D(uDepth, uv + vec2(q.x, q.y)).x));
  if (d >= 1.) return 1e30;
  float n = uNearFar.x, f = uNearFar.y;
  // (the view's depth from the buffer's, then along this ray)
  return n * f / max(f - d * (f - n), 1e-6) / max(-rd.z, 1e-4);
}
#else
uniform sampler2D uMarch0;
uniform sampler2D uMarch1;
uniform vec2 uMarchUsed0; // the texels of each slot its cloud was marched in (the pace's step marches it in a corner)
uniform vec2 uMarchUsed1;
uniform vec2 uViewport;
uniform float uSlots;   // 0 in a pass that has no slots (a probe's capture): every cloud marched in its pixels
#endif

const int MAX_STEPS = NEB_MAX_STEPS;
// (the painting's crossfade, in radii: rules.js's PAINT_IN and PAINT_OUT)
const float FAR_IN = NEB_FAR_IN;
const float FAR_OUT = NEB_FAR_OUT;

// The cloud marched through: o and dirMap the ray in radii, the map's axes;
// middle the chord's middle along the ray and reach half its length (the
// view's units); t0 and t1 where the march starts and ends (the chord's ends,
// or the eye inside it, or something in the cloud in the way).
// Returns the light, premultiplied, and how much of what is behind is hidden.
// (rules.js's marchStart: where on the curve a distance along the ray falls)
float nebUAt(float t, float middle, float reach) {
  float y = clamp((t - middle) / reach, -1., 1.);
  float u = y;
  for (int i = 0; i < ${MARCH_NEWTON}; i++) u -= (nebAt(u) - y) / nebSlope(u);
  return clamp(u, -1., 1.);
}
vec4 nebMarch(int form, vec3 o, vec3 dirMap, float middle, float reach, float t0, float t1) {
  float steps = max(min(floor(vSteps + .5), uStepCap), 1.);
  float u0 = nebUAt(t0, middle, reach);
  float u1 = t1 < middle + reach ? nebUAt(t1, middle, reach) : 1.;
  float du = (u1 - u0) / steps;
  float jitter = nebJitter(gl_FragCoord.xy);
  #ifdef ASTRA_NURSERY
  // Astra centres samples with a small dither. A full-step shift makes
  // its fine filaments sparkle as the viewer crosses a pixel boundary.
  if (form <= 2) jitter = .5 + .06 * (jitter - .5);
  #endif
  vec3 light = vec3(0.0);
  float trans = 1.0;
  float at = nebAt(u0);
  // (nursery.js's nebFront: each sample is told the front at the one before)
  nebBefore = 1e9;
  nebThreadWas = 1e9;
  #ifdef NEB_LIGHT_STEPS
  nebLitTurn = 0;
  #endif
  for (int i = 0; i < MAX_STEPS; i++) {
    if (float(i) >= steps || trans < 0.01) break;
    float u = u0 + du * float(i);
    float next = nebAt(u + du);
    // (the step's own length, in radii: the steps add up to the chord)
    float dtR = (next - at) * reach / vRadius;
    at = next;
    vec3 p = o + dirMap * (middle + reach * nebAt(u + du * jitter));
    vec3 f, c;
    nebSample(form, p, vSeed.xyz, vDetail, vC0, vC1, vC2, f, c);
    #ifdef ASTRA_NURSERY
    if (form <= 2) {
      nebBefore = f.y;
      nebThreadWas = nebThread;
    }
    #endif
    c *= uEmit;
    #ifdef ASTRA_NURSERY
    if (form <= 2) {
      // Astra's light, and the physics: ionised gas glows by its density
      // (recombination lines, optically thin) and hides all but nothing of
      // what is behind it (Astra's 0.27 a unit at full density, f.x being
      // half of it); the dust hides (Astra's 3.4). Each step's light is
      // given at its middle, behind half the step's own extinction. So from
      // inside a cloud its stars and the old sky show through the glowing
      // gas, dimmed where the dust is, as they do through Orion's.
      // (uAbsorb scales the glow alone: the same light as before where the
      // gas is thin, where the old coupled form agreed with this one)
      float ext = dtR * (3.4 * f.z + 0.54 * f.x);
      #ifdef NEB_SHAPE
      // (a Houdini brick in this cloud: the step cut finer where its columns are, the gas here spread evenly over the pieces)
      // (which brick, if any, is index.js's to say: houdiniShape.js's brickOf)
      int brick = int(floor(vBrick.x + .5));
      if (brick >= 0 && nebShapeReady(brick)) {
        // (the brick's true size in this cloud, from its extent in light-years: houdiniShape.js's fillOf)
        float fill = vBrick.y > 0. ? vBrick.y : nebShapeFill(brick);
        vec3 mid = (o + dirMap * (middle + reach * .5 * (nebAt(u) + next))) * fill;
        // (the cloud's own gas thinned inside the brick's box, where the columns
        // and the cavity's glow are, so its wisps don't lie over the dust; it comes
        // back over the box's outer fifth, so the box never shows)
        float own = mix(NEB_SHAPE_OWN, 1., smoothstep(.8, 1., max(abs(mid.x), max(abs(mid.y), abs(mid.z)))));
        c *= own;
        if (nebShapeNear(brick, mid)) {
          float from = middle + reach * nebAt(u);
          float piece = dtR / float(NEB_SHAPE);
          float shake = nebJitter(gl_FragCoord.xy);
          for (int j = 0; j < NEB_SHAPE; j++) {
            float dust;
            vec3 glow;
            vec3 q = (o + dirMap * (from + dtR * vRadius * (float(j) + shake) / float(NEB_SHAPE))) * fill;
            nebShapeAt(brick, q, vSeed.xyz, vC0, vC1, vC2, dust, glow);
            float part = exp(-.5 * (ext / float(NEB_SHAPE) + piece * dust));
            light += trans * part * piece * (c * f.x * uAbsorb + glow * uEmit);
            trans *= part * part;
            if (trans < .01) break;
          }
          continue;
        }
        // (nothing near: the brick's broad glow alone, once for the step)
        c = c * f.x * uAbsorb + nebShapeHaze(brick, mid, vC0, vC1, vC2) * uEmit;
        float halfB = exp(-0.5 * ext);
        light += trans * halfB * c * dtR;
        trans *= halfB * halfB;
        continue;
      }
      #endif
      float halfT = exp(-0.5 * ext);
      light += trans * halfT * c * f.x * uAbsorb * dtR;
      trans *= halfT * halfT;
      continue;
    }
    #endif
    float sigma = f.x * uAbsorb + f.z * 3.0;
    float a = 1.0 - exp(-sigma * dtR);
    // emitted light where the gas is, dimmed by the dust in it
    light += trans * a * c * (f.x / max(sigma, 1e-4)) * uAbsorb;
    trans *= 1.0 - a;
  }
  // (the eye adapted to the glow round it: index.js's uGain, rules.js's adaptGain)
  light *= uGain;
  #ifdef ASTRA_NURSERY
  if (form <= 2) {
    if (form == 1) {
      // (a remnant's lines keep their colour up the curve: the shoulder is
      // taken by the brightest channel and the other two follow it, where a
      // shoulder a channel squeezed teal and red alike to white)
      float most = max(light.r, max(light.g, light.b));
      light = astraSkyLight(light * ((1. - exp(-1.59*most)) / max(most, 1e-5)));
    } else light = astraSkyLight(1. - exp(-1.59*light));
    // Beyond the detailed march a single filament can light a whole
    // pixel. Reduce its coverage with angular area, including its dust.
    float scale = min(1., ${MID_OUT.toFixed(1)} * vRadius / max(length(vCentre), vRadius));
    return vec4(light, 1.0 - trans) * (scale * scale);
  }
  #endif
  return vec4(light, 1.0 - trans);
}

#ifndef NEB_MARCH_PASS
// A slot read back where the frame's pixel is: a Catmull-Rom filter over its
// sixteen nearest texels, in nine linear reads. A slot is smaller than the
// frame, and a plain linear read of it would facet the gas's edges. Its
// lobes dip under nothing beside a bright edge: held at nothing, and what is
// hidden at all of it. Only the slot's 'used' corner was marched (index.js,
// rules.js's slotFit): its texels are read, never one past its edge.
vec4 nebSlot(sampler2D slot, vec2 uv, vec2 used) {
  vec2 size = vec2(textureSize(slot, 0));
  vec2 at = uv * used;
  vec2 c = floor(at - .5) + .5;
  vec2 f = at - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f));
  vec2 w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f));
  vec2 w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2;
  vec2 lo = vec2(.5), hi = used - .5;
  vec2 t0 = clamp(c - 1., lo, hi) / size;
  vec2 t3 = clamp(c + 2., lo, hi) / size;
  vec2 t12 = clamp(c + w2 / w12, lo, hi) / size;
  vec4 sum = textureLod(slot, vec2(t0.x, t0.y), 0.) * (w0.x * w0.y)
    + textureLod(slot, vec2(t12.x, t0.y), 0.) * (w12.x * w0.y)
    + textureLod(slot, vec2(t3.x, t0.y), 0.) * (w3.x * w0.y)
    + textureLod(slot, vec2(t0.x, t12.y), 0.) * (w0.x * w12.y)
    + textureLod(slot, vec2(t12.x, t12.y), 0.) * (w12.x * w12.y)
    + textureLod(slot, vec2(t3.x, t12.y), 0.) * (w3.x * w12.y)
    + textureLod(slot, vec2(t0.x, t3.y), 0.) * (w0.x * w3.y)
    + textureLod(slot, vec2(t12.x, t3.y), 0.) * (w12.x * w3.y)
    + textureLod(slot, vec2(t3.x, t3.y), 0.) * (w3.x * w3.y);
  return vec4(max(sum.rgb, 0.), clamp(sum.a, 0., 1.));
}
#endif

void main() {
  #ifndef NEB_MARCH_PASS
  if (vKind > 0.5) {
    // a young star: light added, nothing dimmed
    float r2 = dot(vCorner, vCorner);
    float a = exp(-r2 * 30.0) * 1.6 + exp(-r2 * 5.0) * 0.35;
    a *= 1.0 - smoothstep(0.6, 1.0, r2);
    vec3 light = vC0 * a;
    #ifdef ASTRA_NURSERY
    if (vKind > 1.75) {
      float r = sqrt(r2);
      float l = exp(-r2*110.)+.19*exp(-9.*r)+.04*exp(-4.*r);
      l += .17*exp(-53.*min(abs(vCorner.x),abs(vCorner.y))-4.*r);
      light = vC0*l*(1.-smoothstep(.61,1.,r));
    }
    #endif
    gl_FragColor = vec4(light * vDetail, 0.0);
    #include <colorspace_fragment>
    return;
  }
  #endif
  vec3 rd = normalize(vView);
  float b = dot(rd, vCentre);
  float h2 = b * b - (dot(vCentre, vCentre) - vRadius * vRadius);
  if (h2 <= 0.0) discard;
  float sq = sqrt(h2);
  // (from inside, the march starts at the eye)
  float t0 = max(b - sq, 0.0);
  float t1 = b + sq;
  #ifdef NEB_MARCH_PASS
  t1 = min(t1, nebSceneEnd(rd));
  #endif
  if (t1 <= t0) discard;
  int form = int(vSeed.w + 0.5);
  mat3 toMap = transpose(mat3(modelViewMatrix));
  float s2 = dot(modelViewMatrix[0].xyz, modelViewMatrix[0].xyz);
  // a sample's place in radii, map axes: toMap(rd·t − c) / (s² · r), r = R / s
  float k = 1.0 / (sqrt(s2) * vRadius);
  vec3 o = toMap * (-vCentre) * k;
  vec3 dirMap = toMap * rd * k;
  #ifdef NEB_MARCH_PASS
  // (a slot's own draw: the march alone, at the slot's pixels)
  gl_FragColor = nebMarch(form, o, dirMap, b, sq, t0, t1);
  #else
  // far off, the painting; within FAR_IN radii the volume, crossfaded over
  // the radii between (by distance alone: nothing pops as you come in)
  float far = smoothstep(FAR_IN, FAR_OUT, length(vCentre) / vRadius);
  #ifdef ASTRA_NURSERY
  if (form <= 2) far = 0.; // keep each dust lane at the same bearing on approach
  #endif
  vec4 painted = vec4(0.0);
  if (far > 0.001) {
    vec3 dir = normalize(vCentre);
    vec3 dirTo = normalize(toMap * dir);
    vec3 refMap = abs(dirTo.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 rightMap = normalize(cross(dirTo, refMap));
    vec3 upMap = cross(rightMap, dirTo);
    // where the ray meets the plane through the middle, square to the line of sight, in radii
    vec3 onPlane = toMap * (rd * (dot(vCentre, dir) / max(dot(rd, dir), 1e-4)) - vCentre) * k;
    painted = form >= 3 ? nebSpiral(o, normalize(toMap * rd) * k, vC0, vC1, vC2, vSeed.x * 7.0, float(form - 3), vSeed.xyz) : nebPainted(vec2(dot(onPlane, rightMap), dot(onPlane, upMap)), vC0, vC1, vC2, vSeed.x * 7.0);
    if (far > 0.999) {
      gl_FragColor = nebNatural(painted);
      #include <colorspace_fragment>
      return;
    }
  }
  vec4 marched;
  if (vSlot > -0.5 && uSlots > 0.5) {
    // (marched already, in its slot: read back where this pixel is)
    vec2 uv = gl_FragCoord.xy / uViewport;
    if (vSlot < 0.5) marched = nebSlot(uMarch0, uv, uMarchUsed0);
    else marched = nebSlot(uMarch1, uv, uMarchUsed1);
  } else marched = nebMarch(form, o, dirMap, b, sq, t0, t1);
  gl_FragColor = nebNatural(mix(marched, painted, far));
  #endif
  #include <colorspace_fragment>
}`;
