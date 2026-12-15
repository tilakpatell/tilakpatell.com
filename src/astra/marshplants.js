import {BufferGeometry,Float32BufferAttribute,Vector3 as V} from 'three'
import {marshOffset} from './marsh.js'

// Emergent sedges on the peat ridges, broadleaf colonies in shallow
// water, and floating lilies in the protected margins of sloughs.
// https://www.nps.gov/ever/learn/nature/habitats.htm
// https://plant-directory.ifas.ufl.edu/plant-directory/nymphaea-odorata/
// https://plant-directory.ifas.ufl.edu/plant-directory/pontederia-cordata/
const {min,max,sin,cos,sqrt,PI}=Math,tau=PI*2,golden=2.39996323
const radial=(a,r,y=0)=>new V(r*cos(a),y,r*sin(a))
const up=new V(0,1,0),tint=(c,x)=>c.map(v=>v*x)
const fade=t=>{t=min(1,max(0,t));return t*t*(3-2*t)}
const green=[.071,.153,.025],yellow=[.97,.49,.014],chaff=[.43,.277,.087]

export function marshPlantGeometry(name,variant){
 let seed=65537+variant*191+name.length*479
 const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const vertices=[],colors=[],uv=[],indices=[]
 function vertex(p,c,s,t){
  vertices.push(p.x,p.y,p.z);colors.push(...c);uv.push(s,t)
  return vertices.length/3-1
 }
 function stalk(p,q,r,c,end=.53,n=3){
  const d=q.clone().sub(p).normalize()
  const u=new V(1,0,0).projectOnPlane(d).normalize(),v=u.clone().cross(d)
  const k=vertices.length/3
  for(let i=0;i<n;i++){
   const a=tau*i/n,offset=u.clone().multiplyScalar(cos(a)*r).addScaledVector(v,sin(a)*r)
   vertex(p.clone().add(offset),tint(c,.58),i/n,0)
   vertex(q.clone().addScaledVector(offset,end),c,i/n,1)
   const s=k+2*i,t=k+2*((i+1)%n)
   indices.push(s,s+1,t,t,s+1,t+1)
  }
 }
 // The two halves of a blade fold around a midrib and twist as they
 // taper. Broad sagittate leaves have shoulders behind the petiole.
 function strap(p,a,r,y,width,bend,c,kind='sedge'){
  const arrow=kind==='arrow',petal=kind==='petal',far=kind==='far'
  const sections=arrow?[-1,-.54,-.07,0,.07,.54,1]:far?[-1,1]:[-1,0,1]
  const n=arrow?6:far?2:3,cols=sections.length
  const side=radial(a+PI*.5,1),k=vertices.length/3,twist=rnd()-.5
  for(let j=0;j<=n;j++){
   const t=j/n,arch=4*t*(1-t)
   const w=width*(.015+(arrow||petal?max(0,sin(PI*t**(arrow?.67:1.52)))**.63:1-t**1.62))
   const axis=p.clone().add(radial(a+.19*t*twist,r*t, y*t+bend*arch))
   for(const i of sections){
    const m=Math.abs(i),q=axis.clone().addScaledVector(side,i*w)
    if(arrow)q.add(radial(a,-.81*m*w*(1-t)))
    const ridge=!i&&arrow?.13:0
    q.y+=w*(ridge+(petal?-.29:.23)*(1-m)+.81*twist*t*i-.12*sin(PI*m))
    const shade=tint(c,(.43+.79*t)*(!i?1.21:i<0?.89:1))
    vertex(q,shade,.5+i*.5,t)
   }
   if(j)for(let i=0;i<cols-1;i++){
    const b=k+cols*(j-1)+i
    indices.push(b,b+1,b+cols,b+cols,b+1,b+cols+1)
   }
  }
 }
 function sedge(){
  const far=name==='distant',rush=name==='rush',cattail=name==='cattail'
  const count=cattail?9:far?17:rush?14:17
  const baseColor=variant?[.133,.192,.041]:[.084,.149,.027]
  for(let j=0;j<count;j++){
   const a=j*golden+rnd()*.74,f=sqrt(j/count),straw=rnd()<.19
   const p=radial(a,(far?1.02:.23)*f,-.29)
   const h=(1.82-.94*f)*(.96+.51*rnd())*(rush?.56:1)
   const width=(.019+.017*rnd())*(far?1.83:rush?.42:1)
   const hue=tint(straw?chaff:baseColor,.62+.49*rnd())
   const bow=f*(rush?.11:.33+.23*rnd())
   strap(p,a,(.11+.63*f)*(far?1.59:rush?.61:1),h*(straw?.56:1),width,bow,hue,far||rush?'far':'sedge')
  }
  if(cattail)for(let j=0;j<2;j++){
   const a=golden*j+variant,s=radial(a,.156,-.28),top=s.clone().add(radial(a,.17,1.8+.47*rnd()))
   const tip=top.clone().add(radial(a,.016,.21+.12*rnd()))
   stalk(s,top,.013,green,.81)
   stalk(top,tip,.034,[.13,.056,.022],.84,7)
   stalk(tip,tip.clone().add(radial(a,.017,.19)),.009,chaff,.16)
  }
  else if(!far&&!rush&&variant){
   const tip=radial(.8,.17,1.89)
   stalk(new V(0,-.34,0),tip,.009,green)
   for(let j=0;j<7;j++){
    const p=tip.clone().addScaledVector(up,-j*.052)
    strap(p,j*golden,.074+j*.023,.114,.012,.041,chaff,'far')
   }
  }
 }
 function emergent(){
  const violet=name==='pickerelweed'
  for(let i=0;i<6;i++){
   const a=golden*i+.41*rnd(),root=radial(a,.08,-.23)
   const p=radial(a,.12+.26*rnd(),.21+.33*rnd())
   const c=tint([.041,.173,.036],.63+.58*rnd())
   stalk(root,p,.009,c)
   strap(p,a,.169,.13+.18*rnd(),.077,.058,c,'arrow')
  }
  const p=radial(variant,.16,.78),q=p.clone().add(radial(variant,.082,.246))
  stalk(new V(0,-.27,0),p,.009,green)
  stalk(p,q,.006,green)
  if(violet)for(let j=0;j<33;j++){
   const f=j/33,a=j*golden,pair=p.clone().lerp(q,f),size=1-.57*f
   strap(pair,a,.044*size,.047*size,.019*size,-.008,variant?[.16,.17,.79]:[.33,.14,.74],'petal')
  }
  else for(let j=0;j<4;j++){
   const a=j*golden,pair=p.clone().lerp(q,.27*j)
   const tip=pair.clone().add(radial(a,.08,.042))
   stalk(pair,tip,.003,green)
   for(let k=0;k<3;k++)strap(tip,a+tau*k/3,.039,.021,.023,.004,[.97,.96,.88],'petal')
   stalk(tip,tip.clone().addScaledVector(up,.017),.009,yellow,.77,5)
  }
 }
 function lily(){
  const n=32,k=vertices.length/3
  const pigment=variant?[.065,.182,.037]:[.039,.126,.046]
  // An open notch reaches the stalk. Raised radial veins, scalloped
  // edges and an asymmetric cup catch moving light on the water.
  const gap=.17+.16*rnd(),r=.175+.03*rnd()
  for(let i=0;i<=n;i++){
   const a=gap+(tau-2*gap)*i/n,wave=.48*sin(3*a)+.41*cos(7*a)+.31*sin(11*a)
   const vein=i%4===0
   const radius=r*(1+.064*wave-.092*cos(a))
   for(const [j,t] of [0,.29,.72,.92,1].entries()){
    const y=.002+.008*t*t+.007*t**5*wave+(vein?.004:0)*sin(PI*t)
    const p=radial(a,max(.0002,radius*t),y)
    p.z*=.89
    vertex(p,tint(pigment,(vein?1.22:.92)*(.87+.2*wave+.17*t)),.5+.5*t*cos(a),.5+.5*t*sin(a))
    if(i&&j){
     const s=k+i*5+j
     indices.push(s-6,s-1,s,s-6,s,s-5)
    }
   }
  }
  stalk(new V(.032,-1.42,.04),new V(0,.005,0),.008,green)
  if(name==='pad')return
  const base=new V(.067,.066,.003)
  stalk(new V(.083,-1.42,.017),base,.013,green,1)
  for(let ring=0;ring<3;ring++){
   const count=9-ring*2
   for(let j=0;j<count;j++){
    const a=tau*j/count+.39*ring
    const c=variant?[.95,.73+.089*ring,.74]:[.98,.93,.82]
    strap(base,a,.112-.031*ring,.034+.027*ring+.016*rnd(),.029-.003*ring,-.008,c,'petal')
   }
  }
  for(let j=0;j<14;j++){
   const a=j*golden
   stalk(base,base.clone().add(radial(a,.036*rnd(),.071+.023*rnd())),.004,yellow,.44)
  }
 }
 if(name==='lily'||name==='pad')lily()
 else if(name==='pickerelweed'||name==='arrowhead')emergent()
 else sedge()
 const g=new BufferGeometry()
 g.name='Marsh • '+name
 for(const [key,data,n] of [['position',vertices,3],['uv',uv,2],['color',colors,3]])g.setAttribute(key,new Float32BufferAttribute(data,n))
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere()
 return g
}

