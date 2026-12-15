// Two perched floodplains inside Pelara's subtropical lowlands. The
// drainage axis is also the long axis of peat ridges and tree islands.
// Depths are in metres and represent one stage of the hydroperiod.
// https://www.usgs.gov/publications/hydroecological-factors-governing-surface-water-flow-low-gradient-floodplain
// https://parkplanning.nps.gov/showFile.cfm?projectID=11170&sfid=220207#page=5
const {sin,cos,abs,max,min,hypot,PI}=Math
const rad=PI/180,R=6625840
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
export const marshSites=[
 {type:'swamp',a:-148.01621,b:17.71206,h:.0021,look:.018,heading:1.58},
 {type:'glades',a:-146.14621,b:17.49206,h:.0027,look:-.057,heading:1.74}
]

// Permanent site frames in body coordinates. Subtract the center before
// projection so a driver needs only a short difference at metre scales.
const frames=marshSites.map(({a,b,type},i)=>{
 a*=rad;b*=rad
 const yaw=i?1.74:1.58
 const sa=sin(a),ca=cos(a),sb=sin(b),cb=cos(b),c=cos(yaw),s=sin(yaw)
 return {type,level:i?57.85:60.24,swamp:i===0,
  up:[ca*cb,sb,sa*cb],
  across:[-sa*c+ca*sb*s,-cb*s,ca*c+sa*sb*s],
  along:[-sa*s-ca*sb*c,cb*c,ca*s-sa*sb*c]}
})
export const marshFrame=type=>frames[type==='glades'?1:0]
const pelara=(seed,radius)=>seed===614&&abs(radius-6625.84)<.01

// Signed height of the peat relative to the pool. The sinuous strand
// opens into lower sloughs, interrupted by elongated, asymmetric hummocks.
function peat(x,y,swamp,r){
 const bend=2.2*sin(.071*y)+1.57*sin(.139*y)+.48*sin(.281*y)
 const reach=32*sin(.0036*y)+18*sin(.0061*x+.0093*y)+6*sin(.019*y-.017*x)
 const u=x-(swamp?1:1.8)*bend-reach*smooth(60,365,abs(y)+.37*abs(x))
 const warp=1.7*sin(.096*x-.082*y)+.68*sin(.31*x+.19*y)
 const a=u+warp,b=.43*y+.85*sin(.21*u+.048*y)
 const ridge=sin(.126*a+.093*sin(.123*y))+ .56*cos(.237*a+.079*b)
 const strand=.5*sin(.45*a+.17*b)+.34*cos(.31*a-.29*b)+.23*sin(.74*a-.326*b)
 const tuft=.051*sin(1.24*u+.77*y)+.034*cos(2.91*x-1.78*y)
 const island=sin(.092*a-.061*b)+.57*sin(.193*a+.079*b)+.23*strand
 const crown=smooth(1.01,1.62,island)
 let bed=swamp?.171*ridge+.39*strand+.67*crown-.09:
   .296*ridge+.145*strand+.81*crown-.174
 // Split low banks near the outlet. The forested channel is narrower
 // and incised deeper than the open sheet of water over the grassland.
 const d=abs(u+.38*warp)/(swamp?1:1.77)
 const bank=1-smooth(.41,3.34,abs(d-6.37))
 const channel=1-smooth(2.12,5.82,d)
 bed+=bank*(swamp?.38:.30)*(.78+.22*sin(.35*y+.26*x))
 bed+=channel*(min(bed,(swamp?-.56:-.39)+.06*strand)-bed)
 return bed+tuft+(swamp?.99:.92)*smooth(.47,.64,r)
}

