import * as T from 'three'

// Camera effects are derived from flight telemetry on the current frame.
// Do not write offsets into the simulation quaternion or save state.
const sat=x=>Math.max(0,Math.min(1,x))
const ease=(a,b,x)=>{let t=sat((x-a)/(b-a));return t*t*(3-2*t)}
const {sin,cos,exp}=Math
const tilt=new T.Euler(),frame=new T.Matrix4(),correction=new T.Matrix3()
const histories=new WeakMap()
function sample(v){
 const p=v.pilot,c=p.contact,t=p.clock,hit=!!c?.crash
 const age=c?Math.max(0,t-c.time):9
 const power=hit?.71+.29*sat(Math.log1p(c.impactV+c.sideways)/6):.24+.25*sat((c?.impactV||0)/6)
 const altitude=Math.max(0,v.clearance*v.obj.r*1000)
 const heat=sat(p.heat||0)
 const route=p.route,deep=!!route?.deep,progress=route?.t??0
 const cross=deep?Math.exp(-((progress-.5)**2)/.0013):0
 const warp=Math.max(sat(p.warp||0),deep?ease(.08,.34,progress)*ease(.92,.68,progress):0)
 const landing=p.land==='down',takeoff=p.land==='up'
 const cushion=(landing||takeoff||p.vertical<-.0002||v.thrust>.48)&&!c&&!route&&[0,1,2,6].includes(v.obj.k)
   ?ease(19,1,altitude):0
 const active=!!c&&age<(hit?3.1:1.95)
 const settle=active?ease(hit?3.1:1.95,.04,age):0
 const sea=c?c.sea:v.obj.k===1&&((v.eye.length()-1-v.clearance)*v.obj.r*1000-(v.tide||0))<.08
 const wash=Math.max(cushion*.47,settle*(hit?1:.56))
 const push=active?power*exp(-age*(hit?2.4:3.9)):0
 return {t,age,hit,heat,active,power,deep,cross,warp,wash,sea,altitude,landing,takeoff,cushion,settle,push}
}
export function flightCamera(v,s={}){
 const p=v.pilot
 if(!p||v.reduced||s.reduced)return
 const fx=v.flightFX=sample(v)
 const {age,hit,heat,warp,cross,active,t,push}=fx
 let state=histories.get(p)
 if(!state){state={clock:t,x:0,y:0,bank:0};histories.set(p,state)}
 const dt=Math.max(0,Math.min(.08,t-state.clock))
 state.clock=t
 const lag=1-exp(-dt*7)
 state.x+=((p.pitch||0)-state.x)*lag
 state.y+=((p.yaw||0)-state.y)*lag
 state.bank+=((p.bank||0)-state.bank)*lag
 const buffet=heat*(.0023+.0016*sat((p.dynamicPressure||0)/56000))
 const pitch=push*(-.104*sin(age*15)-.018*sin(age*44))+buffet*(sin(t*19)+.43*sin(t*43))
 const yaw=push*(.028*sin(age*26)+.009*sin(age*67))+buffet*.56*sin(t*31)
 const roll=push*(hit?.119:.052)*sin(age*8.9)+buffet*.47*sin(t*15)
 tilt.set(pitch-.009*state.x,yaw+.011*state.y,roll+.17*state.bank,'YXZ')
 v.view.multiply(correction.setFromMatrix4(frame.makeRotationFromEuler(tilt)))
 const pull=1+.021*heat+.084*cross+.036*push*sin(14*age)
 v.scale.multiplyScalar(pull)
 fx.inertia=[state.x,state.y,state.bank]
 if(active&&p.view){
   // Let the vessel settle below the chase camera before handing the
   // view to the ground observer. The contact UI remains interactive.
   fx.drop=ease(.06,hit?.79:1.21,age)
   v.craft=fx.drop<1
 }
 if(cross>.002)v.exposure*=1+.22*cross
 if(warp>.001)v.starPower*=1-.27*warp
}