// Heights are signed relative to the same flat table that the terrain
// pass uses. A patch of lilies cannot migrate onto a hummock when the
// observer crosses the boundary between wet and exposed peat.
const layers=[
 // spacing, extent, density on open prairie and in wooded wetlands
 [3.24,93,.92,.63],
 [1.07,28,.97,.82],
 [2.58,22,.65,.83],
 [2.84,18,.62,.79]
]
export function createMarshPlants({mesh,place,rnd}){
 const cache=new Map(),heights=new Map(),d=new V()
 let last='',baseU=0,baseW=0
 function model(name,index){
  const key=name+index
  if(!cache.has(key)){
   const material=['pad','lily'].includes(name)?'pad':['pickerelweed','arrowhead'].includes(name)?'flower':'grass'
   const capacity=name==='distant'?1180:name==='sawgrass'?970:name==='rush'?490:290
   cache.set(key,mesh(marshPlantGeometry(name,index),material,capacity))
  }
  return cache.get(key)
 }
 return ({u,w,scale,alt,seed,point,v,patch,axes})=>{
  const {up,ground,i,j}=patch
  const marsh=v.marsh,swamp=marsh.type==='swamp'
  const plane=['x','y','z'].find(k=>k!==i&&k!==j)
  const datum=-max(0,marsh.elevation),R=v.obj.r*1000
  // Reference the permanent pool datum instead of the changing height
  // beneath a walker. Stepping up a bank must not slide the lily beds.
  const shift=(ground*R-marsh.level)*scale
  u-=up[i]*shift;w-=up[j]*shift
  const site=[v.obj.id,marsh.type,i,j,Math.sign(up[plane])].join('/')
  // A moving viewer usually introduces only a narrow strip of samples
  // at the edge of the field. Retain a bounded neighbourhood of roots.
  if(site!==last||Math.abs(u-baseU)+Math.abs(w-baseW)>52||heights.size>30000){
   heights.clear();last=site;baseU=u;baseW=w
  }
  const coverage=fade((marsh.weight-.02)/.34)
  for(let layer=0;layer<layers.length;layer++){
   const [step,reach,open,wooded]=layers[layer]
   const heightFade=fade((reach*1.51-alt)/reach)
   if(heightFade<=0||coverage===0)continue
   const N=Math.round(8192/(step*scale)),stride=8192/N
   const range=Math.ceil(reach*scale/stride)+1,x0=Math.floor(u/stride),z0=Math.floor(w/stride)
   const key=seed+71903+layer*307
   for(let x=x0-range;x<=x0+range;x++)for(let z=z0-range;z<=z0+range;z++){
    const a=(x%N+N)%N,b=(z%N+N)%N
    const band=.5+.27*sin((a*.29+b*.137)*step+seed)+.23*cos((b*.32-a*.078)*step)
    if(rnd(a,b,key)>(swamp?wooded:open)*(.47+.92*band))continue
    const cx=((x+.09+.82*rnd(a,b,key+1))*stride-u)/scale
    const cz=((z+.09+.82*rnd(a,b,key+2))*stride-w)/scale
    if(cx*cx+cz*cz>(reach+2)**2)continue
    const amount=layer<2?1:layer===2?3+Math.floor(3*rnd(a,b,key+3)):5+Math.floor(5*rnd(a,b,key+3))
    const angle=tau*rnd(a,b,key+4)
    for(let f=0;f<amount;f++){
     const id=key+f*17+13,r=(layer===3?.45:.59)*sqrt(f)*(.97+.17*rnd(a,b,id))
     const az=angle+f*golden
     const px=cx+r*cos(az),pz=cz+r*sin(az)
     d[i]=px;d[j]=pz;d[plane]=-(px*up[i]+pz*up[j])/up[plane]
     const dist=d.length()
     if(dist>reach)continue
     const fadeIn=layer===0?fade((dist-12)/12):layer===3?1:fade((dist-.34)/1.03)
     const growth=coverage*heightFade*fadeIn*fade((reach-dist)/(reach*.26))
     if(growth<.085)continue
     const cell=((a*N+b)*16+f)*4+layer
     let elevation=heights.get(cell)
     if(elevation===undefined){
      elevation=marshOffset(v.obj,up,d.x,d.y,d.z)
      heights.set(cell,elevation)
     }
     if(!Number.isFinite(elevation))continue
     let name,size,stretch=1
     if(layer===3){
      if(elevation>-.116||elevation<-.81)continue
      name=f===0&&rnd(a,b,key+5)<.64?'lily':'pad'
      size=growth*(.62+.57*rnd(a,b,id+2))
     }else if(layer===2){
      if(elevation<-.285||elevation>.13)continue
      name=rnd(a,b,key+5)<.57?'pickerelweed':'arrowhead'
      size=growth*(.64+.52*rnd(a,b,id+2))
      stretch=.84+.34*rnd(a,b,id+3)
     }else{
      if(elevation<-.34||elevation>.79)continue
      const margin=fade((elevation+.34)/.18)*fade((.79-elevation)/.42)
      if(margin<rnd(a,b,id+1))continue
      const rush=elevation<-.114||band<.21
      const cattails=band>.52&&elevation<.17&&elevation>-.16&&rnd(a,b,id+4)<.57
      name=layer===0?'distant':cattails?'cattail':rush?'rush':'sawgrass'
      size=growth*(.82+.49*rnd(a,b,id+2))*(.82+.32*band)
      stretch=(.79+.35*rnd(a,b,id+3))*(swamp?.82:1)*(layer===0?.93:1)
     }
     const m=model(name,+(rnd(a,b,id+5)>.5))
     // Inside the level basin, the sampled bed also supplies the height
     // without a second terrain query. At its edge follow the blended land.
     const spot=marsh.weight>=.999?d.applyMatrix3(axes).setY(datum+max(0,elevation)-.5*dist*dist/R):
       point(px,pz,0)
     if(layer===3)spot.y+=.006+.003*rnd(a,b,id+6)
     else spot.y-=min(.11,max(.024,-elevation*.43))
     const hue=.62+.39*rnd(a,b,id+7)+.19*band
     place(m,az+.74*rnd(a,b,id+8),size,spot,hue,stretch)
    }
   }
  }
 }
}
