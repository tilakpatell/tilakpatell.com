import * as T from 'three'
import {currentAt,currentMap} from './currents.js'
import {marineConditions} from './seas.js'
import {elevated} from './elevate.js'
export {seaState} from './seas.js'

// Two independent periodic spectra, with wavelengths selected by stratified
// sampling in log frequency. Integer lattice modes give exact periodic edges.
// Both maps store displacement, an analytic gradient and crest compression.
const TAU=2*Math.PI
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
// A low-discrepancy angular sequence gives coverage in every sector
// of the compass at every scale without changing mode frequencies.
function lattice(period,small,state){
 const values=new Float32Array(64*4)
 let key=(small?3840581:919171)^Math.imul(Math.floor(512*state.seed),0x9e3779b1)
 function random(){key=(Math.imul(key,1664525)+1013904223)>>>0;return key/4294967296}
 for(let i=0;i<64;i++){
  const t=(i+random())/64
  const length=small?8.2*Math.pow(.051,t):149*state.fetch*Math.pow(.027,t)
  const angle=state.heading+2.39996323*i+(random()-.5)*.24
  const x=Math.round(Math.cos(angle)*period/length),y=Math.round(Math.sin(angle)*period/length)
  const k=TAU*Math.hypot(x,y)/period
  values.set([x,y,Math.sqrt(state.g*k),.73+.54*random()],4*i)
 }
 return values
}

// Turn a fixed set of integer Fourier modes toward the local wind by
// redistributing energy. Their phases never jump on a change in heading,
// fetch or gust speed. The chop texture has its own rotated projection.
function shapeModes(base,values,period,small,state){
 const offset=small?Math.atan2(.6,.8):0
 const dir=state.windHeading+offset
 const east=Math.cos(dir),north=Math.sin(dir)
 const sx=Math.cos(state.heading),sy=Math.sin(state.heading)
 const peak=small?1.28+2.95*state.roughness:clamp(state.waveLength,10,134)
 const incoming=small?0:clamp(1-state.windShare,.06,1)
 let energy=0
 for(let i=0;i<base.length;i+=4){
  const x=base[i],y=base[i+1],mag=Math.hypot(x,y),length=period/mag
  const wind=.5+.5*(east*x+north*y)/mag
  const swell=.5+.5*(sx*x+sy*y)/mag
  const windSea=(.009+wind**(small?4:7))*Math.exp(-.96*Math.log(length/peak)**2)
  // Secondary swell reaches a basin with an oblique, shorter period.
  // Share energy between the incoming trains so a light local breeze
  // still leaves asymmetric wave shoulders under the capillary spectrum.
  const across=.5+.5*((.8*sx-.6*sy)*x+(.6*sx+.8*sy)*y)/mag
  const longSea=(.006+swell**12)*Math.exp(-1.35*Math.log(length/61)**2)
    +.32*(.003+across**7)*Math.exp(-2.4*Math.log(length/19)**2)
  const h=base[i+3]*Math.sqrt(windSea*(1-incoming)+incoming*longSea)
  values[i+3]=h
  energy+=h*h
 }
 // Calm residual swell has little capillary detail. Wind chop responds
 // much faster to squalls than the long gravity waves.
 const gain=small?clamp((.37+1.18*state.roughness)/state.strength,.19,2.65):1
 const normalization=(small?.047:.371)*gain*Math.sqrt(2/energy)
 for(let i=3;i<values.length;i+=4)values[i]*=normalization
 return values
}
export function oceanModes(period,small,state){
 const base=lattice(period,small,state)
 return shapeModes(base,base.slice(),period,small,state)
}

// Two non-repeating long crests carry light beyond the tiled spectral
// patch. Reduce phase in doubles before interpolation in the fragment
// shader. The second crest train travels at its own phase speed.
export function swellPhase(state,X,Y,time,target=new T.Vector4()){
 const {heading,g,fetch}=state,k=TAU/(169*fetch)
 const x=k*Math.cos(heading),y=k*Math.sin(heading)
 const rx=1.62*(.96*x-.28*y),ry=1.62*(.28*x+.96*y)
 return target.set((x*X+y*Y-Math.sqrt(g*k)*time)%TAU,
   (rx*X+ry*Y-Math.sqrt(g*1.62*k)*time)%TAU,x,y)
}

