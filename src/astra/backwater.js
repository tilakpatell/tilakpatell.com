import * as T from 'three'

// Mirror the actual nearby stand in the tangent water plane. The oblique
// near plane clips roots and submerged stems, including partly flooded logs.
// The terrain pass samples the mirror through the rippled water normal.
export function createBackwater(){
 const eye=new T.PerspectiveCamera(),reflect=new T.Matrix4().makeScale(1,-1,1)
 const flip=new T.Matrix4().makeScale(1,-1,1),up=new T.Vector3(0,1,0)
 const clip=new T.Plane(),plane=new T.Vector4(),q=new T.Vector4(),clear=new T.Color()
 let target
 return function draw(gl,v,grove,w,h){
   const m=v.marsh,alt=v.clearance*v.obj.r*1000
   if(!m||m.weight<.001||alt<0||alt>140||!grove?.cam)return null
   const {scene,cam}=grove
   const floor=-Math.max(0,m.elevation)
   const scale=Math.min(v.quality>.67?.525:.35,1664/w)
   const W=Math.ceil(scale*w),H=Math.ceil(scale*h)
   if(!target)target=new T.WebGLRenderTarget(W,H,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true})
   else if(target.width!==W||target.height!==H)target.setSize(W,H)
   cam.updateMatrixWorld(true)
   reflect.elements[13]=floor*2
   eye.matrix.multiplyMatrices(reflect,cam.matrixWorld).multiply(flip)
   eye.matrix.decompose(eye.position,eye.quaternion,eye.scale)
   eye.updateMatrixWorld(true)
   const a=eye.projectionMatrix.copy(cam.projectionMatrix).elements
   clip.set(up,-floor+.012).applyMatrix4(eye.matrixWorldInverse)
   plane.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant)
   q.set((Math.sign(plane.x)+a[8])/a[0],(Math.sign(plane.y)+a[9])/a[5],-1,(1+a[10])/a[14])
   const d=plane.dot(q)
   if(d<=.0001)return null
   plane.multiplyScalar(2/d)
   a[2]=plane.x;a[6]=plane.y;a[10]=plane.z+1;a[14]=plane.w
   eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
   const alpha=gl.getClearAlpha(),prior=gl.getRenderTarget()
   gl.getClearColor(clear)
   gl.setRenderTarget(target);gl.setClearColor(0,0);gl.clear()
   gl.render(scene,eye)
   gl.setRenderTarget(prior);gl.setClearColor(clear,alpha)
   return target.texture
 }
}

