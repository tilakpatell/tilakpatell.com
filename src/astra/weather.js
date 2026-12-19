import {surfaceLight} from './photometry.js'
import {terrainPatch} from './terrain.js'
import {createStormPass} from './storms.js'
import {createAirTexture} from './air.js'
import {elevated} from './elevate.js'
import {planesOf} from './depthplanes.js'

// (the 'weather' elevation: snow lying on the ground drifts in the wind, ./elevate.js)
const drifting=elevated('weather')
const gridSize=33,spacing=.5

// Three interleaved volumes in metres. Each wraps outside its visible sphere,
// so camera motion reveals new particles without sliding the field on turns.
const vertexShader=/* glsl */`
precision highp float;
in vec3 position;
in vec4 spawn;
in vec4 shape;
uniform mat3 toCamera;
uniform vec3 offset,velocity,sun,lightColor;
uniform vec2 scale;
uniform vec2 ground,depthPlanes;
uniform highp sampler2D relief;
${elevated('weather')?`uniform highp sampler2D cover;
uniform vec4 coverRot,coverK;
`:''}uniform vec4 patchOffset;
uniform float sand,alt,force${elevated('weather')?',frost':''};
uniform float shift,clock,snow,wet,pixel,gravity;
out vec2 uv;
flat out vec4 shade;
flat out vec3 profile;
float clearance(vec3 p){
  vec2 st=.5+(p.xz+patchOffset.xy)/${gridSize*spacing};
  return p.y+alt-dot(p.xz,ground)-patchOffset.z-textureLod(relief,st,0.).r;
}
void main(){
  gl_Position=vec4(3.,3.,3.,1.);
  uv=position.xy;
  shade=vec4(0.);
  profile=vec3(0.);
  float cell=shape.w;
  bool mist=cell>100.;
  float phase=shape.x*6.2831853;
  float size=shape.y*shape.y;
  float ice=step(spawn.w,snow);
  bool dusty=sand>0.;
${elevated('weather')?`  // (frost: the saltating grains are snow lifted off the ground, white, with no dust devils)
  bool funnel=dusty&&frost<.5&&spawn.w<.18;`:`  bool funnel=dusty&&spawn.w<.18;`}
  float speed=mix(5.1+4.6*size,.49+.98*size,ice)*gravity;
  // Ground-relative advection is accumulated in JS to avoid changes in
  // weather rewinding the wind field. Flutter varies with each crystal.
  float a=clock*(1.43+shape.z*2.1)+phase;
  float b=clock*(1.17+shape.x)+spawn.x*25.;
  float flutter=mix(.012,.14,ice)*(1.+.56*force);
  vec3 drift=vec3(sin(a),.39*cos(b),sin(b))*flutter;
  if(mist){
    speed=.23;
    drift=vec3(2.7*sin(.31*a),1.2*cos(.35*b),1.7*cos(.25*a));
  }
  vec3 world=cell*(fract(spawn.xyz+(offset+drift-vec3(0.,speed*clock,0.))/cell)-.5);
  if(!dusty&&force>.001){
    // A sheared squall moves neighbouring drops together. Bound the
    // displacement at cell edges so the wrap stays outside the fade.
    float sheet=sin(.31*world.x-.16*world.z+.43*world.y-clock*1.9);
    float edge=1.-smoothstep(.29,.49,length(world)/cell);
    world.xz+=velocity.xz*(force*sheet*edge*(mist?.036:.0045));
  }
  float suspend=1.;
  if(dusty){
    // Saltation follows the local slope. A second, taller population is
    // entrained by the core of a travelling convective vortex.
    float h;
    if(funnel){
      float id=floor(spawn.x*5.);
      vec2 centre=144.*(fract(vec2(.69,.58)+id*vec2(.38197,.594)+offset.xz/144.)-.5);
      float rise=fract(spawn.y+clock*(.11+.062*shape.y));
      float spin=phase+clock*(1.8+1.7*shape.z)-rise*3.;
      h=rise*(8.+11.*fract(.37*id+.31));
      float width=(.42+rise*rise*2.8)*(1.+.22*sin(h*1.1-clock+id));
      vec2 lean=vec2(sin(.67*clock+id+h*.25),cos(.81*clock+id+h*.21));
      world.xz=centre+width*(.38+.89*spawn.z)*vec2(sin(spin),cos(spin))
                    +rise*(1.42*lean+vec2(2.3*cos(id*4.),1.43));
      suspend=(1.-smoothstep(.55,1.,rise))*(.62+.38*sin(h*1.4-clock*1.8+id));
      suspend*=smoothstep(.1,.6,sand)*smoothstep(.0,.54,.38+.56*sin(id*5.+.27*clock));
      cell=144.;
    }else{
      float bounce=sin(clock*(2.+shape.y*4.)+phase);
      h=.035+spawn.y*spawn.y*(mist?5.:3.)+bounce*bounce*(mist?.3:.18);
      h+=force*spawn.y*spawn.y*(15.+.41*cell);
    }
    world.y=h-alt+dot(world.xz,ground);
  }
${elevated('weather')?`  // (under a canopy nothing falls: weathercover.js's map of what stands over the ground, from above)
  if(coverK.w>.5){
    vec2 g=vec2(dot(coverRot.xy,world.xz),dot(coverRot.zw,world.xz));
    vec2 st=.5+vec2(g.x,-g.y)/(2.*coverK.z);
    if(st.x>0.&&st.y>0.&&st.x<1.&&st.y<1.){
      float d=textureLod(cover,st,0.).r;
      if(d<.999&&world.y+alt<coverK.x-d*coverK.y-.3)return;
    }
  }
