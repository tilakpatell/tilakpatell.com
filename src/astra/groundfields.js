// Ground fields: what the drawing and the placing read of the ground's shape, as rules apart from both.
//
// The height (terrain.js, relief.js, landforms.js) says where the ground is. These say what lies on it
// and why, from two numbers of its shape that the cover, the snow and the scatter can all ask for at a
// point, on the CPU (terrain.js's reliefFields) or in the shader (trReliefCurve, below):
//  steep  the slope, rise over run
//  crest  +1 on a sharp crest, 0 on even ground, -1 in a sharp hollow: the height's curvature across the
//         reach it was measured over (crestOf)
// and what follows from them:
//  - loose cover (soil, regolith, scree, frost) rests under its angle of repose and thins above it, sooner
//    on a crest that sheds it and later in a hollow that holds it: what is left bare is rock (rockShare);
//  - snow slides off a steep face, is scoured from crests and drifts into hollows (snowDepth);
//  - water gathers where the ground is hollow and gentle (wetShare).
// Every rule is a clamp or a smoothstep of its inputs, in 0..1, the same on the CPU and in the shader.
const {min,max}=Math
const clamp=(x,a,b)=>min(b,max(a,x))
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
// Loose cover thins between these slopes: 23 degrees, where dry debris begins to creep, and 37, past the
// angle it rests at (33 to 35 degrees for sand and scree).
export const REPOSE=[.42,.75]
// A sharp crest sheds its cover as if it were this much steeper; a sharp hollow holds it as if as much gentler.
export const CREST_SHED=.18
// Snow slides off between these slopes (35 and 48 degrees), and a crest keeps 0.4 of the depth even ground
// has while a hollow fills to 1.6 of it.
export const SNOW_SLIDE=[.7,1.1],SNOW_DRIFT=.6
// Water stands only under these slopes (17 to 39 degrees: none above), half again as much in a hollow.
export const WET_RUN=[.3,.8],WET_POOL=.5
// The crest of a point from the height's Laplacian there (1/m: negative where the ground is convex) and
// the reach it was measured over (m): the change of slope across the reach, clamped.
export const crestOf=(laplacian,reach)=>clamp(-laplacian*reach,-1,1)+0
// The share of the ground that is bare rock (or bare ice), 0..1.
export const rockShare=(steep,crest)=>smooth(REPOSE[0],REPOSE[1],steep+CREST_SHED*crest)
// The snow lying, as a share of what fell (climate's snow, 0..1), 0..1.
export const snowDepth=(snow,steep,crest)=>clamp(snow*(1-smooth(SNOW_SLIDE[0],SNOW_SLIDE[1],steep))*(1-SNOW_DRIFT*crest),0,1)
// The share of the ground that is wet, from the climate's moisture (0..1), 0..1.
export const wetShare=(moisture,steep,crest)=>clamp(moisture*(1-smooth(WET_RUN[0],WET_RUN[1],steep))*(1-WET_POOL*crest),0,1)
// The slope and the Laplacian of a height from five samples a reach apart: the centre and one each way
// along two axes across the ground. Returns [d/da, d/db, Laplacian].
export function curveOf(centre,aPlus,aMinus,bPlus,bMinus,reach,out=[0,0,0]){
 out[0]=(aPlus-aMinus)/(2*reach);out[1]=(bPlus-bMinus)/(2*reach)
 out[2]=(aPlus+aMinus+bPlus+bMinus-4*centre)/(reach*reach)
 return out
}
const f=v=>{const s=String(v);return /[.e]/.test(s)?s:s+'.'}
// The shader's twins. trReliefCurve reads relief.js's trReliefDetail, which this text is placed after.
export const groundFieldsGLSL=/* glsl */`
// The detail's slope (xyz, metres a metre, tangent to up) and its Laplacian (w, 1/m) at rel, from five
// sums a reach apart; the CPU's twin is terrain.js's reliefFields.
vec4 trReliefCurve(vec3 rel,vec3 up,vec3 character,float footprint,out float reach){
  vec3 east=normalize(cross(up,vec3(.31,.82,.48))),north=cross(up,east);
  reach=max(.12,.75*footprint);
  float c=trReliefDetail(rel,up,character,footprint,0.);
  float a0=trReliefDetail(rel+east*reach,up,character,footprint,0.),a1=trReliefDetail(rel-east*reach,up,character,footprint,0.);
  float b0=trReliefDetail(rel+north*reach,up,character,footprint,0.),b1=trReliefDetail(rel-north*reach,up,character,footprint,0.);
  return vec4((east*(a0-a1)+north*(b0-b1))/(2.*reach),(a0+a1+b0+b1-4.*c)/(reach*reach));
}
float trCrest(float laplacian,float reach){return clamp(-laplacian*reach,-1.,1.);}
float trRockShare(float steep,float crest){return smoothstep(${f(REPOSE[0])},${f(REPOSE[1])},steep+${f(CREST_SHED)}*crest);}
float trSnowDepth(float snow,float steep,float crest){return clamp(snow*(1.-smoothstep(${f(SNOW_SLIDE[0])},${f(SNOW_SLIDE[1])},steep))*(1.-${f(SNOW_DRIFT)}*crest),0.,1.);}
float trWetShare(float moisture,float steep,float crest){return clamp(moisture*(1.-smoothstep(${f(WET_RUN[0])},${f(WET_RUN[1])},steep))*(1.-${f(WET_POOL)}*crest),0.,1.);}
`
