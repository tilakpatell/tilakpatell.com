// Lightning lights its cloud from inside (behind the switch 'clouds'). When a
// flash is (render.js's v.flash, the weather's to time), its channel stands in
// the storm: from the cloud's base up into its body. Its light reaches each
// sample of cloud and rain round it as from a line source, falling off as the
// square of the distance and, inside the cloud, over the few km a cloud
// spreads a flash's light before it leaks out (seen from space as a lit spot
// about as wide as the cloud is deep: Thomason and Krider 1982, The effects
// of clouds on the light produced by lightning). So the base glows over the
// stroke, the cloud round it lights from within and the anvil flickers.
//
// How bright: a return stroke's channel radiates about 10^10 W in visible
// light at its peak over a few km of length (Guo and Krider 1982), about the
// sun's irradiance at 1 km from it. Its colour is the channel's: hot nitrogen,
// bluish white.
//
// Where: the weather may place a stroke ({ lightning: { at, top, power } } on
// the frame: the unit vector of its foot in the body's frame, the top of its
// channel in km, 0..1); else Astra puts it in the storm round the place, on a
// squall line's band (squall.js) where one is given, a new spot each flash.
// A host may give only { power } (a flash now, Astra's place for it) and, on
// a squall line, { along } (km along the band from its point nearest the place).
//
//   boltUniform(v, eye, radiusKm, scaleKm, into, span) → the frame's uBolt
//     (xyz the stroke's foot, w its power) and uBoltSpan (its base and top,
//     scale heights over the datum)
//   boltLight(km) → the share of the sun's irradiance a distance km from it
//   boltGLSL → airBolt(p), the light on a sample at p (the shader's twin)
import {Vector3 as V} from 'three'
const {exp,sin,cos,min,max,PI,sqrt}=Math
export const BOLT=Object.freeze({
  near:1,                          // km: at this distance the channel gives the sun's irradiance
  core:.35,                        // km: the channel's own width of light, so the falloff stays finite
  spread:3,                        // km: how far the cloud carries a flash's light before it leaks out
  colour:Object.freeze([.82,.9,1]),// the channel's colour, bluish white
  base:1.2,                        // km: the cloud's base, where a stroke leaves it
  top:7,                           // km: the channel's top in the cloud
  reach:[4,18],                    // km: Astra's own strokes stand this far from the place
})
export function boltLight(km){
  const d=max(0,km)
  return BOLT.near*BOLT.near/(d*d+BOLT.core*BOLT.core)*exp(-d/BOLT.spread)
}
// A small hash for each flash, so a stroke stands in one place while it flashes.
const hash=x=>{const s=sin(x*12.9898+78.233)*43758.5453;return s-Math.floor(s)}
const Y=new V(0,1,0)
export function boltUniform(v,eye,radiusKm,scaleKm,into,span){
  const given=v&&v.lightning
  const power=v&&v.clouds!==false?min(1,max(0,given&&given.power>=0?given.power:v.flash||0)):0
  if(given&&Array.isArray(given.at)&&power>0){
    const at=new V(...given.at).normalize()
    into.set(at.x,at.y,at.z,power)
    span.set(BOLT.base/scaleKm,(given.top>0?given.top:BOLT.top)/scaleKm)
    return into
  }
  if(!(power>0)||!(radiusKm>0)||!(scaleKm>0))return into.set(0,0,0,0)
  // Astra's own stroke: a spot in the storm round the place, new each flash
  // (the weather's thunder clock, v.thunder, counts a flash's cycle).
  const up=eye.clone().normalize()
  let east=up.clone().cross(Y)
  if(east.lengthSq()<1e-12)east=new V(0,0,1)
  east.normalize()
  const north=east.clone().cross(up)
  const k=Math.floor((v.thunder??0)/19.3)+((v.obj?.seed||0)%97)
  const angle=2*PI*hash(k),far=BOLT.reach[0]+(BOLT.reach[1]-BOLT.reach[0])*hash(k+.5)
  let at=up.clone().addScaledVector(north,cos(angle)*far/radiusKm).addScaledVector(east,sin(angle)*far/radiusKm)
  // on a squall line's band, where its storms are
  const line=v.squall
  if(line&&line.power>0){
    const along=line.along||0,d=north.clone().multiplyScalar(cos(along)).addScaledVector(east,sin(along))
    const right=east.clone().multiplyScalar(cos(along)).addScaledVector(north,-sin(along))
    const run=given&&Number.isFinite(given.along)?given.along:(hash(k+.25)*2-1)*far
    at=up.clone().addScaledVector(right,(line.across||0)/radiusKm).addScaledVector(d,run/radiusKm)
  }
  at.normalize()
  into.set(at.x,at.y,at.z,power)
  span.set(BOLT.base/scaleKm,BOLT.top/scaleKm)
  return into
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
export const boltGLSL=/* glsl */`
// Lightning (bolt.js): the stroke's foot and power, its base and top in scale heights.
uniform vec4 uBolt;
uniform vec2 uBoltSpan;
vec3 airBolt(vec3 p,float H){
  if(uBolt.w<=0.) return vec3(0.);
  // the nearest point of the channel, a radial segment over the stroke's foot
  float along=clamp(dot(p,uBolt.xyz),1.+uBoltSpan.x*H,1.+uBoltSpan.y*H);
  float km=length(p-uBolt.xyz*along)*uRadius;
  return uBolt.w*vec3(${BOLT.colour.map(f).join(',')})*${f(BOLT.near*BOLT.near)}/(km*km+${f(BOLT.core*BOLT.core)})*exp(-km/${f(BOLT.spread)});
}
`
