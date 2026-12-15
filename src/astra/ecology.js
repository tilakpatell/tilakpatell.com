import * as T from 'three'
import {createFlowers} from './flowers.js'
import {createMarshPlants} from './marshplants.js'
import {eachCell} from './cells.js'
import {elevated} from './elevate.js'
const plantsOn=elevated('plants')
const {sin,cos,PI,sqrt,pow,max,min}=Math
const tau=PI*2, gold=2.39996323, V=T.Vector3
const up=new V(0,1,0)
const radial=(a,r=1,y=0)=>new V(r*cos(a),y,r*sin(a))
const tint=(c,t)=>c.map(x=>x*t)
const clamp=x=>max(0,min(1,x))

// The ground shader uses forest cover as a blend, so keep the signal for
// exposed rock and open plains close to the threshold for the geometry pass.
export function ecoCover(c,cover=0){
 if(!c?.biomeId)return cover
 if(c.water||['ocean','freshwater','airless','ice','gas'].includes(c.biomeId))return 0
 if(c.biomeId==='desert')return c.cover>.001?.053:0
 if(['rainforest','temperate','taiga'].includes(c.biomeId))return max(cover,c.wood||0)
 return .053+.014*(c.cover||0)
}
export function habitat(c){
 if(!c?.biomeId||c.water||['rainforest','temperate','taiga'].includes(c.biomeId))return ''
 return c.biomeId
}

