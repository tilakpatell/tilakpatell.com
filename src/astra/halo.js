// Ice halos: the rings round the sun in cirrus (behind the switch 'clouds').
//
// Ice crystals are hexagonal prisms. Light refracted through two faces that
// meet at the prism's angle A leaves turned by at least the minimum deviation
// D = 2 asin(n sin(A / 2)) - A, and piles up just past it, so randomly turned
// crystals throw a ring at D round the sun, sharp inside (no light turns
// less) and fading outward, red inside and blue outside, since ice bends blue
// more. Two faces at 60 degrees (alternate sides) give the 22 degree halo; a
// side and an end, at 90, the fainter 46 degree one.
//
// Ice's refractive index at Astra's three channels (680, 550 and 440 nm),
// from Warren's table of the optical constants of ice (Warren 1984; Warren
// and Brandt 2008): 1.3073, 1.3110, 1.3163. So the 22 degree ring's inner edge
// is at 21.6 degrees in red, 21.9 in green and 22.3 in blue, and the 46 degree
// one at 45.2, 45.9 and 47.1, as photographs of halos measure them.
//
// How bright: in an ice cloud's phase function the 22 degree peak stands a
// half to twice over the smooth phase there for crystals with smooth faces,
// far less for rough ones; here a ring of 0.6 over the cloud's own phase
// (about 1.45 at 22 degrees in air.js's units), 1.2 degrees wide, and the
// 46 degree ring a fifth of it, 1.8 degrees wide: under 1 % of the scattered
// light, so the phase is left as it is. Only the first scattering: light
// scattered again has lost the sun's direction, and the halo.
//
//   haloAngle(n, apex) → the minimum deviation (radians) through faces at `apex` (radians)
//   HALO → the rings: each { apex, bright, width } and ICE's index a channel
//   haloPhase(theta) → [r, g, b], the rings' share of the phase at scattering angle theta (radians)
//   haloGLSL → airHalo(muView), the shader's twin
//
// Diamond dust: in deep cold the fog's particles are ice (fog.js's frost),
// and what they throw depends on their shape, which the temperature sets:
// plates from about -10 to -22 C, columns colder (Bailey and Hallett 2009,
// their habit diagram). Columns and small plates tumble and throw the rings;
// large plates fall with their faces level, and throw what only level faces
// can:
//   the parhelia (sundogs), at the sun's height either side of it. A ray
//   inclined at e to the plate's faces crosses its 60 degree prism as one
//   level ray would through a glass of Bravais's index
//   n' = sqrt(n^2 - sin^2 e) / cos e (larger than n, growing with e), so the
//   sundogs stand 22 degrees off a sun on the horizon and further out as it
//   climbs, and none past 60.75 degrees, where n' sin 30 reaches 1. They are
//   the 22 degree ring's light from the plates' sides, gathered from its
//   circle into two spots the plates' wobble high.
//   the pillar: the sun reflected off level faces, tilted by t, stands at
//   elevation 2t - e, so a wobble of sigma spreads the subsun (at -e) into a
//   column 2 sigma high, over the sun only while the sun is within a few
//   degrees of the horizon (plates' pillars: within about 6), across by the
//   sun's own width and 2 sigma sin e. Its share is the faces' (Fresnel's
//   reflectance of ice, from the top face and through it the bottom one) by
//   the share of the sun the faces take.
//
//   crystals(tempC) → [tumbling, level]: the fog's shares by temperature
//   bravais(n, e) → Bravais's index; parhelion(n, e) → the sundog's azimuth off the sun
//   platesPhase(e, ev, phi) → [r, g, b], the level plates' phase (air.js's units)
//     for a sun at elevation e, a view at ev, phi round from the sun (radians)
//   haloGLSL → also airPlates(up, rd, sunDir) and the uniform uFogIce (crystals)
import {FOG} from './fog.js'
const {asin,sin,cos,exp,max,min,abs,sqrt,hypot,PI}=Math
const deg=PI/180
export const ICE=Object.freeze({nm:Object.freeze([680,550,440]),n:Object.freeze([1.3073,1.3110,1.3163])})
export const HALO=Object.freeze({
  rings:Object.freeze([
    Object.freeze({apex:60*deg,bright:.6,width:1.2*deg}),
    Object.freeze({apex:90*deg,bright:.12,width:1.8*deg}),
  ]),
  edge:.25*deg,  // the inner edge's softness: half the sun's own width
})
export const PLATES=Object.freeze({
  habit:Object.freeze([-8,-11,-20,-24]), // C: plates from the first two in, columns again past the last two
  level:.5,          // of the plates, the share large enough to fall level (the rest tumble)
  tilt:2*deg,        // the level plates' wobble, its standard deviation
  sides:.235,        // a plate's sides to its faces, as the sun sees them: thickness to radius .32 (Auer and Veal 1970, plates near 100 um)
  sun:.27*deg,       // the sun's angular radius
})
export function haloAngle(n,apex){return 2*asin(n*sin(apex/2))-apex}
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const ease=(a,b,x)=>smooth(a,b,x)
export function crystals(temp){
  if(!Number.isFinite(temp))return [0,0]
  const ice=ease(FOG.frost[0],FOG.frost[1],temp),[a,b,c,d]=PLATES.habit
  const level=ice*PLATES.level*ease(a,b,temp)*(1-ease(c,d,temp))
  return [ice-level,level]
}
export function bravais(n,e){const s=sin(e);return sqrt(n*n-s*s)/cos(e)}
export function parhelion(n,e){const x=bravais(n,e)/2;return x<1?2*asin(x)-PI/3:NaN}
// Unpolarised reflectance off ice at the cosine c of the angle of incidence.
export function iceReflect(c,n=ICE.n[1]){
  const t=sqrt(max(0,1-(1-c*c)/(n*n))),s=((c-n*t)/(c+n*t))**2,p=((n*c-t)/(n*c+t))**2
  return .5*(s+p)
}
export function platesPhase(e,ev,phi){
  if(!(e>0))return [0,0,0]
  const se=sin(e),ce=cos(e),face=se/(se+PLATES.sides*ce),a=abs(phi)
  const high=hypot(PLATES.sun,PLATES.tilt),{bright,width}=HALO.rings[0]
  const R=iceReflect(se),E=face*R*(1+(1-R)*(1-R))
  const across=hypot(PLATES.sun,2*PLATES.tilt*se),tall=2*PLATES.tilt
  const pillar=E/(2*across*tall)*exp(-.5*(((ev+e)/tall)**2+(a*cos(ev)/across)**2))
  return ICE.n.map(n=>{
    const D=parhelion(n,e)
    if(!(D>0))return pillar
    const x=(a-D)*ce
    return pillar+(1-face)*bright*smooth(-HALO.edge,HALO.edge,x)*exp(-max(0,x)/width)*sqrt(PI/2)*sin(D)/high*exp(-.5*((ev-e)/high)**2)
  })
}
export function haloPhase(theta){
  return ICE.n.map(n=>HALO.rings.reduce((sum,{apex,bright,width})=>{
    const x=theta-haloAngle(n,apex)
    return sum+bright*smooth(-HALO.edge,HALO.edge,x)*exp(-max(0,x)/width)
  },0))
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
const v3=a=>`vec3(${a.map(f).join(',')})`
export const haloGLSL=/* glsl */`
// Ice halos (halo.js): the rings' share of the phase, a channel at a time.
vec3 airHalo(float muView){
  float th=acos(clamp(muView,-1.,1.));
  vec3 sum=vec3(0.);
${HALO.rings.map(({apex,bright,width})=>`  {vec3 x=th-${v3(ICE.n.map(n=>haloAngle(n,apex)))};
   sum+=${f(bright)}*smoothstep(-${f(HALO.edge)},${f(HALO.edge)},x)*exp(-max(x,0.)/${f(width)});}`).join('\n')}
  return sum;
}
// Diamond dust (halo.js): the fog's crystals, tumbling and falling level.
uniform vec2 uFogIce;
vec3 airPlates(vec3 up,vec3 rd,vec3 sunDir){
  float se=dot(up,sunDir);
  if(se<=0.) return vec3(0.);
  float ce=sqrt(max(1.-se*se,1e-6)),sv=clamp(dot(up,rd),-1.,1.);
  vec3 hs=sunDir-up*se,hv=rd-up*sv;
  float a=acos(clamp(dot(hs,hv)*inversesqrt(max(dot(hs,hs)*dot(hv,hv),1e-12)),-1.,1.));
  float e=asin(se),ev=asin(sv),face=se/(se+${f(PLATES.sides)}*ce);
  // the pillar: reflected off the faces, top and bottom
  float c=se,t=sqrt(max(0.,1.-(1.-c*c)/${f(ICE.n[1]*ICE.n[1])}));
  float rs=(c-${f(ICE.n[1])}*t)/(c+${f(ICE.n[1])}*t),rp=(${f(ICE.n[1])}*c-t)/(${f(ICE.n[1])}*c+t),R=.5*(rs*rs+rp*rp);
  float across=sqrt(${f(PLATES.sun*PLATES.sun)}+${f(4*PLATES.tilt*PLATES.tilt)}*se*se),up2=(ev+e)/${f(2*PLATES.tilt)},side=a*cos(ev)/across;
  float pillar=face*R*(1.+(1.-R)*(1.-R))/(${f(4*PLATES.tilt)}*across)*exp(-.5*(up2*up2+side*side));
  // the parhelia: the 22 degree ring's light at Bravais's index
  vec3 x=sqrt(${v3(ICE.n.map(n=>n*n))}-se*se)/(2.*ce);
  vec3 D=2.*asin(min(x,vec3(1.)))-${f(PI/3)};
  vec3 dx=(a-D)*ce;
  float dv=(ev-e)/${f(Math.hypot(PLATES.sun,PLATES.tilt))};
  vec3 dogs=step(x,vec3(1.))*smoothstep(-${f(HALO.edge)},${f(HALO.edge)},dx)*exp(-max(dx,0.)/${f(HALO.rings[0].width)})*sin(D);
  return pillar+(1.-face)*${f(HALO.rings[0].bright*Math.sqrt(PI/2)/Math.hypot(PLATES.sun,PLATES.tilt))}*exp(-.5*dv*dv)*dogs;
}
`
