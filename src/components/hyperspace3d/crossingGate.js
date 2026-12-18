// The Star Wars gates’ crossings, as one picture (crossing.js has their
// numbers, scene.js draws it full screen behind the ship and the traffic).
// The films’ light: soft blue-white glow, antialiased edges, no harsh outlines.
//
// In (uHome 0), the gate on the universe map to a galaxy far, far away:
//   the pull    the gate’s mouth swells past the corners in the map’s
//               gate’s own ring (galaxy/gateRing.js: gunmetal steel hull in
//               armoured sections, a dark trench, four pylons on the diagonals,
//               emitter nodes with smooth flowing plasma ionization between
//               them and restrained red and white running lights blinking round
//               it), with a soft atmospheric containment glow round the ring
//   inside      through the mouth, the matching deep cobalt/ultramarine
//               hyperspace mouth (same palette & billowing cloud heart as
//               gatewayGlsl.js’s MOUTH_FRAG & tunnel.js, NO white streaks),
//               flowing seamlessly straight into hyperspace’s volumetric tunnel
//
// Home (uHome 1), the gate home in Home’s gold, out to the map:
//   the pull    the same ring, its plasma in gold, and its throat smoothly
//               blending toward the blue tunnel as the mouth swallows the view
//
// Uniforms: uView (px), uTime (the crossing’s own seconds, on through a
// hold), uMouth (the mouth’s radius, half-heights), uShot (the join radius),
// uEye (where its eye is off the screen’s middle, half-heights: where the
// map’s shot had it, come into the middle as the pull gathers), uJoin
// (0 … 1, come up over the map’s own mouth), uIn (seconds inside, below 0
// before), uOut (0 … 1, the way out), uHome, uSeed. Premultiplied colour
// over a clear canvas.

import { SWIRL_NOISE_GLSL } from '../../lib/three/swirl';