// Indexed rings can describe the fluted surface of a stalk, a mushroom's
// gills, or a set of crystal facets. The UV channel carries emission and
// height on the untextured materials.
function specimen(name,seed){
 const pos=[],uv=[],rgb=[],idx=[],halos=[],sprays=[]
 const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 function vertex(p,c,e=0,t=0){
  pos.push(p.x,p.y,p.z);rgb.push(...c);uv.push(e,t)
  return pos.length/3-1
 }
 function rings(path,n,phase=0,rough=0,flute=0){
  let prev
  for(let j=0;j<path.length;j++){
   const [p,w,c,e=0,lobes=flute]=path[j]
   const start=pos.length/3
   for(let k=0;k<n;k++){
    const a=tau*k/n+phase
    const f=sin(a*3.+phase)+.51*cos(7*a)+.31*sin(11*a+j*.8)
    const rib=k%2?1:-1
    const h=w*(rough*.36*sin(a*5+j*.47)+rib*lobes)
    const q=p.clone().add(radial(a,w*(1+rough*f),h))
    vertex(q,tint(c,(.92+.08*cos(a*6+phase))*(1+rib*lobes*8)),e,j/(path.length-1))
    if(j){
     const a0=prev+k,a1=prev+(k+1)%n,b0=start+k,b1=start+(k+1)%n
     idx.push(a0,b0,a1,a1,b0,b1)
    }
   }
   prev=start
  }
 }
 function leaf(base,angle,l,h,w,color,bend,glow=false,n=6){
  const side=radial(angle+PI*.5)
  let prev
  for(let j=0;j<=n;j++){
   const t=j/n,c=tint(color,.31+t*.85)
   const p=base.clone().add(radial(angle+.19*t*t,l*t,h*t+bend*4*t*(1-t)))
   const half=w*(.008+pow(sin(t*PI),.75))*(.84+.16*cos(23*t))
   const a=vertex(p.clone().addScaledVector(side,-half),c,glow?.21*t:0,t)
   vertex(p.clone().addScaledVector(up,.39*half),tint(c,1.51),glow?.86*t:0,t)
   vertex(p.clone().addScaledVector(side,half),tint(c,.81),glow?.32*t:0,t)
   if(j)for(let k=0;k<2;k++)idx.push(prev+k,a+k,prev+k+1,prev+k+1,a+k,a+k+1)
   prev=a
  }
 }
 function orb(p,w,h,c,e=0,n=6){
  rings([[-1,.017],[-.54,.83],[.23,1],[.81,.52],[1,.006]].map(([dy,f])=>
   [p.clone().addScaledVector(up,dy*h),w*f,tint(c,.81+.29*dy),e]),n,r()*tau,.14)
 }
 function fruit(base,h,tone){
  const luminous=name==='lantern',p=base.clone(),width=h*(luminous?.31:.46)*(.79+.38*r()),bend=r()-.5
  const spot=t=>p.clone().add(radial(1.3*t,h*.29*bend*t,h*t))
  const bark=luminous?[.025,.127,.126]:[.54,.37,.21]
  const c=luminous?(seed%2?[.024,.29,.27]:[.047,.13,.31]):tone?
   [.19+.19*r(),.041+.105*r(),.026+.04*r()]:[.41,.19,.056]
  rings([[spot(-.12),h*.16,tint(bark,.47)],[spot(.18),h*.072,bark],
   [spot(.44),h*.043,tint(bark,.78)],[spot(.69),h*.06,bark],[spot(.8),h*.15,bark]],9,.13,.077,.011)
  const anchor=spot(.79)
  const row=(t,f,col,lit,gill=.013)=>[anchor.clone().addScaledVector(up,h*t),width*f,col,luminous?lit:0,gill]
  // Alternate raised and recessed gill edges around the underside.
  const cap=h>2?36:12
  rings([row(-.08,.128,tint(bark,.4),.02),row(.019,.42,bark,.3,.065),
   row(-.022,.9,tint(bark,1.27),.86,.038),row(-.011,1.,tint(c,1.24),1.3),
   row(.028,.97,tint(c,1.13),.34),
    row(.109,.81,c,.19),row(.171,.55,tint(c,.91),.13),row(.21,.25,tint(c,.71),.11),
    row(.224,.002,c,.064)],cap,bend,.094)
  if(h>2){
   for(let j=0;j<5;j++){
    const t=.24+.113*j,a=j*gold+bend
    const shelf=spot(t).add(radial(a,h*.071))
    const size=h*(.062+.083*r())
    rings([[shelf,size*.36,bark,.05],[shelf.clone().addScaledVector(up,.021*h),size,tint(c,1.45),luminous?.79:0],
     [shelf.clone().addScaledVector(up,.05*h),size*.13,c,.07]],8,a,.14,.015)
   }
  }
  if(luminous&&h>2){
   halos.push([anchor,width*2.6])
   for(let i=0;i<5;i++){
    const a=i*gold,t=anchor.clone().add(radial(a,width*.73)),len=h*(.085+r()*.245)
    const end=t.clone().add(radial(a+.6,width*.13,-len))
    rings([[end,.008*h,c,.43],[t,.005*h,c,.22]],3)
    orb(end,.019*h,.038*h,c,1.72,4)
   }
  }else if(!luminous&&h>2){
   for(let j=0;j<5;j++){
    const f=.28+r()*.51,a=gold*j
    const q=anchor.clone().add(radial(a,width*f,h*(.224-.173*f*f)))
    orb(q,h*(.017+.018*r()),h*.009,[.61,.44,.26],0,4)
   }
  }
 }
 function acacia(){
  const bark=[.65,.55,.51],base=new V(.36,2.4,-.21)
  rings([[new V(0,-.7,0),.49,tint(bark,.41)],[new V(.1,.92,.06),.25,bark],
   [base,.21,bark],[new V(.3,2.66,-.21),.13,bark]],8,0,.13)
  for(let i=0;i<10;i++){
   const a=i*gold+r()*.51,h=3.06+r()*1.12
   const end=radial(a,1.25+r()*2.49,h+1.53)
   const elbow=radial(a,.75+r(),h),joint=elbow.clone().lerp(end,.52)
   joint.y+=.44
   rings([[base,.113,bark],[elbow,.083,bark],[joint,.048,bark],[end,.023,bark]],5)
   for(let j=0;j<4;j++){
    const q=end.clone().add(radial(a+gold*j,j?.98*r():0,.04-.31*r()))
    if(j)rings([[joint,.037,bark],[q,.027,bark]],3)
    // Offset overlapping sprays and leave openings between the main forks.
    // Real cutout leaves provide a lacework silhouette against the sky.
    for(let k=0;k<6;k++){
     const angle=k*gold+a+.54*r(),length=1.22+.74*r()
     const center=q.clone().add(radial(angle,.17+r()*.37,-.15))
     const end=center.clone().add(radial(angle,length*.76,length*(.03+.64*r())))
     const side=radial(angle+1.57,length*.64,.41*(r()-.5))
     const hue=tint([.94,.84,.53],.54+.66*r())
     sprays.push([center,end,side,hue])
    }
   }
  }
 }
 function fan(glow){
  const violet=r()<.5
  const c=glow?[.03,.31,.33]:violet?[.31,.052,.185]:[.07,.25,.203]
  for(let i=0;i<11;i++){
   const a=i*gold+r()*.39,f=i/11
   leaf(new V(0,-.07,0),a,.44+1.12*(1-f),(.28+2.48*f)*(.71+.48*r()),.12+r()*.19,tint(c,.68+.48*r()),.29,glow,9)
  }
  for(let i=0;i<(glow?4:2);i++){
   const a=i*gold,tip=radial(a,.41+.61*r(),1.64+1.52*r())
   rings([[new V(),.056,tint(c,.62)],[tip.clone().multiplyScalar(.63),.029,c],[tip,.012,c]],4)
   const bud=glow?[.025,.47,.46]:[.48,.085,.042]
   orb(tip,.065,.17,bud,glow?1.3:0)
   for(let j=0;j<6;j++)leaf(tip,j*gold,.106+r()*.16,.13+.19*r(),.041,tint(bud,.57+.89*r()),.054,glow,3)
   if(glow)halos.push([tip,1.12])
  }
 }
 function reeds(){
  for(let i=0;i<15;i++){
   const a=i*gold,h=.45+1.27*r(),p=radial(a,.39*r(),-.18)
   const c=tint([.164,.208,.049],.53+.67*r())
   leaf(p,a,.22+.46*r(),h,.023+r()*.019,c,.29,false,3)
   if(i%4)continue
   const end=p.clone().add(radial(a,.15,h+.26))
   rings([[p,.011,c],[end,.006,c]],3)
   orb(end,.039,.196,[.165,.077,.022],0,5)
  }
 }
 function stone(){
  const salt=name==='salt',ice=name==='glacier',prism=name==='mineral'
  const column=name==='basalt'
  const c=salt?[.86,.77,.63]:ice?[.36,.69,.83]:prism?[.12,.38,.41]:column?[.093,.073,.064]:[.2,.163,.129]
  const count=salt?13:4+Math.floor(7*r())
  for(let i=0;i<count;i++){
   const a=i*gold+.62*r(),spread=column?1.7:1.04,p=radial(a,spread*sqrt(i/count))
   const h=(i?1.04-r()*.64:1.22)*(ice?3.27:prism?4.78:salt?.36:column?2.85:.56)
   const w=(.19+r()*.31)*(salt?.37:ice?1.55:prism?.74:1)
   const tilt=(column?.05:salt?1.41:.38)*r(),shade=tint(prism&&i%3===1?[.18,.12,.24]:c,.53+.63*r())
   const at=t=>p.clone().add(radial(a,t*h*tilt,t*h))
   const tip=prism?.005:salt?.23:ice?.33:.9
   rings([[at(-.41),w*1.18,tint(shade,.34)],[at(.58),w,shade],
    [at(.82),w*.97,tint(shade,1.03)],[at(1),w*tip,tint(shade,1.45)],[at(1.02),w*.002,tint(shade,1.22)]],
    salt||ice?4:6,salt?.22:column?.11:a,column?.032:.076)
  }
 }
 switch(name){
  case 'mushroom':case 'lantern':
   fruit(new V(),4.43+1.2*r(),true)
   for(let k=0;k<2;k++)fruit(radial(k*gold,.44+r()),.63+1.03*r(),false)
   break
  case 'acacia':acacia();break
  case 'reeds':reeds();break
  case 'sail':case 'torch':fan(name==='torch');break
  default:stone()
 }
 const g=new T.BufferGeometry()
 g.name=name
 for(const [key,list,n] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])g.setAttribute(key,new T.Float32BufferAttribute(list,n))
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere()
 let crown
 if(sprays.length){
  const verts=[],colors=[],uvs=[],faces=[]
  for(const [base,end,side,hue] of sprays){
   const start=verts.length/3
   for(const p of [base,end])for(const sign of [-1,1]){
    verts.push(...p.clone().addScaledVector(side,sign).toArray())
    colors.push(...tint(hue,p===base?.61:1))
    uvs.push(sign<0?0:1,p===base?0:1)
   }
   faces.push(start,start+1,start+2,start+1,start+3,start+2)
  }
  crown=new T.BufferGeometry()
  for(const [k,data,n] of [['position',verts,3],['color',colors,3],['uv',uvs,2]])crown.setAttribute(k,new T.Float32BufferAttribute(data,n))
  crown.setIndex(faces);crown.computeVertexNormals();crown.name='Acacia sprays'
 }
 return {g,halos,crown}
}

