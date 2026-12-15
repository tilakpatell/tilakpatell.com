import {BufferGeometry,Float32BufferAttribute,Vector3 as V} from 'three'
import {eachCell} from './cells.js'

// Metres, linear reflectances. These are modeled growth forms, not
// assertions about the species present on any particular planet.
// https://ask.ifas.ufl.edu/publication/FP249
// https://extension.psu.edu/rain-garden-plants-purple-coneflower
// https://www.nps.gov/romo/learn/nature/alpine_tundra_ecosystem.htm
// https://www.nps.gov/deva/learn/nature/wildflowers.htm
const {cos,sin,sqrt,PI,min,max}=Math,tau=PI*2,golden=2.39996323
const up=new V(0,1,0),origin=new V()
const radial=(a,r,y=0)=>new V(r*cos(a),y,r*sin(a))
const tint=(c,f)=>c.map(x=>x*f)
const mix=(c,d,f)=>c.map((x,i)=>x+(d[i]-x)*f)
const clamp=x=>min(1,max(0,x))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
const green=[.064,.173,.024],shade=[.021,.115,.039],pollen=[.98,.45,.012]

// Rooted stalks, folded leaves and genuinely cupped petal whorls. The
// centre ridge, margin and tip are separately colored within each blade.
export function flowerGeometry(name,variant=0){
 let seed=39289+variant*1103
 for(const ch of name)seed=Math.imul(seed^ch.charCodeAt(0),16777619)
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const positions=[],colors=[],uv=[],faces=[]
 const heading=tau*rand(),tone=tint(green,.78+.34*rand())
 function vertex(p,c,s,t){
  positions.push(p.x,p.y,p.z);colors.push(...c);uv.push(s,t)
  return positions.length/3-1
 }
 function stem(a,b,w,c=tone,taper=.67){
  const axis=b.clone().sub(a).normalize(),u=new V(1,0,0).projectOnPlane(axis).normalize()
  const v=u.clone().cross(axis)
  const k=positions.length/3
  for(let j=0;j<4;j++){
   const d=(j&1?v:u).clone().multiplyScalar(j>1?-w:w)
   vertex(a.clone().add(d),tint(c,.51),j/4,0)
   vertex(b.clone().addScaledVector(d,taper),c,j/4,1)
   const s=k+2*j,t=k+2*((j+1)%4)
   faces.push(s,s+1,t,t,s+1,t+1)
  }
 }
 function blade(base,a,length,height,width,arch,c,options={}){
  const {n=4,axis=up,tip=c,fold=.24,petal=false,pattern=false}=options
  const outward=radial(a,1).projectOnPlane(axis).normalize()
  const side=outward.clone().cross(axis),twist=(rand()-.5)*width
  const broad=width>.072&&!petal,folded=width>.021&&!petal
  const sections=broad?[-1,-.57,-.067,0,.067,.57,1]:folded?[-1,-.27,0,.27,1]:[-1,0,1]
  const stride=sections.length
  const curl=(.14+.38*sin(3.6*a))*width
  const first=positions.length/3
  for(let j=0;j<=n;j++){
   const t=j/n,bow=4*t*(1-t)
   const p=base.clone().addScaledVector(outward,length*(t-.058*t**6)).addScaledVector(axis,height*t+arch*bow+curl*t**5)
   const half=width*(.017+max(0,sin(PI*t**(petal?1.48:.96)))**(petal?.52:.77))
   const col=tint(mix(c,tip,t),petal?.63+.41*t:.32+.89*t)
   const stripe=pattern&&j%2
   for(const i of sections){
    const q=p.clone().addScaledVector(side,half*i+twist*t*t)
    const f=Math.abs(i)
    const cup=fold*(1-f)+(fold<0?1:-1)*.18*sin(PI*f)
    const rib=folded&&!i?.113:0
    const twistAngle=i*(t-.23)*(.32+.53*sin(3.1*a))
    q.addScaledVector(axis,(cup+rib+twistAngle+.036*f*sin(27*t+a))*half)
    const pigment=i?tint(col,.92-.13*f+.047*i):stripe?mix(col,[.32,.49,.069],.42):tint(col,petal?1.04:1.39)
    vertex(q,pigment,.5+.5*i,t)
   }
   if(j)for(let i=0;i<stride-1;i++){
    const a=first+stride*(j-1)+i
    faces.push(a,a+1,a+stride,a+stride,a+1,a+stride+1)
   }
  }
 }
 function disk(p,axis,r,h,c,n=9){
  const u=new V(1,0,0).projectOnPlane(axis).normalize(),v=u.clone().cross(axis)
  const k=positions.length/3
  for(const [j,[y,w]] of [[-.33,.5],[.11,1],[.75,.71],[1,.027]].entries()){
   for(let i=0;i<n;i++){
    const a=tau*i/n+.14*j
    const pt=p.clone().addScaledVector(axis,h*y).addScaledVector(u,r*w*cos(a)).addScaledVector(v,r*w*sin(a))
    vertex(pt,tint(c,(.68+.39*y)*(.81+.46*rand())),i/n,j/3)
    if(j){
     const s=k+(j-1)*n+i,t=k+(j-1)*n+(i+1)%n
     faces.push(s,s+n,t,t,s+n,t+n)
    }
   }
  }
 }
 function head(p,axis,r,count,c,base,center,droop,cone){
  const width=r*PI/count
  for(let i=0;i<count;i++){
   const a=heading+tau*(i+.082*rand())/count
   const l=r*(.88+.23*rand())
   blade(p,a,l,l*(droop+.17*(rand()-.5)),width*(.99+.29*rand()),r*(.077+.10*rand()),base,
    {axis,tip:tint(c,.84+.24*rand()),fold:-.23,petal:true,n:3})
  }
  disk(p,axis,r*(cone?.32:.24),r*(cone?.39:.18),center,cone?11:7)
 }
 function perennial(){
  const tropical=name==='heliconia',iris=name==='iris',lupine=name==='lupine'
  const trillium=name==='trillium',poppy=name==='poppy',cone=name==='coneflower',gold=name==='golden'
  const h=(tropical?1.48:trillium?.39:poppy?.59:lupine?1.03:.79)*(.87+.23*rand())
  const a=heading,root=new V(0,-.081,0)
  const middle=radial(a,.054*h,.56*h),top=radial(a+.58,.18*h,h)
  const w=tropical?.015:trillium?.005:.006
  stem(root,middle,w,tone,.86);stem(middle,top,.86*w,tone)
  const n=tropical?6:trillium?3:iris?7:lupine?2:5
  for(let j=0;j<n;j++){
   const az=a+(trillium?tau*j/3:j*golden)+.28*rand()
   const t=(j+1)/n
   const p=trillium?middle:iris?origin:root.clone().lerp(middle,.24+.74*t)
   if(tropical){
    const q=p.clone().add(radial(az,.19,.18+.28*t))
    stem(p,q,.009,shade)
    blade(q,az,.47+.31*rand(),-.28+.55*t,.097+.049*rand(),.22,shade,
      {n:6,fold:.31,tip:[.068,.247,.037]})
   }else if(iris)blade(p,az,.09+.23*rand(),.24+.48*t,.02,.132,tone)
   else if(lupine){
    const q=p.clone().add(radial(az,.18,.09))
    stem(p,q,.004)
    for(let i=0;i<7;i++)blade(q,tau*i/7,.084+.042*rand(),.028,.015,.025,tone,{n:3})
   }else if(trillium)blade(p,az,.177,.019,.064,.053,shade,{n:6,pattern:true})
   else blade(p,az,.083+.11*rand(),.027+.043*t,poppy?.013:.024,.037,tone)
  }
  const axis=radial(a,.16+.28*rand(),1).normalize()
  if(tropical){
   // Heliconia has alternating upward-facing scarlet bracts. The
   // true flowers emerge from the tight fold along each bract.
   for(let i=0;i<7;i++){
    const p=middle.clone().lerp(top,.29+i*.115),az=a+i*PI+.17*rand(),f=1-.081*i
    const c=variant?[.94,.19,.008]:[.81,.015,.006]
    blade(p,az,.23*f,.117*f,.054*f,-.028,c,{n:5,fold:-.88,tip:pollen,petal:true})
    blade(p,az+.07,.083*f,.107*f,.012,.016,pollen,{n:3,tip:[.54,.79,.053]})
   }
  }else if(lupine){
   for(let j=0;j<19;j++){
    const p=middle.clone().lerp(top,.22+.043*j),az=a+j*golden,f=1-.024*j
    const c=variant?[.15,.076,.53]:[.083,.128,.68]
    blade(p,az,.048*f,.058*f,.026*f,-.014,c,{n:3,fold:-.67,tip:[.65,.48,.96],petal:true})
    blade(p,az,.057*f,.023*f,.018*f,.016,c,{n:2,tip:[.88,.81,.99],petal:true})
   }
  }else if(iris){
   for(let j=0;j<3;j++){
    const az=a+j*tau/3,c=variant?[.25,.088,.54]:[.065,.13,.55]
    blade(top,az,.098,-.058,.041,.074,c,{n:5,tip:[.35,.17,.78],petal:true})
    blade(top,az,.047,.05,.008,.028,pollen,{n:3})
    blade(top,az+1.047,.036,.107,.033,.021,c,{n:4,tip:[.62,.39,.87],petal:true})
   }
  }else if(trillium)head(top,axis,.076,3,[.96,.91,.79],[.38,.49,.16],pollen,.34,false)
  else if(poppy)head(top,axis,.069,5,[1,.15,.008],[.45,.012,.006],[.03,.013,.008],.51,false)
  else if(cone)head(top,axis,.104,14,[.86,.29,.49],[.36,.016,.089],[.53,.115,.006],-.43,true)
  else if(gold)head(top,axis,.097,13,[1,.59,.019],[.78,.14,.001],[.084,.025,.005],-.13,true)
  else head(top,axis,.073,15,[.98,.94,.83],[.67,.56,.24],pollen,.065,false)
 }
 function rosette(){
  const aloe=name==='aloe',agave=name==='agave',arid=aloe||agave,maranta=name==='maranta'
  const n=maranta?10:arid?19:15
  const c=arid?[.092,.191,.149]:[.028,.139,.042]
  for(let j=0;j<n;j++){
   const az=heading+golden*j+.24*rand(),f=j/n
   const p=new V(0,-.032,0)
   if(maranta){
    const q=radial(az,.16+.21*rand(),.14+.37*f)
    stem(p,q,.006,c)
    blade(q,az,.22+.19*rand(),-.1+.29*f,.073,.094,c,{n:7,pattern:true,fold:.41})
   }else blade(p,az,(.53-.44*f)*(.79+.44*rand()),.12+.56*f,.042+.029*rand(),
     arid?.058:.15,tint(c,.69+.6*rand()),{n:aloe?3:4,fold:arid?-.63:.32,tip:arid?[.178,.29,.164]:[.079,.275,.048]})
  }
  if(maranta||agave)return
  const top=radial(heading,.12,aloe?1.08:.78)
  stem(new V(0,-.06,0),top,.014,tone)
  for(let i=0;i<(aloe?24:12);i++){
   const f=i/(aloe?24:12),p=top.clone().multiplyScalar(.68+.32*f)
   const az=i*golden+heading
   if(aloe){
    const end=p.clone().add(radial(az,.061*(1-.5*f),-.066+.11*f))
    const throat=p.clone().lerp(end,.8)
    stem(p,throat,.011,[.95,.108,.012],1.24)
    stem(throat,end,.013,pollen,1.13)
   }else blade(p,az,.137-.11*f,.111,.043,-.018,[.51,.018,.044],
    {n:4,fold:-.6,tip:variant?[.95,.086,.12]:[.89,.16,.025],petal:true})
  }
 }
 function cushion(){
  const root=new V(0,-.042,0)
  for(let i=0;i<23;i++)blade(root,heading+golden*i,.065+.14*rand(),.08+.073*rand(),.017,.05,tone,{n:3})
  for(let i=0;i<4;i++){
   const a=heading+i*golden,p=radial(a,.057+.088*rand(),.127+.096*rand())
   stem(root,p,.004)
   head(p,radial(a,.42,1).normalize(),.032+.014*rand(),5,variant?[.96,.57,.69]:[.78,.11,.31],
    [.53,.021,.123],pollen,.22,false)
  }
 }
 if(name==='campion')cushion()
 else if(['aloe','agave','maranta','bromeliad'].includes(name))rosette()
 else perennial()
 const geometry=new BufferGeometry()
 geometry.name='Flora • '+name
 for(const [key,values,n] of [['position',positions,3],['color',colors,3],['uv',uv,2]])
  geometry.setAttribute(key,new Float32BufferAttribute(values,n))
 geometry.setIndex(faces)
 geometry.computeVertexNormals()
 geometry.computeBoundingSphere()
 return geometry
}

