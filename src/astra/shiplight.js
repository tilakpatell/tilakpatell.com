// All values in this pass are in Surveyor local units. Keep the origin near
// zero and transform the actual stellar direction into this camera's frame.
export function flightLighting(T,group) {
 const uniform=value=>({value})
 const disk=uniform(new T.Vector4(0,0,-1,.96))
 const sky=uniform(new T.Vector4(.042,.098,.217,0))
 const bounce=uniform(new T.Vector3(.12,.21,.4))
 const cameraNormal=new T.Vector3(),sunAxis=new T.Vector3()
 const previousLight=new T.Vector3(),prevAngle=new T.Quaternion(),qInv=new T.Quaternion()
 const temp=new T.Matrix3()
 const night=new T.Color(0x6786c0),day=new T.Color(0xb5d1ff)
 const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
 const reflectedPlanet=`
 // Analytic local probe for a finite planetary disk. Broaden the cap for
 // rough surfaces and integrate its color using the standard GGX BRDF.
 vec3 mirror=reflect(-geometryViewDir,geometryNormal);
 float plane=dot(mirror,uPlanet.xyz);
 float sigma=max(.006,.67*material.roughness*material.roughness);
 float fill=smoothstep(uPlanet.w-sigma,uPlanet.w+sigma,plane);
 float rim=exp(-abs(plane-uPlanet.w)/(.011+.37*sigma));
 float hue=.87+.13*sin(17.*mirror.y+11.*mirror.x);
 vec3 diffuseSky=uAirglow.rgb*(.56+.44*max(0.,-plane));
 vec3 cap=mix(diffuseSky,hue*uAlbedo,fill)+uAlbedo*rim*.84;
 radiance+=cap;
 // Local contact falloff inside the service channels and under the tail.
 vec3 local=vBody;
 float slot=abs(abs(local.x)-1.129);
 float trough=exp(-15.*slot*slot)*(1.-smoothstep(.15,.88,local.y))*smoothstep(-2.1,-.15,local.z);
 float fin=exp(-9.*abs(abs(local.x)-3.08))*smoothstep(.1,1.3,local.z)*(1.-smoothstep(.27,.56,local.y));
 float cavity=1.-.6*trough-.44*fin;
 irradiance*=cavity;
 radiance*=cavity;
 `
 function instrument(mesh){
   mesh.castShadow=mesh.receiveShadow=true
   let m=mesh.material
   m.shadowSide=T.DoubleSide
   m.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,{uPlanet:disk,uAirglow:sky,uAlbedo:bounce})
     shader.vertexShader='varying vec3 vBody;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBody=position;')
     shader.fragmentShader='varying vec3 vBody;\nuniform vec4 uPlanet,uAirglow;\nuniform vec3 uAlbedo;\n'+shader.fragmentShader.replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\n'+reflectedPlanet)
   }
 }
 group.traverse(mesh=>{if(mesh.isMesh&&mesh.material?.isMeshStandardMaterial)instrument(mesh)})
 const spills=[-2.03,2.03].map(x=>{
   const source=new T.PointLight(0x41abff,.19,2.84,2)
   source.position.set(x,.033,4.805)
   group.add(source)
   return source
 })
 let configured=false
 function light(v,rig,power,boost){
   if(!rig?.cl||!rig.cc)return
   const {gl,cc,cl,ambient}=rig
   if(!configured){
     gl.shadowMap.enabled=true
     gl.shadowMap.type=T.PCFShadowMap
     cl.castShadow=true
     Object.assign(cl.shadow.camera,{left:-6.2,right:6.2,top:6.2,bottom:-6.2,near:1,far:32})
     cl.shadow.camera.updateProjectionMatrix()
     const size=v.quality<.45?768:1536
     cl.shadow.mapSize.set(size,size)
     cl.shadow.bias=-.00058
     cl.shadow.normalBias=.010
     cl.shadow.radius=1.37
     cl.shadow.autoUpdate=false
     configured=true
   }
   cl.position.normalize().multiplyScalar(16)
   if(cl.position.distanceToSquared(previousLight)>.0006||Math.abs(prevAngle.dot(group.quaternion))<.9999995){
     cl.shadow.needsUpdate=true
     previousLight.copy(cl.position)
     prevAngle.copy(group.quaternion)
   }
   const o=v.obj||{},d=v.eye?.length?.()||3
   const star=o.k===7,solid=o.k>=0&&o.k<=7,daylight=v.day??1
   const sinRadius=solid?Math.min(1,1/d):0
   const cosRadius=Math.sqrt(1-sinRadius*sinRadius)
   if(v.eye&&v.view&&v.local){
     cameraNormal.copy(v.eye).negate().normalize()
       .applyMatrix3(temp.copy(v.local).transpose()).applyMatrix3(temp.copy(v.view).transpose())
     cameraNormal.z*=-1
   }else cameraNormal.set(0,0,-1)
   disk.value.set(cameraNormal.x,cameraNormal.y,cameraNormal.z,cosRadius)
   sunAxis.copy(cl.position).normalize().applyQuaternion(qInv.copy(cc.quaternion).invert())
   const horizon=star||!solid?1:limit(.5+(cosRadius-sunAxis.dot(cameraNormal))/.042)
   const air=o.air?Math.exp(-7*Math.max(0,v.clearance)/o.air):0
   const exposure=limit((v.exposure??.84)/.84,.25,2.72)
   const sunlight=limit(horizon*(1-air)+daylight*air)
   const tint=o.k===1?0x6997d3:o.tint||([0xb9b8bc,0x6997d3,0xc27c51,0xffc395,0x72afeb,0xe3be8c,0xc3d9ec,0xf5d593][o.k]||0x7d8da0)
   ambient.groundColor.setHex(tint)
   ambient.color.copy(night).lerp(day,sunlight*.8+.2*air)
   ambient.position.copy(cameraNormal).negate().applyQuaternion(cc.quaternion)
   const lightFill=solid?(.48+.63*sinRadius+.37*air):.57
   ambient.intensity=exposure*(.3+lightFill*(.27+.5*daylight))
   cl.intensity=exposure*(4.16*sunlight+.038)
   if(air>0){
     cl.color.b*=1.-.59*air*(1.-daylight)
     cl.color.g*=1.-.27*air*(1.-daylight)
   }
   sky.value.set(.023+.11*air,.041+.24*air,.082+.51*air,air)
    .multiplyScalar(exposure*(.5+.55*daylight))

   bounce.value.set(ambient.groundColor.r,ambient.groundColor.g,ambient.groundColor.b)
    .multiplyScalar(exposure*(.055+(star?1.85:daylight)*.92)*limit(6*sinRadius))
   for(const s of spills)s.intensity=.31+power*.38+boost*.24
 }
 return light
}

