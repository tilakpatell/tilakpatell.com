// The Star Wars gates’ crossings, as one picture (crossing.js has their
// numbers, scene.js draws it full screen behind the ship and the traffic).
// The films’ light: soft blue-white glow, no outlines.
//
// In (uHome 0), the gate on the universe map to a galaxy far, far away:
//   the pull    the gate’s mouth swells past the corners in the map’s
//               gate’s own ring (galaxy/gateRing.js: grey hull in armoured
//               sections, a trench, four pylons on the diagonals, emitter
//               nodes with blue-white crackle run between them and red and
//               white running lights blinking round it), the page round it
//               dimming and its light drawn into the eye in long thin
//               lines, the other way from hyperspace’s
//   inside      through the mouth, not a tunnel but the dark between the
//               galaxies, and ahead the galaxy itself, the map’s miniature
//               grown real (a barred spiral, two bright arms and two faint,
//               dust along them, pink where stars are made, warm at its
//               heart: gateway.js’s), turning, nearer the longer you look
//   out         the dive: the galaxy rushes up past the edges, its heart
//               flares, and the system opens out of the light from the middle
//
// Home (uHome 1), the gate home in Home’s gold, out to the map:
//   the pull    the same ring, its crackle in gold
//   inside      the galaxy you’re leaving is below, its disc in perspective,
//               falling away and sliding back under you; the dark between
//               galaxies above, and in the middle of it the map’s gate, its
//               Imperial ring round a blue-white field, growing
//   out         through it: its ring goes out past the corners and the map
//               is inside it
//
// Uniforms: uView (px), uTime (the crossing’s own seconds, on through a
// hold), uMouth (the mouth’s radius, half-heights), uEye (where its eye is
// off the screen’s middle, half-heights: where the map’s shot had it, come
// into the middle as the pull gathers), uJoin (0 … 1, come up
// over the map’s own mouth), uIn (seconds inside, below 0 before), uOut
// (0 … 1, the way out), uHome, uSeed. Premultiplied colour over a clear canvas.

import { SWIRL_NOISE_GLSL } from '../../lib/three/swirl';

