// Cold forms: the ground an ice world's wind and flow make, laid over the relief with the landforms
// (landforms.js) behind the same 'landforms' elevation, the same sum on the CPU (coldAt) and in the
// shader (trCold).
//
// - Sastrugi: wind-cut snow ridges. They run along the wind (NSIDC: "parallel to the prevailing wind"),
//   0.1 to 1.5 m high, a few metres apart and several times as long, with a steep upwind prow and a
//   tail that thins downwind. Two trains: sastrugi 3 m apart and 0.45 m high, and whalebacks 16 m
//   apart and 1.2 m high under them. Between fields the wind has scoured the snow to a glaze: a slow
//   field of the lattice says where each lies (Antarctica's megadune and blue-ice areas), so the
//   ground is not one texture to the horizon.
// - Crevasse fields: slots about 5 m wide at the lip and 24 m apart where ice is stretched, here on
//   the rough provinces (the relief's amplitude says where the ground is steep enough to flow fast),
//   each slot a few spacings long, ending in a snow bridge. A real slot is deeper (20 to 40 m) and
//   sheer; the height takes 5 m with walls under 72 degrees, as deep as a ray sees into it, and the
//   shading darkens the rest.
//
// A world has wind on its ground only with air: formsOf gives `wind` (0 airless, 1 strong) from what
// the height function is asked with. Each train is a plane wave with a phase at each lattice corner,
// blended as noise is (landforms.js's ice trains, relief.js's dunes): where the corners agree a ridge
// runs straight, where they disagree it bends, forks and ends. No texture is read.
const {floor,abs,min,max,sqrt,PI,cos,sin,atan2,hypot}=Math
const TAU=2*PI
// The relief's lattices (relief.js): the top cell in metres.
export const COLD_TOP=6144
// The relief's turn between octaves (relief.js's RELIEF_ROT; a test holds them equal).
function rotation(){
 const [x,y,z]=[.48,.6,.64],c=cos(.83),s=sin(.83),t=1-c
 return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c].map(v=>Math.fround(v))
}
export const COLD_ROT=rotation()
const R=COLD_ROT
function turned(k){
 let m=[1,0,0,0,1,0,0,0,1]
 for(let i=0;i<k;i++){
  const n=new Array(9)
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)n[3*r+c]=R[3*r]*m[c]+R[3*r+1]*m[3+c]+R[3*r+2]*m[6+c]
  m=n.map(v=>Math.fround(v))
 }
 return m
}
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// A corner's 32 random bits (landforms.js's hashCorner: the lattice wraps at 512 cells).
export function coldHash(x,y,z,seed){
 let h=Math.imul(x&511,73856093)^Math.imul(y&511,19349663)^Math.imul(z&511,83492791)^seed
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return h>>>0
}
const octaveSeed=(seed,k)=>(seed+Math.imul(k,1664525))|0
// Sastrugi trains: [octave, crests a cell across the wind, length over spacing, height in metres].
export const SASTRUGI=[[9,4,4,.45],[7,3,3,1.2]]
// The share of a run that is the upwind prow (the rest is the tail).
export const SASTRUGI_PROW=.2
// The scour field's octave (cells of 384 m) and the field values over which snow gives way to glaze.
export const SCOUR_OCTAVE=4,SCOUR_EDGE=[.3,.5]
// Crevasses: [octave, slots a cell, half-width as a share of the spacing, depth in metres, length over spacing].
export const CREVASSE=[7,2,.11,5,5]
// The relief's amplitude (metres at its 6 km octave) over which ice flows fast enough to crack, and the
// share of that ground a crevasse field covers.
export const CREVASSE_AMP=[20,36],CREVASSE_SHARE=.3
// How far a corner's wave is out of step with its neighbours', as a share of a spacing each way.
export const COLD_WANDER=.12
// Along a sastrugi run the corners' places are near random: runs start and end anywhere, not in rows.
export const RUN_WANDER=.45
// The blended wave's strength over which a form rises to its full height.
export const COLD_FIRM=[.35,.7]
// Across one spacing, t in 0..1 with the ridge at the middle: a sharp crest, steep sides.
export const ridgeProfile=t=>{const s=sin(PI*t);return s*s*s}
// Along a run, t in 0..1 downwind: up the prow, then down the long tail.
export function runProfile(t){
 const a=SASTRUGI_PROW
 return t<a?.5-.5*cos(PI*t/a):.5+.5*cos(PI*(t-a)/(1-a))
}
// A slot across one spacing, t in 0..1 with the slot at the middle: 0 outside, -1 at the bottom.
export function slotProfile(t,halfWidth){
 const u=(t-.5)/halfWidth
 if(abs(u)>=1)return 0
 const w=1-u*u
 return -w*w
}
// The wind on a world's ground blows along the parallels (as the dunes'); a unit vector in the world's frame, or null at a pole.
export function windAt(up){
 const el=hypot(up[2],up[0])
 if(el<1e-6)return null
 return [up[2]/el,0,-up[0]/el]
}
// One train's blend at a lattice point: the place along its wave (0..1) and the slow field (0..1).
//  i, f   the cell and the place in it; s a unit direction in the octave's frame; crests a cell along s
// strength: 0 where the corners' waves cancel (there the place spins and a form would tear) to 1 where they agree.
const train={t:0,field:0,strength:0}
function blend(ix,iy,iz,fx,fy,fz,sx,sy,sz,crests,seed,wander=COLD_WANDER){
 const turn=TAU*crests,base=turn*(fx*sx+fy*sy+fz*sz)
 const u0=fx*fx*(3-2*fx),u1=fy*fy*(3-2*fy),u2=fz*fz*(3-2*fz)
 let C=0,S=0,field=0
 for(let j=0;j<8;j++){
  const cx=j&1,cy=(j>>1)&1,cz=j>>2,g=coldHash(ix+cx,iy+cy,iz+cz,seed)
  const w=(cx?u0:1-u0)*(cy?u1:1-u1)*(cz?u2:1-u2)
  const a=base-turn*(cx*sx+cy*sy+cz*sz)+TAU*2*wander*((g&65535)/65535-.5)
  C+=w*cos(a);S+=w*sin(a);field+=w*(g>>>16)/65535
 }
 const t=atan2(S,C)/TAU+.5
 train.t=t-floor(t);train.field=field;train.strength=sqrt(C*C+S*S)
 return train
}
// The same blend for another maker (maria.js's wrinkle ridges): the place, the field and the strength.
export function phaseBlend(ix,iy,iz,fx,fy,fz,sx,sy,sz,crests,seed,wander=COLD_WANDER){
 const b=blend(ix,iy,iz,fx,fy,fz,sx,sy,sz,crests,seed,wander)
 return {t:b.t,field:b.field,strength:b.strength}
}
// The slow field alone, at a lattice point.
function field(ix,iy,iz,fx,fy,fz,seed){
 const u0=fx*fx*(3-2*fx),u1=fy*fy*(3-2*fy),u2=fz*fz*(3-2*fz)
 let v=0
 for(let j=0;j<8;j++){
  const cx=j&1,cy=(j>>1)&1,cz=j>>2
  v+=(cx?u0:1-u0)*(cy?u1:1-u1)*(cz?u2:1-u2)*(coldHash(ix+cx,iy+cy,iz+cz,seed)>>>16)/65535
 }
 return v
}
export const FRAMES=Array.from({length:12},(_,k)=>turned(k))
const turn=(F,v)=>[F[0]*v[0]+F[1]*v[1]+F[2]*v[2],F[3]*v[0]+F[4]*v[1]+F[5]*v[2],F[6]*v[0]+F[7]*v[1]+F[8]*v[2]]
// What the cold forms add, metres, at a point given as the relief's per-octave lattice positions (relief.js's
// reliefPhase), on ground whose outward normal is up, for a world's forms (landforms.js's formsOf: wind, ice).
//  amp        the relief's amplitude there, metres at its 6 km octave
//  footprint  metres a pixel covers there; forms under two pixels fade
export function coldAt(phase,up,forms,amp=0,footprint=0){
 if(!forms||!(forms.ice>0))return 0
 let h=0
 const at=k=>{const px=phase[k*3],py=phase[k*3+1],pz=phase[k*3+2],ix=floor(px),iy=floor(py),iz=floor(pz);return [ix,iy,iz,px-ix,py-iy,pz-iz]}
 // Sastrugi, where the world has wind and the ground is not scoured.
 const wind=forms.wind>0?windAt(up):null
 if(wind){
  const polar=1-smooth(.9,.985,abs(up[1]))
  const [ix,iy,iz,fx,fy,fz]=at(SCOUR_OCTAVE)
  const snow=smooth(SCOUR_EDGE[0],SCOUR_EDGE[1],field(ix,iy,iz,fx,fy,fz,octaveSeed(forms.seed,301)))
  // steep ground sheds its snow
  const lie=polar*snow*(1-smooth(30,60,amp))*forms.wind
  if(lie>0)for(let i=0;i<SASTRUGI.length;i++){
   const [k,crests,length,height]=SASTRUGI[i],spacing=COLD_TOP/2**k/crests
   const see=1-smooth(.5*spacing,1.1*spacing,2*footprint)
   if(see<=0)continue
   const F=FRAMES[k],u=turn(F,up),w=turn(F,wind),across=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]
   const [jx,jy,jz,gx,gy,gz]=at(k),seed=octaveSeed(forms.seed,311+i)
   const across0=blend(jx,jy,jz,gx,gy,gz,across[0],across[1],across[2],crests,seed),a=across0.t,firm=smooth(COLD_FIRM[0],COLD_FIRM[1],across0.strength)
   const b=blend(jx,jy,jz,gx,gy,gz,w[0],w[1],w[2],crests/length,seed^0x5bd1e995,RUN_WANDER)
   h+=see*lie*firm*height*ridgeProfile(a)*runProfile(b.t)
  }
 }
 // Crevasses, on the rough provinces of an ice world.
 const [k,slots,halfWidth,depth,length]=CREVASSE,spacing=COLD_TOP/2**k/slots
 const flow=smooth(CREVASSE_AMP[0],CREVASSE_AMP[1],amp)*forms.ice
 const see=1-smooth(.5*spacing,1.1*spacing,footprint/halfWidth)
 if(flow>0&&see>0){
  const [ix,iy,iz,fx,fy,fz]=at(k),F=FRAMES[k],u=turn(F,up)
  // Slots open across the stretch: a direction fixed for the world, taken across the ground.
  const p=turn(F,forms.stretch||[0,1,0]),along=p[0]*u[0]+p[1]*u[1]+p[2]*u[2]
  let sx=p[0]-along*u[0],sy=p[1]-along*u[1],sz=p[2]-along*u[2]
  const el=hypot(sx,sy,sz)
  if(el>1e-6){
   sx/=el;sy/=el;sz/=el
   const seed=octaveSeed(forms.seed,331),a=blend(ix,iy,iz,fx,fy,fz,sx,sy,sz,slots,seed)
   const t=a.t,firm=smooth(COLD_FIRM[0],COLD_FIRM[1],a.strength),zone=smooth(1-CREVASSE_SHARE-.08,1-CREVASSE_SHARE+.08,a.field)
   // along the slot: up x s; a run of a few spacings, bridged at its ends
   const qx=u[1]*sz-u[2]*sy,qy=u[2]*sx-u[0]*sz,qz=u[0]*sy-u[1]*sx
   const b=blend(ix,iy,iz,fx,fy,fz,qx,qy,qz,slots/length,seed^0x27d4eb2d)
   const open=smooth(.15,.35,sin(PI*b.t))
   h+=see*flow*firm*zone*open*depth*slotProfile(t,halfWidth)
  }
 }
 return h
}
// The most the cold forms stand over the relief, metres.
export function coldBound(forms){
 if(!forms||!(forms.ice>0))return 0
 return (forms.wind>0?SASTRUGI.reduce((n,s)=>n+s[3],0):0)
}
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
const mat=F=>`mat3(${[0,3,6,1,4,7,2,5,8].map(j=>f(F[j])).join(',')})`
// The shader twin, placed after relief.js's text (uReliefPhase) and landforms.js's (uLandform, trFormHash).
// uCold: x the world's wind on its ground 0..1, yzw the unit direction its ice is stretched along.
export const coldGLSL=/* glsl */`
uniform vec4 uCold;
vec3 trColdBlend(ivec3 cell,vec3 fr,vec3 s,float crests,uint seed,float wander){
  vec3 u=fr*fr*(3.-2.*fr);
  float k=${f(TAU)}*crests,base=k*dot(fr,s),C=0.,S=0.,field=0.;
  for(int j=0;j<8;j++){
    ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
    vec3 m=mix(1.-u,u,vec3(o));
    uint g=trFormHash(cell+o,seed);
    float w=m.x*m.y*m.z,a=base-k*dot(vec3(o),s)+${f(TAU*2)}*wander*(float(g&65535u)/65535.-.5);
    C+=w*cos(a);S+=w*sin(a);field+=w*float(g>>16)/65535.;
  }
  return vec3(fract(atan(S,C)/${f(TAU)}+.5),field,length(vec2(C,S)));
}
float trColdField(ivec3 cell,vec3 fr,uint seed){
  vec3 u=fr*fr*(3.-2.*fr);
  float v=0.;
  for(int j=0;j<8;j++){
    ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
    vec3 m=mix(1.-u,u,vec3(o));
    v+=m.x*m.y*m.z*float(trFormHash(cell+o,seed)>>16)/65535.;
  }
  return v;
}
float trRunProfile(float t){
  return t<${f(SASTRUGI_PROW)}?.5-.5*cos(${f(PI/SASTRUGI_PROW)}*t):.5+.5*cos(${f(PI/(1-SASTRUGI_PROW))}*(t-${f(SASTRUGI_PROW)}));
}
// rel: metres from the datum point under the eye; up: the outward normal; the same sum as coldAt.
float trCold(vec3 rel,vec3 up,float amp,float footprint){
  if(uLandform.y<=0.)return 0.;
  uint world=uint(uLandform.z);
  float h=0.,el=length(up.zx);
  if(uCold.x>0.&&el>1e-6){
    vec3 wind=vec3(up.z,0.,-up.x)/el;
    float polar=1.-smoothstep(.9,.985,abs(up.y));
    vec3 p=uReliefPhase[${SCOUR_OCTAVE}]+${f(2**SCOUR_OCTAVE/COLD_TOP)}*(${mat(FRAMES[SCOUR_OCTAVE])}*rel),c=floor(p);
    float snow=smoothstep(${f(SCOUR_EDGE[0])},${f(SCOUR_EDGE[1])},trColdField(ivec3(c),p-c,world+${301}u*1664525u));
    float lie=polar*snow*(1.-smoothstep(30.,60.,amp))*uCold.x;
    if(lie>0.){
${SASTRUGI.map(([k,crests,length,height],i)=>{const spacing=COLD_TOP/2**k/crests;return `      {
        float see=1.-smoothstep(${f(.5*spacing)},${f(1.1*spacing)},2.*footprint);
        if(see>0.){
          const mat3 F=${mat(FRAMES[k])};
          vec3 u=F*up,w=F*wind,q=uReliefPhase[${k}]+${f(2**k/COLD_TOP)}*(F*rel),c=floor(q);
          uint seed=world+${311+i}u*1664525u;
          vec3 a=trColdBlend(ivec3(c),q-c,cross(u,w),${f(crests)},seed,${f(COLD_WANDER)});
          vec3 b=trColdBlend(ivec3(c),q-c,w,${f(crests/length)},seed^0x5bd1e995u,${f(RUN_WANDER)});
          float s=sin(${f(PI)}*a.x);
          h+=see*lie*smoothstep(${f(COLD_FIRM[0])},${f(COLD_FIRM[1])},a.z)*${f(height)}*s*s*s*trRunProfile(b.x);
        }
      }