export const backwaterGLSL=/* glsl */`
uniform vec2 uBackwater;
uniform vec4 uMarshX,uMarshY;
vec4 flooded(vec3 n,vec3 rd,float dist){
 vec4 zone=vec4(0.);
 if(uBackwater.x>0.&&dist*uRadius<.48){
   vec2 xy=vec2(uMarshX.w,uMarshY.w)+vec2(dot(rd,uMarshX.xyz),dot(rd,uMarshY.xyz))*dist*uRadius*1000.;
   zone=marshProfileXY(xy,n.y>.3024);
 }else zone=marshProfile(n);
 return zone;
}
vec3 backwater(vec3 color,vec3 n,vec3 rd,float dist,float pixel,vec3 sunDir,vec3 direct,vec3 ambient,float light,vec4 zone){
 if(zone.y<=0.)return color;
 float width=clamp(pixel*uRadius*36.,.016,.19);
 float openWater=1.-smoothstep(-width,width,zone.x);
 float km=dist*uRadius;
 float deep=max(0.,-zone.x);
 float glades=step(1.5,zone.z);
 vec3 p=n*uRadius;
 float beds=trN(p*81.)+.37*trN(p*397.);
 float floc=.5+.47*beds;
 vec3 muck=mix(vec3(.039,.022,.012),vec3(.102,.079,.035),floc);
 vec3 grass=mix(vec3(.034,.061,.012),vec3(.307,.238,.082),clamp(.54+.41*beds+.19*glades,0.,1.));
 vec3 land=mix(muck,grass,smoothstep(.025,.21,zone.x));
 land*=max(.14,.85+.37*beds);
 vec3 nor=n;
 vec2 small=vec2(0.);
#ifndef ASTRA_ORBIT
 if(uBackwater.x>0.&&km<.41){
   vec2 d=trPatchOrigin.xy+trOffset(rd)*dist*trCell;
   float tx=clamp(log2(max(1.,pixel*trCell*59.)),0.,8.);
   vec2 ripple=textureLod(uSeaDetail,d*.0390625+uTime*vec2(.021,.032),tx).rg-.5;
   vec2 slow=textureLod(uSeaDetail,d.yx*.0078125+uTime*vec2(-.016,.001),max(0.,tx-1.9)).rg-.5;
   small=.13*ripple+.091*slow;
   small+=.008*vec2(sin(dot(d,vec2(1.78,2.45))-uTime*1.8+slow.x),sin(dot(d,vec2(.91,1.59))-uTime*1.1));
   if(uRegion.z>.015)small+=.177*uRegion.z*glRainSlope(d*.43,uTime);
   small*=mix(.54,1.,glades)*(1.-smoothstep(.09,.39,km));
   nor=normalize(n+vec3(small,0.).zyx);
 }
#endif
 float mu=max(.0,dot(n,sunDir)),nv=clamp(-dot(nor,rd),.0,1.);
 vec3 L=direct*mu+ambient;
 vec3 bank=mix(land*L,color*vec3(.53,.67,.41),.31+.24*(1.-glades));
 // Exposed peat dries unevenly above the strand. Evaluate fine strands
 // in metres relative to the slough to keep their pattern stable in flight.
 if(openWater<1.&&km<.38&&uBackwater.x>0.){
   vec2 bed=vec2(uMarshX.w,uMarshY.w)+vec2(dot(rd,uMarshX.xyz),dot(rd,uMarshY.xyz))*km*1000.;
   float roots=trN(vec3(bed*vec2(.94,4.1),5.))+.55*trN(vec3(bed*vec2(7.5,11.),2.));
   float wiry=abs(trN(vec3(bed*vec2(16.,43.),3.))+.3*roots);
   float stain=smoothstep(.025,.16,zone.x+.064*roots);
   bank*=mix(vec3(.65,.66,.61),vec3(1.04,1.1,.94),stain);
   bank*=1.+.41*roots+.36*(wiry-.25)*(1.-smoothstep(.012,.081,km));
   bank=mix(bank,land*L*vec3(1.18,.81,.49),.49*smoothstep(.52,.95,roots));
 }
 float f=min(.81,trFresnel(nv,.021));
 vec3 reflectionDir=reflect(rd,nor);
 vec3 sky=mix(vec3(.36,.47,.54),vec3(.084,.226,.37),sqrt(max(0.,dot(reflectionDir,n))))*light;
#ifndef ASTRA_ORBIT
 if(uBackwater.y>.0&&km<.24){
   vec2 uv=vec2(st.x,1.-st.y)+small*vec2(.32,1.22)*(.33+.67*nv);
   float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
   vec4 mirror=textureLod(uNight,clamp(uv,0.,1.),min(3.,.47+km*14.));
   float blend=uBackwater.y*smoothstep(.0,.014,edge)*(1.-smoothstep(.102,.24,km));
   sky=sky*(1.-blend*mirror.a)+mirror.rgb*blend/max(.28,uExposure);
 }
#endif
 vec3 transmittance=exp(-mix(vec3(1.73,3.1,5.4),vec3(1.9,1.3,2.6),glades)*deep/max(.58,nv));
 vec3 peat=mix(vec3(.012,.019,.012),vec3(.016,.054,.044),glades);
 vec3 water=(muck*transmittance+peat*(1.-transmittance))*(L+.055*light);
 vec3 result=mix(water,sky,f)+direct*(.88*min(1.12,trSpec(nor,-rd,sunDir,.079,.021)));
 return mix(color,mix(bank,result,openWater),zone.y);
}
`
