import * as T from 'three'

// Falling leaves flutter or rotate as they settle. Samaras develop a
// much faster autorotation after release. The trajectories below are
// reduced motion models, with quadratic vertical drag and canopy shelter.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC12055283/
// https://dragonfly.tam.cornell.edu/publications/2012_nonlinearity_kapil.pdf
const {sin,cos,min,max,abs,exp,sqrt,PI}=Math, tau=2*PI
const V=T.Vector3,up=new V(0,1,0)
const clamp=(a,b,x)=>min(b,max(a,x))
function fade(x){x=clamp(0,1,x);return x*x*(3-2*x)}
function hash(text){
 let key=2166136261
 for(let i=0;i<text.length;i++)key=Math.imul(key^text.charCodeAt(i),16777619)
 return key
}
function random(key){
 return ()=>{
  key=key+0x9e3779b9|0
  let h=Math.imul(key^key>>>16,0x21f0aaad)
  h=Math.imul(h^h>>>15,0x735a2d97)
  return ((h^h>>>15)>>>0)/4294967296
 }
}

// Exact free descent from rest under quadratic drag. Evaluate log(cosh)
// in a form that remains finite on long time skips and high-g worlds.
export function fallDistance(t,g,speed){
 const x=max(0,t)*g/speed
 return speed*speed/g*(x+Math.log1p(exp(-2*x))-Math.LN2)
}

function lamina(type){
 const pos=[],rgb=[],uv=[],idx=[]
 const blade=(phase,width,rib,twist)=>{
  const k=pos.length/3,turn=Math.cos(phase),side=Math.sin(phase)
  const maple=type==='lobed',samara=type==='samara'
  const steps=maple?27:18
  const sections=type==='needle'?[-1,0,1]:[-1,-.68,-.23,-.047,0,.047,.23,.68,1]
  const stride=sections.length
  for(let j=0;j<=steps;j++){
   const t=j/steps,x=t-.48-.071*t**5
   const edge=maple?.79+.24*cos(7*PI*t)+.04*cos(22*PI*t):1+.055*sin(25*t)
   const w=j===0?.012:.009+width*edge*max(0,sin(PI*t**(samara?1.72:maple?.82:1)))**.72
   // The petiole feeds a raised midrib. Shallow troughs on either side
   // curl back up at the margin, twisting into a rolled tip.
   for(const i of sections){
    const z=i*w*(1+.1*i*sin(11*t))+.032*sin(4.3*t)
    const m=abs(i),midline=i?0:.064
    const corrugation=.035*sin(t*38.-4.1*m)*m
    const profile=rib*(1-m)+.34*m*m-.21*sin(PI*m)+midline+corrugation
    const y=.091*x*x+.045*sin(5.8*t)+.136*t**6+w*(profile+1.41*i*twist*x)
    pos.push(turn*x-side*z,y,side*x+turn*z)
    const f=(i?.76+.17*sin(4*t+i):1.34)*(.78+.25*t)
    rgb.push(f,f*.98,f*.89);uv.push(.5*i+.5,t)
   }
   if(j)for(let i=0;i<stride-1;i++){
    const a=k+(j-1)*stride+i
    idx.push(a,a+1,a+stride,a+stride,a+1,a+stride+1)
   }
  }
 }
 if(type==='needle'){
  blade(-.12,.021,.32,.22);blade(.12,.018,.34,-.16)
 }else if(type==='samara')blade(0,.147,.26,1.23)
 else if(type==='lance')blade(0,.081,.24,.72)
 else blade(0,type==='lobed'?.37:.244,.105,.44)
 const u=pos.length/3,w=type==='samara'?.073:.011
 // A darkened petiole or, for a samara, a plumper seed body.
 for(const [x,y,z] of [[-.42,.05,.01],[-.48,.022+.5*w,w],[-.48,.022+.5*w,-w],[-.48,.022-w,0],[-.63,.004,0]]){
  pos.push(x,y,z);uv.push(.5,0);rgb.push(.38,.21,.08)
 }
 for(const [i,j] of [[1,2],[2,3],[3,1]])idx.push(u,u+i,u+j,u+4,u+j,u+i)
 const g=new T.BufferGeometry()
 for(const [k,data,n] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])
  g.setAttribute(k,new T.Float32BufferAttribute(data,n))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}

