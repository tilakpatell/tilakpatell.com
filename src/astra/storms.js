// Local storm cells live in a tangent frame fixed to the event's origin.
// Profile shapes draw on NWS dust fronts and snow squalls, and NOAA's
// tropical cyclone structure. Event playback compresses meteorological time.
// The visible circulation drives particles, atmospheric attenuation, sea
// state, sound and the next flight-integrator step through the same climate.
import {Vector3 as V, Matrix3} from 'three'
import {cyclonePhysics,cycloneSlice,cycloneWind} from './cyclone.js'
import {planesOf} from './depthplanes.js'
const {sin,cos,hypot,exp,max,min,abs,PI}=Math
const clamp=x=>max(0,min(1,x))
const mix=(a,b,w)=>a+w*(b-a)
const smooth=(a,b,t)=>{const f=clamp((t-a)/(b-a));return f*f*(3-2*f)}
const bell=(x,k)=>exp(-((x/k)**2))
export const stormTypes=Object.freeze({dust:42,blizzard:44,cyclone:58})

export function stormProfile(event,{x=0,z=0,latitude=0,altitude=0,seed=0,reduced=false,body}={}){
  if(!event||!Object.hasOwn(stormTypes,event.kind))return
  const kind=event.kind,seconds=event.duration||stormTypes[kind],age=event.age
  if(!Number.isFinite(age)||!(age>0&&age<seconds))return
  const p=age/seconds
  const dust=kind==='dust',snow=kind==='blizzard',rain=kind==='cyclone'
  const high=rain?16e3:snow?4700:2900
  const intensity=smooth(0,.07,p)*(1-smooth(.78,1,p))*
    (1-smooth(.54*high,high,altitude))*clamp(event.strength??1)
  if(intensity<.0005)return
  const t=p*stormTypes[kind]
  const phase=(seed%997)*.03141
  const gust=(.14*sin(1.53*t+phase)+.1*cos(2.86*t+phase)+.16*sin(.46*t+phase))*(reduced?.12:1)
  // Accelerated display front, indigenous particle speeds in m/s. The
  // early outflow is distant enough to read the large rolling silhouette.
  const scale=min(1.48,max(.58,Math.sqrt((body?.r||6371)/6371)))
  const model=rain?cyclonePhysics(body,max(-1,min(1,latitude)),clamp(event.strength??1),
    max(-2,min(4,((body?.temp||288)-288)*.25)),true):null
  const side=model?.side??(latitude<0?-1:1)
  const rmw=rain?25800*scale*model.rmwFraction/.076:0
  const radius=rain?rmw/model.rmwFraction:0
  const front=rain?72000*rmw/25800*(1-2*p):dust?1550-91*t:740-57*t
  const pass=rain?hypot(x,z-front):z-front
  let core,wind,bearing,squall,cloud,profile
  if(rain){
    // The accelerated passage uses the same pressure and rainband
    // structure as tracked cyclones. Translation is meteorological m/s.
    const peakWind=cycloneWind(model,rmw,rmw).speed+3.78
    const bandPhase=t*(reduced?.014:.107)*peakWind/53+.31*phase
    const section=cycloneSlice(model,x,front-z,pass,rmw,radius,bandPhase,4.5)
    const {eye,eyewall,rainband,pressure}=section
    const reach=1-smooth(.69,1.18,pass/radius)
    squall=section.rain
    core=reach*(1-eye)*min(1,.53+.47*eyewall+.22*rainband)
    wind=section.wind*reach
    bearing=section.heading-.5*PI
    cloud=reach*(1-eye)*(.63+.37*squall)
    profile={peakWind,rmw,radius,eye,eyewall,rainband,bandPhase,pressure}
  }else{
    core=smooth(dust?-160:-125,dust?75:45,pass)
    squall=core*(.82+.17*bell(pass,140)+.11*gust)
    const jet=min(1.5,max(.64,body?.world?.jet||1))
    wind=((dust?7:4)+squall*(dust?19:23))*jet
    bearing=-1.56+.22*sin(t*.174+phase)
    cloud=dust?.14+.23*core:.35+.65*core
  }
  const power=intensity*core
  // A single soft pulse per electrical cell. Thunder reaches the observer
  // ~3 s later, using the same 4.5 s threshold as ASTRA's audio engine.
  const thunder=rain&&core>.15?(t+.8)%8.6:-1
  const flash=reduced||!rain?0:power*.78*bell(thunder-1.37,.23)
  const tx=rain?min(69.5,wind):wind*(1+gust*.58)
  return {kind,age,t,intensity,power,squall:clamp(squall),wind:tx,bearing,front,cloud,side,...profile,
    gust:tx*(1.12+.18*squall+.16*gust),
    flash,thunder,pass,x,z,altitude,reduced,phase,
    visibility:1/(.00002+power*(dust?.012:snow?.009:.0017))}
}
const anchors=new WeakMap()
function tangentPoint(a,b){
  return new V(cos(a)*cos(b),sin(b),sin(a)*cos(b))
}
function anchor(v,event){
  const origin=event.origin
  let saved=anchors.get(origin||event)
  if(!saved||saved.obj!==v.obj){
    const calibrated=Number.isFinite(origin?.a)&&Number.isFinite(origin?.b)
    const up=calibrated?tangentPoint(origin.a,origin.b):v.eye.clone().normalize()
    let east=new V(-up.z,0,up.x)
    if(east.lengthSq()<1e-12)east.set(0,0,1)
    east.normalize()
    const north=up.clone().cross(east).normalize()
    const dir=new V().setFromMatrix3Column(v.view,2).applyMatrix3(v.local)
    const h=Number.isFinite(origin?.heading)?origin.heading:Math.atan2(east.dot(dir),north.dot(dir))
    const forward=north.clone().multiplyScalar(cos(h)).addScaledVector(east,sin(h))
    const right=east.clone().multiplyScalar(cos(h)).addScaledVector(north,-sin(h))
    saved={up,forward,right,obj:v.obj}
    anchors.set(origin||event,saved)
  }
  return saved
}
export function applyStorm(v,event){
  v.storm=null
  if(!v.climate||!event||!Object.hasOwn(stormTypes,event.kind)||!v.clouds||!v.eye||
    !(v.obj?.air>0)||v.obj.pressure===0||v.obj.qso||v.obj.gal||v.obj.k===7)return
  const fixed=anchor(v,event),vertical=v.eye.clone().normalize()
  const meters=v.obj.r*1000
  const delta=vertical.clone().sub(fixed.up).multiplyScalar(meters)
  const cell=stormProfile(event,{x:delta.dot(fixed.right),z:delta.dot(fixed.forward),
    latitude:fixed.up.y,altitude:v.clearance*meters,seed:v.obj.seed,reduced:v.reduced,body:v.obj})
  if(!cell)return
  const c=v.climate,p=cell.power,k=cell.intensity
  const {kind,wind,bearing}=cell
  const rain=kind==='cyclone',dust=kind==='dust'
  // Emulate storm cooling and saturation. Sand transport is an aerosol
  // field; it must never turn riverbanks into dunes or reshape the ground.
  c.wind=mix(c.wind,wind,k)
  c.gust=max(c.wind,mix(c.gust||c.wind*1.12,cell.gust,k))
  c.cloud=mix(c.cloud,cell.cloud,k)
  if(dust){
    c.temp-=5.7*p;c.humidity=mix(c.humidity,.14,p)
    c.precipitation*=1-k
  }else{
    c.temp=mix(c.temp,rain?max(9,c.temp-4):min(-5.2,c.temp-7),p)
    c.precipitation=mix(c.precipitation,cell.squall,k)
    c.humidity=mix(c.humidity,.992,p)
    if(!rain)c.snow=mix(c.snow,1,p)
  }
  const forward=fixed.forward.clone().projectOnPlane(vertical).normalize()
  const right=forward.clone().cross(vertical).normalize()
  cell.toLocal=new Matrix3().set(right.x,right.y,right.z,vertical.x,vertical.y,vertical.z,
    forward.x,forward.y,forward.z).multiply(v.local)
  v.windVector=cell.windVector=right.multiplyScalar(cos(bearing)).addScaledVector(forward,sin(bearing)).multiplyScalar(c.wind)
  v.storm=cell
  return cell
}