`:''}  vec3 q=toCamera*world;
  float r=length(q);
  if(q.z<.15||r>.5*cell||abs(q.x+shift*scale.x*q.z)>scale.x*q.z+.1*cell||
      abs(q.y)>scale.y*q.z+.1*cell)return;
  float alpha=1.-smoothstep(.335,.50,r/cell);
  float scatter=max(dot(world/r,sun),0.);
  float rim=pow(scatter,12.);
  float key=smoothstep(-.03,.23,sun.y);
  vec3 color=lightColor*(.88+.23*shape.z+.24*key*rim);
  float radius,trail;
  vec2 axis;
  if(dusty){
    float gust=.76+.24*sin(dot(world.xz,vec2(.23,.14))-clock*1.3);
    color*=${elevated('weather')?'frost>.5?mix(vec3(.84,.89,.96),vec3(1.),shape.y*.79+rim*.21):':''}mix(vec3(.73,.47,.24),vec3(1.,.86,.61),shape.y*.79+rim*.21);
    alpha*=suspend*gust*sand*smoothstep(.32,2.,r);
    if(funnel||mist){
      float diameter=funnel?.27+.91*shape.z:2.4+6.*size+3.*force;
      vec3 up=toCamera[1];
      axis=normalize(vec2(up.y,-up.x)+vec2(.0001));
      radius=diameter*(funnel?1.38:.32);
      trail=diameter;
      alpha*=funnel?.14:.11;
      alpha*=smoothstep(2.,funnel?7.:12.,r);
      profile=vec3(-1.,phase+clock*.73,0.);
    }else{
      vec3 vel=toCamera*velocity;
      vec2 slide=vel.xy-vel.z*q.xy/q.z;
      axis=normalize(slide+vec2(.0001));
      radius=max(q.z*pixel*1.26,.0012+.0018*size);
      trail=radius+min(.041,.0027*length(slide));
      alpha*=(.18+.3*size+.12*force)*(1.-smoothstep(3.,18.,r));
      profile=vec3(0.,0.,0.);
    }
  }else if(mist){
    // Windblown sheets disperse over the terrain, behind nearer drops.
    float spread=4.+size*9.;
    alpha*=smoothstep(9.,27.,r)*(.023+.073*wet)*wet;
    alpha*=.68+.32*sin(clock*.73+phase);
    vec3 up=toCamera[1];
    axis=normalize(vec2(up.y,-up.x)+vec2(.0001,.0002));
    trail=spread*1.42;
    radius=spread*.53;
    color*=vec3(.73,.79,.83);
    profile=vec3(-1.,phase+clock*.28,0.);
  }else{
    // Project relative velocity with the perspective divide differentiated
    // at the particle centre. Drops coming straight at the eye foreshorten.
    vec3 twist=vec3((1.43+shape.z*2.1)*cos(a),-.39*(1.17+shape.x)*sin(b),(1.17+shape.x)*cos(b))*flutter;
    vec3 vel=toCamera*(velocity+twist-vec3(0.,speed,0.));
    vec2 motion=vel.xy-vel.z*q.xy/q.z;
    axis=normalize(motion+vec2(.00001,.00001));
    float metrePixel=q.z*pixel;
    float core=mix(.00085+.0015*size,.0038+.009*size,ice);
    float blur=(1.-smoothstep(.22,1.65,r))*.0034;
    radius=max(core+blur,metrePixel*1.18);
    float shutter=mix(.008,.00053+.00069*force,ice);
    trail=radius+min(mix(.145+.06*force,(.6+1.8*force)*radius,ice),shutter*length(motion));
    float density=clamp(core/radius,.0,1.);
    float twinkle=.64+.36*cos(a*1.83+sin(b));
    color*=mix(vec3(.79,.86,.94),vec3(.98,1.,1.03),ice);
    alpha*=smoothstep(.19,.92,r)*(.35+.65*sqrt(wet));
    alpha*=mix(.39+.24*key*rim,.53+.24*twinkle,ice);
    alpha*=mix(.72+.28*twinkle,1.,ice)*(.26+.74*density);
    alpha*=1.-.35*blur/.0034;
    // Clip the two ends of the projected streak in the terrain frame.
    // Either end can lead when the observer moves or looks downhill.
    float contact=patchOffset.w*(1.-smoothstep(4.,6.,r));
    if(contact>0.){
      vec3 span=transpose(toCamera)*vec3(axis*trail,0.);
      float lo=clearance(world-span),hi=clearance(world+span);
      float cut=clamp(-min(lo,hi)/max(.00001,abs(hi-lo)),0.,1.)*contact;
      q.xy+=axis*sign(hi-lo)*trail*cut;
      trail*=1.-cut;
      alpha*=mix(1.,smoothstep(0.,mix(.012,.065,ice),max(lo,hi)),contact);
      if(trail<.00001||alpha<=0.)return;
    }
    profile=vec3(ice,phase+clock*(1.6+shape.z),radius/trail);
  }
  vec2 expanded=q.xy+axis*uv.y*trail+vec2(axis.y,-axis.x)*uv.x*radius;
  // Use the same forward depth as terrain, including hot worlds.
  float depth=depthPlanes.y/(depthPlanes.y-depthPlanes.x)*(q.z-depthPlanes.x);
  gl_Position=vec4(expanded/scale+vec2(shift*q.z,0.),2.*depth-q.z,q.z);
  shade=vec4(clamp(color,0.,1.),alpha);
}
`