`}).join('')}    }
  }
  {
    const float spacing=${f(COLD_TOP/2**CREVASSE[0]/CREVASSE[1])};
    float flow=smoothstep(${f(CREVASSE_AMP[0])},${f(CREVASSE_AMP[1])},amp)*uLandform.y;
    float see=1.-smoothstep(.5*spacing,1.1*spacing,footprint/${f(CREVASSE[2])});
    if(flow>0.&&see>0.){
      const mat3 F=${mat(FRAMES[CREVASSE[0]])};
      vec3 u=F*up,p=F*uCold.yzw,s=p-dot(p,u)*u,q=uReliefPhase[${CREVASSE[0]}]+${f(2**CREVASSE[0]/COLD_TOP)}*(F*rel),c=floor(q);
      float el=length(s);
      if(el>1e-6){
        s/=el;
        uint seed=world+${331}u*1664525u;
        vec3 a=trColdBlend(ivec3(c),q-c,s,${f(CREVASSE[1])},seed,${f(COLD_WANDER)});
        vec3 b=trColdBlend(ivec3(c),q-c,cross(u,s),${f(CREVASSE[1]/CREVASSE[4])},seed^0x27d4eb2du,${f(COLD_WANDER)});
        float zone=smoothstep(${f(1-CREVASSE_SHARE-.08)},${f(1-CREVASSE_SHARE+.08)},a.y),open=smoothstep(.15,.35,sin(${f(PI)}*b.x));
        float x=(a.x-.5)/${f(CREVASSE[2])},w=1.-x*x;
        if(abs(x)<1.)h-=see*flow*smoothstep(${f(COLD_FIRM[0])},${f(COLD_FIRM[1])},a.z)*zone*open*${f(CREVASSE[3])}*w*w;
      }
    }
  }
  return h;
}
`
