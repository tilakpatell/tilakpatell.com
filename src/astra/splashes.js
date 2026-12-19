import * as T from 'three'
import {terrainPatch} from './terrain.js'
import {surfaceLight} from './photometry.js'
import {elevated} from './elevate.js'
import {planesOf} from './depthplanes.js'

// Each instance is one impact. The streak, sheet, ripple and ballistic ejecta
// share the same origin and clock. No screen-space recycling when turning.
const vertex=/* glsl */`
precision highp float;
in vec3 position;
in vec4 contact,shape;
in vec3 normal;
uniform mat3 cameraBasis;
uniform vec3 up,wind,sun,tint;
uniform float gravity,shift,pixel,water;
uniform vec2 scale,flow;
uniform vec3 chartX,chartY;
uniform sampler2D swell,chop;
uniform vec2 amplitude;${elevated('host-depth')?`
uniform vec2 planes;`:``}
out vec2 uv;
flat out vec4 data;
flat out vec3 radiance;
float wave(vec2 delta){
 vec2 m=delta+flow;
 return dot(vec2(textureLod(swell,m/240.,0.).r,
          textureLod(chop,mat2(.8,.6,-.6,.8)*m/24.,0.).r),amplitude);
}
void main(){
 gl_Position=vec4(4.,4.,4.,1.);
 float t=contact.w,id=position.z,r=shape.x,seed=shape.y;
 if((t<0.)!=(id< -1.5))return;
 vec3 p=contact.xyz;
 vec3 n=normal;
 vec2 at=vec2(0.);
 if(water>.5) {
   vec3 offset=p-up*dot(p,up);
   at=vec2(dot(offset,chartX),dot(offset,chartY));
   p+=up*(wave(at)-wave(vec2(0.)));
 }
 vec3 viewDir=normalize(-p);
 vec3 east=normalize(cross(n,abs(n.y)<.93?vec3(0,1,0):vec3(1,0,0)));
 vec3 north=cross(n,east);
 vec2 corner=position.xy;
 float alpha=shape.z;
 float width=0.,halfLen=0.;
 vec2 axis=vec2(0.,1.);
 float footprint=max(.00001,length(p)*pixel);
 if(id< -1.5){
   vec3 vel=wind-up*(5.7+2.7*r)*sqrt(gravity/9.81);
   p+=vel*t;
   vec2 streak=(cameraBasis*vel).xy;
   halfLen=min(-t,.006)*length(streak);
   axis=streak/max(.0001,length(streak));
   width=.0015*r;
   alpha*=.54*smoothstep(-.049,-.034,t);
 }else if(id< -.5){
   float lifetime=mix(.17,.355,step(.5,water));
   if(t>lifetime)return;
   float radius=(.009+.264*t)*sqrt(r);
   width=radius*1.18;
   vec3 tangent=width*(east*corner.x+north*corner.y);
   if(water>.5){
     // Match displaced water at all four corners. The sheet follows the
     // local tangent of a passing crest rather than clipping across it.
     vec2 edge=at+vec2(dot(tangent,chartX),dot(tangent,chartY));
     tangent+=up*(wave(edge)-wave(at));
   }
   p+=tangent;
   halfLen=0.;
   alpha*=shape.w*(1.-smoothstep(.018,lifetime,t))*(.54+.34*seed);
 }else if(id<.5){
   if(t>.069)return;
   vec3 right=cross(viewDir,n);
   if(dot(right,right)<.001)return;
   width=(.006+.24*t)*r;
   halfLen=(.003+.005*sin(45.*t))*r;
   p+=width*normalize(right)*corner.x+halfLen*n*(corner.y+1.);
   alpha*=.78*(1.-smoothstep(.019,.069,t))*length(right);
 }else{
   if(id>2.+4.7*r*seed)return;
   float a=seed*6.283185+id*2.399963;
   float jitter=fract(seed*23.01+id*.345);
   float v=(.39+.68*jitter)*sqrt(r);
   float h=t*(v-.5*gravity*t);
   if(h<0.)return;
   vec3 radial=east*cos(a)+north*sin(a);
   vec3 vel=(.61-.35*jitter)*radial+.052*wind;
   vel-=n*dot(vel,n);
   p+=vel*t+h*n;
   vec2 d=(cameraBasis*(vel+(v-gravity*t)*n)).xy;
   axis=d/max(.0001,length(d));
   width=(.00082+.00091*jitter)*r;
   halfLen=.0025*length(d);
   alpha*=smoothstep(0.,.008,h)*(1.-smoothstep(.155,.26,t));
 }
 vec3 q=cameraBasis*p;
 if(q.z<.05)return;
 if(id>0.||id< -1.5){
   float w=max(.74*footprint,width);
   alpha*=min(1.,width/w);
   q.xy+=axis*corner.y*(w+halfLen)+vec2(axis.y,-axis.x)*corner.x*w;
 }
 float depth=${elevated('host-depth')?`planes.y/(planes.y-planes.x)*(q.z-planes.x)`:`5500./(5500.-.045)*(q.z-.045)`};
 gl_Position=vec4(q.xy/scale+vec2(q.z*shift,0.),2.*depth-q.z,q.z);
 uv=corner;
 data=vec4(id,t,alpha,seed);
 float grazing=pow(1.-clamp(dot(viewDir,n),0.,1.),5.);
 float sparkle=pow(max(0.,dot(reflect(-sun,n),viewDir)),24.);
 radiance=tint*(vec3(.69,.79,.89)+.18*grazing+.57*sparkle);
}
`
const fragment=/* glsl */`
precision highp float;
in vec2 uv;
flat in vec4 data;
flat in vec3 radiance;
out vec4 outputColor;
void main(){
 float id=data.x,t=data.y,a=data.z;
 vec3 col=radiance;
 if(id< -1.5){
   a*=exp(-3.7*uv.x*uv.x)*(1.-smoothstep(.11,1.,abs(uv.y)));
 }else if(id< -.5){
   float d=length(uv)+.005*sin(uv.y*23.+uv.x*14.+data.w*31.);
   float aa=max(.026,fwidth(d)*.65);
   float edge=exp(-pow(abs(d-.835)/aa,2.));
   float trough=exp(-pow(abs(d-.73)/aa,2.));
   col*=mix(1.,.16,trough);
   float scatter=.26+.74*pow(abs(dot(uv,vec2(.66,.75))),2.);
   float secondary=.17*exp(-pow(abs(d-.50-.16*data.w)/aa,2.));
   a*=(.64*edge+.29*trough+secondary)*scatter*min(1.,.063/aa);
 }else if(id<.5){
   float x=abs(uv.x);
   float lip=-.41+.94*x*x+.28*sin(13.*uv.x+data.w*13.);
   float w=max(.12,fwidth(uv.y));
   a*=(.86*exp(-pow(abs(uv.y-lip)/w,2.))+.23*(1.-smoothstep(lip-w,lip+w,uv.y)))*(1.-smoothstep(.73,1.,x));
 }else{
   a*=(1.-smoothstep(.32,1.,length(uv)));
   col*=1.17-.29*uv.y;
 }
 outputColor=vec4(col,clamp(a,0.,1.));
}
`

