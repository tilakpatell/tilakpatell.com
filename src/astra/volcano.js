// Volcanic provinces. Surface coordinates use the terrain relief scale H,
// normally 10 km. Vent positions and channel geometry match on CPU and GPU.
// Reference morphology, no external assets:
// https://volcanoes.usgs.gov/vsc/glossary/stratovolcano.html
// https://www.nasa.gov/missions/juno/nasas-juno-gets-a-close-up-look-at-lava-lakes-on-jupiters-moon-io/
// https://www.usgs.gov/observatories/hvo/news/volcano-watch-how-do-lava-flows-cool-and-how-long-does-it-take
// https://www.usgs.gov/media/images/december-1-2022-branching-lava-channels-mauna-loa
// https://www.usgs.gov/media/images/kilauea-volcano-lava-levees
// https://www.usgs.gov/geology-and-ecology-of-national-parks/geology-hawaii-volcanoes-national-park
// https://www.nps.gov/articles/000/cinder-cones.htm
// https://www.nps.gov/articles/000/shield-volcanoes.htm
// https://www.nps.gov/articles/000/calderas.htm
// https://volcanoes.usgs.gov/vsc/glossary/fissure.html
const {sin,cos,asin,atan2,floor,max,min,abs,hypot,imul}=Math
const TAU=2*Math.PI
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// Exact integer hash on both processors. Rows wrap at the date line and
// contract with latitude to keep the flank angles independent of position.
function cell(row,col,seed){
  let x=imul(row,747796405)^imul(col,2891336453)^floor(seed*512)
  x=imul(x^(x>>>16),0x7feb352d)
  x=imul(x^(x>>>15),0x846ca68b)
  return (x^(x>>>16))>>>0
}
function site(row,col,seed) {
  const hash=cell(row,col,seed),main=row===0&&col===0
  // Even at the smallest supported radius guarantee a full set of
  // morphologies, preserving the original primary vent address.
  const reserve=abs(row)<=2&&col===5+abs(row)
  if(!main&&!reserve&&(hash&255)>98)return
  const scale=main?1:.43+.55*((hash>>>8)&255)/255
  const angle=main?0:TAU*((hash>>>16)&255)/255
  const east=main?0:3.5*((hash>>>24)/255-.5)
  const north=main?0:3.5*(((hash>>>5)&255)/255-.5)
  const variation=((hash>>>12)&255)/255
  const style=reserve?.2*(row+2.1+.8*variation):variation
  return {main,scale,angle,east,north,style}
}
const columns=(row,step)=>max(1,floor(TAU*cos(row*step)/step+.5))
const wrap=(x,count)=>(x%count+count)%count
const pivot=TAU*5/12

// Lengths are in local chart units, min(10 km, .024*planetRadius)*scale.
const names=['Shield volcano','Scoria cone','Fissure','Caldera','Stratovolcano']
const lakes=[.099,.015,.009,.43,.15],runs=[2.35,.22,.91,1.48,2.1]
const widths=[.014,.003,.011,.019,.018],levels=[.188,.048,.070,.156,.557]
const aprons=[3.18,1.65,2.2,2.89,3.18],walls=[.057,.023,.022,.062,.138]
const grades=[.098,.105,.052,.121,.335]
// Generate the GLSL scalar selections from the same data used for
// collision queries. The shader never needs a dynamically indexed array.
const table=(name,array)=>`float ${name}(float m){
  int f=vcType(m);
  return f==0?${array[0]}:f==1?${array[1]}:f==2?${array[2]}:f==3?${array[3]}:${array[4]};
}`
export const vcType=m=>min(4,floor(m*5+.0001))
export const vcLake=m=>lakes[vcType(m)]
export const vcWidth=m=>widths[vcType(m)]
export const vcRun=m=>runs[vcType(m)]
const vcLevel=m=>levels[vcType(m)]
export const vcRift=x=>.016*sin(x*16)+.005*sin(x*39)
export function vcShore(x,y,m){
  const lake=vcLake(m)
  if(vcType(m)===2)return hypot(max(0,abs(x)-.44),y-vcRift(x))-lake
  // Distort a slightly elongated pit at two scales while keeping its
  // center fixed and its entire interior at one equipotential level.
  const a=x/lake,b=y/lake
  return hypot(x*.95,y*1.06)-lake*(1+.075*sin(3.2*a+2.3*b+17*m)+.034*sin(7.1*b-5.4*a+9*m))
}
export function volcanoCenterline(y,m){
  const t=y/vcRun(m)
  return -vcRun(m)*(.031*sin(t*(9+4*m))+.013*sin(t*22.1)+.004*sin(t*58))
}
export const vcDrain=(x,y,m)=>x-volcanoCenterline(y,m)