const fragmentShader=/* glsl */`
precision highp float;
in vec2 uv;
flat in vec4 shade;
flat in vec3 profile;
out vec4 frag;
void main(){
  float coverage;
  if(profile.x<0.){
    float fold=sin(uv.x*7.+profile.y)*sin(uv.y*4.-profile.y)+.45*sin(dot(uv,vec2(16.,8.))+profile.y);
    coverage=pow(max(0.,1.-dot(uv,uv)),2.)*(.72+.18*fold);
  }else if(profile.x>.5){
    // A tumbling soft core with six small lobes. Only resolve lobes on
    // close flakes where several pixels sample the crystal.
    float y=max(0.,1.-(1.-abs(uv.y))/profile.z);
    float r2=uv.x*uv.x+y*y;
    float shape=1.-smoothstep(.02,.94,r2);
    float detail=1.-smoothstep(.14,.35,fwidth(uv.x));
    if(detail>.01){
      float theta=atan(uv.y,uv.x+.00001);
      shape*=1.-detail*.31*(1.-cos(6.*theta+profile.y))*smoothstep(.025,.32,r2);
    }
    coverage=shape;
  }else{
    float width=abs(uv.x)*(.97+.22*uv.y);
    coverage=(1.-smoothstep(.25,1.,abs(uv.y)))*(1.-smoothstep(.02,.88,width));
    coverage*=.8+.2*uv.y;
  }
  frag=vec4(shade.rgb,coverage*shade.a);
}
`

const sat=x=>Math.min(1,Math.max(0,x))
const smooth=x=>(x=sat(x),x*x*(3-2*x))