// The same transforms drive opaque geometry and optional radial glow.
// Halo quads face the camera in view space and use the terrain depth buffer.
function haloBatch(lights,capacity,wave,daylight){
 const pos=[],uv=[],idx=[]
 for(const [p,w] of lights){
  const n=pos.length/3
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   pos.push(p.x,p.y,p.z);uv.push(x*w,y*w,w)
  }
  idx.push(n,n+1,n+2,n+2,n+3,n)
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geometry.setAttribute('corner',new T.Float32BufferAttribute(uv,3));geometry.setIndex(idx)
 const material=new T.ShaderMaterial({
  uniforms:{wave,daylight},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`attribute vec3 corner; varying vec2 coord; varying float energy;
   uniform float wave,daylight;
   void main(){
    vec4 q=modelViewMatrix*instanceMatrix*vec4(position,1.);
    coord=corner.xy/corner.z;
    energy=(1.-.94*daylight)*(.34+.066*sin(wave*1.83+instanceMatrix[3].x))*
      smoothstep(.48,2.,-q.z)*(1.-smoothstep(42.,107.,-q.z));
    q.xy+=corner.xy*length(instanceMatrix[0].xyz);
    gl_Position=projectionMatrix*q;
   }`,
  fragmentShader:`varying vec2 coord;varying float energy;
   void main(){
    float a=dot(coord,coord);
    gl_FragColor=vec4(.027,.87,.95,energy*exp(-a*4.7)*(1.-smoothstep(.55,1.,a)));
   }`
 })
 const m=new T.InstancedMesh(geometry,material,capacity)
 m.count=0;m.frustumCulled=false;m.visible=false
 return m
}