// The optical layer uses a single noise tile. Distortion follows the
// angular/radial flow around the bow shock or vanishing point.
const common=`
precision highp float;
uniform float seconds,warp,transit,heat,aspect,ship,age,power,wash,crash,sea,day,gravity,air,px;
uniform vec3 soil;
uniform sampler2D tile;
const float TAU=6.2831853;
float h(float n){return fract(sin(n*12.471)*4378.529);}
float noise2(vec2 q){return texture(tile,q/256.).r;}
float sat(float x){return clamp(x,0.,1.);}
float plume(vec2 q){
 return noise2(q)*.52+noise2(q*2.47+9.)*.29+noise2(q*5.24-13.)*.14+noise2(q*12.32)*.05;
}
`
const vert=`
in vec3 position;
out vec2 uv;
void main(){uv=position.xy;gl_Position=vec4(uv,0.,1.);}
`
const frag=`
in vec2 uv;
out vec4 color;
void main(){
 vec2 p=vec2(uv.x*aspect,uv.y);
 float d=length(p),a=atan(p.y,p.x+.00001);
 float alpha=0.;
 vec3 rgb=vec3(0.);
 if(warp>.002){
  float theta=a+.073*sin(d*2.-seconds*.6);
  vec2 axis=vec2(cos(theta),sin(theta));
  vec2 flow=axis*(2.8+1.11*log(d+.06)-seconds*.39);
  float structure=plume(axis*11.+flow)*.7+plume(axis*4.-flow)*.3;
  float ridge=pow(abs(sin(2.*theta+d*.7+structure*3.-seconds*.26)),7.);
  float core=exp(-d*d*7.);
  float horizon=exp(-abs(d-.37-.084*structure)*6.);
  float aurora=(.1+.69*ridge)*structure*structure;
  vec3 tint=mix(vec3(.075,.26,.72),vec3(.22,.63,.88),structure);
  rgb+=warp*warp*tint*(aurora+.23*horizon+.28*core);
  rgb+=vec3(.44,.82,1.)*(.32*core+.045*horizon)*transit;
  rgb+=vec3(.51,.82,1.)*.48*exp(-abs(p.y)*72.-d*1.5)*transit;
  alpha=warp*.14*smoothstep(.21,1.65,d);
 }
 if(heat>.002){
  // The shock hugs the leading edge in chase view. Viewed from inside,
  // incandescent shear layers run along the outer edges of the canopy.
  float y=p.y+.41*ship;
  float hull=length(vec2(.77*p.x,y*1.37));
  float shock=hull-mix(.96,.31,ship);
  vec2 axis=vec2(cos(a),sin(a));
  vec2 shear=vec2(abs(p.x)*5.-y*2.,3.*p.y+seconds*3.8);
  float eddy=plume(shear+axis*4.);
  float plasma=plume(shear*2.8+eddy*2.3);
  float wave=abs(shock-.104*(eddy-.4));
  float film=exp(-wave*12.)*(.24+1.27*plasma);
  float cover=1.-ship*(1.-smoothstep(.14,.39,abs(p.x)))*(1.-smoothstep(.05,.21,abs(y)));
  float fringe=smoothstep(.42,1.31,d)*(.12+eddy*eddy);
  float intensity=heat*cover*(.46*film+fringe*1.16);
  rgb+=intensity*(vec3(1.,.21,.043)+vec3(.51,.44,.28)*pow(plasma,2.));
  rgb+=heat*cover*exp(-wave*65.)*vec3(1.1,.69,.34)*pow(eddy,1.41);
  alpha=max(alpha,.26*intensity);
 }
 if(wash>.001){
  // Rolling curtains driven out from the landing pad. At sea the leading
  // spray breaks into brighter, narrower foam with a cooler suspended mist.
  vec2 q=vec2(p.x,uv.y+.84);
  float lift=max(0.,q.y);
  float range=length(vec2(q.x*.79,lift*1.56));
  float angle=atan(q.y,abs(q.x)+.001);
  float clock=min(age,3.);
  float expansion=.35+clock*(1.2+.83*crash);
  vec2 drift=vec2(abs(q.x)*3.-seconds*1.1,lift*4.-seconds*.79);
  float fog=plume(drift+vec2(0.,2.*angle)+sign(q.x)*3.);
  float eddy=plume(drift*1.91+fog*2.31);
  float fall=exp(-lift*(4.3-2.24*crash));
  float reach=1.-smoothstep(expansion*.38,expansion+.21,range);
  float rim=exp(-abs(range-expansion*.68+.28*(fog-.45))*5.32);
  float sides=smoothstep(.08,.78,abs(q.x));
  float sheet=(.19+.77*eddy+rim*.84)*fog*fall;
  float boil=(.25+.99*sides)*smoothstep(.24,.78,eddy+.34*fog-lift*.24);
  float dust=wash*(sheet*1.16+boil*fall*1.21)*reach;
  dust*=mix(.13+air*.87,1.,sea);
  vec3 tint=mix(soil,vec3(.68,.86,.99),sea)*(.22+.78*day);
  rgb+=tint*dust*(.76+eddy*.51);
  alpha=max(alpha,min(.83,dust));
  float ignition=crash*exp(-age*5.6)*exp(-range*1.93);
  rgb+=ignition*mix(vec3(1.27,.52,.18),vec3(.92,1.06,1.12),sea);
  rgb+=crash*vec3(.35,.061,.014)*(1.-sea)*exp(-age*2.47)*smoothstep(.54,1.31,d);
 }
 color=vec4(rgb,alpha);
}
`

