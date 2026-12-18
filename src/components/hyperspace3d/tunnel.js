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
// Seen as a tube from its axis, not as lines from a point (the owner,
// 2026-12-13: “The hyperspace tunnel doesn't look like the movies just a
// bunch of streaks”): its walls are big billows of ultramarine cloud about
// twice as long as they are wide, winding in a slow helix and coming on
// toward the eye, ridged wisps lit azure and pale over them (the odd one
// lavender), the tin foil’s soft crinkle, a veil of pale vapour on a thinner tube inside coming on faster
// (the walls seen through it, for depth), now and then a burst of light
// flashing down one side, bands of light, and the walls lost in a blue glow
// toward a small white heart. (Its facets drawn as facets, outlined where
// they meet, read as a honeycomb, and lit flat as shards of glass: the
// films’ foil is in the light, not lines.) A pixel’s depth is one over how
// far it is from the middle, the wall’s way round its angle (round with no
// seam: the noise is taken on a circle, and a whole number of facets round
// it). No lines of light on the walls: six pale ribbons wound down them till
// the owner, 2026-12-17: “The white lines look dumb remove them”. The way out is through it: the far end opens from the
// middle and the place the ship has come to rushes out to the edges behind
// a ring of light.
//
// TUNNEL_LOOK: its colours as they show (nothing tone-maps them, look.js),
//   `wind`: how far round its walls wind a unit down it; `turn`: how fast they
//   turn, clockwise as the cockpit sees it (rad/s); `flow`: how fast they come
//   on toward the eye; `round`: the facets round it (whole);
//   `swirl`: how far the stars’ streaks curl, of the 2D version’s; `streak`:
//   the streaks’ colour in the tunnel and how much of it (0: their own
//   blue-white); and the jump’s flash, glow and ride ship’s engine colours
// TUNNEL_FRAG: the shader; tunnelUniforms(look, view) → its uniforms

import * as THREE from 'three';
import { TUNNEL_VOLUME_GLSL, volumeUniforms } from './tunnelVolume';