// Store only the relief above the tangent slope in a filterable R16F tile.
// Reuse it while walking, measuring the original centre against the current
// height datum. A camera turn needs no rebuild or texture upload.
function contactField(T,u){
  const data=new Uint16Array(gridSize*gridSize)
  const tile=new T.DataTexture(data,gridSize,gridSize,T.RedFormat,T.HalfFloatType)
  tile.minFilter=tile.magFilter=T.LinearFilter
  tile.needsUpdate=true
  u.relief={value:tile}
  const origin=new T.Vector3(),basis=new T.Vector3(),p=new T.Vector3()
  const offset=new T.Vector4(0,0,0,0)
  u.patchOffset={value:offset}
  let body,fade
  return (v,east,north,alt)=>{
    offset.w=0
    const o=v.obj
    if(o.k!==1||u.sand.value>0||alt>=10||v.climate.water)return
    const patch=terrainPatch(v)
    if(patch.ground<=(v.tide||0)/(o.r*1000))return
    const {up,slope}=patch
    u.ground.value.set(east.dot(slope),north.dot(slope))
    p.subVectors(up,origin).multiplyScalar((1+patch.ground)*o.r*1000)
    let x=p.dot(east),z=p.dot(north)
    function residual(dx,dz){
      p.copy(east).multiplyScalar(dx).addScaledVector(north,dz)
      return patch.height(p.x,p.y,p.z)-p.dot(slope)
    }
    if(body!==o||x*x+z*z>2.25||basis.dot(east)<.999999||Math.abs(fade-patch.fade)>.01){
      body=o
      origin.copy(up)
      basis.copy(east)
      fade=patch.fade
      x=z=0
      const half=(gridSize-1)/2
      let k=0
      for(let j=-half;j<=half;j++)for(let i=-half;i<=half;i++)
        data[k++]=T.DataUtils.toHalfFloat(residual(i*spacing,j*spacing))
      tile.needsUpdate=true
    }
    offset.set(x,z,residual(-x,-z),1-smooth((alt-6)/4))
  }
}

