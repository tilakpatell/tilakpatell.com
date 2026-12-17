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
// nebBrickAt(shape, tiles, index, sparse, rest, star, tune, q, seed, c0, c1, c2, dust, glow): at q (the brick's box, -1 to 1), how thick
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

// How far the solve may have carried the gas, as the bake stores it (nebula_bake.py's REST_RANGE).
export const BRICK_REST = 0.25;

// (houdiniShapeMarch.js's contract: the brick's texture, toward its light and its tune are handed in)
export const BRICK = /* glsl */ `
// the cavity's glow against the skin's (a share of BRICK_TUNE's gas)
const float BRICK_CAVITY = .005;
// The cavity: the ionised gas that fills the space the cluster's light reaches,
// Hubble's smooth blue-green glow the columns stand dark against. It is where
// the solve left the light whole and no dust (a coarse mip, so it is smooth,
// with no voxel or lump of it), brighter where the hot gas the fronts blew off
// has gathered, and it fades out well inside the brick's box so it has no faces.
// Light per unit of path, for every step through the brick, fine or coarse
// (houdiniShapeMarch.js's haze).
vec3 nebBrickHaze(highp sampler3D uShape, vec3 uShapeStar, vec4 uShapeTune, vec3 q, vec3 c0, vec3 c1, vec3 c2) {
  float inside = 1. - smoothstep(.15, 1.4, length(q * vec3(1., .75, 1.)));
  if (inside <= 0.) return vec3(0.);
  vec4 wide = textureLod(uShape, q * .5 + .5, 3.);
  float ionised = smoothstep(.35, .95, wide.b) * (1. - smoothstep(.04, .3, wide.g));
  vec3 oxygen = mix(c0, vec3(.037, .60, .88), .72);
  return mix(oxygen, vec3(.22, .78, .62), .4) * (ionised * inside * (1. + 4. * wide.r)) * BRICK_CAVITY * uShapeTune.x;
}
// the oxygen halo off a lit face against the skin's
const float BRICK_HALO = .004;
// the rim's thin line against the skin's, and the cluster's light scattered into a body against what it is given
const float BRICK_LINE = 8.;
const float BRICK_SCATTER = .9;
bool nebBrickNear(highp sampler3D uShape, vec3 q) {
  if (any(greaterThan(abs(q), vec3(1.06)))) return false;
  vec4 s = textureLod(uShape, q * .5 + .5, 4.);
  return s.r + s.g > .004;
}
// The brick at u (0 to 1), from its sparse fine tier where it has one
// (nebula_sparse.py): the index says which slot of the store holds the tile u
// is in; each tile carries its neighbour's first voxel, so a sample between
// two tiles is filtered as the dense volume's would be. A tile nothing was
// kept for is read from the dense tier, whose faint gas is all there is there.
vec4 nebBrickFine(highp sampler3D uShape, highp sampler3D tiles, highp sampler3D index, vec4 sparse, vec3 u) {
  if (sparse.w < .5) return textureLod(uShape, u, 0.);
  // (voxel centres at whole numbers, as a texture filters them)
  vec3 g = clamp(u * sparse.x - .5, 0., sparse.x - 1.);
  vec3 tile = min(floor(g / sparse.y), vec3(sparse.x / sparse.y - 1.));
  vec3 slot = texelFetch(index, ivec3(tile), 0).rgb * 255.;
  if (slot.r > 254.5) return textureLod(uShape, u, 0.);
  vec3 at = (floor(slot + .5) * (sparse.y + 1.) + (g - tile * sparse.y) + .5) / sparse.z;
  return textureLod(tiles, at, 0.);
}
void nebBrickAt(highp sampler3D uShape, highp sampler3D tiles, highp sampler3D index, vec4 sparse, highp sampler3D rest, vec3 uShapeStar, vec4 uShapeTune, vec3 q, vec3 seed, vec3 c0, vec3 c1, vec3 c2, out float dust, out vec3 glow) {
  dust = 0.;
  glow = vec3(0.);
  if (any(greaterThan(abs(q), vec3(1.)))) return;
  vec3 u = q * .5 + .5;
  vec4 s = nebBrickFine(uShape, tiles, index, sparse, u);
  if (s.r + s.g < .012) {
    glow = nebBrickHaze(uShape, uShapeStar, uShapeTune, q, c0, c1, c2);
    return;
  }
  // (below a voxel only: the noise's broadest lump is one of the brick's voxels, its finest a sixteenth)
  float vox = sparse.w > .5 ? sparse.x : float(textureSize(uShape, 0).x);
  // (read where the gas started, so the grain is carried with it: drawn out along
  // the flow off a face and the wind, as the solve moved it; q where there is no rest)
  vec3 from = textureSize(rest, 0).x > 1 ? q + (textureLod(rest, u, 0.).rgb * 2. - 1.) * ${BRICK_REST.toFixed(2)} : q;
  vec4 grain = nurseryNoise(from * vox * .125 + seed);
  // The edge as Hubble's plate has it: cut clean where the cluster looks at it, torn
  // into sheets and shreds on the shadowed side that hang away from the light (the
  // shreds' noise drawn out four times along it). No grain finer than this: the
  // finer grit drew short hairs all down a column at a voxel's size.
  float nearLit = textureLod(uShape, u, 1.).b;
  float facing = smoothstep(.04, .4, nearLit);
  vec3 across = from - uShapeStar * dot(from, uShapeStar);
  vec4 grit = nurseryNoise((across + uShapeStar * dot(from, uShapeStar) * .25) * vox * .2 + seed.yzx);
  float rough = mix(.7 * grain.x + .5 * grit.y, .2 * grain.x, facing);
  // (only where the brick has an edge: no dust is made in the open, none lost deep inside)
  float edge = smoothstep(.03, .2, s.g) * (1. - smoothstep(.62, .9, s.g));
  float solid = smoothstep(.29, .35, s.g + .3 * rough * edge);
  // the solid dust, and the thin dust the solve left round it (s.g squared is its density)
  dust = uShapeTune.y * (solid * (.5 + .8 * s.g) + .22 * s.g * s.g * (1. - solid));
  vec3 oxygen = mix(c0, vec3(.037, .60, .88), .72);
  vec3 sulphur = mix(c2, vec3(1., .57, .25), .72);
  // the front, as Hubble's plate has it at 100%: a thin rim hard against the dust
  // (dense hot gas: s.r cubed keeps only the thin front), in hydrogen's and
  // sulphur's lines, then a broad glow in oxygen's teal falling away from the
  // face over many times the rim's width (s.r, the thin gas the solve blew off
  // it). Both only where the cluster's light still reaches: no halo on a shadowed side.
  float sunlit = smoothstep(.06, .5, s.b);
  // (the rim: the thin band just outside the cut, a pixel or less at the cameras,
  // yellow-white where it faces the cluster; and the dense hot gas over it, fainter)
  float line = smoothstep(.2, .29, s.g + .3 * rough * edge) * (1. - solid);
  float skin = sunlit * (1. - solid) * (BRICK_LINE * line + 1.5 * s.r * s.r * s.r) * (.8 + .5 * grain.w);
  // (the gas leaves a lit face along the light, at right angles to it: rays, the
  // grain drawn out along the cluster's axis and only below a voxel across it)
  float ray = nurseryNoise(across * vox * .06 + seed.zxy).x;
  float halo = s.r * sunlit * (1. - solid) * (.45 + 1.1 * ray * ray);
  vec3 rim = mix(vec3(1., .95, .78), mix(mix(c1, vec3(.80, .92, .38), .6), sulphur, .3), .4);
  glow = rim * skin * uShapeTune.x + mix(oxygen, vec3(.25, .80, .78), .35) * halo * BRICK_HALO * uShapeTune.x;
  vec3 cavity = nebBrickHaze(uShape, uShapeStar, uShapeTune, q, c0, c1, c2);
  glow += cavity * (1. - solid);
  if (solid < .01 && s.g < .05) return;
  // the dust's slope, from a mip a little coarser than the voxels, roughened below a voxel
  const float E = .012;
  vec3 slope = vec3(
    textureLod(uShape, u + vec3(E, 0., 0.), 1.).g - textureLod(uShape, u - vec3(E, 0., 0.), 1.).g,
    textureLod(uShape, u + vec3(0., E, 0.), 1.).g - textureLod(uShape, u - vec3(0., E, 0.), 1.).g,
    textureLod(uShape, u + vec3(0., 0., E), 1.).g - textureLod(uShape, u - vec3(0., 0., E), 1.).g);
  vec3 face = normalize(-slope + .08 * grit.xyz + 1e-5);
  float toward = max(dot(face, uShapeStar), 0.);
  // (gas scatters the light it is given: how much is left there is most of it, the slope a little;
  // the shade has only the cavity's faint fill, so it is near black)
  float given = s.b * (.6 + .55 * toward);
  // (and the glow all round, scattered in: most at the thin edges, least in a thick core)
  float round = .22 * (.2 + .8 * (1. - smoothstep(.35, .85, s.g)));
  // (and the cluster's light scattered in from its side: what a few voxels round
  // were given, brighter on the folds turned to it and where the dust is thin, so a
  // body shows its ridges and hollows all the way down, not one black)
  float scatter = textureLod(uShape, u, 2.).b * ((.3 + .7 * toward) + .5 * (1. - smoothstep(.3, .8, s.g)));
  vec3 lamp = vec3(1., .80, .62) * (given + round + BRICK_SCATTER * scatter) + cavity * 2.;
  // the dust's own colour by the light it is given: deep red-brown where little is
  // left, pale tan where the cluster still reaches (no one even mid-brown)
  vec3 albedo = mix(vec3(.34, .13, .07), vec3(.72, .52, .36), smoothstep(.04, .55, given));
  glow += dust * albedo * (.85 + .3 * grain.z) * lamp * uShapeTune.z * .5;
}
`;
