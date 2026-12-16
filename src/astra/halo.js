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
const {asin,sin,exp,max,min,PI}=Math
const deg=PI/180
export const ICE=Object.freeze({nm:Object.freeze([680,550,440]),n:Object.freeze([1.3073,1.3110,1.3163])})
export const HALO=Object.freeze({
  rings:Object.freeze([
    Object.freeze({apex:60*deg,bright:.6,width:1.2*deg}),
    Object.freeze({apex:90*deg,bright:.12,width:1.8*deg}),
  ]),
  edge:.25*deg,  // the inner edge's softness: half the sun's own width
})
export function haloAngle(n,apex){return 2*asin(n*sin(apex/2))-apex}
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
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
`
