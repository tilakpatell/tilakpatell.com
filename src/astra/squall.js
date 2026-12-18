// A storm front a host places (behind the switch 'clouds'): a squall line, a
// band of storms along a great circle, under the frame's { squall: { along,
// across, power } }. Astra's own polar front and cyclones are fronts.js's,
// and where and when a front is, is the weather's to say (weather.js and the
// chart); this is a line a host or a shot puts where it wants one.
//
//   along  the compass heading the line runs, radians from north toward east
//   across km from the place to the line, to the right of that heading
//   power  0..1, how strong its storms are
//
// The line's band is SQUALL.width km either side (squall lines' convective
// bands run 20 to 50 km across: Houze 2004, Mesoscale convective systems).
// In it the weather's cover and storm strength rise (air.js's airWeather), so
// cloud fills the band, its towers reach the tropopause and spread into their
// anvils, and the far cells rain under it (precip.js).
//
//   squallUniform(v, eye, radiusKm, into) → the frame's uSquall: the great
//     circle's normal (xyz) and the power (w); zero where none is given
//   squallAt(n, line, radiusKm) → the band's strength at unit vector n
//   squallGLSL → airSquall(n), the shader's twin
import {Vector3 as V} from 'three'
const {sin,cos,exp,min}=Math
export const SQUALL=Object.freeze({
  width:25,                       // km: the band's half-width, its e-folding
  lift:Object.freeze([.45,.7]),   // what a full front adds to the weather's cover and storm strength
})
const Y=new V(0,1,0)
export function squallUniform(v,eye,radiusKm,into){
  const f=v&&v.squall
  if(!f||!(f.power>0)||v.clouds===false||!(radiusKm>0))return into.set(0,0,0,0)
  // The compass as the camera takes it (nav.js): east round the axis (y);
  // the body frame is mirrored (catalog.js's frame has determinant -1), so
  // north in it is east x up, and the right hand of a heading is east turned
  // by it.
  const up=eye.clone().normalize()
  let east=up.clone().cross(Y)
  if(east.lengthSq()<1e-12)east=new V(0,0,1)
  east.normalize()
  const north=east.clone().cross(up),along=f.along||0
  const d=north.clone().multiplyScalar(cos(along)).addScaledVector(east,sin(along))
  const right=east.clone().multiplyScalar(cos(along)).addScaledVector(north,-sin(along))
  const at=up.clone().addScaledVector(right,(f.across||0)/radiusKm).normalize()
  const m=at.clone().cross(d).normalize()
  return into.set(m.x,m.y,m.z,min(1,f.power))
}
export function squallAt(n,line,radiusKm){
  if(!(line.w>0))return 0
  const s=(n.x*line.x+n.y*line.y+n.z*line.z)*radiusKm/SQUALL.width
  return line.w*exp(-s*s)
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
export const squallGLSL=/* glsl */`
// A storm front (front.js): the great circle's normal and the power.
uniform vec4 uSquall;
float airSquall(vec3 n){
  if(uSquall.w<=0.) return 0.;
  float s=dot(n,uSquall.xyz)*uRadius/${f(SQUALL.width)};
  return uSquall.w*exp(-s*s);
}
`