const vertexShader=/*glsl*/`
precision highp float;
in vec3 position;
out vec2 st;
void main(){st=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}
`
const common=/*glsl*/`
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 st;
out vec4 frag;
uniform sampler2D noiseMap,depthMap;
uniform mat3 rayFrame;
uniform vec2 scale;
uniform vec3 sun,eye;
uniform vec4 vortex;
uniform vec2 windTravel,depthPlanes;
uniform float shift,clock,amount,vigor,peak,phase,day,flash,stormFront,quality,hemi;
uniform int kind;
float sat(float a){return clamp(a,.0,1.);}
float sq(float a){return a*a;}
float rangeFrom(float d){
 float ratio=depthPlanes.x/depthPlanes.y;
 return depthPlanes.x/max(ratio,1.-d*(1.-ratio));
}
vec3 dirFrom(vec2 coord){return rayFrame*vec3((coord*2.-1.-vec2(shift,0.))*scale,1.);}
vec2 tile(vec2 uv, float layer){
  vec2 origin=66.*vec2(mod(layer,15.),floor(layer/15.));
  return textureLod(noiseMap,(uv+origin+.5)/vec2(1024.,512.),0.).rg;
}
vec2 turbulence(vec3 m){
  vec3 f=fract(m)*64.;
  float k=floor(f.z);
  return mix(tile(f.xy,k),tile(f.xy,mod(k+1.,64.)),fract(f.z))-.5;
}
float hash(vec2 p){
 return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
}
`

