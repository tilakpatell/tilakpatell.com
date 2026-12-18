import { Matrix3,Vector3,Vector4,Color,BufferGeometry,BufferAttribute,DynamicDrawUsage,Points,RawShaderMaterial,GLSL3,AdditiveBlending } from 'three'
import { frame,solar,earth,sun,exoOrbit,kelvin,AU } from './catalog.js'
const colors=[0xffffcc,0xb1947b,0xdab776,0x519dc1,0xc87344,0xf0c9a0,0xeed8af,0x97d6d9,0x4271c9,0xb6b3b0]
const capacity=5
// Planet geometric albedos: https://ssd.jpl.nasa.gov/planets/phys_par.html
// Elsewhere use approximate material families. No atmospheric phase table
// is implied. Reflected flux follows the analytic Lambert sphere law.
// https://academic.oup.com/mnras/article/436/2/1215/1125472
const albedos=[0,.106,.65,.367,.15,.52,.47,.51,.41,.12]
const materials=[.13,.32,.16,.5,.45,.55,.64]
const clamp=x=>Math.max(0,Math.min(1,x))
function fade(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export function phaseFraction(cosine){
 const a=Math.acos(Math.max(-1,Math.min(1,cosine)))
 return clamp((Math.sin(a)+(Math.PI-a)*Math.cos(a))/Math.PI)
}
// Unresolved planets remain moving lights after they become smaller
// than a pixel. Only the point spread of the camera is enlarged here.
// Use one draw before the main pass so sky extinction and occultations
// mask them just like the stellar background. A wide wing softens the
// brightest lights, with a constant core in display pixels.
function pointLayer(scene){
 const geo=new BufferGeometry(),capacity=128
 const position=new BufferAttribute(new Float32Array(3*capacity),3).setUsage(DynamicDrawUsage)
 const color=new BufferAttribute(new Float32Array(3*capacity),3).setUsage(DynamicDrawUsage)
 geo.setAttribute('position',position);geo.setAttribute('tint',color)
 const layer=new Points(geo,new RawShaderMaterial({
  glslVersion:GLSL3,depthWrite:false,depthTest:false,transparent:true,blending:AdditiveBlending,
  vertexShader:`precision highp float;
   in vec3 position,tint;out vec3 pointColor;
   void main(){
    gl_Position=vec4(position.xy,0.,1.);
    gl_PointSize=position.z;
    pointColor=tint;
   }`,
  fragmentShader:`precision highp float;
   in vec3 pointColor;out vec4 frag;
   void main(){
    vec2 d=2.*gl_PointCoord-1.;float r=dot(d,d);
    float profile=exp(-48.*r)+.128*exp(-9.*r)+.014*exp(-3.7*r);
    frag=vec4(pointColor*profile*(1.-smoothstep(.68,1.,r)),1.);
   }`
 }))
 layer.frustumCulled=false;layer.visible=false
 scene.add(layer)
 const proj=new Matrix3(),q=new Vector3(),tint=new Color()
 return (v,items,host,ratio)=>{
  let n=0
  if(items.length){
   const star=kelvin(host.temp||5772)
   proj.copy(v.view).transpose()
   for(const p of items){
    if(n>=capacity)break
    if(p.strength<.007)continue
    q.copy(p.direction).applyMatrix3(proj)
    if(q.z<=0)continue
    const x=q.x/(v.scale.x*q.z)+(v.shift||0),y=q.y/(v.scale.y*q.z)
    if(Math.abs(x)>1||Math.abs(y)>1)continue
    const peak=Math.min(3.15,p.strength)
    const radius=ratio*(4.7+3.1*Math.sqrt(peak))
    position.setXYZ(n,x,y,2*radius)
    tint.set(bodyTint(p.body,v.obj))
    const rgb=tint.toArray(),scale=Math.max(...rgb,.01)
    for(let j=0;j<3;j++)rgb[j]=peak*(.44+.56*star[j])*(.49+.51*Math.sqrt(rgb[j]/scale))
    color.setXYZ(n++,rgb[0],rgb[1],rgb[2])
   }
  }
  layer.visible=n>0
  geo.setDrawRange(0,n)
  if(n){position.needsUpdate=true;color.needsUpdate=true}
 }
}
// Nearby sky objects live in the observer's planet frame, in units of its radius.
// Use the system-local coordinates before adding any galactic position.
// A body's base colour in a world's sky: its own tint, or, for the primary of a named world that names one, that
// world's `parentTint` (a named world's row: Gazorpazorp's giant, red-brown in its sky alone). Every other
// world and body keeps the catalogue's colour exactly.
export function bodyTint(body,o){
 if(o&&o.parentTint!=null&&body===o.primary)return o.parentTint
 return body.tint||colors[body.i]||0xaaa698
}

export function skyBodies(sky){
 const centers=[],poles=[],shades=[],lights=[]
 const draw=sky&&pointLayer(sky)
 for(let i=0;i<capacity;i++){centers.push(new Vector4());poles.push(new Vector4());shades.push(new Vector4());lights.push(new Vector3())}
 function fill(v,day){
  const {obj:o,eye,local}=v
  const host=o.i!=null?sun:o.star||o
  const source=host===sun?solar:host.bodies||host.planets||[]
  const ratio=Math.min(v.dpr||1,4096/(v.w||1),4096/v.h)
  const scale=v.h*ratio/(2*(v.scale?.y||.4))
  const items=[]
  if(source.length){
   const position=b=>b.localPos|| (host===sun?b.pos:b===host?new Vector3():exoOrbit(b,day))
   const base=position(o)
   const observer=eye.clone().applyMatrix3(local.clone().transpose()).multiplyScalar(o.r).add(base)
   const luminosity=host.luminosity||((host.r/sun.r)**2*((host.temp||5772)/5772)**4)
   const sunRange=observer.length()
   for(const body of source){
    if(body===o||body.k===7)continue
    const center=position(body)
    const direction=center.clone().sub(observer),range=direction.length()
    if(range<=0)continue
    direction.multiplyScalar(1/range)
    const distance=center.length(),light=center.clone().normalize().negate()
    const size=body.r/range,radius=body.r/o.r,pixels=scale*size
    const phase=phaseFraction(-direction.dot(light))
    const albedo=albedos[body.i]??materials[body.k]??.25
    const flux=luminosity*albedo*phase*(AU*size/Math.max(1,distance))**2
    const mag=-26.74-2.5*Math.log10(Math.max(flux,1e-30))
    // A body wholly behind the stellar disk cannot be seen. Keep true
    // transits on the near side and partial overlap at the limb.
    if(sunRange<range&&observer.dot(direction)<0&&
       observer.clone().cross(direction).length()+size*sunRange<host.r)continue
    // A logarithmic shoulder keeps Venus brighter than Jupiter and
    // Jupiter brighter than Saturn instead of clipping all three.
    const response=.43*Math.log1p(2**((4.55-mag)*.97))
    let strength=Math.min(3.15,response)
    const parent=body.primary||solar[body.parent||-1]
    if(parent&&strength>.007){
     const offset=position(parent).clone().sub(center)
     // The primary can occult a satellite along either the line of
     // sight or the path of the illuminating light.
     if(offset.dot(direction)<0&&-offset.dot(direction)<range){
      strength*=fade(parent.r-body.r,parent.r+body.r,offset.clone().cross(direction).length())
     }
     const depth=offset.dot(light)
     if(depth>0){
      const blur=body.r+host.r*depth/distance
      strength*=fade(parent.r-blur,parent.r+blur,offset.cross(light).length())
     }
    }
    if(pixels<.46&&strength<.007)continue
    const c=center.clone().sub(base).multiplyScalar(1/o.r).applyMatrix3(local)
    items.push({body,c,size,radius,range,direction,light,phase,mag,pixels,strength})
   }
  }
  v.companionPoints=items
  let objects=items.filter(p=>p.pixels>=.46)
  objects.sort((a,b)=>b.size-a.size)
  objects=objects.slice(0,capacity).sort((a,b)=>b.range-a.range)
  // Only fade the point when a resolved disk actually replaces it.
  // Additional companions in crowded moon systems stay visible.
  for(const item of objects)item.strength*=1-fade(.68,5.2,item.pixels)
  if(draw)draw(v,items,host,ratio)
  for(let i=0;i<objects.length;i++){
   let {c,radius,body}=objects[i],axis=new Vector3(0,1,0).applyMatrix3(frame(body,day)).applyMatrix3(local)
   centers[i].set(c.x,c.y,c.z,radius)
   lights[i].copy(objects[i].light).applyMatrix3(local)
   poles[i].set(axis.x,axis.y,axis.z,body.rings||body.i===6?1:0)
   let color=new Color(bodyTint(body,o))
   shades[i].set(color.r,color.g,color.b,body.k)
  }
  // The primary remains recognizable from each moon. Use its own body
  // frame and palette, and share the gas and coastline shader functions.
  const primary=o===earth?solar[9]:o.primary||solar[o.parent],slot=objects.findIndex(item=>item.body===primary)
  const parentFrame=slot<0?new Matrix3():local.clone().multiply(frame(primary,day)).transpose()
  v.siblings=objects
  return {uParentFrame:parentFrame,uParentInfo:new Vector4(slot,primary?.seed||0,primary?.map?1:0,primary?.eq||primary?.temp||0),uOthers:centers,uPoles:poles,uShades:shades,uOtherLight:lights,uCount:objects.length}
 }
 return fill
}
export const companionGLSL=`
uniform highp vec4 uOthers[5],uPoles[5],uShades[5];
uniform highp vec3 uOtherLight[5];
uniform int uCount;
uniform mat3 uParentFrame;
uniform vec4 uParentInfo;
uniform sampler2D uParentMap;
float occultation(vec3 p,vec3 light){
 float f=1.;
 for(int i=0;i<uCount;i++){
  vec3 delta=uOthers[i].xyz-p;float r=uOthers[i].w;
  float t=dot(delta,light);
  if(t<=0.)continue;
  float b=length(cross(delta,light));
  float a=max(.0000001,t*uSunSize);
  float obscured=min(1.,r*r/(a*a))*(1.-smoothstep(abs(a-r),a+r,b));
  f*=1.-.986*obscured;
 }
 return f;
}
vec3 otherWorlds(vec3 ro,vec3 rd,vec3 col){
 for(int i=0;i<uCount;i++){
  vec4 c=uOthers[i],p=uPoles[i],albedo=uShades[i];
  vec3 incident=uOtherLight[i];
  vec3 from=(c.xyz-ro)/c.w;
  float t=dot(from,rd);
  if(t<0.)continue;
  vec3 rel=t*rd-from;
  float h=length(rel);
  bool lunar=uEarth>.5&&float(i)==uParentInfo.x;
  float adapted=lunar?(1.-smoothstep(.0001,.045,uClearance))*(1.-smoothstep(-.16,.064,dot(normalize(ro),uLight))):0.;
  if(lunar&&adapted>0.&&h<34.){
   float phase=clamp(.5-.5*dot(normalize(from),incident),0.,1.);
   float shadow=dot(c.xyz,uLight)<0.?smoothstep(.81,1.19,length(cross(c.xyz,uLight))):1.;
   float aureole=.025*exp(-.32*h)+.19*exp(-2.4*h)+.005*exp(-.089*h);
   col+=vec3(1.,1.35,2.1)*adapted*shadow*phase*phase*aureole*(1.-smoothstep(16.,34.,h));
  }
  float delta=max(uPx*t,.00001),depth=1.e22;
  if(h>max(p.w>.5?2.45:1.08,1.+delta*.54))continue;
  if(h<1.+delta){
   float nearSide=sqrt(max(0.,1.-h*h));depth=t-nearSide;
   vec3 n=normalize(rel-nearSide*rd);
   float h1=dot(p.xyz,n),nn=dot(incident,n);
   float noise=trN(n*11.+c.w)*.34+trN(n*31.)*.19+trN(n*92.)*.09+trN(n*226.)*.07;
   float lat=h1+noise*.029;
   bool gas=albedo.a>=3. && albedo.a<=5.;
   float band=gas?.3*sin(32.*lat)+.1*sin(111.*lat)+.12*sin(53.*lat):noise;
   vec3 surface=albedo.rgb*max(.05,.88+band+.22*noise);
   if(albedo.a==1.){
    surface=mix(vec3(.008,.044,.12),vec3(.21,.28,.115),smoothstep(.04,.06,noise));
    surface=mix(surface,vec3(.79),smoothstep(.1,.36,trN(n*19.)+.21*noise));
   }
   vec3 emission=vec3(0.);
   if(float(i)==uParentInfo.x){
    vec3 pn=uParentFrame*n;
    vec2 uv=globeUV(pn);
    float lod=max(0.,log2(delta*740.));
    if(uParentInfo.z>.5)surface=pow(textureLod(uParentMap,uv,lod).rgb,vec3(2.2));
    if(gas)surface=trGas(pn,surface,delta,uParentInfo.y,uParentInfo.z,uParentInfo.w,albedo.rgb,albedo.w);
    if(albedo.a==1.){
     if(uParentInfo.z<.5){
      float seed=fract(uParentInfo.y*(35./2048.))*13.;
      float shelf=trShelf(pn,seed*vec3(1.,-1.,2.),1.);
      surface=mix(vec3(.004,.023,.065),mix(vec3(.043,.12,.052),vec3(.35,.19,.072),smoothstep(-.12,.28,noise)),smoothstep(.118,.142,shelf));
     }else{
      emission=pow(textureLod(uNight,uv,lod).rgb,vec3(2.6))*vec3(.68,.47,.29)*(1.-smoothstep(-.24,.014,nn));
     }
     float cover=textureLod(uAirNoise,uv,lod).b+.28*noise;
     surface=mix(surface,vec3(.78,.83,.91),smoothstep(.47,.81,cover));
    }
   }
   vec3 sunward=c.xyz+n*c.w;
   float eclipse=uKind!=7.&&dot(sunward,incident)<0.?smoothstep(.94,1.06,length(cross(sunward,incident))):1.;
   float ringShadow=1.;
   if(p.w>.5){
    float t2=-h1/dot(incident,p.xyz);
    if(t2>0.)ringShadow-=rings(length(n+t2*incident)).a*.89;
   }
   float irradiance=max(0.,nn);
   if(gas)irradiance=.74*irradiance+.26*sqrt(irradiance);
   vec3 lit=surface*(.0007+uTint*irradiance*ringShadow*eclipse)+emission;
   if(lunar)lit+=surface*vec3(12.,17.,35.)*sqrt(irradiance)*adapted*eclipse;
   if(gas)lit+=vec3(.017,.026,.066)*smoothstep(-.1,.55,nn)*(1.-smoothstep(.03,.57,nn));
   lit+=vec3(.06,.09,.14)*pow(1.-nearSide,4.)*smoothstep(-.2,.4,nn)*float(gas||albedo.a==1.);
   float resolved=smoothstep(.46,1.8,1./delta);
   col=mix(col,lit,resolved*(1.-smoothstep(1.-delta*.56,1.+delta*.54,h)));
  }
  if(p.w>.5){
   float dis=dot(from,p.xyz)/dot(rd,p.xyz);
   if(dis>0. && dis<depth){
    vec3 intersect=rd*dis-from;float radius=length(intersect);
    vec4 band=rings(radius);
    float sh=dot(intersect,incident)<0.?smoothstep(.99,1.012,length(cross(intersect,incident))):1.;
    col=mix(col,(band.rgb*band.rgb+.025)*(.05+sh)*uTint,band.a*smoothstep(.46,1.8,1./delta));
   }
  }
 }
 return col;
}
vec3 polarLight(vec3 ro,vec3 rd,float tGround,vec3 sun){
 if(uKind!=1.||uAir<=0.||length(ro)>13.)return vec3(0.);
 float b=-dot(ro,rd);
 float h2=dot(ro,ro)-b*b;
 float r=1.+1.54*uAir;
 float d=r*r-h2;
 if(d<0.)return vec3(0.);
 float t=b-sqrt(d);
 if(t<0.)t=b+sqrt(d);
 if(t<=0.||t>=tGround)return vec3(0.);
 vec3 n=normalize(ro+t*rd);
 float night=1.-smoothstep(-.38,.02,dot(n,sun));
 if(night<.01||abs(n.y)<.7)return vec3(0.);
 vec3 glow=vec3(0.);
 float phase=uTime*.075+fract(uSeed*.00038)*6.28;
 for(int i=0;i<uLoops.w;i++){
  float u=float(i)/9.;
  float l=1.+(.86+u*1.63)*uAir;
  float s=b+(t<b?-1.:1.)*sqrt(max(0.,l*l-h2));
  if(s<0.||s>tGround)continue;
  vec3 a=normalize(ro+s*rd);
  float w=atan(a.x,a.z);
  float noise=trN(a*27.+phase*.11)*.009+trN(a*61.-phase*.09)*.003;
  float f=abs(dot(a,normalize(vec3(.065,1.,.09))))-.923+.018*sin(w*3.+phase*.31)+noise;
  float curtain=(exp(-abs(f)*250.)+.55*exp(-abs(f-.023)*330.))*(.57+.4*sin(112.*w+noise*350.+phase));
  glow+=night*curtain*mix(vec3(.009,.164,.083),vec3(.058,.004,.073),smoothstep(.12,.78,u))*(1.-u)*.151;
 }
 return glow;
}
`
