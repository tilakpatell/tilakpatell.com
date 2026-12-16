// The boost's rush, in the last pass (./post.js): the Edge rush, the owner's
// pick of the boost looks tried (2026-12-09). Out past the middle of the
// picture, where the ship and what it's flying at are, the picture is drawn
// back toward the point the flight heads for (lib/three/speedFx.js's
// vanishAt), more the further out, so the edges pour past and the middle
// holds still. Each of its reads back along the way is split by how far
// back it reads, red from the furthest and blue the nearest, so a star near
// a corner smears into a fringed streak, as a lens drawn past a light does,
// and the corners darken a little with it. One read a step: the fringe costs
// nothing over the smear.
//
// The ship itself holds still (the owner, 2026-12-16: “The acceleration
// effect is making the back of the ships weird”): the rush's still middle
// was a point between the ship and where it heads, and a chase view's hull
// reaches past it, so its stern and wings were drawn back toward the
// vanishing point and smeared out over the sky round them. Now the disc the
// ship covers on the screen (uShip: its middle, and its bounding sphere's
// radius as a share of the height; speedFx.js's rushFrom) is never smeared,
// and no read of the smear lands in it, so the hull neither streaks nor
// bleeds. Outside it the rush is as it was.
//
// And behind a boosting ship's engines the picture shimmers (the Engine
// burn's heat, as a film has it): the haze, a band from the stern down the
// flame, widening as it goes, where the picture is wavered by a noise
// carried down it.
//
// RUSH: the numbers. `full` calibrates the post’s optional blur,
//   `length` is the furthest a read goes back at that level,
//   as a share of the way to the vanishing point, `taps` the reads (fewer
//   on a small device), `vignette` how much darker the corners go at the
//   full, never past `darkest`, and `close` how far in toward the middle
//   the dark comes at the full. The owner, 2026-12-09, asked for less of
//   it: it was 0.75 to 0.85 dark, closing 0.06 in, the sides of the picture
//   a fifth as bright as at cruise (the pass's own vignette, 0.3, darkens
//   them to 0.7); 0.15 to 0.45, closing 0.03, leaves them four fifths
// HAZE: { wave (how far it wavers the picture, as a share of it), widen
//   (how many times wider at the flame's end than at the stern) }
// rushUniforms() → the uniforms ./post.js's last pass adds for these
// SHIP_EDGE: [inner, outer] of the ship's disc, as shares of its radius: still inside inner, the rush
//   full past outer
// shipStill(d) → how much of the rush a pixel d radii from the ship's middle takes, 0…1 (pure: the shader's twin)
// RUSH_GLSL → rushed(uv, lin) → lin, hazed(uv) → uv (needs the pass's own
//   scene(), noise(), uRush, uCenter, uAspect and uFrame, and RUSH_TAPS defined)

import * as THREE from 'three';

export const RUSH = Object.freeze({ full: 0.6, length: 0.1, taps: { small: 6, high: 10 }, vignette: 0.15, darkest: 0.45, close: 0.03 });
export const HAZE = Object.freeze({ wave: 0.006, widen: 5 });
export const SHIP_EDGE = Object.freeze([0.85, 1.1]);

export function shipStill(d) {
  const [a, b] = SHIP_EDGE;
  const t = Math.min(1, Math.max(0, (d - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export const rushUniforms = () => ({
  uVanish: { value: new THREE.Vector2(0.5, 0.5) },
  uShip: { value: new THREE.Vector3(0.5, 0.5, 0) }, // (the ship's disc: its middle, and its radius as a share of the height; 0 none)
  uHaze: { value: new THREE.Vector4(0.5, 0.5, 0.5, 0.5) },
  uHazeK: { value: 0 },
  uHazeW: { value: 0.01 },
  uTime: { value: 0 },
});

const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const RUSH_GLSL = /* glsl */ `
    uniform vec2 uVanish; // where the flight heads, on the canvas
    uniform vec3 uShip; // the ship's disc on the canvas: its middle (xy) and radius (z, a share of the height)
    // how much of the rush a pixel takes for the ship: none on its hull, all past its disc
    float shipStill(vec2 p) {
      if (uShip.z <= 0.0) return 1.0;
      float d = length((p - uShip.xy) * vec2(uAspect, 1.0)) / uShip.z;
      return smoothstep(${glsl(SHIP_EDGE[0])}, ${glsl(SHIP_EDGE[1])}, d);
    }
    uniform vec4 uHaze; // the haze's band: from the stern (xy) to the flame's end (zw)
    uniform float uHazeK, uHazeW, uTime; // how hard, how wide at the stern (as a share of the height), the clock
    vec3 rushed(vec2 uv, vec3 lin) {
      // the middle that holds still: halfway from the ship to where it's going,
      // kept on the canvas, wider than it is tall
      vec2 mid = clamp(mix(uCenter, uVanish, 0.5), 0.2, 0.8);
      float e = smoothstep(0.16, 0.8, length((uv - mid) * vec2(uAspect * 0.8, 1.2)));
      float k = uRush / ${glsl(RUSH.full)} * e * e * shipStill(uv);
      if (k < 0.001) return lin;
      vec2 d = uv - uVanish;
      // (each pixel's reads set off by the blue noise, moved each frame, so
      // at speed they smear into one streak and not copies stepped apart)
      float j = noise(uFrame + vec2(41.0, 7.0));
      vec3 acc = vec3(0.0);
      vec3 ws = vec3(0.0);
      for (int i = 0; i < RUSH_TAPS; i++) {
        float t = (float(i) + j) / float(RUSH_TAPS);
        vec2 at = uv - d * (k * ${glsl(RUSH.length)} * t);
        // (a read on the ship's hull is left out: it would bleed the hull out over the sky)
        vec3 w = (1.0 - 0.6 * t) * (0.3 + vec3(t, 1.0 - abs(2.0 * t - 1.0), 1.0 - t)) * shipStill(at);
        acc += w * scene(at);
        ws += w;
      }
      if (ws.g < 1e-4) return lin;
      return mix(lin, acc / max(ws, vec3(1e-4)), min(1.0, k * 4.0));
    }
    float hazeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float hazeNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hazeHash(i), hazeHash(i + vec2(1.0, 0.0)), f.x), mix(hazeHash(i + vec2(0.0, 1.0)), hazeHash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    vec2 hazed(vec2 uv) {
      vec2 a = vec2(uAspect, 1.0);
      vec2 pa = (uv - uHaze.xy) * a;
      vec2 ba = (uHaze.zw - uHaze.xy) * a;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
      float r = length(pa - ba * h) / (uHazeW * (1.0 + ${glsl(HAZE.widen - 1)} * h));
      // (from just past the mouth, not over the stern it leaves: the hull itself is never wavered)
      float m = exp(-r * r) * (1.0 - h) * smoothstep(0.02, 0.14, h);
      if (m < 0.01) return uv;
      // (carried down the flame, away from the stern)
      vec2 q = uv * a * 38.0 - normalize(ba + vec2(1e-6)) * uTime * 7.0;
      return uv + vec2(hazeNoise(q) - 0.5, hazeNoise(q + 17.3) - 0.5) * ${glsl(HAZE.wave)} * uHazeK * m;
    }`;