// Reach, patch spacing, occupation, stems per colony, size, species.
// Repeated entries bias a region toward a dominant native growth form.
const zones={
 rainforest:[23,4.6,.71,4,.96,['maranta','bromeliad','heliconia','heliconia']],
 temperate:[17,3.6,.69,5,.96,['trillium','trillium','oxeye','lupine']],
 taiga:[15,3.9,.53,4,.78,['trillium','lupine','campion']],
 grassland:[21,3.65,.76,6,1.03,['oxeye','coneflower','golden','lupine','oxeye']],
 savanna:[23,4.6,.49,4,1.21,['golden','golden','poppy','aloe']],
 wetland:[19,3.38,.64,5,1.17,['iris','iris','oxeye']],
 coast:[16,4.3,.41,4,.68,['oxeye','golden','poppy']],
 tundra:[13,2.99,.62,4,.91,['campion','campion','lupine']],
 alpine:[14,3.32,.64,4,.82,['campion','campion','oxeye','lupine']],
 desert:[26,5.7,.52,4,.88,['agave','agave','aloe','poppy']]
}

export function createFlowers({mesh,place,rnd}){
 const cache=new Map()
 function model(name,variant){
  const key=name+variant
  if(!cache.has(key))cache.set(key,mesh(flowerGeometry(name,variant),'flower',208))
  return cache.get(key)
 }
 return ({u,w,scale,alt,seed,point,shore,v,landAt})=>{
  const o=v.obj,c=v.climate,zone=zones[c?.biomeId]
  if(!zone||o.k!==1||c.water||o.pressure===0||c.cover===0||
     o.composition&&!/oxygen/i.test(o.composition))return
  const [reach,spacing,density,count,size,names]=zone
  if(alt>=reach*1.7)return
  const snow=c.snow||0,moisture=c.moisture??.5
  const growth=smooth((reach*1.7-alt)/reach)*(1-smooth((snow-.3)/.65))
  if(growth<.04)return
  // A whole number of patch centres per precision tile. When the chart
  // wraps, the same parents shed their offsets across the new boundary.
  const period=Math.round(8192/(spacing*scale)),step=8192/period
  const x0=Math.floor(u/step),z0=Math.floor(w/step),R=Math.ceil(reach*scale/step)+1
  const key=seed+45431,desert=c.biomeId==='desert'
  const stature=min(1.23,max(.77,(9.81/(o.g||9.81))**.21))
  const flat=o.map&&shore<.2&&!c.water
  eachCell(x0,z0,R,(x,z)=>{
   const a=(x%period+period)%period,b=(z%period+period)%period
   const patch=.5+.27*sin(a*.59+b*.79+seed)+.23*cos(a*.79-b*.53)
   if(rnd(a,b,key)>density*(.52+.96*patch))return
   const cx=((x+.19+.62*rnd(a,b,key+1))*step-u)/scale
   const cz=((z+.19+.62*rnd(a,b,key+2))*step-w)/scale
   if(cx*cx+cz*cz>(reach+spacing)**2)return
   const name=names[Math.floor(rnd(a,b,key+3)*names.length)]
   const dry=desert&&name==='poppy'
   if(dry&&rnd(a,b,key+4)>.37+moisture*2.3)return
   const broad=['heliconia','maranta','bromeliad','aloe','agave'].includes(name)
   const height=name==='lupine'&&c.biomeId==='tundra'?.43:1
   const members=1+Math.floor(count*(.51+.73*rnd(a,b,key+5)))
   const dir=tau*rnd(a,b,key+6),spread=broad?.65:.247+.19*patch
   const aspect=.48+.52*rnd(a,b,key+7)
   for(let j=0;j<members;j++){
    const id=key+j*29+17,angle=j*golden+.57*rnd(a,b,id)
    const radius=spread*sqrt(j)*(.84+.42*rnd(a,b,id+1))
    const dx=radius*cos(angle),dz=radius*sin(angle)*aspect
    const px=cx+dx*cos(dir)-dz*sin(dir),pz=cz+dx*sin(dir)+dz*cos(dir)
    const distance=Math.hypot(px,pz)
    if(distance>reach||landAt&&!landAt(px,pz))continue
    const avoid=broad?smooth((distance-.22)/.75):1
    const fade=growth*avoid*smooth((reach-distance)/(.29*reach))
    if(fade<.085)continue
    const width=size*(.68+.58*rnd(a,b,id+2))*(.89+.18*patch)*fade
    const stretch=stature*height*(.83+.33*rnd(a,b,id+3))
    // Each stem has its own height probe, including the children of a
    // clump on a slope. Its buried root/stem extends below the datum.
    const spot=point(px,pz,width*.009*stretch)
    if(!flat&&spot.y+shore<.32)continue
    const plant=model(name,+(rnd(a,b,id+4)>.5))
    place(plant,tau*rnd(a,b,id+5),width,spot,.76+.42*rnd(a,b,id+6),stretch)
   }
  })
 }
}
