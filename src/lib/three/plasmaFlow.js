// Carry surface features round a star. Adjacent latitudes overtake one
// another, with bounded shear so a long session doesn't stretch cells thin.
export const PLASMA_FLOW = /* glsl */ `
float plasmaTurn(float latitude, float seconds) {
  return seconds * 0.065 + 0.22 * sin(latitude * 4.5 - seconds * 0.32);
}
vec3 plasmaPoint(vec3 n, float turn) {
  float c = cos(turn), s = sin(turn);
  return vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
}
`;
