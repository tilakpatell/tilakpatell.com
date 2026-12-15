import { Vector3,Vector4 } from 'three'
import { AU,exoOrbit,kelvin,rad,sun } from './catalog.js'

// The survey layer records distant stars. This foreground belongs to the
// local orbital plane and changes as the eye crosses it. Distances are
// measured in AU at equal stellar irradiance. Extrasolar dust properties
// are illustrative and are shared by every member of the same system.
// https://science.nasa.gov/universe/stories/quick-reads/be-glad-you-dont-have-to-dust-in-space/
// https://arxiv.org/abs/2303.07013   interplanetary dust radial profile
// https://arxiv.org/abs/1302.3316    narrow opposition peak
const ecliptic=new Vector3(0,Math.cos(23.43928*rad),Math.sin(23.43928*rad))
const disabled={uDustSun:new Vector4(0,0,0,0),uDustPlane:new Vector4(0,1,0,1),uDustTint:new Vector4(0,0,0,0)}
const profiles=new WeakMap()
function profile(star){
 if(profiles.has(star))return profiles.get(star)
 const solar=star===sun
 const pole=solar?ecliptic:star.pole||new Vector3(0,1,0)
 const phase=solar?0:(star.seed||0)*1.932%6.283185
 const temp=star.temp||5772
 const rgb=kelvin(temp)
 const scale=Math.sqrt(star.luminosity||((star.r||sun.r)/sun.r)**2*(temp/5772)**4)
 const strength=solar?1:Math.max(.67,Math.min(1.7,1.04+.32*Math.sin(phase)+.31/(1+(star.age||3))))
 const h=solar?.165:.155+.037*Math.cos(phase*3.)
 const p={unit:AU*scale,
  plane:new Vector4(pole.x,pole.y,pole.z,1/h),
  tint:new Vector4(strength*(.42+.58*rgb[0]),strength*(.36+.55*rgb[1]),strength*(.31+.51*rgb[2]),phase)}
 profiles.set(star,p)
 return p
}

export function dustUniforms(v){
 const o=v.obj,solar=o.i!=null
 const star=solar?sun:o.star||o
 if(star.k!==7||o.nebula||o.gal||o.qso)return disabled
 const p=profile(star)
 // Never subtract galaxy-sized positions to recover a local displacement.
 let offset=solar?v.pos:v.cameraSystem
 if(!offset){
   const world=v.eye.clone().applyMatrix3(v.local.clone().transpose()).multiplyScalar(o.r)
   if(o.localPos)world.add(o.localPos)
   else if(o.star)world.add(exoOrbit(o,v.dayNumber||0))
   offset=world
 }
 const distance=offset.length(),radius=distance/p.unit
 if(!(radius>0&&radius<96))return disabled
 return {uDustSun:new Vector4(-offset.x/distance,-offset.y/distance,-offset.z/distance,radius),
  uDustPlane:p.plane,uDustTint:p.tint}
}

export const dustGLSL=/* glsl */`
uniform highp vec4 uDustSun,uDustPlane,uDustTint;
vec3 dustLight(vec3 rd){
 float radius=uDustSun.w;
 if(radius<=0.)return vec3(0.);
 // Soften the impact parameter across the sublimation radius. A finite
 // sample count would otherwise miss both walls of the cavity head-on.
 float r=sqrt(radius*radius+.0025),scaleDust=radius/r;
 float mu=clamp(dot(rd,uDustSun.xyz),-1.,1.)*scaleDust;
 float dz=dot(rd,uDustPlane.xyz);
 float z0=mu*dz-scaleDust*dot(uDustSun.xyz,uDustPlane.xyz);
 // For density proportional to R^-1.3 and incident flux R^-2, change
 // variables from distance t along the ray to x=(t-r*mu)/R. This leaves
 // x ranging from -mu to 1 and resolves the near-star column without a
 // long march. The y form also removes the singularity at opposition.
 float elong=max(.000013,1.-mu);
 float inv=1./elong;
 float dust=0.;
 for(int sampleDust=0;sampleDust<5;sampleDust++){
  float y=(float(sampleDust)+.5)*.2;
  float x=1.-y*(1.+mu);
  float s=sqrt(y*(1.+x)*inv);
  float R=r/max(s,.00001);
  float z=abs(x*dz+s*z0)*uDustPlane.w;
  float density=exp(-z*(.85+.084*z));
  // Faint, symmetric dust bands above and below the central plane.
  float band=z-(1.05+.21*sin(uDustTint.w));
  density+=.062*exp(-24.*band*band);
  // Smooth inner sublimation cavity and a declining outer dust supply.
  float shell=smoothstep(.022,.076,R)*(1.-smoothstep(2.35,5.8,R));
  float forward=1.26+.94*x;
  float phase=.65+.47*inversesqrt(forward*forward*forward);
  dust+=density*shell*phase*pow(s,.3);
 }
 float column=dust*.2*inv*pow(max(.032,r),-2.3);
 float opposition=1.+.88*exp(-52.*(1.+mu))+.52*exp(-1130.*(1.+mu));
 // An exposure shoulder similar to exposedSky(). No per-frame noise.
 float veil=.0165*sqrt(max(.0,column*opposition));
 float halo=veil/(1.+veil*5.1);
 return uDustTint.rgb*halo*(1.-smoothstep(55.,96.,r))*(.31+.69*smoothstep(.01,.39,r));
}
`
