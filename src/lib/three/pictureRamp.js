// A ramped standard material for the one picture (./picture.js and its twin
// ./pictureNodes.js, `material({ ramp })`): a world with an art style keeps
// its drawn terminator (the shade stepped in bands, as a toon gradient
// draws it) and still takes what a standard material takes under the
// picture, the sky's light in the shade, a reflection and the key's
// shadow. three lights a toon material by the key alone, so under the
// picture its shade went black (docs/superpowers/HANDOFF-one-picture.md,
// step 6).
//
// The direct light of a standard material is n·l times the light's colour;
// each direct light's colour is scaled by ramp(n·l) / n·l, so what reaches
// the surface is ramp(n·l) times the colour: stepped. Its shadow is in the
// light's colour already; the environment, the specular's shape and the
// reflection are left as they are.
//
//   RAMP: the default, three bands from the shade to the lit, [0, 0.45, 1]
//   rampOf(ramp) → Float32Array of levels (an array as given; a gradient
//     texture's red channel, as three's toon gradientMap)
//   rampLevel(nl, levels) → the stepped light at a cosine (0 at or below 0;
//     the level of the band n·l falls in, the bands evenly over 0 to 1)
//   rampScale(nl, levels) → what a light's colour is scaled by: rampLevel / max(n·l, EPS)
//   RAMP_GLSL: `float pictureRamp(float nl)` and `pictureRampScale(nl)`, over a uniform
//     `uPictureRamp[MAX]` and its count `uPictureRampN`
//   rampLights(lightsParsBegin) → three's lights chunk with each direct light's info (sun,
//     directional, point, spot) scaled by pictureRampScale(n·l) at the fragment's normal

export const RAMP = Object.freeze([0, 0.45, 1]);
export const MAX = 8;
export const EPS = 1e-3;

export function rampOf(ramp = RAMP) {
  if (ramp?.isTexture) {
    const img = ramp.image;
    const data = img?.data;
    if (!data || !img.width) return Float32Array.from(RAMP);
    const ch = Math.round(data.length / (img.width * (img.height || 1)));
    const n = Math.min(MAX, img.width);
    const max = data instanceof Uint8Array ? 255 : 1;
    return Float32Array.from({ length: n }, (_, i) => data[Math.floor((i * img.width) / n) * ch] / max);
  }
  const a = Array.isArray(ramp) || ArrayBuffer.isView(ramp) ? Array.from(ramp) : RAMP;
  return Float32Array.from(a.slice(0, MAX).map((v) => Math.max(0, Math.min(1, Number(v) || 0))));
}

export function rampLevel(nl, levels = RAMP) {
  if (!(nl > 0)) return 0;
  const n = levels.length;
  if (!n) return nl;
  const i = Math.min(n - 1, Math.floor(Math.min(1, nl) * n));
  return levels[i];
}

export const rampScale = (nl, levels = RAMP) => rampLevel(nl, levels) / Math.max(nl, EPS);

export const RAMP_GLSL = /* glsl */ `
uniform float uPictureRamp[${MAX}];
uniform int uPictureRampN;
float pictureRamp(float nl) {
  if (nl <= 0.0) return 0.0;
  int i = int(floor(min(nl, 1.0) * float(uPictureRampN)));
  i = min(i, uPictureRampN - 1);
  float level = 0.0;
  for (int k = 0; k < ${MAX}; k++) if (k == i) level = uPictureRamp[k];
  return level;
}
float pictureRampScale(float nl) { return pictureRamp(nl) / max(nl, ${EPS.toFixed(3)}); }`;

// Each kind of direct light's info, scaled as it's read: a wrapper a kind, and a macro sending three's
// own call in the light loop to it with the fragment's normal (`geometryNormal`, which three declares in
// its lights' chunk before the loops). The macros come after three's functions, which they wrap.
// (each behind its own guard, as three's function is: a scene with none of a kind has no such function)
const KINDS = [
  ['getSunLightInfo', 'SunLight', false, 'NUM_SUN_LIGHTS'],
  ['getDirectionalLightInfo', 'DirectionalLight', false, 'NUM_DIR_LIGHTS'],
  ['getPointLightInfo', 'PointLight', true, 'NUM_POINT_LIGHTS'],
  ['getSpotLightInfo', 'SpotLight', true, 'NUM_SPOT_LIGHTS'],
];
export function rampLights(chunk) {
  let out = `${chunk}\n${RAMP_GLSL}\n`;
  for (const [fn, type, at, count] of KINDS) {
    if (!chunk.includes(`void ${fn}(`)) continue;
    const w = `picture_${fn}`;
    out += `#if ${count} > 0\n`;
    out += at
      ? `void ${w}( const in ${type} l, const in vec3 p, const in vec3 n, out IncidentLight il ) { ${fn}( l, p, il ); il.color *= pictureRampScale( dot( n, il.direction ) ); }\n#define ${fn}( l, p, il ) ${w}( l, p, geometryNormal, il )\n`
      : `void ${w}( const in ${type} l, const in vec3 n, out IncidentLight il ) { ${fn}( l, il ); il.color *= pictureRampScale( dot( n, il.direction ) ); }\n#define ${fn}( l, il ) ${w}( l, geometryNormal, il )\n`;
    out += '#endif\n';
  }
  return out;
}
