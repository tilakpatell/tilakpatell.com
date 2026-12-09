// The Starlight shift, the boost's sky (the owner's pick of the boost looks,
// 2026-12-09): the far sky's light bent toward where the ship is going, as
// light is seen from a ship at a share of its speed (relativistic
// aberration), so the stars and the galaxy's band bunch ahead as the boost
// takes hold and spread back as it's let go; ahead they're bluer and
// brighter, round the rim redder and dimmer. Only the far sky: the worlds,
// stations and ships near enough to fly at stay where they are, so a boost
// never moves what's aimed at.
//
// Each far material takes the one pair of uniforms (createStarShift's,
// shared, so one set() a frame moves them all) and the GLSL: its vertex
// shader puts a far point, in the camera's space, where its light is now
// seen (starlit), and colours it by where that is (starTint). In the
// camera's space, the heading is lib/three/speedFx.js's `heading`, the
// level lib/flight/speedFeel.js's look.beta.
//
// STAR_SHIFT: { ahead (how near the heading, as a cosine, the blue begins;
//   as far the other way the red), tint (how much of β the colour takes) }
// bendLight(dir, fwd, beta) → where a light from `dir` is seen (unit
//   [x, y, z]s; β the share of light's speed along `fwd`, negative to bend back)
// shiftTint(seen, fwd, beta) → [r, g, b]: the light seen at `seen`, coloured
// createStarShift() → { uniforms: { uStarBeta, uStarFwd }, set(beta, heading), share(root) }
//   (a heading, a Vector3 in the camera's space, not ahead of the camera, or
//   none, bends nothing); share points every material under `root` that
//   takes the shift (has a uStarBeta) at this one pair: cheap, and safe to
//   call each frame, so a material made since is taken too; seen(v) moves
//   a far point in the camera's space (a Vector3) to where it's drawn, for
//   what's put over it on the page (the twinkle on the light the nose is on)
// STAR_SHIFT_GLSL → vec3 starlit(vec3 v), vec3 starTint(vec3 v): v a point
//   in the camera's space (modelViewMatrix's), the one at its own distance

import * as THREE from 'three';

export const STAR_SHIFT = Object.freeze({ ahead: 0.82, tint: 1.7 });
// (the colour ahead and round the rim, at the full of the tint: times the light's own)
const BLUE = [0.55, 0.8, 1.6];
const RED = [1.6, 0.7, 0.4];

export function bendLight(dir, fwd, beta) {
  if (!beta) return [...dir];
  const c = dir[0] * fwd[0] + dir[1] * fwd[1] + dir[2] * fwd[2];
  const cs = (c + beta) / (1 + beta * c);
  const p = [dir[0] - fwd[0] * c, dir[1] - fwd[1] * c, dir[2] - fwd[2] * c];
  const l = Math.hypot(...p);
  if (l < 1e-9) return [...dir];
  const s = Math.sqrt(Math.max(0, 1 - cs * cs)) / l;
  return [0, 1, 2].map((i) => fwd[i] * cs + p[i] * s);
}

export function shiftTint(seen, fwd, beta) {
  if (!beta) return [1, 1, 1];
  const c = seen[0] * fwd[0] + seen[1] * fwd[1] + seen[2] * fwd[2];
  // (k held to ±1 after β: past it the rim's light went below nothing, −0.15 at
  // the top of super speed, which an additive star takes away; proofs/Proofs/Boost.lean)
  const k = Math.max(-1, Math.min(1, Math.max(-1, Math.min(1, (c - STAR_SHIFT.ahead) / (1 - STAR_SHIFT.ahead))) * beta * STAR_SHIFT.tint));
  const glow = 1 + 0.9 * k;
  const to = k > 0 ? BLUE : RED;
  return to.map((x) => glow * (1 + (x - 1) * Math.abs(k)));
}

export function createStarShift() {
  const uniforms = { uStarBeta: { value: 0 }, uStarFwd: { value: new THREE.Vector3(0, 0, -1) } };
  return {
    uniforms,
    set(beta, heading) {
      const ahead = heading && heading.z < -1e-3;
      uniforms.uStarBeta.value = ahead ? Math.max(0, Math.min(0.95, beta)) : 0;
      if (ahead) uniforms.uStarFwd.value.copy(heading).normalize();
    },
    seen(v) {
      const b = uniforms.uStarBeta.value;
      const r = v.length();
      if (!b || !r) return v;
      const f = uniforms.uStarFwd.value;
      const [x, y, z] = bendLight([v.x / r, v.y / r, v.z / r], [f.x, f.y, f.z], b);
      return v.set(x * r, y * r, z * r);
    },
    share(root) {
      root?.traverse((o) => {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m?.uniforms?.uStarBeta && m.uniforms.uStarBeta !== uniforms.uStarBeta) {
            m.uniforms.uStarBeta = uniforms.uStarBeta;
            m.uniforms.uStarFwd = uniforms.uStarFwd;
          }
        }
      });
    },
  };
}

const f = (n) => n.toFixed(3);
const vec = (c) => `vec3(${c.map(f).join(', ')})`;

export const STAR_SHIFT_GLSL = /* glsl */ `
uniform float uStarBeta;
uniform vec3 uStarFwd;
vec3 starBend(vec3 d, float b) {
  float c = dot(d, uStarFwd);
  float cs = (c + b) / (1.0 + b * c);
  vec3 p = d - uStarFwd * c;
  float l = length(p);
  return l < 1e-6 ? d : uStarFwd * cs + p / l * sqrt(max(0.0, 1.0 - cs * cs));
}
vec3 starlit(vec3 v) {
  if (uStarBeta < 1e-4) return v;
  float r = length(v);
  return starBend(v / max(r, 1e-6), uStarBeta) * r;
}
vec3 starTint(vec3 v) {
  if (uStarBeta < 1e-4) return vec3(1.0);
  float k = clamp(clamp((dot(normalize(v), uStarFwd) - ${f(STAR_SHIFT.ahead)}) / ${f(1 - STAR_SHIFT.ahead)}, -1.0, 1.0) * uStarBeta * ${f(STAR_SHIFT.tint)}, -1.0, 1.0);
  return (1.0 + 0.9 * k) * mix(vec3(1.0), k > 0.0 ? ${vec(BLUE)} : ${vec(RED)}, abs(k));
}`;
