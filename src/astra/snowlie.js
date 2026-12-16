// Where the snow the ground budget holds lies, pixel by pixel. The budget (groundstate.js) says how much snow
// covers open, level ground at the place (its groundLook.snow, 0..1); this spreads it over the ground by
// shape and sun, so a fresh fall is a sheet and a thaw is patches:
//  - it slides off steep faces, is scoured from crests and fills hollows (groundfields.js's snowDepth);
//  - a slope facing the sun loses it first as the pack thins (the sun's melt there runs ahead of the
//    shade's, so the south faces bare days before the north ones in a northern spring);
//  - a thin pack breaks into patches over a ground-anchored noise rather than greying as a sheet: snow
//    lies where its local depth clears the noise, with a soft edge.
// The GLSL twin, slSnowLies, is placed after groundfields.js's text, whose trSnowDepth it calls.
import {snowDepth} from './groundfields.js'
const {min,max}=Math

export const SNOW_LIE=Object.freeze({
  sunMelt:.45,  // how much of the thinning a slope fully facing the sun is ahead by
  edge:.12,     // half-width of a patch's edge, in depth
  deep:1.6,     // the depth at which every patch has closed, as a share of the pack
})
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

export function snowLies(pack,steep,crest,sunward,patch){
  if(!(pack>0))return 0
  const depth=snowDepth(pack,steep,crest)
  const melted=SNOW_LIE.sunMelt*max(0,sunward)*(1-pack)
  const left=max(0,depth-melted)*SNOW_LIE.deep
  return smooth(patch-SNOW_LIE.edge,patch+SNOW_LIE.edge,left)
}

const f=x=>{const t=String(x);return /[.e]/.test(t)?t:t+'.'}
export const snowLieGLSL=/* glsl */`
// The share of this pixel the snow covers, from the budget's pack (0..1), the pixel's slope, crest and how far
// it faces the sun (-1..1), and a ground-anchored noise in 0..1.
float slSnowLies(float pack,float steep,float crest,float sunward,float noise){
  if(pack<=0.)return 0.;
  float depth=trSnowDepth(pack,steep,crest);
  float left=max(0.,depth-${f(SNOW_LIE.sunMelt)}*max(0.,sunward)*(1.-pack))*${f(SNOW_LIE.deep)};
  return smoothstep(noise-${f(SNOW_LIE.edge)},noise+${f(SNOW_LIE.edge)},left);
}
`
