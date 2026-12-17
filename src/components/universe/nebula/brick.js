// A cloud's columns, solved in Houdini and marched here: what a Houdini brick
// (houdiniShape.js's texture) puts inside a nebula, on top of the gas
// nursery.js already draws there, which stays as it is.
//
// The brick holds a solved form at a few voxels to a column's edge: r the hot
// gas that left the dust and g the dust, both as sqrt(value / top), b the
// cluster's light left there. The solve carries the form: its eroded edges,
// fronts and streaks are the brick's own. A frame at 3840 x 2160 sees finer
// than a voxel, so the march cuts the dust's edge from the stored dust against
// a narrow threshold, roughened only below a voxel's size (the noise is
// scaled to the brick's own voxels): so an edge is hard and ragged at any
// distance, as in Hubble's plate, never a blur, and never a shape the noise
// drew. Round the edge the thin dust the solve left lets the glow through.
//
// nebBrickAt(shape, star, tune, q, seed, c0, c1, c2, dust, glow): at q (the brick's box, -1 to 1), how thick
//   the dust is and the light given off there: the ionised skin on the faces
//   the cluster still reaches, a thin warm rim in hydrogen's and sulphur's
//   lines, fainter oxygen where it has thinned, and none on a shadowed side;
//   and the dust, lit by the cluster through what is left of its light (the
//   solve's), mostly by how much light is left and a little by its slope, so
//   a column reads as gas, not as rock.
// nebBrickNear(shape, q): whether anything is near enough to march finely for (the
//   brick's coarse mip, its mean over 16 voxels).
export const BRICK_STEPS = Object.freeze({ low: 3, mid: 4, high: 5, ultra: 8 });

// gas: the skin's light; dust: its opacity a radius; face: the light its faces
// give back; fill: the brick's half width against the cloud's radius, inverted.
// A bake's meta.json may carry its own (houdiniShape.js's shapeTune); this is
// the look of pillars-4 at 256 in the game at 4K.
export const BRICK_TUNE = Object.freeze([420, 170, 3, 1.85]);

// (houdiniShapeMarch.js's contract: the brick's texture, toward its light and its tune are handed in)
export const BRICK = /* glsl */ `
bool nebBrickNear(highp sampler3D uShape, vec3 q) {
  if (any(greaterThan(abs(q), vec3(1.06)))) return false;
  vec4 s = textureLod(uShape, q * .5 + .5, 4.);
  return s.r + s.g > .004;
}
void nebBrickAt(highp sampler3D uShape, vec3 uShapeStar, vec4 uShapeTune, vec3 q, vec3 seed, vec3 c0, vec3 c1, vec3 c2, out float dust, out vec3 glow) {
  dust = 0.;
  glow = vec3(0.);
  if (any(greaterThan(abs(q), vec3(1.)))) return;
  vec3 u = q * .5 + .5;
  vec4 s = textureLod(uShape, u, 0.);
  if (s.r + s.g < .012) return;
  // (below a voxel only: the noise's broadest lump is one of the brick's voxels, its finest a sixteenth)
  float vox = float(textureSize(uShape, 0).x);
  vec4 grain = nurseryNoise(q * vox * .125 + seed);
  vec4 grit = nurseryNoise(q.zxy * vox * .31 + seed.yzx + .2 * grain.xyz);
  float rough = .7 * grain.x + .45 * grit.y;
  // (only where the brick has an edge: no dust is made in the open, none lost deep inside)
  float edge = smoothstep(.03, .2, s.g) * (1. - smoothstep(.62, .9, s.g));
  float solid = smoothstep(.29, .35, s.g + .3 * rough * edge);
  // the solid dust, and the thin dust the solve left round it (s.g squared is its density)
  dust = uShapeTune.y * (solid * (.5 + .8 * s.g) + .22 * s.g * s.g * (1. - solid));
  vec3 oxygen = mix(c0, vec3(.037, .60, .88), .72);
  vec3 hydrogen = mix(c1, vec3(.87, .096, .16), .5);
  vec3 sulphur = mix(c2, vec3(1., .57, .25), .72);
  // the skin: dense hot gas (s.r cubed keeps the thin, bright front and drops the broad haze) where light still reaches
  float sunlit = smoothstep(.06, .5, s.b);
  float skin = 2. * s.r * s.r * s.r * sunlit * (1. - solid) * (.8 + .5 * grain.w);
  glow = mix(oxygen * .45, mix(sulphur * 1.25, hydrogen, .3), smoothstep(.04, .3, s.r)) * skin * uShapeTune.x;
  if (solid < .01 && s.g < .05) return;
  // the dust's slope, from a mip a little coarser than the voxels, roughened below a voxel
  const float E = .012;
  vec3 slope = vec3(
    textureLod(uShape, u + vec3(E, 0., 0.), 1.).g - textureLod(uShape, u - vec3(E, 0., 0.), 1.).g,
    textureLod(uShape, u + vec3(0., E, 0.), 1.).g - textureLod(uShape, u - vec3(0., E, 0.), 1.).g,
    textureLod(uShape, u + vec3(0., 0., E), 1.).g - textureLod(uShape, u - vec3(0., 0., E), 1.).g);
  vec3 face = normalize(-slope + .08 * grit.xyz + 1e-5);
  float toward = max(dot(face, uShapeStar), 0.);
  float ajar = .5 + .5 * dot(face, uShapeStar);
  // (gas scatters the light it is given: how much is left there is most of it, the slope a little)
  vec3 lamp = vec3(1., .80, .62) * (s.b * (.6 + .55 * toward)) + (oxygen * .08 + sulphur * .06) * ajar + vec3(.010, .008, .009);
  glow += dust * vec3(.62, .40, .27) * (.85 + .3 * grain.z) * lamp * uShapeTune.z * .5;
}
`;