export const GATE_FRAG = /* glsl */ `
uniform vec2 uView;
uniform float uTime;
uniform float uMouth;
uniform float uShot;
uniform vec2 uEye;
uniform float uJoin;
uniform float uIn;
uniform float uOut;
uniform float uHome;
uniform float uSeed;
${SWIRL_NOISE_GLSL}
const float PI = 3.14159265;

// The hyperspace mouth seen inside the gate ring: billowing ultramarine/azure
// cloud walls turning down toward a soft glowing blue-white heart (NO white
// streaks), matching MOUTH_FRAG & tunnel.js. Going home (home = 1), starts in
// Home's rich gold and blends smoothly into the blue tunnel as pull -> 1.
vec3 hyperspaceMouth(vec2 q, float t, float pull, float home) {
  float r = length(q);
  float a = atan(q.y, q.x);
  float z = 0.5 / (r + 0.08);
  float az = a + z * 0.22 + t * 0.18;
  vec2 ring = vec2(cos(az), sin(az));
  float n = sw_fbm(ring * 2.1 + vec2(z * 0.45 - t * 0.55, uSeed));
  float n2 = sw_fbm(ring * 4.4 - vec2(z * 0.38 + t * 0.8, uSeed * 1.7));
  float cloud = smoothstep(0.22, 0.72, n);
  float ridge = pow(1.0 - abs(2.0 * n2 - 1.0), 3.2) * smoothstep(0.28, 0.72, n);

  // Houdini Pyro hyperspace palette (TUNNEL_LOOK / HYPERSPACE)
  vec3 bDeep = vec3(0.006, 0.01, 0.045);
  vec3 bMid = vec3(0.06, 0.14, 0.56);
  vec3 bAzure = vec3(0.18, 0.44, 0.98);
  vec3 bViolet = vec3(0.42, 0.36, 0.82);
  vec3 bHeart = vec3(0.82, 0.91, 1.0);

  // Home's gold (GOLD_HYPERSPACE), smoothly blending into blue as the pull swallows the screen
  float shift = home * smoothstep(0.2, 1.0, pull + (1.0 - smoothstep(0.0, 0.45, r)) * 0.22);
  float keepGold = home * (1.0 - shift);
  vec3 deep = mix(bDeep, vec3(0.03, 0.006, 0.025), keepGold);
  vec3 mid = mix(bMid, vec3(0.68, 0.3, 0.04), keepGold);
  vec3 azure = mix(bAzure, vec3(0.88, 0.64, 0.28), keepGold);
  vec3 violet = mix(bViolet, vec3(0.42, 0.08, 0.58), keepGold);
  vec3 heart = mix(bHeart, vec3(1.0, 0.92, 0.76), keepGold);

  vec3 col = mix(deep, mid, smoothstep(0.04, 0.62, cloud));
  col = mix(col, azure, smoothstep(0.14, 0.74, ridge) * 0.85);
  col += violet * smoothstep(0.55, 0.9, ridge) * 0.36;
  col *= 0.58 + 0.42 * smoothstep(0.06, 1.0, r);
  col += heart * exp(-r * r * 26.0) * 1.15;
  col += azure * exp(-r * r * 4.8) * 0.58;
  col += mix(vec3(0.18, 0.45, 0.98), vec3(0.9, 0.5, 0.15), keepGold) * pow(smoothstep(0.72, 1.0, r), 2.5) * (0.42 + 0.48 * pull);
  col = 1.12 * (1.0 - exp(-col * 1.05));
  // GATE_FRAG draws with toneMapped: false; sRGB-encode to match Universe's MOUTH_FRAG luminance seamlessly
  return pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
}

// the gate’s ring round the mouth (galaxy/gateRing.js's, in the mouth’s radii: its inner
// rim at the mouth’s edge): gunmetal steel hull in sixteen armoured sections, the trench round
// its face, four pylons out on the diagonals, emitter nodes round the inner rim and red and
// white running lights round the outer, blinking in sequence, and smooth flowing plasma
// between the nodes (the gate home’s pale gold). Worked out only where it is: from just
// inside the mouth’s edge out to the pylons' ends.
// ringOver(col, p, m, pull, home, inside): over col (premultiplied), round a mouth of radius m at the
// middle of p; pull 0 … 1 how far it has swollen, home 1 for the gate home's gold, inside how much of
// each pixel is the mouth's own field
void ringOver(inout vec4 col, vec2 p, float m, float pull, float home, float inside) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float q = r / max(m, 1e-4);
  if (q > 0.86 && q < 1.9) {
    const float SECTIONS = 16.0;
    float f = fract(a / (2.0 * PI) + 0.5 / SECTIONS) * SECTIONS; // (a section’s middle, and its node, at angle sec / SECTIONS of a turn)
    float sec = floor(f);
    float u = f - sec; // (0 … 1 across a section; its node at 0.5)
    float px = 1.0 / (m * uView.y * 0.5); // (a pixel, in mouth radii)
    vec3 arcHue = mix(vec3(0.45, 0.72, 1.05), vec3(1.0, 0.74, 0.34), home);
    // smooth continuous flowing plasma ionization between nodes (no 90ms discrete flicker)
    float g = fract(f + 0.5);
    float bow = sin(PI * g);
    vec2 ring = vec2(cos(a), sin(a));
    float flow = (sw_noise(ring * 4.5 + vec2(uTime * 0.9, -uTime * 0.65) + uSeed) - 0.5) * 0.065;
    float ripple = (sw_noise(ring * 11.0 - vec2(uTime * 1.4, uTime * 1.1) + uSeed * 1.7) - 0.5) * 0.028;
    float at = 0.97 - bow * (0.042 + 0.025 * sin(uTime * 1.8)) + (flow + ripple) * bow;
    float aw = max(0.008, px * 1.4);
    float wave = 0.45 + 0.55 * sin(uTime * 2.3 + a * 3.0 + sw_noise(vec2(a * 2.0, uTime * 0.6)) * 2.0);
    float arc = (0.35 + 0.65 * pull) * wave * (exp(-pow((q - at) / aw, 2.0)) + 0.28 * exp(-abs(q - at) * 26.0)) * smoothstep(1.02 + px, 0.98 - px, q);
    // soft containment glow and the nodes’ halos at each section’s middle on the inner rim
    float contain = exp(-pow((q - 0.97) * 10.0, 2.0)) * 0.22;
    float na = sec / SECTIONS * 2.0 * PI;
    float nd = length(p / m - vec2(cos(na), sin(na)) * 0.97);
    float node = exp(-nd * nd * 240.0) * 0.52 + exp(-nd * 16.0) * 0.2;
    // and the emitters at the pylons’ heads, on the diagonals over the inner rim
    float ta = (floor(a / (0.5 * PI)) + 0.5) * 0.5 * PI;
    float td = length(p / m - vec2(cos(ta), sin(ta)) * 1.05);
    float tip = exp(-td * td * 220.0) * 0.65 + exp(-td * 14.0) * 0.22;
    float ringMask = smoothstep(1.04 + px, 0.96 - px, q);
    col.rgb += arcHue * (arc * 0.85 + contain + node * 0.75) * ringMask;
    col.a = min(1.0, col.a + (arc * 0.4 + node * 0.35) * (1.0 - inside) * ringMask);

    // the hull: the ring, and the pylons on the diagonals (pixel-width antialiased edges)
    float diag = abs(fract(a / (0.5 * PI)) - 0.5) * 0.5 * PI; // (radians off the nearest diagonal)
    float innerIn = smoothstep(1.0 - px, 1.0 + px, q);
    float pylon = smoothstep(0.1 + px, 0.1 - px, diag * q) * innerIn * smoothstep(1.84 + px, 1.84 - px, q);
    float ringed = innerIn * smoothstep(1.42 + px, 1.42 - px, q);
    float hull = max(ringed, pylon);
    if (hull > 0.0) {
      // lit from up and to the left, as a key light would: the rims’ bevels catch it, the joints and the trench are dark
      vec2 out_ = p / max(r, 1e-5);
      float key = dot(out_, normalize(vec2(-0.55, 0.8)));
      float shade = 0.78 + 0.08 * sw_hash(vec2(sec, 1.0));
      shade *= 1.0 - 0.68 * smoothstep(1.17 - px, 1.17 + px, q) * smoothstep(1.235 + px, 1.235 - px, q) * ringed; // (the dark trench)
      shade *= 1.0 - 0.65 * smoothstep(0.012 + px * 1.5, 0.012 - px * 0.5, min(u, 1.0 - u) * 2.0 * PI / SECTIONS * q) * ringed * (1.0 - pylon); // (the joints)
      // greebles: panels and boxes on the plates, antialiased across cell borders
      vec2 cell = vec2(f * 4.0, q * 22.0);
      float gw = max(0.04, px * 12.0);
      float box = step(0.62, sw_hash(floor(cell) + 3.0)) * smoothstep(0.18 - gw, 0.18 + gw, fract(cell.x)) * smoothstep(0.22 - gw, 0.22 + gw, fract(cell.y));
      shade *= 1.0 + (sw_hash(floor(cell) + 9.0) - 0.45) * 0.36 * box;
      shade *= 0.86 + 0.42 * key * (smoothstep(1.38, 1.42, q) * ringed + smoothstep(1.03, 1.0, q)); // (crisp metallic edge bevels)
      shade = mix(shade, 0.84 + 0.28 * key, pylon * (1.0 - ringed)); // (the pylons, standing proud)
      vec3 grey = vec3(0.21, 0.24, 0.29) * shade;
      // and the field’s light on it, the more as the mouth swells
      grey += mix(vec3(0.03, 0.06, 0.14), vec3(0.14, 0.07, 0.02), home) * smoothstep(1.3, 1.0, q) * (0.55 + 0.85 * pull);
      // the running lights on its outer rim, two a section, red and white by turns, lit in sequence round it (restrained HDR)
      float rl = fract(a / (2.0 * PI)) * SECTIONS * 2.0;
      float ri = floor(rl);
      float ra = (ri + 0.5) / (SECTIONS * 2.0) * 2.0 * PI;
      float rd = length(p / m - vec2(cos(ra), sin(ra)) * 1.39);
      float since = fract(uTime / 2.4 - ri / (SECTIONS * 2.0));
      float blink = 0.08 + 0.92 * (since < 0.14 ? pow(1.0 - since / 0.14, 2.0) : 0.0);
      vec3 lamp = mod(ri, 2.0) < 0.5 ? vec3(1.05, 0.1, 0.06) : vec3(0.95, 0.98, 1.05);
      grey += lamp * blink * exp(-rd * rd / max(0.00005, px * px * 1.8)) * ringed;
      col.rgb = mix(col.rgb, grey, hull);
      col.a = mix(col.a, 1.0, hull);
    }
    col.rgb += arcHue * tip * (0.65 + 0.75 * pull);
    col.a = min(1.0, col.a + tip * 0.35);
  }
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * uView.y) - uEye;
  float r = length(p);
  float px = 1.0 / (0.5 * uView.y);
  float pull = clamp((uMouth - uShot) / 1.4, 0.0, 1.0);

  // the hyperspace mouth seen through the gate ring (matching MOUTH_FRAG & tunnel.js)
  float inMouth = smoothstep(uMouth + px * 1.5, uMouth - px * 1.5, r);
  vec3 far = vec3(0.0);
  if (inMouth > 0.0) far = hyperspaceMouth(p / max(uMouth, 1e-4), uTime, pull, uHome);
  vec4 col = vec4(far, 1.0) * inMouth;

  // round it, while it's swelling: subtle atmospheric dimming and soft containment halo (no radial suction lines)
  float outside = 1.0 - inMouth;
  float halo = exp(-max(r - uMouth * 1.05, 0.0) * (2.6 - 0.9 * pull)) * smoothstep(uMouth * 0.95, uMouth * 1.15, r);
  vec3 pullHue = mix(vec3(0.14, 0.36, 0.88), vec3(0.85, 0.55, 0.18), uHome);
  col.a += outside * pull * 0.62 * smoothstep(uMouth * 1.38, uMouth * 1.42 + 0.65, r);
  col.rgb += outside * pullHue * halo * (0.22 + 0.38 * pull);

  ringOver(col, p, uMouth, pull, uHome, inMouth);
  gl_FragColor = col * uJoin;
}
`;