export function waveFields(gl){
 const scene=new T.Scene(),camera=new T.Camera()
 const fp=gl.extensions.has('EXT_color_buffer_float')
 const maps=[0,1,2,3].map(i=>new T.WebGLRenderTarget(512,512,{
   wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,depthBuffer:false,
   generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
   type:fp?T.HalfFloatType:T.UnsignedByteType
 }))
 let base,spectra,body=null,ping=0
 const uniforms={uModes:{value:null},uPhase:{value:0},uShort:{value:0},uPrevious:{value:maps[2].texture},
   uPersistence:{value:0},uBreaking:{value:0},uAmplitude:{value:1}}
 const material=new T.RawShaderMaterial({
  uniforms,glslVersion:T.GLSL3,depthTest:false,depthWrite:false,
  vertexShader:`in vec3 position; out vec2 uv;void main(){uv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`precision highp float;
   in vec2 uv;out vec4 result;
   uniform vec4 uModes[64];uniform float uPhase,uShort;
   uniform highp sampler2D uPrevious;
   uniform float uPersistence,uBreaking,uAmplitude;
   void main(){
    float h=0.;vec2 grad=vec2(0.);vec3 strain=vec3(0.);
    float k=6.283185307/mix(240.,24.,uShort);
    for(int i=0;i<64;i++){
      vec4 mode=uModes[i];
      float phase=6.283185307*dot(uv,mode.xy)-uPhase*mode.z+float(i)*64.81377;
      float s=sin(phase)*mode.w,c=cos(phase)*mode.w;
      vec2 d=mode.xy*k;
      h+=s;grad+=c*d;
      strain+=s*vec3(d.x*d.x,d.y*d.y,d.x*d.y)/length(d);
    }
    strain*=uAmplitude;
    float J=(1.-2.1*strain.x)*(1.-2.1*strain.y)-4.41*strain.z*strain.z;
    // The horizontal Jacobian decreases under a steepening crest.
    // Entrained air survives after the wave moves on. Advect it in the
    // same current-bound coordinate frame as the surface displacement.
    float compression=(1.-J)*mix(1.,.64,uShort)+.051*h*uAmplitude*mix(1.,7.,uShort);
    float threshold=.443-.194*uBreaking;
    float fresh=smoothstep(threshold-.072,threshold+.087,compression);
    float old=uPersistence>0.?textureLod(uPrevious,uv,0.).a*uPersistence:0.;
    float breaker=max(old,fresh);
    float skew=mix(.32,1.84,uShort);
    grad*=1.+2.*h*skew;
    h+=skew*h*h;
    result=vec4(.5+h*mix(.23,1.8,uShort),.5+grad*1.36,breaker);
   }`
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);mesh.frustumCulled=false;scene.add(mesh)
 const currents=new T.DataTexture(new Uint8Array(512*256*4),512,256)
 currents.wrapS=T.RepeatWrapping;currents.minFilter=T.LinearMipmapLinearFilter
 currents.magFilter=T.LinearFilter;currents.generateMipmaps=true;currents.needsUpdate=true
 let last=null,profile=null
 gl.domElement?.addEventListener('webglcontextrestored',()=>{last=null})
 const anchor=new T.Vector4(),drift=new T.Vector4()
 const advected=new T.Vector3(),previousFlow=new T.Vector3()
 let previousTime=0
 const params={uFlowField:new T.Vector2(),uWaveCycle:new T.Vector4(),uSeaState:new T.Vector4(),uSwell:maps[0].texture,uChop:maps[1].texture,uCirculation:currents,uAnchor:anchor,uDrift:drift}
 function draw(v,terrainHeight){
  const o=v.obj
  if(o.k!==1)return params
  const data=currentMap(o,v.dayNumber)
  if(currents.image.data!==data){currents.image.data=data;currents.needsUpdate=true}
  const n=v.eye.clone().normalize(),c=currentAt(o,n,v.dayNumber)
  if(v.climate?.water&&v.climate.biomeId!=='freshwater')v.current=c
  const x=Math.abs(n.x),y=Math.abs(n.y),z=Math.abs(n.z)
  const i=x>y&&x>z?'z':'x',j=i==='x'&&y>z?'z':'y'
  const R=o.r*1000
  const east=new T.Vector3(-n.z,0,n.x).normalize(),north=east.clone().cross(n).normalize()
  const flow=east.multiplyScalar(c.east).addScaledVector(north,c.north)
  if(v.climate?.biomeId==='freshwater')flow.set(0,0,0)
  // A changing current must advect the next wave, not retroactively
  // translate the entire ocean by the age of the scene. Integrate in
  // doubles before wrapping both textures and the splash contact chart.
  const elapsed=v.time-previousTime
  if(body!==o||elapsed<0||elapsed>5)advected.copy(flow).multiplyScalar(v.time)
  else advected.addScaledVector(previousFlow,.5*elapsed).addScaledVector(flow,.5*elapsed)
  previousFlow.copy(flow)
  previousTime=v.time
  const phase=(o.seed%139)*.83
  const X=n[i]*R+phase*14-advected[i],Y=n[j]*R+phase*3-advected[j]
  const ax=X+flow[i]*v.time,ay=Y+flow[j]*v.time
  anchor.set(ax%1200,ay%1200,ax%16000,ay%16000)
  params.uFlowField.set(ax%2560000,ay%2560000)
  const storm=v.clouds?v.climate?.precipitation||0:0
  const state=marineConditions(v,n,i,j,flow,terrainHeight)
  v.seaState=state
  params.uSeaState.set(state.breaking,state.offshore,state.roughness,Math.sqrt(state.g/9.80665))
  drift.set(flow[i],flow[j],state.strength,storm)
  swellPhase(state,X,Y,v.time,params.uWaveCycle)
  if(body!==o){
   body=o;last=null
   base=[lattice(240,false,state),lattice(24,true,state)]
   spectra=base.map(x=>x.slice())
  }
  // Pausing freezes phases. A camera move to a different sea must
  // still sample its spectrum and discard the previous region's foam.
  const moved=profile&&(Math.abs(profile.windHeading-state.windHeading)>.015||
     Math.abs(profile.strength-state.strength)>.01||profile.fresh!==state.fresh)
  if(v.clearance*o.r<160&&(v.time!==last||moved)){
   const dt=last==null?Infinity:v.time-last
   last=v.time;profile=state
   const prev=gl.getRenderTarget()
   uniforms.uPhase.value=v.time
   uniforms.uBreaking.value=state.breaking
   for(let k=0;k<2;k++){
    shapeModes(base[k],spectra[k],k?24:240,k===1,state)
    uniforms.uShort.value=k;uniforms.uModes.value=spectra[k]
    uniforms.uAmplitude.value=state.strength*(state.fresh?(k?.44:.075):(k?1:1.42))
    uniforms.uPrevious.value=maps[(2-ping)+k].texture
    uniforms.uPersistence.value=dt>0&&dt<3?Math.exp(-dt/(k?.38:1.23)):0
    gl.setRenderTarget(maps[ping+k]);gl.render(scene,camera)
   }
   params.uSwell=maps[ping].texture;params.uChop=maps[ping+1].texture
   ping=2-ping
   gl.setRenderTarget(prev)
  }
  return params
 }
 return {draw,compile:()=>gl.compileAsync(scene,camera)}
}

// Short waves use an independent heading. Shore reflections at grazing
// incidence are progressively filtered to the angular extent of the pixel.
export const waveGLSL=`
uniform sampler2D uSwell,uChop,uCirculation,uSeaDetail;
uniform vec4 uAnchor,uDrift,uSeaState;
uniform vec4 uWaveCycle;
uniform vec2 uFlowField;
const mat2 crossWind=mat2(.8,.6,-.6,.8);
vec2 flowPosition(vec2 m){
 return m+uAnchor.xy-uDrift.xy*uTime;
}
vec2 chopUV(vec2 p){return crossWind*p/24.;}
float seaHeight(vec2 delta,float range){
  vec2 m=flowPosition(delta);
  vec4 a=textureLod(uSwell,m/240.,0.);
  vec4 b=textureLod(uChop,chopUV(m),clamp(log2(max(1.,range*.011)),0.,5.));
  float high=(a.r-.5)/.23,low=(b.r-.5)/1.8;
  return (trSea>1.5?.075:1.42)*uDrift.z*high+(trSea>1.5?.44:1.)*uDrift.z*low;
}
`

export const waterGLSL=`
// Blend four fixed families of convergence bands, weighted by wind
// direction. A changing heading never rotates a planetary UV origin.
// https://response.restoration.noaa.gov/sites/default/files/Trajectory_Analysis_Handbook.pdf#page=31
float waterRows(vec2 m,vec2 wind,float front,float eddy){
 vec4 direction=vec4(wind,.707107*(wind.x+wind.y),.707107*(wind.x-wind.y));
 vec4 w=direction*direction;
 w*=w;w*=w;
 vec2 bend=vec2(.37*front+.16*eddy,.64*eddy-.27*front)+.5;
 vec2 uv=m*vec2(.014,.157);
 vec2 vu=m.yx*vec2(.016,.119);
 vec2 diag=vec2(m.x+m.y,m.x-m.y);
 vec4 rows=vec4(
    textureLod(uTerrainNoise,(uv+bend)/512.,0.).r,
    textureLod(uTerrainNoise,(vu+bend)/512.,0.).g,
    textureLod(uTerrainNoise,(diag*vec2(.009,.098)+bend)/512.,0.).g,
    textureLod(uTerrainNoise,(diag.yx*vec2(.012,.118)+bend)/512.,0.).r);
 return dot(2.*rows-1.,w)*inversesqrt(max(.01,dot(w,w)));
}
// Decimetre and centimetre roughness. The 4K data carries two independent
// components of the capillary slope and a packed multiscale bubble mask.
vec3 waterDetail(vec2 m,float px){
 vec2 q=m+uAnchor.zw-uTime*uDrift.xy;
 vec2 v=q/32.;
 float lod=log2(max(.09,px*128.));
 vec3 a=textureLod(uSeaDetail,v+vec2(-.029,.002)*uTime,lod).rgb;
 vec3 b=textureLod(uSeaDetail,crossWind*(v*2.73+vec2(.012,.037)*uTime),lod+1.44).rgb;
 vec3 c=textureLod(uSeaDetail,(v.yx+vec2(-.002,.009)*uTime)*.33,lod-1.57).rgb;
 vec2 slope=(a.rg-.5)+.54*((b.rg-.5)*crossWind)+.89*(c.gr-.5);
 return vec3(slope,.48*a.b+.23*b.b+.29*c.b);
}
vec3 oceanColor(vec3 n,vec3 rd,vec3 sunDir,float dist,float pixel,float nv,float mu,float light,
                vec3 albedo,vec3 sun,vec3 direct,vec3 ambient,bool inland,float bank,float shore) {
 float px=pixel*uRadius*1000.;
 vec2 flow=globeUV(n);
 vec4 circulation=textureLod(uCirculation,flow,clamp(log2(max(1.,pixel*86.)),0.,8.));
 vec2 speed=(circulation.rg-.5)*6.;
 float warm=smoothstep(.06,.81,circulation.b);
 float bio=circulation.a;
 float close=(1.-smoothstep(28.,106.,px))*(1.-smoothstep(98.,156.,max(0.,uClearance*uRadius)));
 float chop=clamp(.51+.36*trN(n*42.)+.19*trN(n*215.)+.16*length(speed),.05,1.);

 vec3 normal=n;
 float foam=0.,backlight=0.,filaments=0.,trough=0.,microWidth=.085;
 float edge=inland?1.-smoothstep(.00014,.0033,abs(bank)):1.-smoothstep(.000016,.00124,abs(shore));
 float shallow=inland?1.-smoothstep(.005,.15,abs(bank)):1.-smoothstep(.0002,.045,abs(shore));
 // The procedural shelf has the same vertical scale as the terrain
 // query. Its shoreline already includes the equilibrium tide.
 float depth=trRelief()*uRadius*1000.*(inland?.041*abs(bank):.25*abs(shore));
 if(uMapped>.5&&!inland){
   shallow=clamp((albedo.g-.018)*9.,0.,1.);
   edge=.0;
   depth=1.e4;
 }
#ifndef ASTRA_ORBIT
 if(close>.0){
  trUp=normalize(trCamera);
  vec2 delta=trOffset(rd)*dist*uRadius*1000.;
  // The foam phases share a 512-cell lattice with frequencies that
  // are multiples of 0.0002 per metre. Keep that full period when the
  // short wave textures wrap under the eye.
  vec2 m=delta+uFlowField-uTime*uDrift.xy;
  float front=trField(m*.006+speed*3.);
  float eddy=trField(m*.018+vec2(front,front*.21));
  vec2 air=trOffset(uSurfaceWind);
  vec2 wind=air*inversesqrt(max(1.e-4,dot(air,air)));
  if(dot(wind,wind)<.9)wind=vec2(.8,.6);
  float nearRows=1.-smoothstep(1.2,5.8,px);
  float windrow=.48*front+.32*eddy;
  if(nearRows>0.)windrow+=nearRows*.82*waterRows(m,wind,front,eddy);
  // A pair of longer dispersive trains supplies a moving envelope for
  // the short wind waves. Use a gently varying optical warp outside
  // the displacement patch to diffuse repetition in high aerial views.
  vec2 k=uWaveCycle.zw,other=1.62*mat2(.96,.28,-.28,.96)*k;
  vec2 phase=uWaveCycle.xy+vec2(dot(k,delta),dot(other,delta));
  phase+=vec2(.67*front+.17*eddy,.75*windrow+.29*front);
  float farWarp=smoothstep(122.,579.,max(dist*uRadius*1000.,px*47.));
  // Refract the trains across broad, oblique current lobes. Independent
  // optical phases and crossing fetch directions break up parallel bands
  // seen in long coastal shots. The physical near-water patch is unchanged.
  vec2 bend=vec2(0.);
  if(farWarp>.0){
    bend.x=trField(vec2(dot(m,vec2(.0016,.0012)),dot(m,vec2(-.0018,.0024)))+speed);
    bend.y=trField(vec2(dot(m,vec2(.0016,-.003)),dot(m,vec2(.0028,.0018)))+bend.x*.33);
    phase+=farWarp*vec2(4.87*bend.x+2.56*bend.y+.94*front,
                        3.91*bend.y-2.53*bend.x+1.16*eddy);
  }
  vec2 train=sin(phase),direction=cos(phase);
  vec2 filtered=1.-smoothstep(vec2(18.,12.),vec2(92.,62.),vec2(px));
  float pulse=dot(train*filtered,vec2(.66,.34))*mix(1.,inland?.14:.35,farWarp);
  vec2 zw=flowPosition(delta)+farWarp*(vec2(7.*front+2.3*train.x,5.*windrow+1.5*train.y)+bend*39.);
  // Clamp only after shifting to each band's texel density. Clamping
  // the 240 m band first discards over three mips of short-wave detail.
  float lod=log2(max(.01,px*2.13));
  vec4 sw=textureLod(uSwell,zw/240.,lod);
  vec4 ch=textureLod(uChop,chopUV(zw),lod+3.322);
  if(farWarp>.0){
    // 2,560,000 / 240 * 1.125 = 12,000 exact cycles at the chart seam.
    // Transform the analytic gradient back to the original tangent basis.
    vec2 crossing=crossWind*(m*1.125)+bend.yx*27.+vec2(eddy,front)*4.7;
    vec4 second=textureLod(uSwell,crossing/240.,lod+.19);
    second.gb=.5+((second.gb-.5)*crossWind);
    sw=mix(sw,second,farWarp*(.38+.24*bend.x+.12*front));
  }
  float slick=smoothstep(.19,.88,windrow+.28*eddy);
  float roughness=mix(.82,1.24,.5+.5*front)*(1.-.61*slick)*(1.+.23*pulse);
  float ripples=1.-smoothstep(.036,.58,px);
  vec3 detail=vec3(0.,0.,.38);
  if(ripples>0.){
    vec2 warp=(sw.gb-.5)*1.47+.17*((ch.gb-.5)*crossWind);
    detail=waterDetail(delta+warp,px);
  }
  // Approximate shoaling and collapse around H/d = 0.78. A moving
  // tide shifts this line independently of the wind-driven whitecaps.
  float hs=clamp(uSeaState.y,.02,inland?.45:6.);
  float limit=.78*depth;
  float shallowing=smoothstep(.04,.84,hs/max(.013,limit));
  float collapse=1.-smoothstep(.0,.81,limit/hs);
  float breaker=shallowing*(1.-.79*collapse);
  float offshore=min(2.74,hs/(inland?.139:2.11));
  float force=mix(uDrift.z,offshore,farWarp)*mix(.87,1.09,chop);
  force*=1.+.27*breaker-.72*collapse;
  vec2 g=(((sw.gb-.5)/1.36)*(inland?.085:1.42)+((ch.gb-.5)*crossWind/1.36)*roughness*(inland?.33:1.));
  vec2 rolls=(k*direction.x*filtered.x+.43*other*direction.y*filtered.y)*(1.+.32*pulse);
  rolls+=vec2(-rolls.y,rolls.x)*(bend.x-.67*bend.y)*farWarp;
  g+=rolls*(inland?.14:1.)*mix(.42,.29+.13*front,farWarp);
  if(inland){
    // Short wind waves dominate inside a sheltered basin. Retain
    // animated highlights when the fine spectrum reaches its mip tail.
    vec2 rip=phase*vec2(3.,4.)-uTime*vec2(.84,.98);
    g+=mix(.39,.096,farWarp)*(k*cos(rip.x)+other*cos(rip.y))*(1.-smoothstep(3.,14.,px));
  }
  g*=min(force,2.27);
  // Wind stress sets short-wave slope variance independently of the
  // vertical range of the long waves. As ripples become unresolved
  // their slope variance broadens the stellar reflection instead.
  // https://science-data.larc.nasa.gov/CRAVE/papers/SuApplOpt02.pdf#page=3
  float stress=sqrt(uSeaState.z);
  float variance=(.099+.268*stress+.046*uDrift.w)*roughness*(inland?.76:1.);
  vec2 capillary=.88*detail.xy+.31*wind*dot(wind,detail.xy);
  g=(g+capillary*variance*ripples)*close;
  float residual=.025+.012*stress+.006*roughness;
  float masked=(1.-ripples*ripples)*variance*variance*.049;
  masked+=.0076*smoothstep(.19,3.4,px)*(.26+.74*uSeaState.z);
  microWidth=sqrt(residual*residual+masked);
  vec3 a=abs(trUp),G=vec3(g,0.);
  if(a.x>a.y&&a.x>a.z)G=G.zyx;
  else if(a.y>a.z)G=G.xzy;
  G-=n*dot(G,n);
  normal=normalize(n-G);
  float bubbles=smoothstep(.27,.64,detail.z+.07*eddy+.06*windrow);
  float tip=(ch.r-.5)*1.23+.59*(detail.z-.38);
  float activeCrest=smoothstep(.554,.752,sw.r+.043*eddy+.054*pulse+.26*tip);
  float compression=.68*sw.a+.26*ch.a;
  float cap=max(activeCrest*(.32+.68*sw.a),compression);
  float lace=1.-smoothstep(.016,.19,abs(.47*eddy+.21*front+.36*windrow+.63*tip-.19));
  float threads=smoothstep(.27,.72,windrow+.58*tip+.25*pulse)*nearRows;
  float windFoam=smoothstep(.13,.98,uSeaState.z);
  float wake=cap*(.17+.81*bubbles+.34*lace+.17*windrow)*(.12+.88*uSeaState.x);
  wake+=threads*(.09*windFoam+.34*cap)*(.41+.59*lace);
  // Travelling broken lines follow the coastal isobaths rather than
  // the texture axes. Lakelets have a much thinner wet fringe.
  // Shallow-water phase velocity decreases with sqrt(g * depth).
  // Integrating its reciprocal compresses the foam lines toward shore.
  float coast=-(sqrt(depth+.045)-.21213)*(inland?34.:13.);
  float tide=coast+1.62*front+.69*eddy+.86*pulse-uTime*(inland?2.31:1.28)*uSeaState.w;
  float lip=smoothstep(.24,.98,sin(tide+.36*sin(tide-.47)+.84*tip+.26*windrow));
  float fizz=.51+.49*cos(tide*1.86+1.3*windrow+uTime*.27);
  float strand=max(.37*edge,breaker)*(.17+.83*smoothstep(.018,inland?.22:.99,hs));
  float surf=strand*(.07+.71*lip+.19*fizz+.61*bubbles+.23*eddy+.39*lace+.31*threads);
  foam=clamp(wake*(inland?.061:1.)+surf*(inland?.29:1.),0.,1.)*close;
  float fold=4.35*(sw.r-.5)+.31*(ch.r-.5)+.43*pulse;
  float depthLight=smoothstep(.015,.61,force);
  backlight=smoothstep(-.12,.73,fold+.13*tip)*(inland?.28:1.)*depthLight;
  trough=smoothstep(.03,.68,-fold)*close*(inland?.22:1.)*depthLight;
  filaments=windrow*.36+eddy*.39+front*.55+.28*detail.z+.37*pulse;
 }
#endif
 // Light transport through water and suspended sediment. Current fronts
 // steer streaks tens of kilometres long on the shelf.
 vec3 q=n*(uRadius/36.);
 vec3 adv=vec3(speed.x,speed.y,speed.x-speed.y);
 float whorl=trN(q+adv*.6)+.49*trN(3.82*q+adv*2.7)+.24*trN(q*8.4);
 float stream=smoothstep(-.68,.88,whorl+.35*filaments);
 vec3 deep=mix(vec3(.003,.017,.039),vec3(.002,.038,.062),warm);
 float bloom=smoothstep(.21,.76,bio+.21*whorl);
 deep=mix(deep,vec3(.011,.078,.081),.68*bloom);
 vec3 shelf=mix(vec3(.016,.088,.087),vec3(.014,.248,.207),warm);
 vec3 body=mix(deep,shelf,shallow*(.52+.46*stream));
 if(inland)body=mix(vec3(.006,.047,.071),vec3(.024,.183,.151),.65*shallow+.22*stream);
 else body=mix(body,albedo,.14+.26*(1.-close));
 body*=clamp(.91+.23*filaments+.11*whorl,.56,1.42);${elevated('sea-optics')?`
 // Elevation 'sea-optics': the bed seen through the water, down and back
 // (Beer-Lambert). Diffuse attenuation a metre in red, green and blue runs
 // from clear tropical ocean (Jerlov type I, about .36, .062, .024) to green
 // coastal water (type 3, about .46, .11, .10), chosen by the water's
 // warmth less its plankton bloom. A warm sea over pale carbonate sand
 // reads turquoise in its first ten metres and deep blue past thirty; a
 // cool or blooming one green and murky within a few. Deep water keeps the
 // body above. Rivers and lakes keep lakes.js's silt and current.
 if(!inland){
  float clear=clamp(warm-.6*bloom,0.,1.);
  vec3 kd=mix(vec3(.46,.11,.10),vec3(.36,.062,.024),clear);
  vec3 through=exp(-2.*kd*max(depth,0.));
  vec3 sand=mix(albedo,vec3(.62,.60,.52),.55*clear);
  float caustic=1.;
#ifndef ASTRA_ORBIT
  // Near the eye the waves focus the sun on the bed into a moving net of
  // bright lines, strongest under a high sun in clear shallows.
  if(close>0.){
   vec2 at=trOffset(rd)*dist*uRadius*1000.;
   float a=trField(at*.9+uTime*vec2(.31,.17)),b=trField(at*1.31-uTime*vec2(.23,.29)+vec2(37.,11.));
   float web=pow(1.-.5*abs(a-b),9.);
   caustic=mix(1.,.62+1.9*web,close*through.g*clamp(3.*mu,0.,1.));
  }
#endif
  body=body*(1.-through)+sand*through*caustic;
 }`:``}
 float F=trFresnel(max(.0,dot(-rd,normal)),.02037);
 vec3 reflected=reflect(rd,normal);
 float elev=clamp(dot(reflected,n),0.,1.);
 float cSky=clamp(elev+.015,0.,1.);
 float path=1./sqrt(.026+cSky*cSky);
 // Reflect lit clouds at the same spherical layer used in the atmosphere.
 vec3 sky=(1.-exp(-uRay*path))*vec3(.48,.60,.91);${elevated('sea-optics')?`
 // Elevation 'sea-optics': the sky's colour along the reflected ray is the
 // same air's as the ground's skylight (terrain.js skyDiffuse, its column
 // at this ray's path), whiter toward the horizon. The old tint scattered
 // blue twice: chroma 40 to 50 and violet, where photographs of the open
 // sea from 60 km measure 11 to 20. The level stays the old one's.
 vec3 airy=.023+.39*(1.-exp(-uRay*path));
 // Low in the sky that light is the low sun's, scattered once: it takes the
 // sun's colour as the sun reaches the sea (white at noon, gold at dusk).
 // The zenith keeps the air's own blue.
 float sunLum=dot(sun,vec3(.2126,.7152,.0722));
 if(sunLum>1.e-5)airy*=mix(vec3(1.),sun/sunLum,1.-cSky);
 sky=airy*(dot(sky,vec3(.2126,.7152,.0722))/max(dot(airy,vec3(.2126,.7152,.0722)),1.e-6));`:``}
 float forward=max(0.,dot(reflected,sunDir));
 ${elevated('sea-optics')?`// (sea-optics: the glow round the sun is kept apart and added after the
 // hour's dimming below. sun has already come through the air, reddened and
 // dimmed at a low sun; dimming it again left the dusk horizon a dark
 // grey-blue under a warm sky.)
 vec3 glow=sun*(.052+.28*pow(forward,12.))*(1.-elev);`:`sky+=sun*(.052+.28*pow(forward,12.))*(1.-elev);`}
${elevated('sea-optics')?` float cloudCover=0.;
`:``} if(uCloud>0.&&elev>0.){
   float t=airH()/(sqrt(elev*elev+airH())+elev);
   vec3 p=normalize(n+reflected*t);
   float cloud=airWeather(p,log2(1.+pixel*140.+t*22.)).x;
   float cover=smoothstep(.34,.77,cloud+.15*trN(p*163.));
   sky=mix(sky,vec3(.45,.51,.58)+.19*sun,.78*cover);${elevated('sea-optics')?`
   cloudCover=cover;`:``}
 }
 // A reflection ray aimed below the local horizon sees intervening
 // waves. The visible fraction of the sky falls on the lee faces.
 float visible=smoothstep(-.087,.055,dot(reflected,n));
 sky*=${elevated('air')?`(uAir>0.?airSkyLight(mu)/max(airSkyLight(1.),vec3(1.e-6)):vec3(light*(.15+.85*sqrt(max(0.,mu)))))`:`light*(.15+.85*sqrt(max(0.,mu)))`}*mix(.26,1.,visible);
${elevated('sea-optics')?` sky+=glow*mix(.26,1.,visible)*(uCloud>0.?1.-.78*cloudCover:1.);
`:``} if(inland)sky*=mix(.67,1.,smoothstep(.01,.34,elev));
 float sigma=mix(.081+.098*chop,microWidth,close);
 float spec=trSpec(normal,-rd,sunDir,sigma,.02037);
 vec3 transmission=body*(direct*max(.0,mu)+ambient+vec3(.0003))*(1.-.34*trough);
 transmission+=vec3(.002,.125,.104)*backlight*close*direct*(.36+.64*forward);
 vec3 water=transmission*(1.-F)+direct*spec+sky*F;
 vec3 white=(ambient+direct*(.33+.6*max(0.,dot(normal,sunDir))))*vec3(.79,.87,.92);
 water=mix(water,white,foam);
 float moonUp=dot(n,uTideAxis);
 if(moonUp>0.&&light<1.){
  float phase=clamp(.5-.5*dot(uTideAxis,sunDir),0.,1.);
  float moon=(1.-light)*phase*phase*smoothstep(0.,.11,moonUp);
  float glitter=trSpec(normal,-rd,uTideAxis,.079,.02037);
  water+=vec3(.48,.69,1.)*moon*(.0016+.005*F+.22*glitter+.055*foam)${elevated('air')?`*uAirBase.y`:``};
 }
 return water;
}
`