export const TUNNEL_LOOK = Object.freeze({
  deep: [0.006, 0.01, 0.045], // the dark between the facets: navy, near black
  mid: [0.08, 0.14, 0.58], // its body: ultramarine (Jedi’s 65, 65, 255, dimmed)
  azure: [0.2, 0.46, 1], // a lit facet (A New Hope’s cool blue, 119, 147, 255, in linear)
  violet: [0.5, 0.42, 0.86], // the odd lavender facet and the far end’s glow (Clones’ mauve, bluer)
  pale: [0.68, 0.86, 1], // the creases and the streaks
  core: [0.95, 0.97, 1], // its heart, and the streaks’ cores (Clones’ near-white)
  lip: [0.85, 0.95, 1],
  wind: 0.025,
  turn: 0.3,
  flow: 4.2,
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
const NUMBERS = { uWind: 'wind', uTurn: 'turn', uFlow: 'flow', uRound: 'round' };

export function tunnelUniforms(look, view) {
  const u = { uView: { value: view }, uTime: { value: 0 }, uAmount: { value: 0 }, uHole: { value: 0 }, ...volumeUniforms() };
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
uniform float uRound;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uAzure;
uniform vec3 uViolet;
uniform vec3 uPale;
uniform vec3 uCore;
uniform vec3 uLip;

const float TAU = 6.2831853;
${TUNNEL_VOLUME_GLSL}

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
// (three octaves: the wisps and the veil, where a fourth is finer than shows)
float cloud3(vec3 p) {
  float a = 0.5;
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    sum += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return sum / 0.875;
}
const float PI = 3.1415927;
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
  float ang = atan(p.y, p.x);
  // a tube seen from its axis: a pixel's wall lies one over its distance from the middle down it, in
  // the tube's radii (held off the very middle, where the far end's light covers it)
  float depth = 0.5 / max(r, 0.012);
  float flow = uTime * uFlow;
    // round it, the walls winding as they go down (a slow helix) and turning (clockwise, as the cockpit sees it)
  float turn = ang + depth * uWind + uTime * uTurn;
  vec2 ring = vec2(cos(turn), sin(turn));
  float around = turn / TAU;
  float far = smoothstep(2.2, 10.0, depth); // (lost toward the light at its far end)

  // its walls: big billows of cloud, about twice as long as they are wide, so they come on at you as
  // masses on a wall and not as lines from a point (Jedi's navy to ultramarine)
  // (made ahead, once it's here: Houdini's solve of the walls, marched out through its shell,
  // tunnelVolume.js; till then, the same walls from noise)
  float n;
  float lit;
  vec3 c;
  if (uVolOn > 0.5) {
    vec4 vol = tunnelVolume(ang, r, uTime, uDeep, uMid, uAzure, uViolet, uPale);
    c = vol.rgb;
    n = vol.a;
    lit = smoothstep(0.15, 0.9, dot(vol.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(uPale.g, 1e-3));
  } else {
    n = cloud(vec3(ring * 2.2, depth * 1.6 + flow * 0.6));
    c = mix(uDeep, uMid, smoothstep(0.18, 0.7, n));
    // ridged wisps over them, drawn out down the wall, lit azure to pale where the cloud is thick, the
    // odd one lavender (Clones')
    float w = cloud3(vec3(ring * 4.2 + 3.0, depth * 1.4 + flow * 0.55));
    float ridge = pow(1.0 - abs(2.0 * w - 1.0), 4.0);
    lit = ridge * smoothstep(0.3, 0.7, n);
    float lav = smoothstep(0.55, 0.8, noise(vec3(ring * 1.8 + 11.0, depth * 0.6 + flow * 0.25)));
    c = mix(c, mix(uAzure, uViolet, lav * 0.75), smoothstep(0.12, 0.55, lit) * 0.85);
    c = mix(c, uPale, smoothstep(0.5, 0.95, lit) * 0.7);
  }
  // the tin foil's crinkle over it all (A New Hope's): soft facets the same size on the screen down the
  // wall (by the log of the depth), faded out toward the far end
  float detail = smoothstep(0.04, 0.3, r);
  vec3 foil = facets(vec2(around * uRound, (log(depth) + flow * 0.12) * uRound / (TAU * 3.0)), uRound);
  c *= mix(1.0, 0.8 + 0.3 * smoothstep(0.9, 0.1, foil.x) + 0.1 * foil.z, detail);
  // a veil of pale vapour on a thinner tube inside it, coming on faster: the walls seen through it
  float d2 = 0.28 / max(r, 0.012);
  float v = cloud3(vec3(ring * 3.2 + 7.0, d2 * 2.4 + flow * 0.9));
  // (blue, not white: no white streaks in the tunnel, the owner, 2026-12-17)
  c += mix(uMid, uAzure, 0.7) * smoothstep(0.58, 0.9, v) * (1.0 - far) * 0.3;
  // now and then a burst of light flashes down one side of it and is gone (Rogue One's, the shows')
  float slot = floor(uTime / 1.7);
  float since = uTime - slot * 1.7;
  float burst = step(0.3, hash2(vec2(slot, 3.1))) * smoothstep(0.0, 0.05, since) * exp(-since * 5.0);
  float side = abs(mod(ang - hash2(vec2(slot, 7.7)) * TAU + PI, TAU) - PI);
  float at = 8.0 - since * 18.0; // (it comes on down the tunnel toward the eye)
  float stretch = exp(-side * side / 0.3) * exp(-pow((depth - at) / (1.5 + 0.4 * depth), 2.0));
  c += uAzure * burst * (stretch * (0.5 + 1.5 * lit) + 0.12); // (the walls' own blue, never a white streak)
  // bands of light coming on down it, as if past rings of it
  float band = pow(0.5 + 0.5 * sin((depth * 0.32 + flow * 0.45) * TAU + n * 2.5), 6.0);
  c *= 0.93 + 0.14 * band;
  // its far end: a vanishing point the walls stream out of, not a disc laid over them. The walls run
  // on into it, a little hazed, lit the more the nearer the light they are; the light itself a point
  // whose glow falls off as one over the distance squared (a lamp down a long tube, through haze), so
  // only its last few pixels burn white
  c = mix(c, mix(uMid, uPale, 0.3), far * 0.35);
  c *= 1.0 + 0.07 / (r + 0.045);
  c += mix(uPale, uCore, 1.0 - smoothstep(0.0, 0.06, r)) * (0.0016 / (r * r + 0.00045)) + uViolet * exp(-r * r / 0.05) * 0.12;
  // and darker by the eye, the walls rushing past there
  c *= 1.0 - 0.18 * smoothstep(1.1, 2.2, r);
  // the film's shoulder (nothing tone-maps the overlay, look.js): light past the knee rolls off to
  // white instead of clipping flat, each channel on its own, so the brightest blue gas goes white-blue
  // (the volume march applies its own shoulder; keep one shoulder only for the noise fallback)
  if (uVolOn <= 0.5) {
    vec3 over_ = max(c - 0.62, 0.0);
    c = min(c, 0.62) + 0.38 * (1.0 - exp(-over_ / 0.38));
  }
  // the way out: an organic, cloud-warped volumetric dissolving aperture from the middle
  float wave = 0.14 * (sin(ang * 3.0 + uTime * 1.4) * 0.5 + sin(ang * 5.0 - uTime * 1.9 + r * 3.0) * 0.35 + (n - 0.5) * 0.6);
  float open = uHole > 0.0 ? smoothstep(uHole - 0.18, uHole + 0.36, r + wave) : 1.0;
  vec3 rim = uHole > 0.0 ? mix(uAzure, uPale, 0.35) * exp(-pow((r + wave - uHole) / 0.11, 2.0)) * smoothstep(0.0, 0.12, uHole) * (1.0 - smoothstep(1.2, 2.2, uHole)) * 0.45 : vec3(0.0);
  c += rim;
  float a = uAmount * open;
  gl_FragColor = vec4(c * a, a);
}
`;