export function createWeather(T,noise){
  const V=T.Vector3
  const max=46656,scene=new T.Scene(),camera=new T.Camera()
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  geo.setIndex([0,1,2,0,2,3])
  const spawn=new Float32Array(max*4),shape=new Float32Array(max*4)
  let seed=0x182bc0fa
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  for(let i=0;i<max;i++){
    const j=i*4
    for(let k=0;k<4;k++)spawn[j+k]=rand()
    for(let k=0;k<3;k++)shape[j+k]=rand()
    const d=rand()
    shape[j+3]=i%80===0?144:d<.115?8:d<.46?24:72
  }
  geo.setAttribute('spawn',new T.InstancedBufferAttribute(spawn,4))
  geo.setAttribute('shape',new T.InstancedBufferAttribute(shape,4))
  const u={}
  for(const k of ['shift','clock','snow','wet','pixel','gravity','sand','alt','force',...(drifting?['frost']:[])])u[k]={value:0}
  u.ground={value:new T.Vector2()}
  const updateContact=contactField(T,u)
  u.depthPlanes={value:new T.Vector2()}
  for(const k of ['offset','velocity','sun','lightColor'])u[k]={value:new V()}
  u.toCamera={value:new T.Matrix3()}
  if(drifting){u.cover={value:new T.DataTexture(new Uint8Array(4),1,1)};u.coverRot={value:new T.Vector4(1,0,0,1)};u.coverK={value:new T.Vector4()}}
  u.scale={value:new T.Vector2()}
  const material=new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:u,vertexShader,fragmentShader,
    transparent:true,depthTest:true,depthWrite:false,toneMapped:false})
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false
  scene.add(mesh)

  const up=new V(),east=new V(),across=new V(),last=new V(),delta=new V(),axes=new T.Matrix3()
  const wind=new V(),offset=u.offset.value
  let previous=null,previousTime=0,stormPass
  function begin(gl,v){
    stormPass??=createStormPass(T,noise||createAirTexture(T))
    stormPass.begin(gl,v)
  }
  function draw(gl,v){
    stormPass?.finish(gl,v)
    const c=v.climate,o=v.obj
    const altitude=v.clearance*o.r*1000
    if(!(o.air>0)||o.pressure===0||!v.clouds||!c||altitude<0||altitude>4600){
      previous=null
      return
    }
    const wet=(o.k===1||v.storm)?sat(c.precipitation||0)*(1-smooth((altitude-2150)/2450)):0
    const cell=v.storm
    const hot=o.k===2&&(o.eq||o.temp)>1100
    u.depthPlanes.value.fromArray(planesOf(v,hot?(altitude>450?2:.065):.045,hot?125000:5500))
    const stormDust=cell?.kind==='dust'?cell.power*(1-smooth((altitude-15)/34)):0
    const sand=Math.max(stormDust,smooth(((c.desert||0)-.5)*2.6)*smooth((c.wind-2)/6)*(1-smooth((altitude-7)/29))*(1-smooth(wet/.16)))
    // Drifting and blowing snow: the snow lying on the ground lifted by the wind, from about 5 m/s
    // (AMS: drifting below 2 m, blowing above it), whether or not any is falling, kept near the ground.
    const drift=drifting?smooth(((c.snow||0)-.25)*2)*smooth(((c.wind||0)-5)/7)*(1-smooth((altitude-7)/29)):0
    const lifted=Math.max(sand,drift)
    const strength=Math.max(wet,lifted)
    if(strength<.002)return
    const t=v.reduced?v.time*.32:v.time
    up.copy(v.eye).normalize()
    east.set(-up.z,0,up.x)
    if(east.lengthSq()<1e-10)east.set(0,0,1)
    east.normalize()
    across.crossVectors(up,east)
    u.sand.value=lifted>wet?lifted:0
    if(drifting)u.frost.value=drift>sand?1:0
    u.force.value=(cell?.power||0)*(v.reduced?.31:1)
    u.alt.value=altitude
    updateContact(v,east,across,altitude)
    if(drifting){
      // (what stands over the ground, from render.js's pass: weathercover.js; none, nothing held back)
      const c=v.weatherCover
      u.coverK.value.set(c?.top??0,c?.span??1,c?.half??1,c?1:0)
      if(c){u.cover.value=c.map;u.coverRot.value.fromArray(c.rot)}
    }
    if(lifted>wet){
      const slope=terrainPatch(v).slope
      u.ground.value.set(east.dot(slope),across.dot(slope))
    }
    axes.set(east.x,east.y,east.z,up.x,up.y,up.z,across.x,across.y,across.z)
    const dt=previous===o?Math.max(0,t-previousTime):0
    if(previous===o)delta.subVectors(v.eye,last).multiplyScalar(o.r*1000).applyMatrix3(axes)
    else {delta.set(0,0,0);offset.set(0,0,0)}
    previous=o;previousTime=t;last.copy(v.eye)
    const phase=o.seed*.217
    const pulse=.59*Math.sin(t*1.21+phase)+.23*Math.sin(t*2.16+phase)+.18*Math.cos(t*.51-phase)
    const gust=1+Math.max(-.35,pulse)*sat(((c.gust||c.wind*1.19)-c.wind)/Math.max(.1,c.wind))
    const bearing=phase+.27*Math.sin(.29*t)
    const speed=Math.min(22,c.wind)*.59*gust
    wind.set(Math.cos(bearing)*speed,0,Math.sin(bearing)*speed)
    if(v.windVector){
      wind.copy(v.windVector).applyMatrix3(axes)
      wind.setLength(Math.min(85,c.wind*gust)*(cell?.kind==='cyclone'?.81:.71))
    }
    offset.sub(delta).addScaledVector(wind,dt)
    offset.x%=144;offset.y%=144;offset.z%=144
    delta.multiplyScalar(1/Math.max(.005,v.dt||.016)).clampLength(0,24)
    u.velocity.value.copy(wind).sub(delta)
    axes.multiply(v.local)
    u.toCamera.value.multiplyMatrices(axes,v.view).transpose()
    const sun=u.sun.value.copy(v.light).applyMatrix3(axes).normalize()
    const day=smooth((sun.y+.135)/.38),dusk=day*(1-smooth(sun.y/.38))
    const gain=Math.pow(v.exposure||1,.36)
    const rgb=surfaceLight(o)
    u.lightColor.value.set(.052+day*.94+dusk*.24,.065+day*.95+dusk*.025,.095+day*.96-dusk*.11)
      .multiplyScalar(gain)
    u.lightColor.value.x*=rgb[0]**.42
    u.lightColor.value.y*=rgb[1]**.42
    u.lightColor.value.z*=rgb[2]**.42
    if(cell)u.lightColor.value.multiplyScalar(1.-.17*cell.power+.39*cell.flash)
    u.gravity.value=Math.sqrt(Math.max(.25,Math.min(2,(o.g||9.81)/9.81)))
    u.clock.value=t
    u.shift.value=v.shift
    u.scale.value.copy(v.scale)
    u.pixel.value=2*v.scale.y/gl.domElement.height
    u.snow.value=1-smooth((c.temp+.8)/4.2)
    u.wet.value=wet
    const count=24576+(max-24576)*u.force.value
    geo.instanceCount=Math.floor(count*Math.sqrt(strength)*(.42+.58*sat(v.quality)))
    gl.render(scene,camera)
  }
  return {begin,draw}
}