// Exact inverse of the local chart used for both ground collision and
// terrain rendering. The longitudinal basis shortens toward the poles.
export function volcanoPoint(o,v,x,y){
  const H=min(.024,10/o.r),c=cos(v.angle),s=sin(v.angle)
  const a=v.a+(x*c+y*s)*v.scale*TAU/(12*columns(v.row,12*H))
  return {a:atan2(sin(a),cos(a)),b:v.b+(y*c-x*s)*v.scale*H}
}

// Search outward from the closest latitude row. The two terms of the
// haversine give conservative distance bounds, including at the poles.
export function nearestVolcano(o,n={x:-Math.sqrt(.75),y:0,z:.5},wanted=-1){
  if(!o||o.k!==2||!((o.eq||o.temp)>1100)||!(o.r>0&&Number.isFinite(o.r)))return null
  const length=hypot(n.x,n.y,n.z)
  if(!length||!Number.isFinite(length))return null
  const lat=asin(max(-1,min(1,n.y/length))),lon=atan2(n.z,n.x)
  const H=min(.024,10/o.r),gap=H*12,pole=floor((1.3467-5*H)/gap)
  const first=max(-pole,min(pole,floor(lat/gap+.5)))
  let result=null,best=2
  for(let i=0;i<=2*pole;i++){
    if(i>1&&sin(max(0,(i-1)*gap-1.75*H)*.5)**2>best)break
    for(const row of i?[first+i,first-i]:[first]){
      if(abs(row)>pole)continue
      const b0=row*gap,latMin=sin(max(0,abs(b0-lat)-1.75*H)*.5)**2
      if(latMin>best)continue
      const cols=columns(row,gap),near=floor((lon-pivot)*cols/TAU+.5)
      const coeff=cos(lat)*cos(abs(b0)+1.75*H)
      for(let k=0;k<cols;k++){
        const j=k%2?(k+1)/2:-k/2
        if(abs(j)>0&&latMin+coeff*sin(max(0,abs(j)-.66)*Math.PI/cols)**2>best)break
        const col=wrap(near+j,cols),v=site(row,col,o.seed)
        if(!v)continue
        const {scale,angle,main,style}=v
        const family=vcType(style)
        if(wanted>=0&&wanted!==family)continue
        const a0=pivot+TAU*(col+v.east/12)/cols,b=b0+v.north*H
        const a=atan2(sin(a0),cos(a0))
        const d=sin(.5*(b-lat))**2+cos(b)*cos(lat)*sin(.5*(a-lon))**2
        if(d>=best)continue
        best=d
        const normal={x:cos(a)*cos(b),y:sin(b),z:sin(a)*cos(b)}
        result={a,b,row,col,id:(o.id??o.seed)+'@'+row+':'+col,angle,scale,normal,main,
          family,type:names[family],style,lake:vcLake(style),run:vcRun(style),width:vcWidth(style),
          distanceKm:2*o.r*asin(min(1,Math.sqrt(d))),elevationKm:vcLevel(style)*scale*o.r*H}
      }
    }
  }
  return result
}

export function volcanoSites(o,n){
  return names.map((_,family)=>nearestVolcano(o,n,family)).filter(Boolean)
}