const particleVertex=`
in vec3 position;
in vec4 randoms;
out vec2 corner;
flat out vec4 shade;
flat out float rock;
void main(){
 gl_Position=vec4(3.,3.,3.,1.);
 vec4 k=randoms;
 corner=position.xy;
 float a=k.x*TAU;
 vec2 p,axis;
 vec3 pigment;
 float width,span,alpha;
 rock=0.;
 if(wash>.001){
  // One ballistic arc per particle. An additional short loop is continuously
  // emitted by the active engines in the final metres above the surface.
  bool powered=age>4.;
  float speed=power*(.6+1.36*k.z);
  float phase=powered?fract(seconds*(1.42+1.4*k.z)+k.w)*.67:age-.25*k.w;
  if(phase<0.)return;
  float kick=powered?.54+.4*k.w:.93+speed;
  float gravityScale=clamp(sqrt(gravity*.102),.38,1.7);
  float y=kick*(.72+1.21*k.y+.62*sea);
  float g=(4.9+2.4*k.x)*gravityScale;
  float time=phase*sqrt(gravityScale);
  float z=1.+cos(a)*time*.49;
  float x=sin(a)*kick*(.53+1.37*k.z);
  float v=y-g*time;
  float h=y*time-.5*g*time*time;
  if(h<-.052||z<.21)return;
  p=vec2(x*time+.16*sin(a),h)/z-vec2(0.,.87);
  axis=normalize(vec2(x,v)+vec2(.0001));
  float size=.00091+.0029*k.y*k.y;
  rock=(1.-sea)*step(.79,k.z);
  width=size*(1.+2.17*rock)*(1.+.22*crash)/z;
  span=width+(.001+.006*length(vec2(x,v)))*(1.-.84*rock);
  float spark=(1.-rock)*crash*(1.-sea)*step(.58,k.w);
  pigment=mix(soil*(.58+.57*k.z),vec3(.6,.82,.98)+.36*k.w,sea)*(.24+.76*day);
  pigment=mix(pigment,vec3(1.34,.31+.59*k.y,.084),spark);
  alpha=sat(2.*wash)*(.35+.52*k.x)*smoothstep(-.06,.11,h);
 }else{
  vec2 direction=vec2(cos(a),sin(a));
  float phase=fract(k.z+seconds*(.29+.36*k.w+.45*heat));
  float fade=sin(phase*3.141593);
  float radius=.09+.16*k.w+phase*phase*2.16;
  p=direction*radius;
  axis=direction;
  float intensity=max(heat,warp);
  float spec=k.y*k.y*k.y;
  width=.00074+.00193*spec;
  span=width+(.011+.171*intensity)*radius*(.19+.89*k.w);
  vec3 cold=mix(vec3(.28,.52,1.08),vec3(.78,1.03,1.15),k.y);
  if(k.y>.96)cold=vec3(1.23,.82,.53);
  pigment=mix(cold,vec3(1.23,.38+.47*k.y,.094),heat);
  alpha=fade*fade*intensity*(.27+.81*spec);
  if(heat>.2)alpha*=smoothstep(.27,.49,radius);
 }
 // Preserve integrated energy when the streak is narrower than a pixel.
 float filtered=max(width,px*.96);
 alpha*=sqrt(width/filtered);
 vec2 q=p+position.x*filtered*vec2(axis.y,-axis.x)+position.y*span*axis;
 gl_Position=vec4(q.x/aspect,q.y,0.,1.);
 shade=vec4(pigment,alpha);
}
`
const particleFragment=`
in vec2 corner;
flat in vec4 shade;
flat in float rock;
out vec4 color;
void main(){
 float radial=1.-smoothstep(.02,.96,abs(corner.x));
 float taper=(1.-smoothstep(.13,1.,abs(corner.y)))*(.89+.29*corner.y);
 float edge=1.-smoothstep(.61,1.,dot(corner,corner));
 float opacity=shade.a*mix(radial*taper,edge,rock);
 vec3 tint=shade.rgb*(1.-rock*step(corner.x,.38*corner.y)*.44);
 color=vec4(tint*opacity,opacity);
}
`
function createPass(){
 const scene=new T.Scene(),camera=new T.Camera()
 const u={}
 for(const key of ['seconds','warp','heat','ship','age','power','wash','crash','sea','day','gravity','aspect','transit','air','px'])u[key]={value:0}
 u.soil={value:new T.Vector3()}
 let seed=0x233bb02b
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const noise=new T.DataTexture(Uint8Array.from({length:65536},()=>random()*256),256,256,T.RedFormat)
 noise.wrapT=noise.wrapS=T.RepeatWrapping
 noise.minFilter=noise.magFilter=T.LinearFilter
 noise.needsUpdate=true
 u.tile={value:noise}
 const count=1650
 const particles=new T.InstancedBufferGeometry()
 particles.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 particles.setIndex([0,1,2,0,2,3])
 particles.setAttribute('randoms',new T.InstancedBufferAttribute(Float32Array.from({length:4*count},random),4))
 function add(geometry,vertex,fragment,order){
  const mat=new T.RawShaderMaterial({
    vertexShader:common+vertex,fragmentShader:common+fragment,uniforms:u,
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    glslVersion:T.GLSL3,premultipliedAlpha:true
  })
  const mesh=new T.Mesh(geometry,mat)
  mesh.frustumCulled=false;mesh.renderOrder=order;scene.add(mesh)
 }
 add(new T.PlaneGeometry(2,2),vert,frag,0)
 add(particles,particleVertex,particleFragment,1)
 return (gl,v,f)=>{
  const p=v.pilot,o=v.obj
  for(const [key,value] of Object.entries({
    seconds:f.t,warp:f.warp,transit:f.cross,heat:f.heat,ship:+!!v.craft,
    age:f.age,power:f.power,wash:f.wash,crash:+f.hit,sea:+!!f.sea,
    day:v.day??1,gravity:o.g||9.81,aspect:v.w/v.h,
    air:sat((p.air||0)*2.3),px:2/gl.domElement.height
  }))u[key].value=value
  const groundColor=v.climate?.snow>.45||o.k===6?[.8,.88,.96]:o.k===2?[.77,.39,.19]:
    v.climate?.desert>.45?[.95,.69,.4]:o.k===1?[.55,.454,.323]:[.68,.65,.61]
  u.soil.value.set(...groundColor)
  particles.instanceCount=Math.ceil(count*(.37+.63*v.quality)*(f.wash>0?.89:.72))
  gl.render(scene,camera)
 }
}
let pass
export function drawFlight(gl,v){
 if(!v.pilot||v.reduced)return
 v.flightDrawn=true
 const f=v.flightFX||sample(v)
 if(Math.max(f.heat,f.warp,f.wash)<.009)return
 if(!pass)pass=createPass()
 pass(gl,v,f)
}


