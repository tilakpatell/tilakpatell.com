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
//  fall       the relief's slope along the ground in the world's frame, metres a metre (relief.js's reliefAt);
//             null where it is not known: the crevasses then keep to the rough provinces and the world's stretch
export function coldAt(phase,up,forms,amp=0,footprint=0,fall=null){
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
 // Glaciers: ice flows where the ground falls steeply enough (glacierOf); it opens crevasses across its
 // flow, breaks into an icefall where it steepens, and leaves a lateral moraine where it meets still ice.
 const g=glacierOf(fall,forms,amp)
 const [k,slots,halfWidth,depth,length]=CREVASSE,spacing=COLD_TOP/2**k/slots
 const see=1-smooth(.5*spacing,1.1*spacing,footprint/halfWidth)
 if(g.crack>0&&see>0){
  const [ix,iy,iz,fx,fy,fz]=at(k),F=FRAMES[k],u=turn(F,up)
  // Slots open across the flow (the wave runs down the fall line), and across the world's stretch on still ice.
  const p=turn(F,g.dir),along=p[0]*u[0]+p[1]*u[1]+p[2]*u[2]
  let sx=p[0]-along*u[0],sy=p[1]-along*u[1],sz=p[2]-along*u[2]
  const el=hypot(sx,sy,sz)
  if(el>1e-6){
   sx/=el;sy/=el;sz/=el
   const seed=octaveSeed(forms.seed,331),a=blend(ix,iy,iz,fx,fy,fz,sx,sy,sz,slots,seed)
   // (blend hands back one shared object: what is wanted of it is read before the next blend)
   const t=a.t,firm=smooth(COLD_FIRM[0],COLD_FIRM[1],a.strength),zone=max(g.flow,smooth(1-CREVASSE_SHARE-.08,1-CREVASSE_SHARE+.08,a.field))
   // along the slot: up x s; a run of a few spacings, bridged at its ends (an icefall's run is shorter)
   const qx=u[1]*sz-u[2]*sy,qy=u[2]*sx-u[0]*sz,qz=u[0]*sy-u[1]*sx
   const b=blend(ix,iy,iz,fx,fy,fz,qx,qy,qz,slots/length,seed^0x27d4eb2d)
   const open=smooth(.15,.35,sin(PI*b.t))
   const slot=see*g.crack*firm*zone*open*depth*(1+ICEFALL_DEEPER*g.fall)
   h+=slot*slotProfile(t,halfWidth*(1+ICEFALL_WIDER*g.fall))
   // In an icefall a second set runs along the flow and cuts the ice into blocks (seracs).
   if(g.fall>0){
    const c=blend(ix,iy,iz,fx,fy,fz,qx,qy,qz,slots,seed^0x165667b1),firm2=smooth(COLD_FIRM[0],COLD_FIRM[1],c.strength)
    h+=see*g.fall*firm2*depth*(1+ICEFALL_DEEPER)*slotProfile(c.t,halfWidth*(1+ICEFALL_WIDER))
   }
  }
 }
 // A lateral moraine: rock the glacier carried, piled where flowing ice meets still ice, lumpy along its run.
 if(g.edge>0){
  const k2=MORAINE[0],spacing2=COLD_TOP/2**k2,see2=1-smooth(.5*spacing2,1.1*spacing2,2*footprint)
  if(see2>0){
   const [ix,iy,iz,fx,fy,fz]=at(k2)
   h+=see2*g.edge*MORAINE[1]*(1-MORAINE[2]+MORAINE[2]*field(ix,iy,iz,fx,fy,fz,octaveSeed(forms.seed,341)))
  }
 }
 return h
}
// Glaciers. Ice flows where the relief falls by more than FLOW_SLOPE[0] (rise over run), fully by FLOW_SLOPE[1]
// (2 and 8 degrees); crevasses open where it falls past CRACK_SLOPE (4 to 8 degrees), and on the rough provinces
// as before; an icefall past ICEFALL_SLOPE (12 to 20 degrees), its slots wider and deeper and a second set along
// the flow. The moraine stands where the flow is half on, MORAINE: [octave of its lumps, height in metres, lumpiness].
export const FLOW_SLOPE=[Math.tan(2*PI/180),Math.tan(8*PI/180)],CRACK_SLOPE=[Math.tan(4*PI/180),Math.tan(8*PI/180)]
export const ICEFALL_SLOPE=[Math.tan(12*PI/180),Math.tan(20*PI/180)],ICEFALL_WIDER=.5,ICEFALL_DEEPER=.6
export const MORAINE=[6,8,.5]
// The base ground's slope (terrain.js) is a centred difference over this reach each way along the ground, in
// metres: past the base's finest lattice (about 244 m on an ice world) a shorter reach reads only its smoothing.
export const BASE_FALL_REACH=200
// The march takes it again once it has gone this far along a ray (metres) since it last took it, so a pixel's
// slope is never read further than this from where its ray lands (from an eye low over the ground a ray is
// inside the relief's bound from its first step, kilometres from its hit).
export const BASE_FALL_REFRESH=300
const still={flow:0,crack:0,fall:0,edge:0,dir:[0,1,0]}
// What the ice does at a point: flow, crack, fall (icefall) and edge (moraine), each 0..1, and dir, the direction
// its crevasses' wave runs (the fall line where ice flows, the world's stretch where it is still).
export function glacierOf(fall,forms,amp){
 if(!forms||!(forms.ice>0))return still
 const rough=smooth(CREVASSE_AMP[0],CREVASSE_AMP[1],amp)
 const stretch=forms.stretch||[0,1,0]
 if(!fall)return {flow:0,crack:rough*forms.ice,fall:0,edge:0,dir:stretch}
 const s=hypot(fall[0],fall[1],fall[2]),flow=smooth(FLOW_SLOPE[0],FLOW_SLOPE[1],s)
 const w=s>1e-9?flow/s:0
 return {flow,crack:max(rough,smooth(CRACK_SLOPE[0],CRACK_SLOPE[1],s))*forms.ice,fall:smooth(ICEFALL_SLOPE[0],ICEFALL_SLOPE[1],s)*forms.ice,
  edge:(4*flow*(1-flow))**2*forms.ice,dir:[stretch[0]*(1-flow)+fall[0]*w,stretch[1]*(1-flow)+fall[1]*w,stretch[2]*(1-flow)+fall[2]*w]}
}
// The most the cold forms stand over the relief, metres.
export function coldBound(forms){
 if(!forms||!(forms.ice>0))return 0
 return (forms.wind>0?SASTRUGI.reduce((n,s)=>n+s[3],0):0)+MORAINE[1]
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
// fall: the relief's slope along the ground, as coldAt's.
float trCold(vec3 rel,vec3 up,float amp,float footprint,vec3 fall){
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
    // Glaciers: the same as glacierOf and coldAt's.
    float sl=length(fall),flow=smoothstep(${f(FLOW_SLOPE[0])},${f(FLOW_SLOPE[1])},sl);
    float crack=max(smoothstep(${f(CREVASSE_AMP[0])},${f(CREVASSE_AMP[1])},amp),smoothstep(${f(CRACK_SLOPE[0])},${f(CRACK_SLOPE[1])},sl))*uLandform.y;
    float icefall=smoothstep(${f(ICEFALL_SLOPE[0])},${f(ICEFALL_SLOPE[1])},sl)*uLandform.y,edge=4.*flow*(1.-flow);
    edge*=edge*uLandform.y;
    vec3 dir=uCold.yzw*(1.-flow)+(sl>1e-9?fall*(flow/sl):vec3(0.));
    const float spacing=${f(COLD_TOP/2**CREVASSE[0]/CREVASSE[1])};
    float see=1.-smoothstep(.5*spacing,1.1*spacing,footprint/${f(CREVASSE[2])});
    if(crack>0.&&see>0.){
      const mat3 F=${mat(FRAMES[CREVASSE[0]])};
      vec3 u=F*up,p=F*dir,s=p-dot(p,u)*u,q=uReliefPhase[${CREVASSE[0]}]+${f(2**CREVASSE[0]/COLD_TOP)}*(F*rel),c=floor(q);
      float el=length(s);
      if(el>1e-6){
        s/=el;
        uint seed=world+${331}u*1664525u;
        vec3 across=cross(u,s);
        vec3 a=trColdBlend(ivec3(c),q-c,s,${f(CREVASSE[1])},seed,${f(COLD_WANDER)});
        vec3 b=trColdBlend(ivec3(c),q-c,across,${f(CREVASSE[1]/CREVASSE[4])},seed^0x27d4eb2du,${f(COLD_WANDER)});
        float zone=max(flow,smoothstep(${f(1-CREVASSE_SHARE-.08)},${f(1-CREVASSE_SHARE+.08)},a.y)),open=smoothstep(.15,.35,sin(${f(PI)}*b.x));
        float x=(a.x-.5)/(${f(CREVASSE[2])}*(1.+${f(ICEFALL_WIDER)}*icefall)),w=1.-x*x;
        if(abs(x)<1.)h-=see*crack*smoothstep(${f(COLD_FIRM[0])},${f(COLD_FIRM[1])},a.z)*zone*open*${f(CREVASSE[3])}*(1.+${f(ICEFALL_DEEPER)}*icefall)*w*w;
        if(icefall>0.){
          vec3 d=trColdBlend(ivec3(c),q-c,across,${f(CREVASSE[1])},seed^0x165667b1u,${f(COLD_WANDER)});
          float y=(d.x-.5)/${f(CREVASSE[2]*(1+ICEFALL_WIDER))},v=1.-y*y;
          if(abs(y)<1.)h-=see*icefall*smoothstep(${f(COLD_FIRM[0])},${f(COLD_FIRM[1])},d.z)*${f(CREVASSE[3]*(1+ICEFALL_DEEPER))}*v*v;
        }
      }
    }
    const float lumps=${f(COLD_TOP/2**MORAINE[0])};
    float see2=1.-smoothstep(.5*lumps,1.1*lumps,2.*footprint);
    if(edge>0.&&see2>0.){
      vec3 q=uReliefPhase[${MORAINE[0]}]+${f(2**MORAINE[0]/COLD_TOP)}*(${mat(FRAMES[MORAINE[0]])}*rel),c=floor(q);
      h+=see2*edge*${f(MORAINE[1])}*(${f(1-MORAINE[2])}+${f(MORAINE[2])}*trColdField(ivec3(c),q-c,world+${341}u*1664525u));
    }
  }
  return h;
}
`
