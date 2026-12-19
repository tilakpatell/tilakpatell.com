// Plates for the ground. One set of plates per world places its mountain
// belts, island arcs and rifts, and the seismic panel reads the same set, so
// the ranges stand on the boundaries the panel draws.
//
// Cells are an additively weighted Voronoi diagram on the sphere: a point
// belongs to the site with the largest dot(n,site)+weight. The boundary
// between two cells is then a small circle, so belts curve like island arcs
// with no noise lookup. Everything here is per point and has the same
// arithmetic on the CPU and in the shader.
// sin and cos decide the plates' sites, so they are exactmath.js's: the same
// bits in every engine (one world per seed; a bake reads plateSet).
import {sin,cos} from './exactmath.js'
const {PI,sqrt,asin,hypot,min,max,fround,imul}=Math
export const PLATE_MAX=25
const sets=new Map()
function stream(key){
 let s=2166136261
 for(const c of key)s=imul(s^c.charCodeAt(0),16777619)
 return ()=>{
  s=(s+0x9e3779b9)|0
  let x=imul(s^(s>>>16),0x21f0aaad)
  x=imul(x^(x>>>15),0x735a2d97)
  return ((x^(x>>>15))>>>0)/4294967296
 }
}
function axis(r){
 const y=2*r()-1,a=2*PI*r(),h=sqrt(1-y*y)
 return [h*cos(a),y,h*sin(a)]
}
// How strongly a kind of world builds relief at its boundaries. An ocean
// world has mobile plates; a desert world a few great rifts and belts; ice
// and airless rock keep a stagnant lid with faint ridges.
export const plateVigor=kind=>kind===1?1:kind===2?.75:kind===6?.4:.15
// site: xyz and the additive weight. spin: radius times angular velocity in
// mm a year before the world's mobility is applied. Values are rounded to
// float32 so the CPU and the shader hold the same numbers.
export function plateSet(seed,radiusKm,kind){
 const key=kind+'/'+seed+'/'+radiusKm
 let set=sets.get(key)
 if(set)return set
 const r=stream('plates/'+key)
 const count=min(PLATE_MAX,6+Math.round(10*sqrt(radiusKm/6371)+4*r()))
 const site=new Float32Array(PLATE_MAX*4),spin=new Float32Array(PLATE_MAX*3)
 for(let i=0;i<count;i++){
  let best=2,chosen
  for(let k=0;k<5;k++){
   const n=axis(r)
   let score=-1
   for(let j=0;j<i;j++)score=max(score,n[0]*site[j*4]+n[1]*site[j*4+1]+n[2]*site[j*4+2])
   if(score<best){chosen=n;best=score}
  }
  const w=axis(r),rate=14+68*r()
  site.set(chosen,i*4);site[i*4+3]=.2*r()
  spin.set([w[0]*rate,w[1]*rate,w[2]*rate],i*3)
 }
 set={count,site,spin,key}
 sets.set(key,set)
 return set
}
// The field at a unit direction. Written into one shared record:
//  d     angle to the boundary between the two leading cells, radians
//  conv  closing speed across it over 82 mm a year (negative: opening)
//  shear sliding speed along it, same unit
//  side  +1 on the overriding plate, -1 on the other
//  fade  0 at a triple junction, 1 away from it
//  a, b  indices of the cell and its neighbour; edge: nearest boundary point
// Using the two leading sites, not the nearest face, makes every value the
// same on both sides of a boundary, so the ground has no step across it;
// fade removes the remaining step where the second site changes.
export const plate={d:0,conv:0,shear:0,side:1,fade:0,a:0,b:0,ex:0,ey:0,ez:1}
export function plateAt(x,y,z,set){
 const {count,site,spin}=set
 let s1=-9,s2=-9,s3=-9,a=0,b=0
 for(let i=0;i<count;i++){
  const s=fround(x*site[i*4]+y*site[i*4+1]+z*site[i*4+2]+site[i*4+3])
  if(s>s1){s3=s2;s2=s1;b=a;s1=s;a=i}else if(s>s2){s3=s2;s2=s;b=i}else if(s>s3)s3=s
 }
 const A=a*4,B=b*4
 let ux=site[A]-site[B],uy=site[A+1]-site[B+1],uz=site[A+2]-site[B+2]
 const L=hypot(ux,uy,uz)||1
 ux/=L;uy/=L;uz/=L
 const k=(site[B+3]-site[A+3])/L,t=x*ux+y*uy+z*uz
 let ex=x-(t-k)*ux,ey=y-(t-k)*uy,ez=z-(t-k)*uz
 const l=hypot(ex,ey,ez)||1
 ex/=l;ey/=l;ez/=l
 const wx=spin[a*3]-spin[b*3],wy=spin[a*3+1]-spin[b*3+1],wz=spin[a*3+2]-spin[b*3+2]
 const rx=wy*ez-wz*ey,ry=wz*ex-wx*ez,rz=wx*ey-wy*ex
 const conv=-(rx*ux+ry*uy+rz*uz)/82
 const px=ey*uz-ez*uy,py=ez*ux-ex*uz,pz=ex*uy-ey*ux
 plate.d=max(0,asin(min(1,max(-1,t)))-asin(min(1,max(-1,k))))
 plate.conv=conv
 plate.shear=Math.abs(rx*px+ry*py+rz*pz)/82
 plate.side=a>b?1:-1
 const f=min(1,max(0,(s2-s3)/.03))
 plate.fade=count>2?f*f*(3-2*f):1
 plate.a=a;plate.b=b;plate.ex=ex;plate.ey=ey;plate.ez=ez
 return plate
}
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// What the boundary does to the ground at distance x (relief units, 8.5 km
// on an Earth-sized ocean world). Each profile is flat at x=0 and equal on
// both sides there. Written into one shared record:
//  lift   0..1 mountain belt: on the overriding side a plateau that peaks
//         90 to 190 km in and is gone by 500 km (the Andes and Tibet are
//         300 to 1000 km wide); on the other side a foreland fold belt
//  arc    0..1 volcanic arc, 100 to 340 km behind the trench
//  rift   0..1 graben floor; shoulder: 0..1 raised rift flank
export const belt={lift:0,arc:0,rift:0,shoulder:0}
// along, wander: two noise values in -1..1. The first varies the belt's
// height along its length; the second moves its flanks in and out by up to
// 75 km, growing from nothing at the boundary so both sides still agree.
export function plateBelt(p,x,along,wander,riftWidth){
 x=max(0,x+9*wander*smooth(0,9,x))
 const vary=.2+.8*smooth(-.55,.45,along)
 const close=smooth(.02,.38,p.conv)*p.fade,open=smooth(.05,.5,-p.conv)*p.fade
 const wide=.65+.55*close
 const profile=p.side>0?(.75+.25*smooth(0,10*wide,x))*(1-smooth(22*wide,60*wide,x)):.75*(1-smooth(0,26*wide,x))
 belt.lift=close*profile*vary
 belt.arc=p.side>0?close*vary*smooth(0,12,x)*(1-smooth(19,40,x)):0
 const g=x/riftWidth
 belt.rift=open*vary*Math.exp(-g*g)
 belt.shoulder=open*smooth(.6*riftWidth,2.3*riftWidth,x)*(1-smooth(2.5*riftWidth,16*riftWidth,x))
 return belt
}
export const plateGLSL=/* glsl */`
uniform vec4 uPlateSite[${PLATE_MAX}];
uniform vec3 uPlateSpin[${PLATE_MAX}];
uniform int uPlateCount;
// x: boundary distance in relief units, y: closing speed, z: side, w: fade.
vec4 trPlate(vec3 n,float H){
  float s1=-9.,s2=-9.,s3=-9.;
  int a=0,b=0;
  for(int i=0;i<${PLATE_MAX};i++){
    if(i>=uPlateCount)break;
    float s=dot(n,uPlateSite[i].xyz)+uPlateSite[i].w;
    if(s>s1){s3=s2;s2=s1;b=a;s1=s;a=i;}else if(s>s2){s3=s2;s2=s;b=i;}else if(s>s3)s3=s;
  }
  vec3 u=uPlateSite[a].xyz-uPlateSite[b].xyz;
  float L=max(length(u),1.e-9);
  u/=L;
  float k=(uPlateSite[b].w-uPlateSite[a].w)/L,t=dot(n,u);
  vec3 e=normalize(n-(t-k)*u);
  vec3 rel=cross(uPlateSpin[a]-uPlateSpin[b],e);
  float fade=uPlateCount>2?smoothstep(0.,.03,s2-s3):1.;
  return vec4(max(0.,asin(clamp(t,-1.,1.))-asin(clamp(k,-1.,1.)))/H,-dot(rel,u)/82.,a>b?1.:-1.,fade);
}
// x: lift, y: arc, z: rift, w: shoulder.
vec4 trPlateBelt(vec4 p,float along,float wander,float riftWidth){
  float x=max(0.,p.x+9.*wander*smoothstep(0.,9.,p.x));
  float vary=.2+.8*smoothstep(-.55,.45,along);
  float close=smoothstep(.02,.38,p.y)*p.w,open=smoothstep(.05,.5,-p.y)*p.w;
  float wide=.65+.55*close;
  float profile=p.z>0.?(.75+.25*smoothstep(0.,10.*wide,x))*(1.-smoothstep(22.*wide,60.*wide,x)):.75*(1.-smoothstep(0.,26.*wide,x));
  float g=x/riftWidth;
  return vec4(close*profile*vary,
    p.z>0.?close*vary*smoothstep(0.,12.,x)*(1.-smoothstep(19.,40.,x)):0.,
    open*vary*exp(-g*g),
    open*smoothstep(.6*riftWidth,2.3*riftWidth,x)*(1.-smoothstep(2.5*riftWidth,16.*riftWidth,x)));
}
// Shading only: how far the snow line moves at n, in frost units (0.94 a
// relief unit, so 0.11 is about 1 km on Pelara). Moist air rises up the
// windward side of a range and drops its snow there; the lee and dry
// climates hold their snow line high (Patagonia's ice against the dry
// Andes of Atacama, where the line passes 6 km). The wind is the zonal belt
// of the latitude: easterly trades, westerlies from 30 to 60 degrees, polar
// easterlies. The crest stands about 7 relief units in from the boundary on
// the overriding side.
float trSnowShift(vec3 n,vec4 p,float lift,float arid,float detail){
  float s1=-9.,s2=-9.;
  int a=0,b=0;
  for(int i=0;i<${PLATE_MAX};i++){
    if(i>=uPlateCount)break;
    float s=dot(n,uPlateSite[i].xyz)+uPlateSite[i].w;
    if(s>s1){s2=s1;b=a;s1=s;a=i;}else if(s>s2){s2=s;b=i;}
  }
  if(uPlateCount<2)return .14*arid;
  vec3 u=normalize(uPlateSite[a].xyz-uPlateSite[b].xyz);
  // Toward the overriding plate on both sides of the boundary.
  vec3 across=p.z*normalize(u-n*dot(n,u)+1.e-7);
  float polar=abs(n.y);
  float zonal=2.*smoothstep(.42,.58,polar)-1.-2.*smoothstep(.8,.92,polar);
  vec3 east=normalize(vec3(-n.z,0.,n.x)+1.e-7);
  float beyond=2.*smoothstep(-6.,6.,p.x*p.z-7.)-1.;
  float windward=clamp(-1.6*beyond*zonal*dot(across,east),-1.,1.)*smoothstep(.05,.4,lift);
  return .14*arid-.04*max(0.,windward)+.11*max(0.,-windward)+.04*detail;
}
`