// How far a point lies across the nearest volcano's apron: its distance from the vent over the apron's
// radius (0 at the vent, 1 at the apron's edge), Infinity where no volcano is near. The shader's twin is
// length(vent.xy)/vcApron(vent.w), from vcVent.
export function volcanoReach(x,y,z,seed,radiusKm){
  const site=vent(x,y,z,seed,min(.024,10/radiusKm))
  return site?hypot(site[0],site[1])/aprons[vcType(site[3])]:Infinity
}
function vent(x,y,z,seed,H){
  if(abs(y)>.975)return
  const step=12*H,t=asin(y)/step,row=floor(t+.5)
  if(abs(row*step)>1.3467-5*H)return
  const cols=columns(row,step)
  const u=(atan2(z,x)/TAU-5/12)*cols,i=floor(u+.5),col=wrap(i,cols)
  const v=site(row,col,seed)
  if(!v)return
  const {scale,angle,style}=v
  const e=12*(u-i)-v.east,n=12*(t-row)-v.north
  const a=(e*cos(angle)-n*sin(angle))/scale,b=(e*sin(angle)+n*cos(angle))/scale
  if(a*a+b*b>10.24)return
  return [a,b,scale,style]
}
export function volcanoHeight(x,y,z,seed,climate,noise,crater,H,h=0){
  const site=vent(x,y,z,seed,H)
  if(!site)return 0
  const [a,b,s,m]=site
  const f=vcType(m),r=hypot(a,b)
  const lake=vcLake(m),level=vcLevel(m),run=vcRun(m),width=vcWidth(m)
  // End the displacement strictly inside the cell and let the natural
  // ground take over sooner on the small volcanic plains.
  const apron=aprons[f]
  if(r>=apron)return 0
  const shore=vcShore(a,b,m)
  if(shore<=0)return s*level-h
  const k=1/max(f===1?.036:.17,r)
  const lobes=noise(2.8*a*k,2.8*b*k,12.6+11*m)+.41*noise(7.2*a*k,7.2*b*k,7.2+17*m)
  const d=r*(1+(.055+.041*m)*lobes)
  const freq=f===1?6:1
  const rubble=.012*noise(11*freq*a,11*freq*b,17.45+10*m)+.004*noise(33*freq*a,33*freq*b,23.5)
  let mass
  if(f===0){
    // Low, convex basaltic shield with a summit pit and an axial ridge.
    const u=max(0,d-.14),ridge=abs(b+.34*a+.04*sin(8*a))
    mass=.201-.083*u/(1+.066*u)+.012/(1+10*ridge)+.004*lobes+.31*rubble
  }else if(f===1){
    // Short talus slope near the angle of repose. A smaller cone grew
    // on the same plain, beyond the main apron.
    const flank=hypot(a-.164,b-.06)
    mass=.030+max(0,.044-.58*max(0,d-.035))+.002*lobes+.096*rubble
    mass+=max(0,.015-.49*abs(flank-.009))
  }else if(f===2){
    // Coalescing spatter ramparts straddle the fractured crust.
    const lip=.048+.010*sin(41*a+9*m)+.005*sin(73*a)
    mass=.039+lip/(1+16*max(0,shore-.025))+.36*rubble
    mass+=.009*max(0,1-abs(b+.19*a-.135)/.024)*(1-smooth(.2,.55,abs(a)))
  }else if(f===3){
    // Nested ring faults, a broad sunken floor and a broken outer rim.
    const u=max(0,d-.73)
    mass=.169+.037*smooth(.057,.105,shore)+.066*smooth(.145,.265,shore)
    mass+=.021*smooth(.26,.35,shore)-.25*u/(1+.60*u)+.019*lobes+rubble
  }else{
    // Concave flanks, deeply incised radial gullies and a satellite pit.
    const flank=hypot(a-.58-.26*m,b+.29+.3*m)
    mass=.768-.548*d/(1+.24*d)+rubble+.023*lobes-.011*abs(lobes)
    mass+=.024*max(0,1-abs(flank-.021)*16)
  }
  const drain=abs(vcDrain(a,b,m))/width
  const wall=smooth(0,walls[f],shore)
  const shape=level+wall*(mass-level)
  // Cut the spillway through the rim, retaining low accretion levees.
  // The channel grade is independent of flank noise up to its terminus.
  const breach=(1-smooth(1.38,f===3?12:8,drain))*smooth(.18*lake,.83*lake,-b)*(1-smooth(run,1.12*run,-b))
  const depth=max(0,-b-lake)*smooth(0,.65*width,shore)
  const grade=level-grades[f]*depth/(1+.087*depth)
  const levee=width*.41*(1-smooth(0,.94,abs(drain-2.24)))*wall
  const bed=shape+breach*(grade+levee-shape)
  return (s*bed-h)*(1-smooth(run+.004,apron,r))
}