function leafMaterial(uniforms){
 const mat=new T.MeshStandardMaterial({roughness:.78,metalness:0,vertexColors:true,side:T.DoubleSide,
   transparent:true,depthWrite:false})
 mat.forceSinglePass=true
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uniforms)
  const io='varying vec3 dropPoint;varying vec2 dropUV;varying float dropOpacity;\n'
  s.vertexShader='attribute float dropWeight;\n'+io+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    dropPoint=(instanceMatrix*vec4(position,1.)).xyz;
    dropUV=uv;
    dropOpacity=dropWeight;
  `)
  s.fragmentShader=io+`
    uniform mat4 dropProjection;
    uniform sampler2D dropShade;
    uniform vec3 dropSun,dropColor;
  `+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 shadowPos=(dropProjection*vec4(dropPoint,1.)).xyz*.5+.5;
    float visibility=1.;
    if(all(lessThan(abs(shadowPos.xy-.5),vec2(.499)))){
      vec2 uvBias=vec2(.43,.64)/2048.;
      float litA=step(shadowPos.z-.00048,texture2D(dropShade,shadowPos.xy+uvBias).r);
      float litB=step(shadowPos.z-.00048,texture2D(dropShade,shadowPos.xy-uvBias).r);
      visibility=.27+.365*(litA+litB);
    }
    float vein=abs(dropUV.x-.5);
    float rib=(1.-smoothstep(.0,.038,vein))*(1.-smoothstep(.017,.16,fwidth(dropUV.x)));
    float lateral=48.*dropUV.y-15.*vein;
    float grain=abs(sin(lateral))*(1.-smoothstep(.25,2.5,fwidth(lateral)));
    vec3 leafN=inverseTransformDirection(normal,viewMatrix);
    float through=max(0.,-dot(leafN,dropSun));
    outgoingLight+=dropColor*diffuseColor.rgb*(.041+.49*through);
    outgoingLight*=visibility*(.92+.13*grain+.23*rib);
    diffuseColor.a*=dropOpacity;
    #include <opaque_fragment>
  `)
 }
 return mat
}

function release(tree,seed,wind,v){
 const r=random(seed),family=tree.family,deciduous=family==='deciduous'
 const wing=deciduous&&r()<.13
 const type=wing?'samara':family==='conifer'?'needle':family==='bamboo'||family==='palm'?'lance':
   deciduous&&r()<.65?'lobed':'broad'
 const f=r(),mode=wing?'helicopter':f<.49?'flutter':f<.83?'spiral':'tumble'
 const angle=tau*r(),reach=tree.radius*(.44+.47*sqrt(r()))
 const length=(family==='jungle'?.221:type==='needle'?.086:wing?.097:type==='lance'?.182:.151)*(.69+.65*r())
 const o=v.obj,c=v.climate||{},g=max(.1,o.g||9.81)
 const density=max(.08,o.atmosphericDensity??1.2*(o.pressure??1))
 const loading=(.05+.072*r())*(1+.43*(c.precipitation||0))*(type==='needle'?1.82:mode==='tumble'?1.4:1)
 const terminal=clamp(.38,4.35,sqrt(2*loading*g/(density*1.13)))
 const speed=clamp(.6,1.61,sqrt((g/9.81)*.15/length))
 const year=(v.dayNumber||0)/(o.period||365.25)
 const season=cos(tau*(year+(v.eye?.y<0?.5:0)-.79))
 const autumn=deciduous&&r()<.24+.47*fade((season+.34)/1.34)
 const hue=wing?0xb58541:autumn?[0xe39c24,0xbe551b,0xbb3921,0xe6b641][Math.floor(4*r())]:
   family==='jungle'?[0x879331,0xb5822f,0x788127,0xa36a23][Math.floor(4*r())]:
   [0x8b782a,0x828d2c,0xa8873e,0x8c9a39][Math.floor(4*r())]
 const shelter=clamp(.07,.31,.285-.185*(v.forest||0)+.03*r())
 const spin=(r()<.5?-1:1)*speed*(wing?27+13*r():mode==='spiral'?3.1+2.9*r():5.7+3.6*r())
 return {type,mode,g,terminal,length,spin,angle,phase:tau*r(),radius:(.16+.23*r())*(wing?.23:1),
  color:new T.Color(hue).multiplyScalar(.77+.54*r()),
  x:cos(angle)*reach,y:tree.height*(.61+.31*r()),z:sin(angle)*reach,
  windX:wind.x*shelter,windZ:wind.z*shelter,landed:null}
}