// The outer transition is above water. Water is level through the entire
// connected interior and cannot run uphill across the feathered margin.
function profile(x,y,z,h,mode){
 for(let i=0;i<2;i++){
   const site=frames[i],c=site.up
   const dx=x-c[0],dy=y-c[1],dz=z-c[2]
   if(dx*dx+dy*dy+dz*dz>6.4e-7)continue
   const e=site.across,l=site.along
   const u=R*(dx*e[0]+dy*e[1]+dz*e[2])
   const v=R*(dx*l[0]+dy*l[1]+dz*l[2])
   const r=hypot(u/(i?3180:1950),v/(i?4380:2810))+.061*sin(.0041*u-.0028*v)+.036*sin(.0063*v+.0051*u)
   if(r>=1)continue
   const elevation=peat(u,v,site.swamp,r)
   if(mode===0)return elevation
   const weight=1-smooth(.65,1,r)
   if(mode===1)return h+weight*((site.level+max(0,elevation))/8500-h)
   return {type:site.type,weight,elevation,level:site.level,water:elevation<0,depth:max(0,-elevation),x:u,y:v}
 }
 return mode===0?NaN:mode===1?h:null
}
export function marshHeight(x,y,z,h,seed,radiusKm){
 return pelara(seed,radiusKm)?profile(x,y,z,h,1):h
}
export function marshAt(o,n){
 if(!o||o.map||o.k!==1||!pelara(o.seed,o.r))return null
 const r=hypot(n.x,n.y,n.z)
 if(!(r>0))return null
 return profile(n.x/r,n.y/r,n.z/r,0,2)
}
// Allocation-free plant query. n is the camera's unit surface normal.
// Return NaN outside a managed site, otherwise signed elevation in metres.
export function marshOffset(o,n,x,y,z){
 if(!o||o.map||o.k!==1||!pelara(o.seed,o.r))return NaN
 return profile(n.x+x/R,n.y+y/R,n.z+z/R,0,0)
}

const vector=components=>'vec3('+components.map(v=>v.toFixed(14)).join(',')+')'
export const marshGLSL=/* glsl */`
// [signed elevation in m, blend weight, 1 swamp / 2 slough, datum in m]
vec4 marshProfileXY(vec2 metres,bool swamp){
 float x=metres.x,y=metres.y;
 float r=length(vec2(x,y)/(swamp?vec2(1950.,2810.):vec2(3180.,4380.)))+.061*sin(.0041*x-.0028*y)+.036*sin(.0063*y+.0051*x);
 if(r>=1.)return vec4(0.);
 float bend=2.2*sin(.071*y)+1.57*sin(.139*y)+.48*sin(.281*y);
 float reach=32.*sin(.0036*y)+18.*sin(.0061*x+.0093*y)+6.*sin(.019*y-.017*x);
 float u=x-(swamp?1.:1.8)*bend-reach*smoothstep(60.,365.,abs(y)+.37*abs(x));
 float warp=1.7*sin(.096*x-.082*y)+.68*sin(.31*x+.19*y);
 float a=u+warp,b=.43*y+.85*sin(.21*u+.048*y);
 float ridge=sin(.126*a+.093*sin(.123*y))+.56*cos(.237*a+.079*b);
 float strand=.5*sin(.45*a+.17*b)+.34*cos(.31*a-.29*b)+.23*sin(.74*a-.326*b);
 float tuft=.051*sin(1.24*u+.77*y)+.034*cos(2.91*x-1.78*y);
 float island=sin(.092*a-.061*b)+.57*sin(.193*a+.079*b)+.23*strand;
 float crown=smoothstep(1.01,1.62,island);
 float bed=swamp?.171*ridge+.39*strand+.67*crown-.09:
                    .296*ridge+.145*strand+.81*crown-.174;
 float width=abs(u+.38*warp)/(swamp?1.:1.77);
 float bank=1.-smoothstep(.41,3.34,abs(width-6.37));
 float channel=1.-smoothstep(2.12,5.82,width);
 bed+=bank*(swamp?.38:.30)*(.78+.22*sin(.35*y+.26*x));
 bed+=channel*(min(bed,(swamp?-.56:-.39)+.06*strand)-bed);
 float relief=bed+tuft+(swamp?.99:.92)*smoothstep(.47,.64,r);
 return vec4(relief,1.-smoothstep(.65,1.,r),swamp?1.:2.,swamp?60.24:57.85);
}
vec4 marshProfile(vec3 n){
 if(uSeed!=614.||abs(uRadius-6625.84)>=.01)return vec4(0.);
 bool swamp=n.y>.3024;
 vec3 d=n-(swamp?${vector(frames[0].up)}:${vector(frames[1].up)});
 if(dot(d,d)>6.4e-7)return vec4(0.);
 float x=6625840.*dot(d,swamp?${vector(frames[0].across)}:${vector(frames[1].across)});
 float y=6625840.*dot(d,swamp?${vector(frames[0].along)}:${vector(frames[1].along)});
 return marshProfileXY(vec2(x,y),swamp);
}
float marshHeight(vec3 n,float h){
 vec4 q=marshProfile(n);
 return mix(h,(q.w+max(0.,q.x))/8500.,q.y);
}
`