export const volcanoGLSL=/* glsl */`
uniform vec4 uEruption;
// Some WebGL drivers approximate atan to enough precision for a sky map
// but lose tens of metres on a volcanic flank. One tangent residual
// corrects the angular error before projection into the vent chart.
float vcBearing(vec2 axis) {
  float a=atan(axis.y,axis.x);
  return a+dot(axis,vec2(-sin(a),cos(a)));
}
vec4 vcVent(vec3 n,out float activeVent) {
  activeVent=0.;
  if(abs(n.y)>.975)return vec4(0.);
  float gap=12.*trRelief(),t=vcBearing(vec2(length(n.xz),n.y))/gap,row=floor(t+.5);
  if(abs(row*gap)>1.3467-gap*(5./12.))return vec4(0.);
  float cols=max(1.,floor(6.283185307*cos(row*gap)/gap+.5));
  float u=vcBearing(normalize(vec2(dot(n.xz,vec2(-.8660254,.5)),dot(n.xz,vec2(-.5,-.8660254)))))/6.283185307*cols;
  float i=floor(u+.5),col=mod(i+cols,cols);
  uint v=uint(int(row))*747796405u ^ uint(col)*2891336453u ^ uint(floor(uSeed*512.));
  v=(v^(v>>16u))*0x7feb352du;
  v=(v^(v>>15u))*0x846ca68bu;
  v=v^(v>>16u);
  bool anchor=row==0.&&col==0.;
  bool reserve=abs(row)<=2.&&col==5.+abs(row);
  if(!anchor&&!reserve&&(v&255u)>98u)return vec4(0.);
  activeVent=(row==uEruption.z&&col==uEruption.w)?uEruption.y:0.;
  float scale=anchor?1.:.43+.55*float((v>>8u)&255u)/255.;
  float angle=anchor?0.:6.283185307*float((v>>16u)&255u)/255.;
  vec2 off=anchor?vec2(0.):3.5*(vec2(float(v>>24u),float((v>>5u)&255u))/255.-.5);
  vec2 q=12.*vec2(u-i,t-row)-off;
  q=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*q/scale;
  float variation=float((v>>12u)&255u)/255.;
  float style=reserve?.2*(row+2.1+.8*variation):variation;
  return dot(q,q)<10.24?vec4(q,scale,style):vec4(0.);
}
int vcType(float m){return min(4,int(floor(m*5.+.0001)));}
${table('vcLake',lakes)}
${table('vcWidth',widths)}
${table('vcRun',runs)}
${table('vcLevel',levels)}
${table('vcApron',aprons)}
${table('vcWall',walls)}
${table('vcGrade',grades)}
float vcRift(float x){return .016*sin(x*16.)+.005*sin(x*39.);}
float vcShore(vec2 p,float m){
  float lake=vcLake(m);
  if(vcType(m)==2)return length(vec2(max(0.,abs(p.x)-.44),p.y-vcRift(p.x)))-lake;
  vec2 u=p/lake;
  return length(p*vec2(.95,1.06))-lake*(1.+.075*sin(3.2*u.x+2.3*u.y+17.*m)+.034*sin(7.1*u.y-5.4*u.x+9.*m));
}
float vcLobes(vec2 p,float r,float m){
  vec2 u=p/max(vcType(m)==1?.036:.17,r);
  return trN(vec3(u*2.8,12.6+11.*m))+.41*trN(vec3(u*7.2,7.2+17.*m));
}
float vcDrain(vec2 p,float m){
  float run=vcRun(m),t=p.y/run;
  return p.x+run*(.031*sin(t*(9.+4.*m))+.013*sin(t*22.1)+.004*sin(t*58.));
}
float volcanoDisplacement(vec4 v){
  if(v.z<=0.)return 0.;
  vec2 p=v.xy;
  float a=p.x,b=p.y,m=v.w;
  int f=vcType(m);
  float r=length(p),apron=vcApron(m);
  if(r>=apron)return 0.;
  float lake=vcLake(m),level=vcLevel(m),run=vcRun(m),width=vcWidth(m);
  float shore=vcShore(p,m);
  if(shore<=0.)return v.z*level-trBaseLand;
  float lobes=vcLobes(p,r,m),d=r*(1.+(.055+.041*m)*lobes);
  float freq=f==1?6.:1.;
  float rubble=.012*trN(vec3(11.*freq*p,17.45+10.*m))+.004*trN(vec3(33.*freq*p,23.5));
  float mass;
  if(f==0){
    float u=max(0.,d-.14),ridge=abs(b+.34*a+.04*sin(8.*a));
    mass=.201-.083*u/(1.+.066*u)+.012/(1.+10.*ridge)+.004*lobes+.31*rubble;
  }else if(f==1){
    float flank=length(p-vec2(.164,.06));
    mass=.030+max(0.,.044-.58*max(0.,d-.035))+.002*lobes+.096*rubble;
    mass+=max(0.,.015-.49*abs(flank-.009));
  }else if(f==2){
    float lip=.048+.010*sin(41.*a+9.*m)+.005*sin(73.*a);
    mass=.039+lip/(1.+16.*max(0.,shore-.025))+.36*rubble;
    mass+=.009*max(0.,1.-abs(b+.19*a-.135)/.024)*(1.-smoothstep(.2,.55,abs(a)));
  }else if(f==3){
    float u=max(0.,d-.73);
    mass=.169+.037*smoothstep(.057,.105,shore)+.066*smoothstep(.145,.265,shore);
    mass+=.021*smoothstep(.26,.35,shore)-.25*u/(1.+.60*u)+.019*lobes+rubble;
  }else{
    float flank=length(p-vec2(.58+.26*m,-.29-.3*m));
    mass=.768-.548*d/(1.+.24*d)+rubble+.023*lobes-.011*abs(lobes);
    mass+=.024*max(0.,1.-abs(flank-.021)*16.);
  }
  float drain=abs(vcDrain(p,m))/width;
  float wall=smoothstep(0.,vcWall(m),shore);
  float shape=level+wall*(mass-level);
  float breach=(1.-smoothstep(1.38,f==3?12.:8.,drain))*smoothstep(.18*lake,.83*lake,-b)*(1.-smoothstep(run,1.12*run,-b));
  float depth=max(0.,-b-lake)*smoothstep(0.,.65*width,shore);
  float grade=level-vcGrade(m)*depth/(1.+.087*depth);
  float levee=width*.41*(1.-smoothstep(0.,.94,abs(drain-2.24)))*wall;
  float bed=shape+breach*(grade+levee-shape);
  return (v.z*bed-trBaseLand)*(1.-smoothstep(run+.004,apron,r));
}


`