// Integrate a light-scattering slab over perspective-correct depth. The gas
// uses the same 3D cellular erosion and base noise as the upper cloud layer.
// The rolling nose, curtain and turbulent wake are displaced independently.
const volumeFrag=common+/*glsl*/`
void main(){
 vec3 ray=dirFrom(st);
 float lens=length(ray);
 vec3 rd=ray/lens;
 bool dust=kind==0,snow=kind==1,rain=kind==2;
 float limit=dust?3340.:snow?2020.:mix(11000.,1.66*vortex.x,vortex.w);
 float depth=texture(depthMap,st).r;
 float farT=depth>.9999994?limit:min(limit,lens*rangeFrom(depth));
 if(rd.y<-.0002)farT=min(farT,(eye.y+45.)/-rd.y);
 if(rd.y>.0)farT=min(farT,max(.01,((rain?16700.:1670.)-eye.y)/rd.y));
 float T=1.;
 vec3 radiance=vec3(0.);
 int samples=int(15.+quality*20.+vortex.w*5.);
 float jitter=(hash(gl_FragCoord.xy)-.5)*mix(.48,.06,quality);
 float d0=0.;
 vec3 tint=dust?vec3(.81,.505,.251):snow?vec3(.77,.866,.966):vec3(.32,.42,.529);
 vec3 sky=dust?vec3(.56,.34,.183):snow?vec3(.51,.59,.714):vec3(.151,.205,.274);
 float forward=pow(max(0.,dot(rd,sun)),6.);
 float fadeSun=smoothstep(-.065,.22,sun.y);
 vec3 q0=vec3(phase,phase*.54,-phase*1.7);
 // Shorter strides below and inside the wall. Reduce high-altitude oversampling.
 for(int j=0;j<40;j++){
   if(j>=samples||T<.015)break;
   float f=(float(j)+1.)/float(samples);
   float d1=farT*f*mix(.13+.87*f,1.,smoothstep(200.,1000.,eye.y));
   float stepD=d1-d0;
   float at=d0+stepD*(.5+jitter);
   d0=d1;
   vec3 p=eye+rd*at;
   float h=max(0.,p.y);
   vec3 a=p-vec3(windTravel.x,0.,windTravel.y);
   vec2 roll=vec2(0.);
   float y,density,base,veil;
   if(!rain){
     float dz=p.z-stormFront;
     if(dz< -324.||h>1360.)continue;
     float lead=sin(p.x*.0082+phase)+.4*sin(.0202*p.x+phase*4.+.12*clock);
     float roof=(dust?355.:560.)+lead*58.+min(280.,max(0.,dz*.16));
     float H=h/max(162.,roof);
     // Friction near the surface, a fast projecting middle lobe and
     // a trailing cloud top give a rolled head to the outflow boundary.
     float face=dz+66.*lead-135.*sq(H-.29)-179.*max(0.,H-.66)+30.;
     if(face< -218.||H>1.78)continue;
     vec3 q=vec3(p.x+.9*clock,h-4.3*clock,dz+95.*sin(H*2.85-clock*.104))*.00038+q0;
     roll=turbulence(q);
     vec2 eddy=turbulence(q.yzx*2.92+vec3(.0027,-.0021,.0038)*clock);
     vec2 finer=turbulence(a.yzx*.004+q0.yxz+roll.x*.024);
     float billow=roll.x+.57*eddy.x+.24*finer.x+.36*roll.y+.26*eddy.y;
     float boundary=face+billow*203.+finer.y*45.;
     base=smoothstep(-66.,46.,boundary)*(1.-smoothstep(.57,1.12,H-.25*billow));
     float depthIn=sat((boundary+25.)/310.);
     float husk=1.-smoothstep(.42,.96,H);
     veil=sat(.51+.57*roll.y+.68*eddy.x+.64*finer.x);
     if(dust){
       float deep=smoothstep(.035,.44,H+depthIn*.24);
       density=base*(.0048+.011*veil+.009*(1.-deep))*(.84+.33*husk);
     }else{
       density=base*(.002+.007*veil+.003*husk);
     }
     y=H;
   }else{
     // The eyewall tilts outwards with height and feeds the high
     // cirrus canopy. The subsiding eye stays dry down to sea level.
     vec2 radial=vec2(p.x,stormFront-p.z);
     float r=length(radial);
     float normalizedRadius=r/vortex.y;
     float column=r/(vortex.x+.42*h);
     if(column<.27||normalizedRadius>1.15)continue;
     vec3 q=a*vec3(.00031,.00047,.00031)+q0;
     roll=turbulence(q);
     vec2 eddy=turbulence(q.yzx*4.92+vec3(.0014,.0,.0021)*clock);
     float theta=atan(radial.y,radial.x+.0001);
     float phi=hemi*theta+3.35*log(.078+normalizedRadius)-vortex.z;
     float stripe=max(smoothstep(.42,.99,cos(phi)),.78*smoothstep(.54,.99,-cos(phi+.3)));
     float arm=stripe*smoothstep(1.34,2.91,column)*(1.-smoothstep(.79,1.06,normalizedRadius));
     float ragged=column+.093*roll.y-.061*eddy.x;
     float outer=smoothstep(.36,.8,ragged);
     float wall=smoothstep(.55,.91,ragged)*(1.-smoothstep(1.09,1.88,ragged));
     float floorH=1150.-670.*wall-345.*arm+293.*roll.x+177.*eddy.y;
     float lift=smoothstep(floorH-196.,floorH+179.,h);
     float top=4800.+4900.*arm+wall*(4650.+5210.*vigor)+1740.*roll.y;
     float lid=1.-smoothstep(.67*top,top,h);
     float band=sat(.12+.8*wall+.79*arm+.47*roll.y+.35*eddy.x);
     float curtain=turbulence(vec3(a.x*.0016,a.y*.00029,a.z*.00185)+q0).x;
     veil=sat(.35+curtain*.72+.51*eddy.x+.41*roll.y);
     base=outer*band*lid*(1.-smoothstep(.82,1.15,normalizedRadius));
     density=base*(lift*(.0023+.0038*veil)+.00045+.0038*veil)*(.63+.85*vigor);
     y=lift+.25*band;
   }
   if(density<.00001)continue;
   // A forward difference toward the light estimates self-occlusion.
   vec2 lightN=turbulence((a+sun*(dust?72.:102.))*.00147+q0);
   float occlusion=sat(.83*base+.57*roll.x+.33*lightN.x-.58*y);
   float illumination=.42+.44*(1.-occlusion)+veil*.225;
   vec3 scatter=mix(sky,tint,clamp(.13+.81*y+.18*(1.-base),.0,1.))*illumination;
   vec3 direct=mix(vec3(1.,.58,.28),vec3(1.),smoothstep(.01,.29,sun.y));
   scatter+=direct*tint*(.16+.42*forward)*fadeSun*(1.-occlusion);
   scatter*=.031+.969*day;
   scatter+=flash*vec3(.26,.37,.53)*(.63+.37*veil);
   float extinction=exp(-density*stepD*amount);
   radiance+=scatter*T*(1.-extinction);
   T*=extinction;
 }
 frag=vec4(radiance,1.-T);
}
`