// Ray-integrate the plasma column inside each nozzle's own bounding volume.
// A face-on view and a banked profile both pass through the same field.
export function drive(T,group){
 const vertices=[],fx=[]
 function vertex(x,y,z,axis,type){vertices.push(x,y,z);fx.push(axis,type)}
 function tile(axis,type,x,y,z,r){
   for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]])vertex(x+a*r,y+b*r,z,axis,type)
 }
 const bounds=new T.BoxGeometry(2,2,1).toNonIndexed(),p=bounds.attributes.position
 for(const side of [-1,1]){
   const axis=2.03*side
   for(let i=0;i<p.count;i++)vertex(p.getX(i),p.getY(i),p.getZ(i)+.5,axis,0)
   tile(axis,1,0,0,4.33,.53)
   tile(axis,2,0,0,4.7,1.)
   tile(side,3,0,0,3.96,.56)
 }
 bounds.dispose()
 const attr=new T.BufferGeometry()
 attr.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 attr.setAttribute('plasma',new T.Float32BufferAttribute(fx,2))
 const data={value:new T.Vector4()},motion={value:new T.Vector3()}
 const material=new T.ShaderMaterial({
  uniforms:{data,motion},transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
  vertexShader:`
   attribute vec2 plasma;
   varying vec3 vEye,vLocal;
   varying vec2 vKind;
   uniform vec4 data;
   void main(){
    float stream=.59+data.x*4.89+data.z*2.05;
    vKind=plasma;
    vec3 origin=vec3(plasma.x,.033,4.34);
    vEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-origin;
    vec3 p=position;
    float span=.68+stream*.098;
    vLocal=p;
    vec4 mv;
    if(plasma.y<.5){
      vLocal=p*vec3(span,span,stream);
      mv=modelViewMatrix*vec4(origin+vLocal,1.);
    }else if(plasma.y<1.5){
      p.xy+=origin.xy;
      mv=modelViewMatrix*vec4(p,1.);
    }else{
      vec3 at=plasma.y<2.5?vec3(origin.xy,4.66):vec3(sign(plasma.x)*4.81,2.03,4.287);
      mv=modelViewMatrix*vec4(at,1.);
      mv.xy+=position.xy*(plasma.y<2.5?1.61+.44*data.x:1.);
    }
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`
   varying vec3 vEye,vLocal;
   varying vec2 vKind;
   uniform vec4 data;
   uniform vec3 motion;
   void main(){
    float power=data.x,phase=data.y,boost=data.z;
    vec3 col=vec3(0.);
    if(vKind.y<.5){
     if(power<.02)discard;
     float span=.59+power*4.89+boost*2.05;
     vec3 dir=normalize(vLocal-vEye);
     vec3 box=vec3(vec2(.68+span*.098),span);
     vec3 dist=(mix(vec3(-box.xy,0.),box,step(vec3(0.),dir))-vLocal)/(dir+vec3(.000001));
     float stepSize=min(dist.x,min(dist.y,dist.z))/24.;
     vec3 point=vLocal+dir*(.5*stepSize);
     float core=0.,edge=0.;
     for(int i=0;i<24;i++){
       float t=clamp(point.z/span,0.,1.);
       float envelope=1.-smoothstep(.043,1.,t);
       float ripples=.76*sin(4.7*point.z-19.*phase)+.38*sin(8.9*point.z-25.*phase);
       vec2 p=point.xy+motion.xy*point.z*.073+vec2(sin(t*13.-phase*9.),cos(t*19.+phase*8.))*.019*t;
       float radius=.38*(1.-.36*t+.22*data.w*t+.055*ripples*smoothstep(0.,.52,t));
       float r2=dot(p,p)/(radius*radius);
       float shock=.5+.5*cos(17.*t+1.2*sin(phase*2.3));
       float cell=1.+.47*data.w*shock;
       core+=envelope*exp(-r2*(4.+1.7*t))*(.91+.09*ripples)*cell;
       edge+=envelope*(.65*exp(-1.62*r2)+.17*exp(-8.*abs(r2-.81)))*(.91+.10*ripples);
       point+=dir*stepSize;
     }
     col=(vec3(.33,.76,1.34)*core+vec3(.062,.41,1.42)*edge)*stepSize*power*(.61+.25*boost);
    }else if(vKind.y<1.5){
     float r=length(vLocal.xy);
     if(r>.49)discard;
     float a=atan(vLocal.y,vLocal.x);
     float disk=1.-smoothstep(.08,.26,r);
     float ring=exp(-65.*abs(r-.409))*(.87+.24*cos(32.*a));
     float stator=exp(-68.*abs(r-.317))*(.67+.28*cos(16.*a));
     float iris=pow(max(0.,1.-r/.304),.67)*(1.55+.13*sin(10.*phase));
     col=vec3(.018,.42,1.)*(1.4*ring+.30*disk+.96*stator+.34*exp(-24.*abs(r-.284)))+vec3(.68,.98,1.)*iris;
     col*=.88+.46*power;
    }else if(vKind.y<2.5){
     vec2 p=vLocal.xy;
     float r2=dot(p,p);
     float lens=.65*exp(-8.*r2)+.61*exp(-27.*r2)+.21*exp(-28.*abs(p.y)-4.*abs(p.x));
     col=vec3(.063,.42,1.)*lens*(.45+.41*power+.28*boost);
    }else{
     float f=exp(-34.*dot(vLocal.xy,vLocal.xy))+.19*exp(-80.*abs(vLocal.y)-6.*abs(vLocal.x));
     float pulse=pow(.5+.5*cos(4.26*phase),48.);
     col=(vKind.x<0.?vec3(1.,.069,.013):vec3(.014,1.,.62))*f*(.82+.8*pulse);
    }
    gl_FragColor=vec4(col,1.);
   }`
 })
 const mesh=new T.Mesh(attr,material)
 mesh.frustumCulled=false
 group.add(mesh)
 return (time,power,boost,v,yaw,pitch)=>{
   const density=v.obj?.air?Math.exp(-8*Math.max(v.clearance,0)/v.obj.air):0
   data.value.set(power,time%1024,boost,density)
   motion.value.set(yaw,pitch,0)
 }
}
