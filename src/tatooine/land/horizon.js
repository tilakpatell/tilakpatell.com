// The land shadowing itself, from Houdini's horizon map (#3001, 7785197438):
// at each point, the horizon's elevation in eight directions, clockwise
// from north. A sun lower than the horizon toward it is hidden behind the
// land; across its disc it fades. The same in the shader (HORIZON_GLSL).
// Pure.

export const DIRECTIONS = 8
// a horizon byte's range, degrees: -10 (looking down a slope) to 80
export const HORIZON_LO = -10, HORIZON_HI = 80
// half the softening, degrees: about a sun's disc and the land's own roughness
export const SOFT = 0.75

/** A direction's azimuth, degrees clockwise from north, from its world x (east) and z (south). */
export function azimuthOf(x, z) {
  const a = (Math.atan2(x, -z) * 180) / Math.PI
  return a < 0 ? a + 360 : a
}

/** The horizon's elevation toward an azimuth, from the eight, interpolated between neighbours. */
export function horizonToward(angles, azimuth) {
  const t = (((azimuth % 360) + 360) % 360) / (360 / DIRECTIONS)
  const i = Math.floor(t) % DIRECTIONS, f = t - Math.floor(t)
  return angles[i] * (1 - f) + angles[(i + 1) % DIRECTIONS] * f
}

/** How much of a sun in world direction (x, y, z), y up, the land lets through: 0 hidden, 1 clear. */
export function sunThrough(angles, x, y, z) {
  const elevation = (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI
  const h = horizonToward(angles, azimuthOf(x, z))
  const t = Math.min(1, Math.max(0, (elevation - h + SOFT) / (2 * SOFT)))
  return t * t * (3 - 2 * t)
}

/** A horizon angle to a byte, and back. */
export const horizonByte = (deg) => Math.round(255 * Math.min(1, Math.max(0, (deg - HORIZON_LO) / (HORIZON_HI - HORIZON_LO))))
export const byteHorizon = (b) => HORIZON_LO + (b / 255) * (HORIZON_HI - HORIZON_LO)

// uHorizonA holds directions 0–3 (N, NE, E, SE), uHorizonB 4–7 (S, SW, W, NW),
// each 0..1 over HORIZON_LO..HORIZON_HI; uv is the class grid's.
export const HORIZON_GLSL = /* glsl */ `
float tlSunThrough(vec3 dir, vec2 uv) {
  vec4 a = texture(uHorizonA, uv), b = texture(uHorizonB, uv);
  float h[8] = float[8](a.r, a.g, a.b, a.a, b.r, b.g, b.b, b.a);
  float az = degrees(atan(dir.x, -dir.z));
  if (az < 0.0) az += 360.0;
  float t = az / 45.0;
  int i = int(floor(t)) % 8;
  float f = fract(t);
  float horizon = ${HORIZON_LO.toFixed(1)} + ${(HORIZON_HI - HORIZON_LO).toFixed(1)} * mix(h[i], h[(i + 1) % 8], f);
  float elevation = degrees(asin(clamp(dir.y, -1.0, 1.0)));
  return smoothstep(horizon - ${SOFT.toFixed(2)}, horizon + ${SOFT.toFixed(2)}, elevation);
}
`