// Every vent whose centre lies within km of the direction n, with the same
// fields as nearestVolcano. The `lava` elevation traces flows from these.
export function volcanoesNear(o,n,km){
  if(!o||o.k!==2||!((o.eq||o.temp)>1100)||!(o.r>0&&Number.isFinite(o.r)))return []
  const length=hypot(n.x,n.y,n.z)
  if(!length||!Number.isFinite(length))return []
  const lat=asin(max(-1,min(1,n.y/length))),lon=atan2(n.z,n.x)
  const H=min(.024,10/o.r),gap=H*12,pole=floor((1.3467-5*H)/gap)
  const reach=km/o.r+2.5*H*12
  const out=[]
  for(let row=max(-pole,floor((lat-reach)/gap));row<=min(pole,floor((lat+reach)/gap)+1);row++){
    const cols=columns(row,gap),b0=row*gap
    const span=Math.ceil(reach/max(.05,cos(min(1.5,abs(b0)+reach)))*cols/TAU)+1
    const near=floor((lon-pivot)*cols/TAU+.5)
    const seen=new Set()
    for(let j=-span;j<=span;j++){
      const col=wrap(near+j,cols)
      if(seen.has(col))continue
      seen.add(col)
      const v=site(row,col,o.seed)
      if(!v)continue
      const a0=pivot+TAU*(col+v.east/12)/cols,b=b0+v.north*H
      const a=atan2(sin(a0),cos(a0))
      const d=sin(.5*(b-lat))**2+cos(b)*cos(lat)*sin(.5*(a-lon))**2
      const distanceKm=2*o.r*asin(min(1,Math.sqrt(d)))
      if(distanceKm>km)continue
      const family=vcType(v.style)
      out.push({a,b,row,col,id:(o.id??o.seed)+'@'+row+':'+col,angle:v.angle,scale:v.scale,
        normal:{x:cos(a)*cos(b),y:sin(b),z:sin(a)*cos(b)},main:v.main,family,type:names[family],
        style:v.style,lake:vcLake(v.style),run:vcRun(v.style),width:vcWidth(v.style),distanceKm,
        elevationKm:vcLevel(v.style)*v.scale*o.r*H})
    }
  }
  return out.sort((p,q)=>p.distanceKm-q.distanceKm)
}