// Minimal fallback for hosts that invoke the HUD without the GPU pass.
// Camera-space light scatter during high-speed travel, hot atmospheric
// entry and landing. Direction and intensity follow flight telemetry.
export function flightEffects(){
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 c.id='flightFX';c.hidden=true;c.style.pointerEvents='none'
 document.querySelector('#universe').after(c)
 const nodes=Array.from({length:180},(_,i)=>({phase:(i*.37217)%1,angle:i*2.39996,energy:.4+.6*Math.sin(i*83)**2}))
 return (v,s)=>{
  let p=v.pilot,elapsed=p?.contact?p.clock-p.contact.time:100,impact=p?.contact?.crash
  if(p&&!s.reduced&&!v.flightDrawn&&window.astra?.view?.gl)drawFlight(window.astra.view.gl,v)
  let flash=Math.max(0,1-elapsed/(impact?2.2:1))
  if(!p||v.flightDrawn||v.reduced||s.reduced||Math.max(p.warp,p.heat,flash)<.025){c.hidden=true;return}
  c.hidden=false
  const w=Math.min(1650,v.w),h=Math.round(v.h*w/v.w)
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  ctx.clearRect(0,0,w,h)
  ctx.save();ctx.translate(w*.5,h*.5);ctx.globalCompositeOperation='lighter'
  const D=Math.hypot(w,h)*.5,t=p.clock
  if(p.warp>.02||p.heat>.04){
    const heat=p.heat,g=ctx.createRadialGradient(0,0,h*.21,0,0,D)
    g.addColorStop(0,'transparent')
    g.addColorStop(.47,'rgba(219,61,13,'+heat*.13+')')
    g.addColorStop(1,'rgba(255,117,38,'+heat*.76+')')
    ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h)
    ctx.lineWidth=1.13
    for(const a of nodes){
     let r=(a.phase+t*(.31+a.energy*.34))%1,co=Math.cos(a.angle),si=Math.sin(a.angle)
     let x=co*D,y=si*D,b=.116+r**2,m=heat+p.warp*.49
     let len=(.009+.13*m)*b*a.energy
     ctx.globalAlpha=Math.min(.77,m)*Math.sin(r*Math.PI)**2*a.energy
     ctx.strokeStyle=heat>.18?'#ffb671':'#a6ccff'
     ctx.beginPath();ctx.moveTo(x*b,y*b);ctx.lineTo(x*(b-len),y*(b-len));ctx.stroke()
    }
  }
  if(flash>0){
   ctx.translate(0,h*.42)
   const plume=ctx.createRadialGradient(0,0,0,0,0,D)
   plume.addColorStop(0,impact?'#ff9b48':'#eedfb3');plume.addColorStop(1,'transparent')
   ctx.globalAlpha=flash**2*(impact?.97:.26);ctx.fillStyle=plume;ctx.fillRect(-w/2,-h,w,h*1.2)
   for(const a of nodes){
    const v0=D*elapsed*a.energy*(impact?1.14:.52)
    const x=v0*Math.cos(a.angle),y=-v0*Math.abs(Math.sin(a.angle))+D*elapsed*elapsed*.45
    ctx.globalAlpha=flash**2*a.energy*.77;ctx.fillStyle=impact?'#ffb865':'#dfd1ac'
    ctx.fillRect(x,y,1+a.energy*2,1+a.energy*2)
   }
  }
  ctx.restore()
 }
}