// Keep translation relative to the real trunk. On a camera rebase the
// trunk moves in scene coordinates and the entire trajectory moves with it.
function pose(drop,t,out){
 const {mode,phase,angle,spin,radius,g,terminal}=drop
 const p=phase+spin*(t-.23*(1-exp(-t/.23)))
 const shed=1-exp(-4.2*t),wave=sin(p)
 const sink=fallDistance(t,g,terminal)
 const travel=(t-.32*(1-exp(-t/.32)))*(.68+.32*exp(-.097*t))
 const gust=.13*sin(t*1.74+phase)+.05*cos(t*3.23)
 const a=radius*shed*(1+.21*cos(p*.38))
 const swirl=mode==='spiral'||mode==='helicopter'
 const u=a*wave,w=a*(swirl?cos(p):.25*sin(p*2.))
 out.x=drop.x+drop.windX*(travel+shed*gust)+cos(angle)*u-sin(angle)*w
 out.z=drop.z+drop.windZ*(travel+shed*gust)+sin(angle)*u+cos(angle)*w
 out.y=drop.y-sink+.047*shed*wave*wave
 out.yaw=angle+(swirl?p:.37*sin(.56*p))
 out.pitch=mode==='tumble'?p:mode==='helicopter'?.33:swirl?.28+.23*wave:.74*cos(p)
 out.roll=swirl?.41+.12*cos(.62*p):.38*sin(2*p)
}