export const GATE_FRAG = /* glsl */ `
uniform vec2 uView;
uniform float uTime;
uniform float uMouth;
uniform vec2 uEye;
uniform float uJoin;
uniform float uIn;
uniform float uOut;
uniform float uHome;
uniform float uSeed;
${SWIRL_NOISE_GLSL}
const float PI = 3.14159265;
const float LENS = 0.57735; // tan of half the overlay camera's 60° view

// a field of crisp stars: a cell each at most, a share of cells lit
float starField(vec2 p, float scale, float share, float seed) {
  vec2 g = p * scale;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  vec2 off = vec2(sw_hash(id + seed + 1.7), sw_hash(id + seed + 4.3)) - 0.5;
  float lit = step(1.0 - share, sw_hash(id + seed));
  return lit * smoothstep(0.11, 0.0, length(f - off * 0.7)) * (0.35 + 0.65 * sw_hash(id + seed + 9.1));
}

// The galaxy far, far away, face on: q in its radii. Its colours are the
// map's miniature's (gateway.js): warm at the heart, cool arms, pink knots.
vec3 galaxy(vec2 q, float t) {
  float r = length(q);
  vec2 w = sw_rot(q, t * 0.05);
  float a = atan(w.y, w.x);
  float ph = a - 2.6 * log(max(r, 0.015)); // gateway.js's WIND: an arm's angle is log(radius) times it
  float arm = pow(0.5 + 0.5 * cos(2.0 * ph), 5.0);
  float faint = pow(0.5 + 0.5 * cos(2.0 * ph + 1.7), 9.0);
  float lane = pow(0.5 + 0.5 * cos(2.0 * ph - 0.42), 16.0);
  float bar = exp(-(w.x * w.x / 0.05 + w.y * w.y / 0.0045));
  float disc = exp(-r / 0.42) * smoothstep(1.15, 0.45, r);
  float n = sw_fbm(w * 7.0 + uSeed);
  float clump = sw_fbm(w * 24.0 - uSeed * 1.3);
  float lum = (arm * (0.7 + 1.3 * n) + faint * 0.6 * n + 0.12 + 0.3 * n) * disc;
  lum *= 1.0 - 0.65 * lane * smoothstep(0.05, 0.3, r);
  lum += bar * 1.2 + exp(-r * r / 0.005) * 2.4 + exp(-r * r / 0.05) * 0.55;
  // (and the haze of the stars too many and too far to see one by one)
  lum += 0.3 * exp(-r / 0.5) * smoothstep(1.2, 0.2, r) * (0.7 + 0.6 * n);
  vec3 c = mix(vec3(0.6, 0.76, 1.0), vec3(1.0, 0.8, 0.55), exp(-r / 0.15)) * lum;
  c += vec3(1.0, 0.42, 0.68) * smoothstep(0.6, 0.78, clump) * (arm + 0.3 * faint) * disc * 1.8;
  c += vec3(1.0, 0.97, 0.92) * smoothstep(0.7, 0.86, clump) * arm * disc * 0.9;
  return c;
}

// the far side of the way in: the dark between the galaxies, and the galaxy ahead
vec3 galaxyAhead(vec2 p, float s, float leave) {
  vec3 c = vec3(0.005, 0.008, 0.022) + vec3(0.016, 0.022, 0.05) * sw_fbm(p * 1.2 + uSeed);
  float drift = exp(s * 0.1 + leave * leave * 2.6); // (the stars open out as you go)
  c += vec3(0.78, 0.86, 1.0) * (starField(p / drift, 52.0, 0.09, 1.0) + 0.6 * starField(p / (drift * 1.6), 34.0, 0.07, 7.0));
  float size = (0.66 + 0.22 * (1.0 - exp(-s / 2.4))) * exp(3.7 * pow(leave, 1.55));
  vec2 q = sw_rot(p - vec2(0.0, 0.05) * (1.0 - leave), 0.35) / size;
  q.y /= 0.6; // (at a slant, as the map hangs its miniature)
  c += galaxy(q, uTime);
  // its heart flaring as you dive into it
  float r = length(p);
  c += vec3(1.0, 0.92, 0.78) * exp(-r * r / (0.004 + 0.7 * leave * leave)) * smoothstep(0.15, 0.7, leave) * 2.0;
  return c;
}

// the gate’s ring round the mouth (galaxy/gateRing.js's, in the mouth’s radii: its inner
// rim at the mouth’s edge): grey hull in sixteen armoured sections, the trench round its
// face, four pylons out on the diagonals, emitter nodes round the inner rim and red and
// white running lights round the outer, blinking in sequence, and blue-white crackle run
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
    vec3 arcHue = mix(vec3(0.8, 0.92, 1.6), vec3(1.6, 1.15, 0.6), home);
    // the crackle: an arc bowed in over the field from each node to the next, a new one each strike
    float g = fract(f + 0.5);
    float seg = floor(f + 0.5);
    float slot = floor(uTime / 0.09);
    float on = step(0.68, sw_hash(vec2(seg, slot) + uSeed));
    float bow = sin(PI * g);
    float at = 0.97 - bow * (0.035 + 0.05 * sw_hash(vec2(seg * 3.1, slot))) + (sw_noise(vec2(g * 7.0, seg * 13.0 + slot * 7.0)) - 0.5) * 0.07 * bow;
    float aw = max(0.0045, px * 1.2);
    float arc = on * (exp(-pow((q - at) / aw, 2.0)) + 0.22 * exp(-abs(q - at) * 40.0)) * step(q, 1.0);
    // the nodes’ glare, at each section’s middle on the inner rim
    float na = sec / SECTIONS * 2.0 * PI;
    float nd = length(p / m - vec2(cos(na), sin(na)) * 0.97);
    float node = exp(-nd * nd * 900.0) * 1.4 + exp(-nd * 30.0) * 0.25;
    // and the emitters at the pylons’ heads, on the diagonals over the inner rim
    float ta = (floor(a / (0.5 * PI)) + 0.5) * 0.5 * PI;
    float td = length(p / m - vec2(cos(ta), sin(ta)) * 1.05);
    float tip = exp(-td * td * 500.0) * 1.8 + exp(-td * 22.0) * 0.3;
    col.rgb += arcHue * (arc * 1.6 + node) * (1.0 - smoothstep(1.0, 1.1, q));
    col.a = min(1.0, col.a + (arc + node) * 0.5 * (1.0 - inside));

    // the hull: the ring, and the pylons on the diagonals
    float diag = abs(fract(a / (0.5 * PI)) - 0.5) * 0.5 * PI; // (radians off the nearest diagonal)
    float pylon = step(diag * q, 0.1) * step(1.0, q) * step(q, 1.84);
    float ringed = step(1.0, q) * step(q, 1.42);
    float hull = max(ringed, pylon) * smoothstep(1.0 - px, 1.0, q);
    if (hull > 0.0) {
      // lit from up and to the left, as a key light would: the rims’ bevels catch it, the joints and the trench are dark
      vec2 out_ = p / max(r, 1e-5);
      float key = dot(out_, normalize(vec2(-0.55, 0.8)));
      float shade = 0.82 + 0.06 * sw_hash(vec2(sec, 1.0));
      shade *= 1.0 - 0.55 * smoothstep(1.17 - px, 1.17, q) * smoothstep(1.235 + px, 1.235, q) * ringed; // (the trench)
      shade *= 1.0 - 0.6 * smoothstep(0.012 + px * 1.5, 0.012, min(u, 1.0 - u) * 2.0 * PI / SECTIONS * q) * ringed * (1.0 - pylon); // (the joints)
      // greebles: panels and boxes on the plates, a cell each
      vec2 cell = vec2(f * 4.0, q * 22.0);
      float box = step(0.62, sw_hash(floor(cell) + 3.0)) * step(0.18, fract(cell.x)) * step(0.22, fract(cell.y));
      shade *= 1.0 + (sw_hash(floor(cell) + 9.0) - 0.45) * 0.35 * box;
      shade *= 0.9 + 0.35 * key * (smoothstep(1.39, 1.42, q) * ringed + smoothstep(1.02, 1.0, q)); // (the rims’ bevels)
      shade = mix(shade, 0.95 + 0.25 * key, pylon * (1.0 - ringed)); // (the pylons, standing proud)
      vec3 grey = vec3(0.27, 0.3, 0.35) * shade;
      // and the field’s light on it, the more as the mouth swells
      grey += mix(vec3(0.04, 0.07, 0.16), vec3(0.16, 0.08, 0.02), home) * smoothstep(1.3, 1.0, q) * (0.6 + pull);
      // the running lights on its outer rim, two a section, red and white by turns, lit in sequence round it
      float rl = fract(a / (2.0 * PI)) * SECTIONS * 2.0;
      float ri = floor(rl);
      float ra = (ri + 0.5) / (SECTIONS * 2.0) * 2.0 * PI;
      float rd = length(p / m - vec2(cos(ra), sin(ra)) * 1.39);
      float since = fract(uTime / 2.4 - ri / (SECTIONS * 2.0));
      float blink = 0.12 + 0.88 * (since < 0.14 ? pow(1.0 - since / 0.14, 2.0) : 0.0);
      vec3 lamp = mod(ri, 2.0) < 0.5 ? vec3(2.6, 0.16, 0.1) : vec3(2.3, 2.3, 2.4);
      grey += lamp * blink * exp(-rd * rd / max(0.00012, px * px * 2.0)) * ringed;
      col.rgb = mix(col.rgb, grey, hull);
      col.a = mix(col.a, 1.0, hull);
    }
    col.rgb += arcHue * tip * (1.0 + 2.0 * pull);
    col.a = min(1.0, col.a + tip * 0.5);
  }
}

// the map's gate, ahead on the way home: the same Imperial ring round its field of hyperspace
// (gateway.js's, gateRing.js's), m its field's radius: on the way out it swells past the corners
vec4 mapGate(vec2 p, float m, float t, float leave) {
  float r = length(p);
  float d = r / max(m, 1e-4);
  // inside: the field's blue-white light, brightest in the eye, going clear on the way out (the map)
  float cloud = sw_fbm(sw_rot(p / max(m, 1e-4), t * 0.3) * 2.0 + uSeed);
  vec3 inner = mix(vec3(0.16, 0.34, 0.72), vec3(0.85, 0.93, 1.0), smoothstep(0.9, 0.0, d) * 0.7 + cloud * 0.3);
  float inside = smoothstep(1.0, 0.97, d);
  vec4 g = vec4(inner * inside * (1.0 - smoothstep(0.0, 0.3, leave)), inside);
  ringOver(g, p, m, 0.25 + 0.75 * leave, 0.0, inside);
  return g;
}

// the far side of the way home: the galaxy falling away below, the map's gate ahead
vec3 galaxyBelow(vec2 p, float s, float leave, out float gateBody) {
  vec3 c = vec3(0.004, 0.005, 0.012) + vec3(0.012, 0.01, 0.022) * sw_fbm(p * 1.4 - uSeed);
  c += vec3(0.85, 0.85, 1.0) * starField(p * exp(-s * 0.05), 46.0, 0.06, 3.0) * 0.8;
  // far galaxies, smudges in the dark
  c += vec3(0.75, 0.7, 1.0) * starField(p, 9.0, 0.08, 11.0) * 0.18;
  // the disc below, a plane under the camera: you rise off it and it slides back under you
  vec3 ray = normalize(vec3(p * LENS, -1.0));
  float high = 0.3 + 0.13 * s + 0.5 * leave;
  float ahead = 1.3 - 0.32 * s - 0.8 * leave;
  if (ray.y < -0.002) {
    float dist = high / -ray.y;
    vec3 hit = ray * dist;
    vec2 q = vec2(hit.x, hit.z + ahead) / 1.15;
    float far = exp(-dist * 0.22) * smoothstep(-0.002, -0.06, ray.y);
    c += galaxy(q, uTime) * far;
  }
  // the map's gate, small in the middle, growing; on the way out it covers the view
  float m = 0.03 + 0.06 * (1.0 - exp(-s / 3.0));
  m *= pow(4.5 / m, pow(leave, 1.25));
  vec4 g = mapGate(p, m, uTime, leave);
  gateBody = smoothstep(1.0, 0.97, length(p) / max(m, 1e-4)); // (its field: on the way out the map is seen through it, the ring going on past the corners)
  return c * (1.0 - g.a) + g.rgb;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * uView.y) - uEye;
  float r = length(p);
  float a = atan(p.y, p.x);
  float corner = length(vec2(uView.x / uView.y, 1.0));
  float s = max(uIn, 0.0);
  vec3 fire = mix(vec3(0.62, 0.8, 1.0), vec3(1.0, 0.76, 0.34), uHome); // (the field's light, drawn in round it)

  // the far side, seen through the mouth (and all round, once you're through)
  // (only where the mouth shows it: while the mouth is small, most of the screen is outside it,
  // and the far side's four noise sums a pixel were made for nothing there)
  float gateBody = 0.0;
  float inMouth = smoothstep(uMouth + 0.006, uMouth - 0.006, r);
  vec3 far = vec3(0.0);
  if (inMouth > 0.0) far = uHome < 0.5 ? galaxyAhead(p, s, uOut) : galaxyBelow(p, s, uOut, gateBody);
  vec4 col = vec4(far, 1.0) * inMouth;

  // round it, while it's swelling: the page dims and its light is drawn into the eye
  float pull = clamp((uMouth - 0.6) / 1.4, 0.0, 1.0);
  float outside = 1.0 - inMouth;
  float K = 150.0;
  float ang = (a / (2.0 * PI) + 0.5) * K;
  float cell = floor(ang);
  float h = sw_hash(vec2(cell, 3.0) + uSeed);
  float seg = fract(log(r) * 2.2 + uTime * (1.4 + 3.0 * pull) + h * 9.0);
  float line = smoothstep(0.22, 0.0, abs(fract(ang) - 0.5)) * smoothstep(0.0, 0.08, seg) * smoothstep(0.55, 0.12, seg) * step(0.5, h);
  line *= pull * smoothstep(uMouth * 1.42, uMouth * 1.6 + 0.05, r) * exp(-max(r - uMouth, 0.0) * 0.6);
  col.a += outside * pull * 0.6 * smoothstep(uMouth * 1.42, uMouth * 1.42 + 0.7, r);
  col.rgb += outside * fire * line * 0.9;

  ringOver(col, p, uMouth, pull, uHome, inMouth);

  // the way out
  if (uOut > 0.0) {
    if (uHome < 0.5) {
      // out of the heart's light, from the middle
      float k = smoothstep(0.38, 1.0, uOut);
      float hole = corner * 1.3 * pow(k, 1.3);
      float open = k > 0.0 ? smoothstep(hole - 0.02, hole + 0.35, r) : 1.0;
      float rim = exp(-pow((r - hole - 0.1) / 0.14, 2.0)) * (1.0 - k) * step(0.001, k);
      col *= open;
      col.rgb += vec3(1.0, 0.93, 0.8) * rim * 1.4;
      col.a = min(1.0, col.a + rim);
    } else {
      // through the map's gate: inside its ring is the map
      col *= 1.0 - gateBody * smoothstep(0.0, 0.3, uOut);
    }
  }
  gl_FragColor = col * uJoin;
}
`;