const compositeFrag=common+/*glsl*/`
uniform sampler2D colorMap,mistMap;
uniform vec2 texel;
uniform float boltCycle,reduced;
float lightning(float y,float seed){
  float x=.056*sin(y*8.+seed)+.025*sin(y*27.9+seed)-.014*sin(y*53.+seed*.3);
  x+=.007*sin(97.*y+seed)+.00381*sin(y*218.6+seed*.47)+.002*sin(y*479.+seed);
  return x;
}
void main(){
 float raw=texture(depthMap,st).r;
 gl_FragDepth=raw;
 vec3 ray=dirFrom(st);
 float lens=length(ray);
 vec3 rd=ray/lens;
 float depth=rangeFrom(raw);
 float dist=lens*depth;
 vec3 land=texture(colorMap,st).rgb;
 // Joint bilateral reconstruction respects the full-resolution depth,
 // preserving detail on narrow branches and around foreground ridges.
 vec2 span=st/texel-.5,cell=floor(span),f=fract(span);
 vec4 aerial=vec4(0.);
 float weights=.0;
 for(int j=0;j<4;j++){
  vec2 o=vec2(j&1,j>>1);
  vec2 uv=(cell+o+.5)*texel;
  vec2 w=mix(1.-f,f,o);
  float test=rangeFrom(texture(depthMap,uv).r);
  float k=w.x*w.y/(1.+121.*sq((depth-test)/(depth+test+.01)));
  aerial+=texture(mistMap,uv)*k;
  weights+=k;
 }
 aerial/=max(.00001,weights);
 float amountOfAir=smoothstep(.0,.13,weights);
 aerial*=amountOfAir;
 vec3 scene=land*(1.-.21*peak-.07*amount*(1.-vortex.w));
 vec3 col=scene*(1.-aerial.a)+aerial.rgb;
 float spanM=clamp(dist*.47,1.,147.);
 vec3 air=eye+rd*spanM-vec3(windTravel.x,0.,windTravel.y);
 vec2 wisps=turbulence(air*.009+.44*phase);
 vec2 finer=turbulence(air.yzx*.031+phase*.26);
 float n=.71*wisps.x+.28*wisps.y+.28*finer.x;
 col*=1.+.085*n*aerial.a+.077*n*peak;
 if(kind==2&&flash>.001&&rd.z>.01&&dist>465.&&reduced<.5){
   vec2 pr=rd.xy/rd.z;
   float y=pr.y;
   float phase0=phase+1.6*boltCycle;
   float center=.23*sin(phase0)+.032;
   float x=center+lightning(y,phase0);
   float gap=abs(pr.x-x);
   float fork=.0;
   for(int j=0;j<3;j++){
     float t=.17+.105*float(j);
     float node=center+lightning(t,phase0);
     float stem=t-y;
     float child=lightning(y,phase0+float(j)+2.)-lightning(t,phase0+float(j)+2.);
     float side=j==1?-.53:.47;
     float distChild=abs(pr.x-node-stem*side-.59*child);
     float falloff=smoothstep(.0,.018,stem)*(1.-smoothstep(.048,.186,stem));
     fork+=falloff*exp(-min(17.,distChild*523.));
   }
   float bolt=exp(-min(18.,gap*401.))+.39*exp(-min(18.,gap*75.))+.57*fork;
   float halo=exp(-min(17.,gap*6.1));
   float cut=smoothstep(-.045,-.008,y)*(1.-smoothstep(.46,.67,y));
   col+=vec3(.62,.76,1.)*flash*cut*(bolt*1.76+.23*halo);
 }
 frag=vec4(max(vec3(0.),col),1.);
}
`


