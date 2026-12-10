// Hyperspace’s own tunnel, the films’ (scene.js draws it full screen behind
// the streaks once the flash has gone over, every jump’s and inside the Star
// Wars gates’ crossings). The owner, 2026-12-10: “Improve the actual tunnel
// research how it looks and the shades of color etc”.
//
// How the films draw it (ILM’s, and the fan film-makers’ recipes that copy
// them, theforce.net’s Animaster pages):
//   A New Hope       a tube of ridged cellular noise stretched six times
//                    along its length: angular facets, “blue tin foil”,
//                    creased where they meet, cool blue (119, 147, 255) on
//                    black, big dark gaps between the lit facets
//   Return of the    soft cloud in deep ultramarine (85, 85, 255 and
//   Jedi             65, 65, 255), turning (a full turn in three seconds)
//   Attack of the    a lavender-mauve wall (194, 167, 209) with near-white
//   Clones           streaks (238, 230, 242) glowing through it
//   all              coming on at the same pace, swirling blues and whites
//                    (starwars.com: “an endless tunnel of swirling blues”)
//
// So: big soft cloud for its body (deep navy to ultramarine), wisps through
// it stretched long down it and ridged, so they’re streaks of azure and
// pale light with dark between (the odd one lavender), the tin foil’s soft
// crinkle over it all, a few long thin streaks running down it, bands of
// light coming on toward you, a slow turn, and at its far end a small white
// heart in a blue-lavender glow rather than a ball of white. (Its facets
// drawn as facets, outlined where they meet, read as a honeycomb, and lit
// flat as shards of glass: the films’ foil is in the light, not lines.) Looked down as a tunnel is: a pixel’s depth is one over
// how far it is from the middle, the wall’s way round its angle (the facets
// wrap round it with no seam: a whole number of them round). The way out
// is through it: the far end opens from the middle and the place the ship
// has come to rushes out to the edges behind a ring of light.
//
// TUNNEL_LOOK: its colours as they show (nothing tone-maps them, look.js),
//   `wind`: how far round its walls wind a unit down it; `turn`: how fast they
//   turn, clockwise as the cockpit sees it (rad/s); `flow`: how fast they come
//   on toward the eye; `fil`, `filLen`: its streaks’ light, and how short
//   they are down it (less is longer); `round`: the facets round it (whole);
//   `swirl`: how far the stars’ streaks curl, of the 2D version’s; `streak`:
//   the streaks’ colour in the tunnel and how much of it (0: their own
//   blue-white); and the jump’s flash, glow and ride ship’s engine colours
// TUNNEL_FRAG: the shader; tunnelUniforms(look, view) → its uniforms

import * as THREE from 'three';

export const TUNNEL_LOOK = Object.freeze({
  deep: [0.006, 0.01, 0.045], // the dark between the facets: navy, near black
  mid: [0.08, 0.14, 0.58], // its body: ultramarine (Jedi’s 65, 65, 255, dimmed)
  azure: [0.2, 0.46, 1], // a lit facet (A New Hope’s cool blue, 119, 147, 255, in linear)
  violet: [0.5, 0.42, 0.86], // the odd lavender facet and the far end’s glow (Clones’ mauve, bluer)
  pale: [0.68, 0.86, 1], // the creases and the streaks
  core: [0.95, 0.97, 1], // its heart, and the streaks’ cores (Clones’ near-white)
  lip: [0.85, 0.95, 1],
  wind: 0.05,
  turn: 0.3,
  flow: 4.2,
  fil: 0.7,
  filLen: 0.12,
  round: 40,
  swirl: 0.25,
  streak: [1, 1, 1, 0],
  flash: [235 / 255, 244 / 255, 1],
  glowCore: [170 / 255, 200 / 255, 1],
  glowHalo: [60 / 255, 90 / 255, 225 / 255],
  engine: [0.7, 0.85, 1],
});

// the look's colours and numbers the shader takes, by uniform
const COLOURS = { uDeep: 'deep', uMid: 'mid', uAzure: 'azure', uViolet: 'violet', uPale: 'pale', uCore: 'core', uLip: 'lip' };
const NUMBERS = { uWind: 'wind', uTurn: 'turn', uFlow: 'flow', uFil: 'fil', uFilLen: 'filLen', uRound: 'round' };

export function tunnelUniforms(look, view) {
  const u = { uView: { value: view }, uTime: { value: 0 }, uAmount: { value: 0 }, uHole: { value: 0 } };
  for (const [name, key] of Object.entries(NUMBERS)) u[name] = { value: look[key] };
  for (const [name, key] of Object.entries(COLOURS)) u[name] = { value: new THREE.Vector3(...look[key]) };
  return u;
}