export function createFallingLeaves(scene){
 const root=new T.Object3D()
 root.name='Leaf fall'
 root.visible=false
 scene.add(root)
 const uniforms={dropProjection:{value:new T.Matrix4()},dropShade:{value:null},
  dropSun:{value:new V()},dropColor:{value:new T.Color()}}
 const material=leafMaterial(uniforms)
 const cache=new Map(),batches=new Map(),point=new T.Object3D(),wind=new V(),groundNormal=new V()
 const rotation=new T.Quaternion(),tilt=new T.Quaternion(),p={}
 let owner,last=-1,frame=0
 function batch(name){
  if(batches.has(name))return batches.get(name)
  const cap=112,geometry=lamina(name)
  const opacity=new T.InstancedBufferAttribute(new Float32Array(cap),1)
  geometry.setAttribute('dropWeight',opacity.setUsage(T.DynamicDrawUsage))
  const m=new T.InstancedMesh(geometry,material,cap)
  m.name=name;m.count=0;m.frustumCulled=false
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batches.set(name,m);root.add(m)
  return m
 }
 function hide(){root.visible=false}
 function update(v,{trees,axes,patch,sun,shadowTarget,shadowMat}){
  const o=v.obj,t=v.time,alt=v.clearance*o.r*1000,c=v.climate
  if(!trees?.length||alt>62||v.reduced||c?.water||o.k!==1||o.pressure===0||!Number.isFinite(t)){
   hide();cache.clear();return
  }
  if(owner!==o||t<last||t-last>5)cache.clear()
  owner=o;last=t;frame++
  for(const m of batches.values())m.count=0
  uniforms.dropProjection.value.copy(shadowMat)
  uniforms.dropShade.value=shadowTarget.depthTexture
  uniforms.dropSun.value.copy(sun.position).normalize()
  uniforms.dropColor.value.copy(sun.color).multiplyScalar(sun.intensity/PI)
  material.roughness=.8-.29*(c?.precipitation||0)
  if(v.windVector)wind.copy(v.windVector).applyMatrix3(axes)
  else wind.set(.95,0,-.31).multiplyScalar(c?.wind||0)
  wind.y=0;wind.clampLength(0,23)
  const m=axes.elements
  function surface(x,z){
   // Transpose the orthonormal local frame. patch.height takes body-
   // fixed tangent offsets in metres, including the terrain residual.
   return patch.height(m[0]*x+m[2]*z,m[3]*x+m[5]*z,m[6]*x+m[8]*z)
  }
  let live=0
  for(const tree of trees){
   const {id,x,y,z,height,family}=tree
   const range=Math.hypot(x,z)
   if(range>=45||!(height>1.4&&tree.radius>0))continue
   const canopy=fade((45-range)/13)*fade((height+30-alt)/18)
   if(canopy<=0)continue
   let slot=cache.get(id)
   if(!slot){
    const seed=hash(o.seed+'/'+id),r=random(seed)
    const period=(family==='conifer'?41:family==='palm'?35:family==='jungle'?14:11)*(.69+.8*r())
    slot={seed,period,offset:r()*period,drops:new Map()}
    cache.set(id,slot)
   }
   slot.frame=frame
   const newest=Math.floor((t+slot.offset)/slot.period)
   const oldest=newest-Math.min(6,Math.ceil((height*2.5+7)/slot.period))
   for(const k of slot.drops.keys())if(k<oldest||k>newest)slot.drops.delete(k)
   for(let k=newest;k>=oldest;k--){
    const age=t+slot.offset-k*slot.period
    let drop=slot.drops.get(k)
    if(!drop){
     drop=release(tree,slot.seed^Math.imul(k,0x85ebca6b),wind,v)
     slot.drops.set(k,drop)
    }
    if(drop.expired)continue
    if(!drop.landed){
     pose(drop,age,p)
     const ground=surface(x+p.x,z+p.z)
     if(y+p.y<=ground){
      // Find the contact time even on the initial frame, when mature
      // trees already have leaves aloft or resting among their roots.
      let lo=drop.previous??0,hi=age
      for(let j=0;j<10;j++){
       const mid=(lo+hi)*.5
       pose(drop,mid,p)
       if(y+p.y>surface(x+p.x,z+p.z))lo=mid
       else hi=mid
      }
      pose(drop,hi,p)
      drop.landed={...p,time:hi}
     }
     drop.previous=age
    }
    const q=drop.landed||p,rest=drop.landed?age-drop.landed.time:0
    if(rest>=4.8){drop.expired=true;continue}
    const px=x+q.x,pz=z+q.z
    const opacity=canopy*fade(age/.37)*fade((4.8-rest)/2.4)*fade((39-Math.hypot(px,pz))/10)
    if(opacity<.008)continue
    const item=batch(drop.type)
    if(item.count>=item.instanceMatrix.count)continue
    const floor=surface(px,pz)
    const gap=drop.landed?0:max(0,y+q.y-floor)
    const settle=fade(1-gap/.19)
    if(settle>0){
     const d=.05
     groundNormal.set(floor-surface(px+d,pz),d,floor-surface(px,pz+d)).normalize()
     tilt.setFromUnitVectors(up,groundNormal)
    }else tilt.identity()
    rotation.setFromAxisAngle(up,q.yaw)
    tilt.multiply(rotation)
    point.rotation.set(q.roll,q.yaw,q.pitch,'YXZ')
    point.quaternion.slerp(tilt,settle)
    point.position.set(px,floor+gap+.005*settle,pz)
    point.scale.set(1,1-.88*settle,1).multiplyScalar(drop.length)
    point.updateMatrix()
    item.setMatrixAt(item.count,point.matrix)
    item.setColorAt(item.count,drop.color)
    item.geometry.attributes.dropWeight.setX(item.count++,opacity)
    live++
   }
  }
  for(const [id,slot] of cache)if(slot.frame!==frame)cache.delete(id)
  root.visible=live>0
  for(const m of batches.values()){
   m.visible=m.count>0
   if(!m.visible)continue
   for(const attr of [m.instanceMatrix,m.instanceColor,m.geometry.attributes.dropWeight]){
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,attr.itemSize*m.count)
    attr.needsUpdate=true
   }
  }
 }
 return {hide,update}
}