const maxCount=1536,V=T.Vector3
function setup(){
 const scene=new T.Scene(),camera=new T.Camera(),geo=new T.InstancedBufferGeometry()
 const vertices=[],indices=[]
 for(let id=-2;id<=6;id++){
   const b=vertices.length/3
   vertices.push(-1,-1,id,1,-1,id,1,1,id,-1,1,id)
   indices.push(b,b+1,b+2,b,b+2,b+3)
 }
 geo.setIndex(indices)
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 for(const name of ['contact','shape','normal']){
   const size=name==='normal'?3:4
   geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(size*maxCount),size).setUsage(T.DynamicDrawUsage))
 }
 const uniforms={}
 for(const [key,value] of Object.entries({
   cameraBasis:new T.Matrix3(),up:new V(),wind:new V(),sun:new V(),tint:new V(),
   gravity:9.81,shift:0,pixel:0,water:0,scale:new T.Vector2(),flow:new T.Vector2(),
   chartX:new V(),chartY:new V(),swell:null,chop:null,amplitude:new T.Vector2(),planes:new T.Vector2()
 }))uniforms[key]={value}
 const mat=new T.RawShaderMaterial({uniforms,glslVersion:T.GLSL3,vertexShader:vertex,
   fragmentShader:fragment,depthWrite:false,transparent:true,side:T.DoubleSide,toneMapped:false})
 mat.forceSinglePass=true
 const mesh=new T.Mesh(geo,mat)
 mesh.frustumCulled=false
 scene.add(mesh)
 return {scene,camera,geo,u:uniforms}
}
function rnd(i){
 i=Math.imul(i^(i>>>16),0x7feb352d)
 i=Math.imul(i^(i>>>15),0x846ca68b)
 return ((i^(i>>>16))>>>0)/4294967296
}
const sat=x=>Math.min(1,Math.max(0,x)),smooth=x=>{x=sat(x);return x*x*(3-2*x)}
const p=new V(),q=new V(),east=new V(),north=new V(),normal=new V()
let pass
export function drawSplashes(gl,v){
 const {obj:o,climate:c,storm}=v
 const alt=v.clearance*o.r*1000
 if(o.k!==1||!c||!v.clouds||o.pressure===0||!(o.air>0)||alt<0||alt>13)return
 const rain=sat(c.precipitation||0)*smooth((c.temp+.8)/4.2)
 if(!(rain>.006))return
 pass??=setup()
 const {scene,camera,geo,u}=pass
 const patch=terrainPatch(v),{up,i,j}=patch
 const missing=i==='z'?'x':j==='z'?'y':'z'
 const t=v.time*(v.reduced?.32:1)
 const phase=o.seed*.217
 const speed=Math.min(22,c.wind||0)*.59*(.77+.22*Math.sin(t*1.21+phase)+.13*Math.sin(t*2.16+phase))
 east.set(-up.z,0,up.x)
 if(east.lengthSq()<1.e-10)east.set(0,0,1)
 east.normalize()
 north.crossVectors(up,east)
 const bearing=phase+.27*Math.sin(.29*t)
 const wind=u.wind.value.copy(east).multiplyScalar(speed*Math.cos(bearing)).addScaledVector(north,speed*Math.sin(bearing))
 if(storm?.windVector)wind.lerp(q.copy(storm.windVector).multiplyScalar(.71),storm.intensity)
 const matrices=u.cameraBasis.value.multiplyMatrices(v.local,v.view).transpose()
 u.up.value.copy(up)
 u.gravity.value=Math.max(.4,o.g||9.81)
 u.pixel.value=2*v.scale.y/gl.domElement.height
 u.scale.value.copy(v.scale)
 u.shift.value=v.shift||0
 u.planes.value.fromArray(planesOf(v,.045,5500))
 const water=!!c.water,fresh=c.biomeId==='freshwater',waves=v.waveFields
 u.water.value=+(water&&!!waves)
 u.chartX.value.set(0,0,0)[i]=1
 u.chartY.value.set(0,0,0)[j]=1
 if(water&&waves){
   const {uAnchor:a,uDrift:d}=waves
   u.flow.value.set(a.x-d.x*v.time,a.y-d.y*v.time)
   u.swell.value=waves.uSwell;u.chop.value=waves.uChop
   u.amplitude.value.set((fresh?.075:1.42)*d.z/.23,(fresh?.44:1)*d.z/1.8)
 }
 const sun=u.sun.value.copy(v.light).applyMatrix3(v.local).normalize()
 const day=smooth((sun.dot(up)+.13)/.37)
 const rgb=surfaceLight(o)
 u.tint.value.set(rgb[0]**.42,rgb[1]**.42,rgb[2]**.42)
    .multiplyScalar((.055+.94*day+.51*(storm?.flash||0))*(v.exposure||1)**.36)
 normal.copy(up)
 const quality=sat(v.quality??1)
 const {contact,shape,normal:normals}=geo.attributes
 let count=0
 // Two overlapping density bands, seeded in the exact terrain chart. Bounds
 // follow its quantized scale. Cull in the view cone before evaluating noise.
 for(let band=0;band<2;band++){
   const reach=band?13:4.6
   if(alt>=reach)continue
   const step=band?.5:.125
   const size=step/patch.scale,period=8192/step-1
   const steps=Math.ceil(reach/size)
   const X=Math.floor(patch.u/step),Y=Math.floor(patch.v/step)
   const seed=(o.seed*16777|0)+band*9301
   for(let a=X-steps;a<=X+steps&&count<maxCount;a++)for(let b=Y-steps;b<=Y+steps;b++){
     const key=Math.imul(a&period,1597334677)^Math.imul(b&period,3812015801)^seed
     const duration=.4+.43*rnd(key)
     const cycle=t/duration+rnd(key+1)
     const event=key+Math.imul(Math.floor(cycle),63013)
     if(rnd(event+2)>rain*(.41+.59*quality))continue
     const age=(cycle-Math.floor(cycle))*duration-.049
     if(age>(water?.355:.245))continue
     p[i]=(a+rnd(event+3)-patch.u/step)*size
     p[j]=(b+rnd(event+4)-patch.v/step)*size
     p[missing]=-(p[i]*up[i]+p[j]*up[j])/up[missing]
     const distance=Math.sqrt(alt*alt+p.lengthSq())
     if(distance>=reach)continue
     const fade=band?(1-smooth((distance-7)/6))*smooth((distance-2.7)/1.6):1-smooth((distance-2.7)/1.9)
     if(fade<=0)continue
     q.copy(p).addScaledVector(up,(water?0:p.dot(patch.slope))-alt).applyMatrix3(matrices)
     const margin=water?2:.86
     if(q.z< -margin||Math.abs(q.x+q.z*v.scale.x*u.shift.value)>q.z*v.scale.x+margin||Math.abs(q.y)>q.z*v.scale.y+margin)continue
     const ground=water?0:patch.height(p.x,p.y,p.z)
     if(!water){
       normal.copy(up).sub(patch.slope)
       if(distance<3.5&&age>=0){
         // Track the actual skin of a close stone or a bank, not merely
         // the larger terrain slope at the observer.
         const h=.022
         q.copy(p).addScaledVector(east,h)
         const dx=(patch.height(q.x,q.y,q.z)-ground)/h
         q.copy(p).addScaledVector(north,h)
         const dz=(patch.height(q.x,q.y,q.z)-ground)/h
         const blend=smooth((3.5-distance)/1.5)*quality
         q.copy(up).addScaledVector(east,-dx).addScaledVector(north,-dz)
         normal.lerp(q,blend)
       }
       normal.normalize()
     }
     p.addScaledVector(up,ground-alt+.004)
     const radius=.6+.82*rnd(event+5)+.16*rain
     contact.setXYZW(count,p.x,p.y,p.z,age)
     normals.setXYZ(count,normal.x,normal.y,normal.z)
     shape.setXYZW(count,radius,rnd(event+6),fade*smooth(rain/.14)*(v.reduced?.57:1),water?1:.12+.47*rain)
     if(++count===maxCount)break
   }
   if(count>=maxCount)break
 }
 if(!count)return
 geo.instanceCount=count
 for(const attr of [contact,shape,normals]){
   attr.clearUpdateRanges()
   attr.addUpdateRange(0,count*attr.itemSize)
   attr.needsUpdate=true
 }
 gl.render(scene,camera)
}
