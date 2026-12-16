// The ground's look after its layers are weighed: water on it, its crevices and ridges, and how two layers
// meet. Pure, with a GLSL twin; read by the ground's material (ground.js).
//
//  - Wet (Lagarde, Water drop 3a, 2013, after Jensen et al. 1999): water fills a porous surface's pores and
//    darkens it (its albedo toward its square), less a dense one; the film smooths every surface; a pool
//    stands over it as a dark mirror.
//  - Crevices and ridges (the guideline's "darker wet accumulation in crevices, weathered lighter rock on
//    exposed ridges"): from the ground's crest (groundfields.js, -1 hollow .. +1 crest), a hollow is darker,
//    sees less sky and gathers water first; a crest is bleached lighter and drier.
//  - Height join: where two layers meet, the higher of their scanned surfaces shows within a band, so stones
//    stand through soil and snow fills hollows first, not a cross-fade.
export const LOOK = Object.freeze({
  hollowDark: 0.3, // a full hollow's albedo is this much darker
  hollowAo: 0.45, //  and sees this much less sky
  hollowWet: 0.6, //  and holds this much more of the water
  crestLight: 0.14, // a full crest is this much lighter
  crestDry: 0.5, //   and this much drier
  filmRough: 0.45, // the film takes off this share of the roughness of a porous surface
  filmFloor: 0.22, // and leaves no surface smoother than this (only a pool is a mirror)
  poolRough: 0.04, // a pool's roughness
  poolDark: 0.55, //  and its albedo's share left under the water
  band: 0.2, //       the height band, as a share of a layer's span, within which layers blend
});
// How porous each layer is, 0..1: how far water darkens it (a share of the way to its albedo squared).
export const POROSITY = Object.freeze({ bedrock: 0.2, scree: 0.45, soil: 0.85, sediment: 0.8, cover: 0.6, snow: 0.05 });
// How far a film of water smooths each layer: bare rock and wet gravel shine; leaves, litter and snow stay rough.
export const SHEEN = Object.freeze({ bedrock: 1, scree: 0.8, soil: 0.6, sediment: 0.8, cover: 0.2, snow: 0.15 });

const sat = (x) => Math.min(1, Math.max(0, x));

export function wetOf(albedo, roughness, wet, pool, porosity, sheen = 1) {
  const darken = wet * porosity, keep = 1 - pool * (1 - LOOK.poolDark);
  const out = albedo.map((a) => (a + (a * a - a) * darken) * keep);
  const film = Math.max(Math.min(roughness, LOOK.filmFloor), roughness * (1 - wet * sheen * LOOK.filmRough * (2 - porosity)));
  return { albedo: out, roughness: film + (LOOK.poolRough - film) * pool };
}

export function cavityOf(crest, wet) {
  const hollow = sat(-crest), ridge = sat(crest);
  return { tone: 1 - LOOK.hollowDark * hollow + LOOK.crestLight * ridge, ao: 1 - LOOK.hollowAo * hollow, wet: sat(wet * (1 + LOOK.hollowWet * hollow) * (1 - LOOK.crestDry * ridge)) };
}

export function heightJoin(weights, heights) {
  const a = weights.map((w, i) => (w > 0 ? w + heights[i] : -Infinity));
  const top = Math.max(...a) - LOOK.band;
  const b = a.map((x) => Math.max(0, x - top));
  const sum = b.reduce((s, x) => s + x, 0);
  return b.map((x) => x / sum);
}

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
export const lookGLSL = /* glsl */ `
const float gsPorosity[6]=float[6](${['bedrock', 'scree', 'soil', 'sediment', 'cover', 'snow'].map((k) => f(POROSITY[k])).join(',')});
const float gsSheen[6]=float[6](${['bedrock', 'scree', 'soil', 'sediment', 'cover', 'snow'].map((k) => f(SHEEN[k])).join(',')});
void gsWet(inout vec3 albedo,inout float rough,float wet,float pool,float porosity,float sheen){
  albedo=mix(albedo,albedo*albedo,wet*porosity)*(1.-pool*(1.-${f(LOOK.poolDark)}));
  rough=max(min(rough,${f(LOOK.filmFloor)}),rough*(1.-wet*sheen*${f(LOOK.filmRough)}*(2.-porosity)));
  rough=mix(rough,${f(LOOK.poolRough)},pool);
}
// x tone, y sky seen, z the water held, from the crest and the water there.
vec3 gsCavity(float crest,float wet){
  float hollow=clamp(-crest,0.,1.),ridge=clamp(crest,0.,1.);
  return vec3(1.-${f(LOOK.hollowDark)}*hollow+${f(LOOK.crestLight)}*ridge,1.-${f(LOOK.hollowAo)}*hollow,
    clamp(wet*(1.+${f(LOOK.hollowWet)}*hollow)*(1.-${f(LOOK.crestDry)}*ridge),0.,1.));
}
float gsJoinTop(float w,float h){return w>0.?w+h:-1e9;}
`;