// Each distribution has its own spacing, reach, density and size range.
// Vegetation and mineral populations are independent of the camera heading.
const fields={
 woodland:[['brush',2.24,41,.19,.62,1.39],['fern',1.51,31,.26,.78,1.77]],
 fungal:[['mushroom',4.5,79,.7,.78,1.6],['mushroom',1.57,19,.53,.055,.28],['fern',.76,18,.41,.73,1.4]],
 luminous:[['lantern',5.1,79,.79,.68,1.53],['torch',2.14,29,.63,.31,.88],['torch',.81,14,.46,.045,.29]],
 alien:[['sail',2.6,51,.53,.38,1.88],['sail',.82,14,.44,.05,.36]],
 mineral:[['mineral',5.97,92,.35,.57,1.94],['mineral',1.49,28,.28,.048,.31]],
 glacier:[['glacier',8.23,126,.24,.92,3.78],['glacier',2.88,47,.15,.22,.62]],
 volcanic:[['basalt',8.8,106,.18,.41,2.54],['basalt',1.94,42,.22,.041,.35]],
 salt:[['salt',1.58,34,.12,.13,.81],['salt',.59,11,.13,.09,.31]],
 alpine:[['brush',1.38,26,.21,.34,.67]],
 tundra:[['brush',.91,24,.21,.29,.74],['hay',.58,21,.48,.27,.88],['herbs',.62,18,.34,.16,.37]],
 coast:[['hay',.65,18,.31,.52,1.3],['palm',9.67,114,.33,.43,.97]],
 wetland:[['reeds',1.28,37,.53,.63,1.46],['fern',.71,20,.43,.67,1.11],['herbs',.59,19,.63,.71,1.17]],
 savanna:[['acacia',11.8,176,.42,.72,1.91],['hay',.7,19,.81,.6,1.68],['brush',1.75,34,.27,.61,1.3]],
 grassland:[['hay',.76,21,.74,.54,1.47],['herbs',.54,20,.82,.57,1.45],['brush',2.83,56,.22,.48,1.17]],
 desert:[]
}
// Crystals, salt and basalt forms are ground, not growth.
const mineralForms=new Set(['glacier','mineral','salt','basalt'])
export function createEcology({mesh,place,rnd,scene,wave,daylight,herbs,hay,bloom,brush,fern,palm}){
 const models=new Map(Object.entries({herbs,hay,bloom,brush,fern}).map(([name,m])=>[name,[m]]))
 const glows=[]
 const flowers=createFlowers({mesh,place,rnd})
 const marshPlants=createMarshPlants({mesh,place,rnd})
 function model(name,variant=0){
  if(name==='palm')return palm()
  if(models.has(name))return models.get(name)
  const keyName=name+'-'+variant
  if(models.has(keyName))return models.get(keyName)
  const {g,halos,crown}=specimen(name,789+name.length*17+variant*107)
  const key=halos.length?'glow':['glacier','mineral','salt'].includes(name)?'crystal':
    name==='acacia'?'bark':name==='sail'?'under':['basalt','mushroom'].includes(name)?'solid':'grass'
  const capacity=880,m=mesh(g,key,capacity)
  if(halos.length){
   const sprite=haloBatch(halos,capacity,wave,daylight)
   sprite.instanceMatrix=m.instanceMatrix
   scene.add(sprite)
   glows.push([sprite,m])
  }
  const set=crown?[m,mesh(crown,'oak',capacity)]:[m]
  models.set(keyName,set)
  return set
 }
 function glow(show){
  for(const [halo,body] of glows){
   halo.count=body.count
   halo.visible=show&&body.count>0&&daylight.value<.86
  }
 }
 function plant(id,params){
  if(params.v.marsh?.weight>0)return marshPlants(params)
  if(params.v.earthCover&&(id==='glacier'||id==='alpine'&&(params.v.climate?.annual??0)<-3))return
  flowers(params)
  const {u,w,scale,alt,quality,seed,point,shore,v}=params
  const climate=v.climate
  const field=id||(climate?.wood>.15?'woodland':'')
  for(const [name,step,reach,density,lo,hi] of fields[field]||[]){
   if(alt>reach*1.97||name==='palm'&&climate.temp<16)continue
   const stride=step*scale,x0=Math.floor(u/stride),z0=Math.floor(w/stride)
   const count=name==='palm'||models.has(name)?1:3
   const variants=Array.from({length:count},(_,i)=>model(name,i))
   const dist=reach*(quality?1:.74),R=Math.ceil(dist/step),key=seed+Math.floor(step*331)
   eachCell(x0,z0,R,(a,b)=>{
    const patch=.5+.17*sin(a*step*.39+b*step*.63+key)+.17*cos(a*step*.71-b*step*.19)+
      .16*sin((a*.21-b*.31)*step+2.2*cos(a*step*.062+b*step*.09))
    if(rnd(a,b,key)>density*(.39+1.2*patch))return
    const x=((a+.12+.76*rnd(a,b,91))*stride-u)/scale
    const z=((b+.12+.76*rnd(a,b,26))*stride-w)/scale
    const range=Math.hypot(x,z)
    if(range>dist||params.landAt&&!params.landAt(x,z))return
    // Elevation 'plants': a stand seen from afar thins by density over the
    // outer half of its reach, so its edge dissolves rather than ending at a
    // line. Near ground cover keeps its density; the sward carries it on.
    if(plantsOn&&dist>60&&rnd(a,b,key+5)>clamp((dist-range)/(.5*dist)))return
    if(params.growth&&!mineralForms.has(name)&&rnd(a,b,907)>=params.growth(step+':'+a+':'+b,x,z))return
    const clear=lo>.4&&step>2?1.94:min(.77,step*.58)
    const blend=clamp((range-clear)/(clear+.41))*clamp((dist-range)/(.28*dist))*clamp(2-alt/reach)
    if(blend<.02)return
    const size=(lo+(hi-lo)*rnd(a,b,126)**1.5)*blend
    const spot=point(x,z,.035*size)
    if(v.obj.k===1&&spot.y+shore<.34&&!v.obj.map)return
    const yaw=tau*rnd(a,b,779),shade=.61+.49*rnd(a,b,862)+.18*patch
    const meshes=variants[Math.floor(count*rnd(a,b,435))]
    for(const m of meshes)place(m,yaw,size,spot,shade)
   })
  }
 }
 return {plant,glow}
}