export const TUNNEL_FRAG = /* glsl */ `
uniform vec2 uView;
uniform float uTime;
uniform float uAmount; // 0…1: how much of the tunnel is there
uniform float uHole; // the way out: how wide it's opened, in half-heights of the view (0: shut)
// its look (TUNNEL_LOOK)
uniform float uWind;
uniform float uTurn;
uniform float uFlow;
uniform float uFil;
uniform float uFilLen;
uniform float uRound;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uAzure;
uniform vec3 uViolet;
uniform vec3 uPale;
uniform vec3 uCore;
uniform vec3 uLip;

const float TAU = 6.2831853;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float cloud(vec3 p) {
  float a = 0.5;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    sum += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return sum;
}
// the tin foil: cellular noise on the wall, x round it (wrapping at n cells:
// a whole number, so there's no seam) and y down it; the nearest two cells'
// distances, and the nearest one's own shade
vec3 facets(vec2 x, float n) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  float f1 = 8.0;
  float f2 = 8.0;
  float shade = 0.0;
  for (int yy = -1; yy <= 1; yy++) {
    for (int xx = -1; xx <= 1; xx++) {
      vec2 g = vec2(float(xx), float(yy));
      vec2 c = vec2(mod(i.x + g.x, n), i.y + g.y);
      vec2 o = vec2(hash2(c), hash2(c + 17.3));
      vec2 d = g + o - f;
      float dd = dot(d, d);
      if (dd < f1) {
        f2 = f1;
        f1 = dd;
        shade = hash2(c + 3.7);
      } else if (dd < f2) {
        f2 = dd;
      }
    }
  }
  return vec3(sqrt(f1), sqrt(f2), shade);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * uView.y);
  float r = length(p) + 1e-4;
  // (held off the very middle, where a wall's detail would be finer than a pixel: the far end's light covers it)
  float depth = 0.5 / max(r, 0.015);
  // round the tunnel, winding as it goes down and turning (clockwise, as the cockpit sees it)
  float turn = atan(p.y, p.x) + depth * uWind + uTime * uTurn;
  vec2 ring = vec2(cos(turn), sin(turn));
  float around = turn / TAU;
  // further down is further on, so what's on the walls comes on toward the eye
  float flow = uTime * uFlow;
  // its body: big soft cloud, navy to ultramarine (Jedi's)
  float n = cloud(vec3(ring * 1.6, depth * 0.8 + flow));
  vec3 c = mix(uDeep, uMid, smoothstep(0.2, 0.72, n));
  // wisps through it, stretched long down it (A New Hope's six times) and ridged, so they're streaks of
  // light with dark between rather than fog: azure, the brightest pale, the odd one lavender (Clones')
  float w = cloud(vec3(ring * 6.5 + 3.0, depth * 0.55 + flow * 1.1));
  float wisp = pow(1.0 - abs(2.0 * w - 1.0), 3.0);
  float lit = wisp * smoothstep(0.25, 0.65, n);
  float lav = smoothstep(0.55, 0.8, noise(vec3(ring * 2.3 + 11.0, depth * 0.3 + flow * 0.5)));
  c = mix(c, mix(uAzure, uViolet, lav * 0.7), smoothstep(0.15, 0.6, lit) * 0.7);
  c = mix(c, uPale, smoothstep(0.55, 0.95, lit) * 0.65);
  // the tin foil's crinkle over it all (A New Hope's): soft facets, stretched three times down it and the
  // same size on the screen wherever they are (down it by the log of the depth), each lighter at its
  // middle; faded out toward the far end, where they'd be finer than a pixel
  float detail = smoothstep(0.04, 0.3, r);
  vec3 foil = facets(vec2(around * uRound, (log(depth) + flow * 0.12) * uRound / (TAU * 3.0)), uRound);
  c *= mix(1.0, 0.78 + 0.32 * smoothstep(0.9, 0.1, foil.x) + 0.12 * foil.z, detail);
  // its streaks: long thin light running down it toward the eye, white at their cores (Clones')
  float long1 = pow(smoothstep(0.6, 0.97, noise(vec3(ring * 22.0, depth * uFilLen + flow * 0.4))), 4.0);
  float long2 = pow(smoothstep(0.66, 1.0, noise(vec3(ring * 47.0 + 4.0, depth * uFilLen * 1.8 + flow * 0.7))), 4.0);
  float fil = (long1 * 1.1 + long2 * 0.7) * uFil * (0.4 + 0.9 * n);
  c += mix(uPale, uCore, clamp(fil, 0.0, 1.0)) * fil;
  // bands of light coming on down it, as if past rings of it
  float band = pow(0.5 + 0.5 * sin((depth * 0.32 + flow * 0.45) * TAU + n * 2.5), 6.0);
  c *= 0.82 + 0.4 * band;
  // its far end: the walls lost in the distance, a small white heart in a blue-lavender glow
  c *= mix(0.1, 1.0, smoothstep(0.02, 0.5, r));
  c += uCore * exp(-r * r / 0.0025) * 1.1 + uPale * exp(-r * r / 0.015) * 0.45 + uViolet * exp(-r * r / 0.05) * 0.2 + uMid * exp(-r * r / 0.14) * 0.7;
  c *= 1.0 - 0.35 * smoothstep(1.0, 2.2, r);
  // the way out: open from the middle, a ring of light on its lip
  float open = uHole > 0.0 ? smoothstep(uHole - 0.02, uHole + 0.22, r) : 1.0;
  float lip = uHole > 0.0 ? exp(-pow((r - uHole - 0.06) / 0.1, 2.0)) * (1.0 - smoothstep(1.6, 2.6, uHole)) : 0.0;
  c += uLip * lip * 1.4;
  float a = uAmount * open;
  gl_FragColor = vec4(c * a, a);
}
`;
