// A cloud's columns, solved in Houdini and marched here: what a Houdini brick
// (houdiniShape.js's texture) puts inside a nebula, on top of the gas
// nursery.js already draws there, which stays as it is.
//
// The brick holds a solved form at a few voxels to a column's edge: r the hot
// gas that left the dust and g the dust, both as sqrt(value / top), b the
// cluster's light left there. A frame at 3840 x 2160 sees far finer than a
// voxel, so the march takes the brick as the shape and the light, and cuts
// the dust's edge from it: the stored dust plus a little of the same
// turbulence the gas is made of (drawn out along the light, as the folds down
// a column are) against a narrow threshold. So a column is a hard, ragged
// outline at any distance, as it is in Hubble's plate, never a blur.
//
// nebBrickAt(q, side, dust, glow): at q (the brick's box, -1 to 1), how thick
//   the dust is and the light given off there: the ionised skin in this
//   place's own lines, hydrogen's and sulphur's on the front and oxygen's
//   where the gas has thinned; and the dust's face, lit by the cluster through
//   what is left of its light, its shadowed side by the glow round it.
// nebBrickNear(q): whether anything is near enough to march finely for (the
//   brick's coarse mip, its mean over 16 voxels).
// BRICK_STEPS: how many pieces each of the march's steps is cut into there.
export const BRICK_STEPS = Object.freeze({ low: 3, mid: 4, high: 5, ultra: 8 });

// gas: the skin's light; dust: its opacity a radius; face: the light its faces
// give back; fill: the brick's half width against the cloud's radius, inverted.
// A bake's meta.json may carry its own (houdiniShape.js's shapeTune); this is
// the look of pillars-4 at 256 in the game at 4K.
export const BRICK_TUNE = Object.freeze([420, 170, 3, 1.85]);

export const BRICK = /* glsl */ `
#ifdef NEB_SHAPE
uniform highp sampler3D uShape;
uniform float uShapeReady;
uniform vec4 uShapeTune; // (BRICK_TUNE)
uniform vec3 uShapeStar; // (toward the cluster that lights it, the brick's axes)
bool nebBrickNear(vec3 q) {
  if (any(greaterThan(abs(q), vec3(1.06)))) return false;
  vec4 s = textureLod(uShape, q * .5 + .5, 4.);
  return s.r + s.g > .004;
}
void nebBrickAt(vec3 q, vec3 seed, vec3 c0, vec3 c1, vec3 c2, out float dust, out vec3 glow) {
  dust = 0.;
  glow = vec3(0.);
  if (any(greaterThan(abs(q), vec3(1.)))) return;
  vec3 u = q * .5 + .5;
  vec4 s = textureLod(uShape, u, 0.);
  if (s.r + s.g < .012) return;
  vec3 drawn = q - uShapeStar * dot(q, uShapeStar) * .6;
  vec4 broad = nurseryNoise(drawn * 2.9 + seed);
  vec4 fine = nurseryNoise(drawn.yzx * 7.3 + seed.zxy + .12 * broad.xyz);
  vec4 grain = nurseryNoise(q.zxy * 17.1 + seed.yzx + .1 * fine.xyz);
  float rough = .5 * broad.x + .36 * fine.y + .22 * grain.z;
  // (only where the brick has an edge: no dust is made in the open, none lost deep inside)
  float edge = smoothstep(.03, .2, s.g) * (1. - smoothstep(.62, .9, s.g));
  float solid = smoothstep(.27, .37, s.g + .42 * rough * edge);
  dust = uShapeTune.y * solid * (.55 + .9 * s.g) + 3. * s.g * s.g;
  vec3 oxygen = mix(c0, vec3(.037, .60, .88), .72);
  vec3 hydrogen = mix(c1, vec3(.87, .096, .16), .5);
  vec3 sulphur = mix(c2, vec3(1., .57, .25), .72);
  float thick = s.r * s.r;
  float skin = thick * (1. - solid) * (.55 + 1.5 * max(0., .5 + broad.y + .8 * fine.x));
  glow = mix(oxygen * 1.1, mix(sulphur * 1.2, hydrogen, .28), smoothstep(.06, .42, s.r)) * skin * uShapeTune.x;
  if (solid < .01) return;
  // the dust's face: its slope from a mip a little coarser than the voxels, roughened by the same turbulence
  const float E = .018;
  vec3 slope = vec3(
    textureLod(uShape, u + vec3(E, 0., 0.), 1.5).g - textureLod(uShape, u - vec3(E, 0., 0.), 1.5).g,
    textureLod(uShape, u + vec3(0., E, 0.), 1.5).g - textureLod(uShape, u - vec3(0., E, 0.), 1.5).g,
    textureLod(uShape, u + vec3(0., 0., E), 1.5).g - textureLod(uShape, u - vec3(0., 0., E), 1.5).g);
  vec3 face = normalize(-slope + .16 * (fine.xyz + .7 * grain.yzx) + 1e-5);
  float toward = max(dot(face, uShapeStar), 0.);
  float ajar = .5 + .5 * dot(face, uShapeStar);
  vec3 lamp = vec3(1., .80, .62) * (s.b * (.25 + 1.5 * toward)) + (oxygen * .10 + sulphur * .07) * ajar * ajar + vec3(.010, .008, .009);
  glow += dust * vec3(.62, .40, .27) * (.7 + .9 * fine.w + .5 * broad.z) * lamp * uShapeTune.z * .5;
}
#endif
`;
