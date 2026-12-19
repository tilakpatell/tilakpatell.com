// A ramped standard material for the one picture (./picture.js and its twin
// ./pictureNodes.js, `material({ ramp })`): a world with an art style keeps
// its drawn terminator (the shade stepped in bands, as a toon gradient
// draws it) and still takes what a standard material takes under the
// picture, the sky's light in the shade, a reflection and the key's
// shadow. three lights a toon material by the key alone, so under the
// picture its shade took nothing of the sky
// (docs/superpowers/HANDOFF-one-picture.md, step 6).
//
// Only the diffuse share of each direct light is stepped: three's
// n·l × colour becomes ramp(n·l) × colour there, and the specular, the
// environment, the reflection and the shadow are three's own (a glint
// stepped with the light would vanish low on a ball and jump where it
// crosses a band).
//
// The levels are a toon gradient's texels, read as three reads a toon
// material's gradientMap: at 0.5 + 0.5·n·l, the texels spread over n·l
// from −1 to 1, the nearest texel's (a gradientMap is drawn nearest). A
// cast's own map so puts its bands at the angles it put them at as a toon
// material. Past the terminator (n·l at or below 0) the key gives nothing:
// that side is the sky's.
//
//   RAMP: the default, six texels whose lit half is three bands, nothing below n·l = 1/3, 0.45 to 2/3, 1
//   rampOf(ramp) → Float32Array of levels (an array as given, each held to 0 … 1, at most MAX; a
//     gradient texture's red channel, a texel a level; `true` or nothing: RAMP)
//   rampLevel(nl, levels) → the stepped light at a cosine
//   rampGlsl(levels) → `float pictureRamp( float nl )`, the levels baked in as constants
//   rampDiffuse(chunk, levels) → three's physical lights chunk with RE_Direct_Physical's diffuse
//     line lit by pictureRamp(n·l) × the light's colour (null if three's line is not there)

export const RAMP = Object.freeze([0, 0, 0, 0, 0.45, 1]);
export const MAX = 16;
// (the node side divides three's n·l back out of its diffuse; below this nothing is lit there anyway)
export const EPS = 1e-6;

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
  const out = a.slice(0, MAX).map((v) => Math.max(0, Math.min(1, Number(v) || 0)));
  return Float32Array.from(out.length ? out : RAMP);
}

// (the texel three's toon reads at this cosine, nearest; nothing on the side away from the light)
export const rampIndex = (nl, n) => Math.min(n - 1, Math.floor((0.5 + 0.5 * Math.min(1, nl)) * n));
export function rampLevel(nl, levels = RAMP) {
  if (!(nl > 0)) return 0;
  return levels[rampIndex(nl, levels.length)];
}

const lit = (v) => {
  const s = Number(v).toFixed(6);
  return s.includes('.') ? s : `${s}.0`;
};
export function rampGlsl(levels = RAMP) {
  const n = levels.length;
  return /* glsl */ `
const float PICTURE_RAMP[${n}] = float[${n}]( ${Array.from(levels, lit).join(', ')} );
float pictureRamp( float nl ) {
  if ( nl <= 0.0 ) return 0.0;
  int i = min( ${n - 1}, int( floor( ( 0.5 + 0.5 * min( nl, 1.0 ) ) * ${lit(n)} ) ) );
  return PICTURE_RAMP[ i ];
}`;
}

// three r187's diffuse line in RE_Direct_Physical (lights_physical_pars_fragment); its irradiance is
// dotNL × the light's colour, which the specular above it keeps, and its diffuseBRDF three's Lambert
// (or EON's rough diffuse, for a physical material with diffuseRoughness: a BRDF too, n·l not in it)
// (the ramped line takes directLight.color without a sheen's sheenEnergyComp, which the node side keeps:
// the same for material()'s standard one; a ramped physical material with sheen would differ slightly)
export const DIFFUSE_LINE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
const RAMPED_LINE = 'reflectedLight.directDiffuse += pictureRamp( dot( geometryNormal, directLight.direction ) ) * directLight.color * diffuseBRDF * ( 1.0 - F );';
export function rampDiffuse(chunk, levels = RAMP) {
  if (typeof chunk !== 'string' || chunk.split(DIFFUSE_LINE).length !== 2) return null;
  return `${rampGlsl(levels)}\n${chunk.replace(DIFFUSE_LINE, RAMPED_LINE)}`;
}
