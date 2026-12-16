// Maria: the dark lava plains of an airless rock world, against its bright cratered highlands (the
// Moon's near side is a third maria; Mercury's smooth plains a quarter of it). Behind the 'landforms'
// elevation, read by landforms.js on the CPU (mareAt) and in the shader (trMare):
//
// - where: a province field on the unit sphere (value noise on a wide lattice, cells about two fifths
//   of the radius, with a ragged second octave), over a share of the world its seed gives;
// - its ground: sunk MARE_DEPTH below the highlands (the Moon's maria lie 1 to 3 km low), the large
//   craters that were there flooded to ghosts, and the small craters fewer (a younger surface);
// - wrinkle ridges: long, low, sinuous ridges where the lava plain was squeezed as it cooled, 80 m
//   high and a few hundred metres across (Apollo 15's and 17's sites lie among them), on the mare alone.
//
// The shading reads the same field for the maria's dark basalt (mareAt, trMare): it is the ground-up-close
// lane's to colour. No texture is read: corners are hashed in 32-bit integers, as landforms.js's are.
import {phaseBlend,FRAMES,COLD_FIRM,COLD_WANDER,COLD_TOP} from './coldforms.js'
const {floor,abs,min,max,sqrt,cos,hypot,PI}=Math
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// The province field's lattices: cells a radius over (MARE_CELLS[0] and [1]), the second weighted MARE_RAGGED.
export const MARE_CELLS=[4,11],MARE_RAGGED=.35
// The field values over which ground turns from highland to mare, either side of 1 less the share.
export const MARE_EDGE=.035
// How far a mare lies below the highlands, metres; how much of the large craters' relief it floods; how many
// of the small craters a mare keeps, against the highlands round it.
export const MARE_DEPTH=1400,MARE_FLOOD=.85,MARE_YOUNG=.3
function hashWide(x,y,z,seed){
 let h=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^seed
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return h>>>0
}
function lattice(x,y,z,F,seed){
 const px=x*F,py=y*F,pz=z*F,ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
 const u0=fx*fx*(3-2*fx),u1=fy*fy*(3-2*fy),u2=fz*fz*(3-2*fz)
 let v=0
 for(let j=0;j<8;j++){
  const cx=j&1,cy=(j>>1)&1,cz=j>>2
  v+=(cx?u0:1-u0)*(cy?u1:1-u1)*(cz?u2:1-u2)*(hashWide(ix+cx,iy+cy,iz+cz,seed)>>>16)/65535
 }
 return v
}
// The province field at a unit direction, 0..1 (two octaves blended; a third of a sum of two value noises
// is rarely past its ends, so the share is taken against its spread).
export function mareField(x,y,z,seed){
 return (lattice(x,y,z,MARE_CELLS[0],(seed+7001)|0)+MARE_RAGGED*lattice(x,y,z,MARE_CELLS[1],(seed+7013)|0))/(1+MARE_RAGGED)
}
// The field value under which a share of a world is highland: the field is a sum of value noises, near-normal.
export const MARE_MEAN=.4886,MARE_SPREAD=.1472
export function mareLevel(share){
  // the field's mean and spread, measured over 200,000 directions on four worlds (one world's own share strays from it: few cells)
 const spread=MARE_SPREAD
 // the inverse of the normal's tail by a rational fit (Abramowitz and Stegun 26.2.23), for 0 < share < .5
 const p=min(.4999,max(1e-4,share)),t=sqrt(-2*Math.log(p))
 return MARE_MEAN+spread*(t-(2.515517+.802853*t+.010328*t*t)/(1+1.432788*t+.189269*t*t+.001308*t*t*t))
}
// How much of a unit direction is mare, 0..1, for a world's forms (landforms.js's formsOf: maria, seed).
export function mareAt(x,y,z,forms){
 if(!forms||!(forms.maria>0))return 0
 const level=mareLevel(forms.maria)
 return smooth(level-MARE_EDGE,level+MARE_EDGE,mareField(x,y,z,forms.seed))
}
// Wrinkle ridges: [octave of the relief's lattices, ridges a cell, the arch's height (m) and half-width
// (a share of the spacing), the crest's, the share of the mare they cover]. One train, about 3 km apart.
export const WRINKLE=[1,1,50,.16,30,.045,.55]
const turn=(F,v)=>[F[0]*v[0]+F[1]*v[1]+F[2]*v[2],F[3]*v[0]+F[4]*v[1]+F[5]*v[2],F[6]*v[0]+F[7]*v[1]+F[8]*v[2]]
// Across a ridge, t in 0..1 with its crest at the middle: a broad arch, and on it a narrow crest.
export function wrinkleProfile(t){
 const [, , arch,archWidth,crest,crestWidth]=WRINKLE
 const u=(t-.5)/archWidth,v=(t-.5)/crestWidth
 const a=abs(u)<1?cos(.5*PI*u)**2:0,c=abs(v)<1?cos(.5*PI*v)**2:0
 return arch*a+crest*c
}
// The wrinkle ridges' height in metres at a point given as the relief's per-octave lattice positions, on
// ground whose outward normal (and direction from the centre) is up, where mare (0..1) of it is mare.
export function wrinkleAt(phase,up,forms,mare,footprint=0){
 if(!(mare>0)||!forms.ridgePole)return 0
 const [k,ridges,, archWidth,,,share]=WRINKLE,spacing=COLD_TOP/2**k/ridges
 const see=1-smooth(.5*spacing,1.1*spacing,footprint/archWidth)
 if(see<=0)return 0
 // Ridges run along circles round a pole: the wave travels along the meridian toward it.
 const F=FRAMES[k],u=turn(F,up),p=turn(F,forms.ridgePole),along=p[0]*u[0]+p[1]*u[1]+p[2]*u[2]
 let sx=p[0]-along*u[0],sy=p[1]-along*u[1],sz=p[2]-along*u[2]
 const el=hypot(sx,sy,sz)
 if(el<1e-6)return 0
 const px=phase[k*3],py=phase[k*3+1],pz=phase[k*3+2],ix=floor(px),iy=floor(py),iz=floor(pz)
 const b=phaseBlend(ix,iy,iz,px-ix,py-iy,pz-iz,sx/el,sy/el,sz/el,ridges,(forms.seed+7121)|0,2*COLD_WANDER)
 return see*mare*smooth(COLD_FIRM[0],COLD_FIRM[1],b.strength)*smooth(1-share-.1,1-share+.1,b.field)*wrinkleProfile(b.t)
}
// The most the wrinkle ridges stand over the ground, metres.
export const WRINKLE_BOUND=WRINKLE[2]+WRINKLE[4]
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
const mat=F=>`mat3(${[0,3,6,1,4,7,2,5,8].map(j=>f(F[j])).join(',')})`
// The shader twin, placed after coldforms.js's (trColdBlend). uMare: x the level of the field over which
// ground is mare (2 where a world has none), yzw the wrinkle ridges' pole.
export const mareGLSL=/* glsl */`
uniform vec4 uMare;
uint trMareHash(ivec3 c,uint seed){
  uint h=(uint(c.x)*73856093u)^(uint(c.y)*19349663u)^(uint(c.z)*83492791u)^seed;
  h^=h>>16;h*=0x7feb352du;h^=h>>15;h*=0x846ca68bu;h^=h>>16;
  return h;
}
float trMareLattice(vec3 n,float F,uint seed){
  vec3 p=n*F,c=floor(p),fr=p-c,u=fr*fr*(3.-2.*fr);
  ivec3 cell=ivec3(c);
  float v=0.;
  for(int j=0;j<8;j++){
    ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
    vec3 m=mix(1.-u,u,vec3(o));
    v+=m.x*m.y*m.z*float(trMareHash(cell+o,seed)>>16)/65535.;
  }
  return v;
}
// How much of the unit direction n is mare, 0..1: the same as mareAt.
float trMare(vec3 n){
  if(uMare.x>1.)return 0.;
  uint world=uint(uLandform.z);
  float v=(trMareLattice(n,${f(MARE_CELLS[0])},world+7001u)+${f(MARE_RAGGED)}*trMareLattice(n,${f(MARE_CELLS[1])},world+7013u))/${f(1+MARE_RAGGED)};
  return smoothstep(uMare.x-${f(MARE_EDGE)},uMare.x+${f(MARE_EDGE)},v);
}
// The wrinkle ridges, metres: the same as wrinkleAt. rel: metres from the datum point under the eye.
float trWrinkle(vec3 rel,vec3 up,float mare,float footprint){
  const float spacing=${f(COLD_TOP/2**WRINKLE[0]/WRINKLE[1])};
  float see=1.-smoothstep(.5*spacing,1.1*spacing,footprint/${f(WRINKLE[3])});
  if(mare<=0.||see<=0.)return 0.;
  const mat3 F=${mat(FRAMES[WRINKLE[0]])};
  vec3 u=F*up,p=F*uMare.yzw,s=p-dot(p,u)*u,q=uReliefPhase[${WRINKLE[0]}]+${f(2**WRINKLE[0]/COLD_TOP)}*(F*rel),c=floor(q);
  float el=length(s);
  if(el<1e-6)return 0.;
  vec3 b=trColdBlend(ivec3(c),q-c,s/el,${f(WRINKLE[1])},uint(uLandform.z)+7121u,${f(2*COLD_WANDER)});
  float x=(b.x-.5)/${f(WRINKLE[3])},y=(b.x-.5)/${f(WRINKLE[5])};
  float a=abs(x)<1.?cos(${f(.5*PI)}*x):0.,k=abs(y)<1.?cos(${f(.5*PI)}*y):0.;
  return see*mare*smoothstep(${f(COLD_FIRM[0])},${f(COLD_FIRM[1])},b.z)*smoothstep(${f(1-WRINKLE[6]-.1)},${f(1-WRINKLE[6]+.1)},b.y)*(${f(WRINKLE[2])}*a*a+${f(WRINKLE[4])}*k*k);
}
`