// No storm targets or materials are allocated along the normal weather path.
// Scene and depth always use the actual viewport (including 3840 × 2160
// photos); only the smooth fog integral runs at a lower angular resolution.
export function createStormPass(T,noise){
 const U=value=>({value})
 const sceneRT=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,generateMipmaps:false})
 // Mark as a display target, so the color space and tone mapping in Three's
 // surface materials match the existing default framebuffer exactly.
 sceneRT.texture.colorSpace=T.SRGBColorSpace
 sceneRT.isXRRenderTarget=true
 const mistRT=new T.WebGLRenderTarget(1,1,{depthBuffer:false,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false})
 const u={colorMap:U(sceneRT.texture),depthMap:U(sceneRT.depthTexture),mistMap:U(mistRT.texture),noiseMap:U(noise),
   texel:U(new T.Vector2()),scale:U(new T.Vector2()),sun:U(new T.Vector3()),eye:U(new T.Vector3()),rayFrame:U(new T.Matrix3())}
 u.vortex=U(new T.Vector4())
 u.windTravel=U(new T.Vector2())
 u.depthPlanes=U(new T.Vector2())
 for(const name of 'kind shift clock amount vigor peak phase day flash stormFront quality hemi boltCycle reduced'.split(' '))u[name]=U(0)
 const plane=new T.PlaneGeometry(2,2),camera=new T.Camera()
 function pass(fragmentShader,resolve){
   const scene=new T.Scene()
   const mat=new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:u,vertexShader,fragmentShader,
    toneMapped:false,depthTest:resolve,depthWrite:resolve,depthFunc:T.AlwaysDepth})
   const quad=new T.Mesh(plane,mat)
   quad.frustumCulled=false
   scene.add(quad)
   return scene
 }
 const mist=pass(volumeFrag,false),resolve=pass(compositeFrag,true)
 let active=false,lastClock=0,lastKind,lastBody
 function begin(gl,v){
   const width=gl.domElement.width,height=gl.domElement.height
   sceneRT.setSize(width,height)
   u.depthMap.value=sceneRT.depthTexture
   const q=clamp(v.quality??1)
   const resolution=min(.94,(584+1824*q)/Math.max(width,height))
   const w=max(2,Math.floor(width*resolution)),h=max(2,Math.floor(height*resolution))
   mistRT.setSize(w,h)
   u.texel.value.set(1/w,1/h)
   gl.setRenderTarget(sceneRT)
   gl.clear()
   active=true
 }
 function finish(gl,v){
   if(!active)return
   active=false
   const cell=v.storm
   u.clock.value=cell.t*(v.reduced?.24:1)
   u.amount.value=cell.intensity
   u.peak.value=cell.power
   const o=v.obj,hot=o.k===2&&(o.eq||o.temp)>1100
   u.depthPlanes.value.fromArray(planesOf(v,hot?(v.clearance*o.r>.45?2:.065):.045,hot?125000:2000))
   u.vortex.value.set(cell.rmw||1,cell.radius||1,cell.bandPhase||0,cell.eye||0)
   u.vigor.value=smooth(18,70,cell.peakWind||0)
   // Integrate displacement instead of multiplying changing gusts by
   // elapsed time, which would move all cloud detail during a turn.
   const dt=u.clock.value-lastClock
   if(lastBody!==o||lastKind!==cell.kind||dt<0||dt>1)u.windTravel.value.set(0,0)
   else{
     const travel=dt*min(72,cell.wind)*.78
     u.windTravel.value.x+=cos(cell.bearing)*travel
     u.windTravel.value.y+=sin(cell.bearing)*travel
   }
   lastClock=u.clock.value;lastKind=cell.kind;lastBody=o
   u.flash.value=cell.flash
   u.phase.value=cell.phase
   u.stormFront.value=cell.front
   u.hemi.value=cell.side
   u.boltCycle.value=Math.floor((cell.t+.8)/8.6)
   u.reduced.value=+!!v.reduced
   u.kind.value=cell.kind==='dust'?0:cell.kind==='blizzard'?1:2
   u.shift.value=v.shift
   u.quality.value=v.quality??1
   u.scale.value.copy(v.scale)
   u.rayFrame.value.multiplyMatrices(cell.toLocal,v.view)
   u.eye.value.set(cell.x,max(0,cell.altitude),cell.z)
   u.sun.value.copy(v.light).applyMatrix3(cell.toLocal).normalize()
   u.day.value=smooth(-.145,.39,u.sun.value.y)*Math.pow(v.exposure||1,.29)
   gl.setRenderTarget(mistRT)
   gl.render(mist,camera)
   // render.js leaves the celestial background target bound before begin.
   // Resolve to the display, then pass the depth buffer to near particles.
   gl.setRenderTarget(null)
   gl.render(resolve,camera)
 }
 return {begin,finish}
}

