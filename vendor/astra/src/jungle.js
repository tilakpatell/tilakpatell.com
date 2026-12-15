import {foldedSpray} from './woodland.js'
// All lengths are metres, Y up. Both levels of detail share branch locations.
// Only bark and canopy cards use textures. Ground plants and lianas are solid.
// Structural references:
// https://www.fs.usda.gov/rm/pubs/rmrs_gtr346.pdf
// https://www.kew.org/plants/strangler-fig
// https://records.data.kew.org/occurrences/e9c9a78b-34d1-46c9-9d8f-d6b08147c38d
const sat=x=>Math.min(1,Math.max(0,x))
// Family, height, trunk radius, crown spread, primary branches, pigment.
const hardwoods=[
 ['Kapok',28.2,.61,7.6,14,[.99,1.02,.76]],
 ['Banyan',14.3,.52,5.8,14,[.68,.88,.62]],null,
 ['Understory',6.3,.16,3.05,9,[.84,1.07,.79]],
 ['Dipterocarp',32.9,.72,7.8,15,[.82,.97,.68]],
 ['Strangler fig',18.6,.44,6.5,13,[.73,.96,.71]],
 ['Cloud forest hardwood',10.4,.38,4.73,11,[.71,.95,.67]],
 ['Pioneer',9.4,.19,3.3,8,[1.14,1.18,.71]]
]
// Long-term moisture, elevation and exposure control the broad structure.
// Patch and gap variation then determine recruitment within a stand.
export function jungleRegion(o,c,n,heightKm){
 const wet=sat(((c?.moisture??.76)-.48)*2.3)
 const mountain=sat((heightKm-.63)*.89+.62*(c?.slope||0))
 const province=.5+.23*Math.sin(39*n.x+27*n.z+o.seed)+.27*Math.cos(61*n.y-34*n.x)
 const palms=(1-mountain)*(.46+.34*wet+.2*province)
 return {mountain,wet,palms,province}
}
export function jungleForm(region,a,b,seed,k,q,w){
 const {mountain,wet,palms,province}=region
 // Irregular bands of gaps several cells across shelter younger cohorts.
 const drift=Math.sin(.35*a+.24*b+seed)+.76*Math.sin(.68*b-.31*a+17)
 const gap=sat((drift-.77)*1.92)
 const grove=.5+.26*Math.sin(.31*b-.27*a+seed)+.24*Math.cos(.51*a+.26*b)
 let species
 if(w<gap*.83)species=k<.58?7:k<.81?3:8
 else if(k<.072+.225*mountain)species=8
 else if(k<.145+.46*mountain)species=6
 else if(grove>.81&&k<.48+.19*province)species=9
 else if(k<.145+.46*mountain+.21*palms)species=2
 else if(k<.45+.15*mountain)species=3
 else if(k<.61)species=1
 else if(k<.67+.065*wet)species=5
 else if(k<.83)species=7
 else if(k<.83+.133*mountain)species=6
 else species=w<.18+.63*province?4:0
 const young=species===3||species===7||species>=8
 const size=(young?.43:.69)+(young?.91:.65)*Math.pow(q,young?1.27:.76)
 return {species,size,stretch:(1-.29*mountain)*(.92+.18*w+.08*wet),
  shade:.77+.19*q+.13*grove+.12*gap,epiphytes:!young&&w<.22+.51*wet+.22*mountain}
}
export function createJungle(T,near=true,groundOnly=false){
 const V=T.Vector3, up=new V(0,1,0), tau=Math.PI*2, golden=2.39996323
 const dir=(a,h=0)=>new V(Math.cos(a),h,Math.sin(a))
 const move=(p,d,s=1)=>p.clone().addScaledVector(d,s)
 const tint=(c,w)=>c.map(k=>k*w)
 const stream=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 function mesh(name){
  const pos=[],uv=[],rgb=[],idx=[],seams=[]
  function point(p,u,v,c){
   pos.push(p.x,p.y,p.z);uv.push(u,v);rgb.push(...c)
   return pos.length/3-1
  }
  function quad(a,b,c,d){idx.push(a,b,c,c,d,a)}
  // Transport the frame along bent branches to avoid twists at the forks.
  function tube(path,widths,N,col=[.79,.74,.62],repeat=.63){
   let axis,side,dist=0
   for(let i=0;i<path.length;i++){
    const p=path[i],r=widths[i]
    axis=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).normalize()
    if(!side)side=Math.abs(axis.z)<.84?new V(0,0,1):new V(1,0,0)
    side.addScaledVector(axis,-side.dot(axis)).normalize()
    const cross=axis.clone().cross(side)
    if(i)dist+=p.distanceTo(path[i-1])
    for(let j=0;j<=N;j++){
     const t=tau*j/N,rad=r*(N>6?1+.054*Math.cos(t*5+i*.38):1)
     const q=move(p,side,rad*Math.cos(t)).addScaledVector(cross,rad*Math.sin(t))
     const n=point(q,j/N,dist*repeat,col)
     if(i&&j)quad(n-N-2,n-N-1,n,n-1)
     if(j===N)seams.push([n-N,n])
    }
   }
  }
  function shoot(p,end,side,w,c){
   if(near)return foldedSpray(point,idx,p,end,side,w,c)
   const i=point(move(p,side,-w*.5),0,0,tint(c,.63))
   point(move(p,side,w*.5),1,0,tint(c,.66))
   point(move(end,side,w*.5),1,1,c)
   point(move(end,side,-w*.5),0,1,tint(c,1.09))
   quad(i,i+1,i+2,i+3)
  }
  function finish(){
   const g=new T.BufferGeometry()
   g.name=name
   for(const [key,data,size] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,size))
   g.setIndex(idx)
   g.computeVertexNormals()
   const normals=g.attributes.normal
   for(const [i,j] of seams){
    const v=new V().fromBufferAttribute(normals,i).add(new V().fromBufferAttribute(normals,j)).normalize()
    normals.setXYZ(i,v.x,v.y,v.z);normals.setXYZ(j,v.x,v.y,v.z)
   }
   g.computeBoundingBox();g.computeBoundingSphere()
   return g
  }
  return {point,quad,tube,shoot,finish,idx}
 }
 // Thin, high flanges at the trunk become shallow roots at the forest floor.
 function buttress(m,s,r){
  for(let k=0;k<(near?8:5);k++){
   const a=k*golden,forward=dir(a),right=dir(a+Math.PI/2),len=s*(2.1+1.8*r())
   let prev
   for(const f of (near?[0,.16,.49,.78,1]:[0,.44,1])){
    const base=move(new V(0,-.52,0),forward,.19*s+len*f).addScaledVector(right,.26*Math.sin(f*5+k))
    const w=s*(.23-.18*f),h=.42+s*(3.75*(1-f)**3+.28*(1-f))
    const n=m.point(move(base,right,-w),0,f*2,[.32,.32,.27])
    m.point(move(base,up,h),.5,f*2,[.79,.78,.62])
    m.point(move(base,right,w),1,f*2,[.39,.39,.29])
    if(prev!=null)for(let j=0;j<2;j++)m.quad(prev+j,prev+j+1,n+j+1,n+j)
    prev=n
   }
  }
 }
 function hardwood(k){
  const [name,h,rad,span,count,color]=hardwoods[k]
  const trunk=mesh(name+' bark'),leaf=mesh(name+' foliage'),r=stream(981+k)
  const detail=mesh(name+' epiphytes')
  const gnarled=k===6,fig=k===5,high=k===0||k===4
  const center=t=>new V((gnarled?1.58:.56)*Math.sin(5*t+k)*t,h*t,
   (gnarled?1.15:.73)*Math.sin((gnarled?9.2:4.3)*t+2*k)*t)
  const steps=near?12:6,stem=[],widths=[]
  for(let i=0;i<=steps;i++){
   const t=i/steps,p=center(t)
   if(!i)p.y=-.93
   stem.push(p);widths.push(rad*(1.04-.58*t-.37*t**8+.57*(1-t)**12))
  }
  const pigment=gnarled?[.62,.68,.43]:k===4?[.71,.63,.56]:fig?[.97,.9,.78]:k===7?[1.11,1.04,.87]:[.79,.74,.62]
  trunk.tube(stem,widths,near?13:6,pigment,.36+.059*k)
  if(k!==3&&k!==7)buttress(trunk,rad/.61,stream(82+k))
  // Lattice of aerial roots surrounds the host trunk and flares at ground level.
  if(fig)for(let j=0;j<(near?9:4);j++){
   const path=[],w=[],n=near?9:4
   for(let i=0;i<=n;i++){
    const f=i/n,t=.61*f,an=golden*j+.61*Math.sin(j+6*f)+.88*f
    const p=move(center(t),dir(an),.43*(1-.54*f)+.39*(1-f)**4+.21*Math.sin(7*f+j)**2)
    if(!i)p.y=-.94
    path.push(p);w.push(.146+.21*(1-f)**7-.082*f)
   }
   trunk.tube(path,w,near?5:3,pigment,.84)
  }
  if(near&&k!==7)for(let j=0;j<(gnarled?7:3);j++){
   const t=(.092+.27*j+.11*(j%2))%(gnarled?.77:.59)
   const a=golden*(j+k),p=move(center(t),dir(a),rad*(.93-.54*t)+(fig?.16:0))
   rosette(detail,p,a,.62+.16*Math.cos(15*j+k))
  }
  let anchor
  for(let j=0;j<count;j++){
   const f=j/(count-1),a=j*golden+.49*r(),d=dir(a),side=dir(a+Math.PI/2)
   const start=high?(k===4?.69:.59):k===7?.61:gnarled?.17:k===3?.25:.34
   const t=start+(.94-start)*f
   const root=center(t),len=span*(.78+.29*r())*(1-.79*f**5)
   const rise=h*(1-t)*((gnarled?.24:.42)+.31*r())+.45
   const elbow=move(root,d,len*.37).addScaledVector(up,rise*.57).addScaledVector(side,(r()-.5)*.76)
   const joint=move(root,d,len*.8).addScaledVector(up,rise*.78)
   const end=move(root,d,len).addScaledVector(up,rise)
   const w=rad*(.47-.23*f)
   if(near)trunk.tube([root,elbow,joint,end],[w,w*.76,w*.44,.033],5,pigment)
   else trunk.tube([root,elbow,end],[w,w*.73,.04],3)
   if(near&&(k===1||fig)&&j%3===0){
    const foot=new V(joint.x,-.69,joint.z)
    trunk.tube([joint,move(joint.clone().lerp(foot,.53),side,.22),foot],[.093,.053,.124],4,[.54,.51,.39])
   }
   if(near&&k!==7&&j%4===0)anchor=joint
   if(near&&k!==7&&j%4===1){
    // Drapes attach at both ends to actual scaffolds. A free pendant
    // drops from the low point with alternating leaves towards light.
    const sag=Math.min(anchor.y*.62,(gnarled?1.93:3.68)+1.54*Math.cos(k+j))
    const loop=[],radii=[]
    for(let i=0;i<=10;i++){
     const t=i/10
     const p=anchor.clone().lerp(joint,t).addScaledVector(up,-4*sag*t*(1-t))
     p.addScaledVector(side,.091*Math.sin(3*Math.PI*t))
     loop.push(p);radii.push(.033+.009*Math.cos(i+j))
     if(i%3===1)blade(detail,p,a+i,.31,-.15,.14,.087,[.09,.26,.038],5)
    }
    detail.tube(loop,radii,4,[.096,.118,.031],.17)
    const from=loop[5]
    const length=Math.min(from.y-.27,(gnarled?2.4:4.95)+2.12*Math.sin(2*j+k))
    const line=[],thick=[]
    for(let i=0;i<=7;i++){
     const f=i/7
     const p=move(from,up,-length*f).addScaledVector(side,.13*Math.sin(8*f+j)*f)
     line.push(p);thick.push(.026-.016*f)
     if(i>0)blade(detail,p,a+golden*i,.16+.077*Math.sin(k+i),-.19,.071,.074,[.083,.24,.032],4)
    }
    detail.tube(line,thick,3,[.09,.102,.027])
    rosette(detail,joint,a,.56)
   }
   const q=stream(4317+j*517+k),buds=stream(3019+j*701+k),size=span*(.38+.12*q())
   const hue=tint(color,(.69+.37*f)*(.82+.37*q()))
   if(near&&j%2===0&&t<.71){
    // Individual curled leaves underneath the canopy cast isolated
    // silhouettes over the folded groups behind the terminal twig.
    for(let i=0;i<8;i++){
     const tip=joint.clone().lerp(end,.19+.106*i)
     const reach=.14+.12*Math.abs(Math.sin(i+j+k))
     blade(detail,tip,a+(i%2?-1:1)*(1.06+.17*Math.cos(i)),reach,
      .06*Math.sin(i+j),.052,reach*.24,[.081,.203,.036],3)
    }
   }
   // Offset leafy sprays around each fork and give the exposed tier warmer tips.
   for(let b=0;b<(near||f>.78?(high?4:3):1);b++){
    let bud=end
    if(b){
     bud=move(end,dir(a+b*2.05,(buds()-.61)*.88),size*(.42+.23*buds()))
     trunk.tube([joint,bud],[w*.39,.021],3)
     if(!near)continue
    }
    // Large distant sprays cover neighbouring forks. Taper the top
    // whorl so the crown keeps its height as those forks resolve.
    const depth=size*(near?.79:(fig?1.08:1.19)-.1*f)
    for(let c=0;c<(near?7:8);c++){
     const an=a+c*golden+b*1.78,tilt=c===0?1.1:q()*1.42-.59
     const shoot=dir(an,tilt).normalize()
     const across=dir(an+Math.PI/2,(q()-.5)*1.38).normalize()
     const base=move(bud,shoot,-depth*.15)
     leaf.shoot(base,move(bud,shoot,depth*(.8+.5*q())),across,depth*(1.12+.44*q()),tint(hue,.72+.48*q()))
    }
   }
  }
  return [trunk.finish(),leaf.finish(),near&&detail.idx.length?detail.finish():null]
 }
 function palm(treeFern=false){
  const bark=mesh(treeFern?'Tree fern stem':'Palm bark')
  const leaf=mesh(treeFern?'Tree fern fronds':'Palm fronds'),r=stream(treeFern?437:177)
  const stem=[],width=[],steps=near?24:6
  for(let i=0;i<=steps;i++){
   const t=i/steps
   stem.push(treeFern?new V(.34*t*t,i?t*3.97:-.39,.27*Math.sin(3*t)):
    new V(2.15*t*t+.55*Math.sin(5*t),i?t*12.2:-.83,.75*Math.sin(3*t)))
   width.push((.213+.19*(1-t)**12+.074*t**12+(i%2)*.016)*(treeFern?.63:1))
  }
  bark.tube(stem,width,near?8:5,[.82,.74,.55],1.45)
  const crown=stem[steps]
  const count=treeFern?13:18
  for(let j=0;j<count;j++){
   const a=j*golden,side=dir(a+Math.PI/2),f=j/(count-1),L=(3.6+r()*1.61)*(treeFern?.51:1)
   const height=.03+f*1.36
   const ribs=[],radii=[]
   const segments=near?(treeFern?15:18):4
   const shade=tint(j===0?[.31,.17,.054]:treeFern?[.065,.237,.041]:[.106,.258,.048],.51+.68*f)
   for(let i=0;i<=segments;i++){
    const t=i/segments
    const mid=move(crown,dir(a),L*t*(1-.59*f**4)).addScaledVector(up,L*(height*t-(.54+.45*f)*t*t))
    ribs.push(mid);radii.push(.055*(1-.92*t))
    if(!i)continue
    const w=L*(.016+(treeFern?.163:.202)*Math.sin(Math.PI*(t-.5/segments))**.76)
    for(const sign of [-1,1]){
     const p=ribs[i-1].clone().lerp(mid,.21)
     const end=move(p,side,w*sign).addScaledVector(dir(a,-.57),w*(.48+.15*Math.sin(i+j)))
     end.y-=w*(.28+.24*Math.sin(i+sign*a))
     const axis=mid.clone().sub(ribs[i-1]).normalize()
     const d=L*(near?.67:.95)/segments
     const base=leaf.point(move(p,axis,-.56*d),0,0,tint(shade,.61))
     leaf.point(move(p,axis,.64*d),1,0,tint(shade,.73))
     if(near){
      const elbow=p.clone().lerp(end,.61).addScaledVector(up,w*.17)
      leaf.point(move(elbow,axis,d*.46),1,.61,shade)
      leaf.point(move(elbow,axis,-d*.58),0,.61,tint(shade,1.16))
      leaf.point(end,.5,1,tint(shade,1.27))
      leaf.quad(base,base+1,base+2,base+3)
      leaf.idx.push(base+3,base+2,base+4)
     }else{
      leaf.point(end,.5,1,tint(shade,1.31))
      leaf.idx.push(base,base+1,base+2)
     }
    }
   }
   bark.tube(ribs,radii,3,[.54,.63,.31])
  }
  return [bark.finish(),leaf.finish()]
 }
 function bamboo(){
  const cane=mesh('Bamboo culms'),leaves=mesh('Bamboo leaves'),r=stream(9837)
  for(let j=0;j<5;j++){
   const a=j*golden,h=6.7+4.1*r(),lean=1.06+1.46*r(),stems=[],thick=[]
   const path=t=>new V(0,t*h-.32,0).addScaledVector(dir(a),.36+t*t*lean)
   const tone=tint([.62,.93,.39],.83+.43*r())
   const n=near?16:5
   for(let i=0;i<=n;i++){
    const t=i/n,radius=.091*(1-.89*t**3)
    if(i&&near){stems.push(path(t-.004));thick.push(radius*1.25)}
    stems.push(path(t));thick.push(radius)
   }
   cane.tube(stems,thick,near?6:3,tone,.25)
   for(let i=0;i<8;i++){
    const p=path(.3+i*.09)
    const branch=a+golden*i
    const tip=move(p,dir(branch,.33),.73+.52*r())
    cane.tube([p,tip],[.023,.006],3,tone)
    for(let k=0;k<(near?7:3);k++){
     const f=(k+1)/(near?7:3)
     const origin=p.clone().lerp(tip,f)
     const heading=branch+(k%2?-.84:.89)
     const c=tint([.137,.297,.048],.58+.6*f)
     const w=near?.052:.143
     const side=dir(heading+Math.PI/2)
     const mid=move(origin,dir(heading,.18),.22)
     const x=leaves.point(origin,.5,0,tint(c,.61))
     leaves.point(move(mid,side,w),0,.5,c)
     leaves.point(move(origin,dir(heading,-.31),near?.55:.8),.5,1,tint(c,1.27))
     leaves.point(move(mid,side,-w),1,.5,tint(c,.91))
     leaves.quad(x,x+1,x+2,x+3)
    }
   }
  }
  return [cane.finish(),leaves.finish()]
 }
 // Ridged lanceolate leaves. The raised midrib splits the highlight in two.
 function blade(g,p,a,reach,rise,arch,width,color,N,arrow=false){
  const side=dir(a+Math.PI/2),out=dir(a),curl=Math.sin(3*a+61*p.y+11*reach)
  const notch=N>6&&curl>.37?Math.floor(N*(.36+.43*curl)):-1
  let last
  for(let i=0;i<N;i++){
   const t=i/N
   const w=width*(arrow?.055+.92*(1.-t)**.79+.11*Math.sin(t*5.5):.039+.96*Math.sin(t*Math.PI)**.78)
   const mid=move(p,out,t*reach).addScaledVector(up,t*rise+arch*4*t*(1-t)).addScaledVector(side,width*curl*t*t*.59)
   const c=tint(color,arrow?.69+.46*t:.41+.67*t)
   const wave=a*4.71+3.73*t,roll=w*.37*Math.sin(wave)
   const heel=arrow?-.34*reach*(1-t)**6:0
   const left=move(mid,side,-w*(i===notch?.74:1+.037*Math.sin(19*t+a)))
      .addScaledVector(up,roll+w*(.064*Math.sin(17*t+a)-.11))
   const right=move(mid,side,w*(1+.042*Math.cos(17*t+a)))
      .addScaledVector(up,-roll+w*(.077*Math.cos(18*t-a)-.09))
   const n=g.point(left.addScaledVector(out,heel),0,t,c)
   g.point(move(mid,up,w*(arrow?.087:.13)),.5,t,tint(c,1.26))
   g.point(right.addScaledVector(out,heel),1,t,tint(c,.82))
   if(i)for(let j=0;j<2;j++)g.quad(last+j,last+j+1,n+j+1,n+j)
   last=n
  }
  const tip=move(p,out,reach).addScaledVector(up,rise-width*(.22+.18*curl)).addScaledVector(side,width*curl*.65)
  const end=g.point(tip,.5,1,tint(color,1.16))
  g.idx.push(last,last+1,end,last+1,last+2,end)
 }
 function rosette(g,p,a,size){
  for(let j=0;j<7;j++){
   const f=j/7
   blade(g,p,a+j*golden,size*(.85-.59*f),size*(f-.23),size*.34,size*.112,
    [.085+.14*f,.193+.117*f,.039],3)
  }
 }
 function litter(){
  const g=mesh('Fallen leaves'),r=stream(71)
  for(let j=0;j<11;j++){
   const a=j*golden,p=dir(a).multiplyScalar(.23*r())
   p.y=.022+r()*.018
   blade(g,p,a+1.45,.11+.17*r(),-.028,.021,.025+.029*r(),tint([.249,.117,.032],.35+.64*r()),3)
  }
  return g.finish()
 }
 // Low forest plants use separate stem and leaf patterns. Giant taro
 // hangs sagittate leaves from long petioles. Ginger bears smaller
 // leaves spiralling around a cane at the margins of clearings.
 // https://www.nparks.gov.sg/florafaunaweb/flora/1/8/1875
 // https://www.nparks.gov.sg/florafaunaweb/flora/5/4/5480
 function understory(form){
  const g=mesh(['Heliconia','Giant taro','Spiral ginger'][form]),r=stream(148+form*327)
  const stem=[.094,.175,.038]
  if(form===2)for(let k=0;k<(near?3:2);k++){
   const a=k*golden+.36*r(),foot=dir(a).multiplyScalar(.16),h=.68+.68*r()
   const path=[],rad=[]
   const count=near?10:6
   for(let j=0;j<=count;j++){
    const t=j/count,b=a+1.4*j
    const joint=move(foot,up,h*t-.092).addScaledVector(dir(a),.29*t*t).addScaledVector(dir(b),.022)
    path.push(joint);rad.push(.022-.015*t)
    if(j>=count*.3){
     const hue=tint([.096,.236,.052],.7+.21*r()+.25*t)
     blade(g,joint,b,.19+.17*r(),.3*t-.18,.076,.049+.04*r(),hue,near?7:3)
    }
   }
   g.tube(path,rad,4,stem)
  }else for(let i=0;i<(near?8:5);i++){
   const t=i/(near?8:5),a=i*golden+.34*r(),base=new V(0,-.14,0)
   const tip=move(base,dir(a),.13+.21*r())
   tip.y=form===1?.31+.7*t+.13*r():.11+.33*t+.14*r()
   const elbow=base.clone().lerp(tip,.43).addScaledVector(dir(a),-.066)
   g.tube([base,elbow,tip],[.034,.024,.017],4,stem)
   if(form===1){
    const hue=tint([.051,.146,.061],.84+.36*r())
    blade(g,tip,a,.41+.21*r(),-.27+.48*t,.16,.154+.119*r(),hue,near?14:4,true)
   }else{
    const hue=tint([.057+.064*t,.165+.11*t,.028],.74+.41*r())
    blade(g,tip,a,.76-.45*t+.23*r(),.025+.79*t,.41-.17*t,.069+.057*r(),hue,near?13:4)
   }
  }
  return g.finish()
 }
 // Pinnate fronds, woody scrub and low forbs use the same solid material
 // as grasses. Each clump replaces one tuft in the existing planting grid.
 function bracken(){
  const g=mesh('Bracken'),r=stream(730)
  for(let i=0;i<6;i++){
   const a=i*golden+.44*r(),l=.38+r()*.29,tip=.06+.36*r()
   const front=dir(a),side=dir(a+Math.PI/2)
   const stem=t=>move(new V(0,-.046+tip*t+.98*l*t*(1-t),0),front,l*t)
   const hue=tint([.083,.185,.038],.68+.47*r())
   let last
   for(let j=0;j<=8;j++){
    const t=j/8,p=stem(t),base=g.point(move(p,side,-.004),.48,t,hue)
    g.point(move(p,side,.004),.52,t,hue)
    if(j)g.quad(last,last+1,base+1,base)
    last=base
    if(j<2)continue
    for(const sign of [-1,1]){
     const w=(1.14-t)*(.14+.061*r()),c=tint(hue,.63+.61*t)
     // Six points per pinna, including a raised midrib. The two halves
     // roll about that ridge and taper together at the hanging tip.
     const n=g.point(p,.5,0,c)
     const end=move(p,side,sign*w).addScaledVector(front,.066)
     end.y+=.023*r()-.13*w
     const width=.009+.07*w,roll=.58*width*Math.sin(2*j+sign*a)
     const axis=end.clone().sub(p).normalize()
     const across=front.clone().projectOnPlane(axis).normalize()
     const mid=p.clone().lerp(end,.41).addScaledVector(up,.13*w)
     g.point(move(mid,across,-width).addScaledVector(up,roll),0,.41,tint(c,.88))
     g.point(move(mid,up,.51*width),.5,.41,tint(c,1.31))
     g.point(move(mid,across,width).addScaledVector(up,-roll),1,.41,c)
     g.point(move(mid.clone().lerp(end,.57),across,-width*.57).addScaledVector(up,.027*w),0,.75,c)
     g.point(end,.5,1,tint(c,1.48))
     g.idx.push(n,n+1,n+2,n,n+2,n+3,n+1,n+4,n+2,n+4,n+5,n+2,n+2,n+5,n+3)
    }
   }
  }
  return g.finish()
 }
 function scrub(bloom){
  const g=mesh(bloom?'Meadow stars':'Heath'),r=stream(bloom?101:708)
  const foot=new V(0,-.064,0)
  for(let k=0;k<(bloom?4:6);k++){
   const a=k*golden,tip=dir(a).multiplyScalar(.062+.29*r())
   tip.y=bloom?.24+.17*r():.36+.42*r()
   g.tube([foot,tip],[bloom?.004:.013,.002],3,[.136,.119,.032],1.12)
   for(let j=0;j<(bloom?3:8);j++){
    const o=foot.clone().lerp(tip,.27+.69*r())
    const c=bloom?[.11,.18,.043]:[.088,.117,.055]
    blade(g,o,a+j*golden,.056+r()*.073,bloom?.039:.115,.03,bloom?.016:.032,tint(c,.64+.59*r()),2)
   }
   if(!bloom)continue
   const amber=[.57,.293,.048],cream=[.69,.61,.44]
   for(let j=0;j<6;j++){
    const an=a+tau*j/6,end=move(tip,dir(an,.18+r()*.32),.029)
    const side=dir(an+Math.PI/2),petal=k%3?cream:[.58,.202,.109]
    const n=g.point(tip,.5,1,amber)
    g.point(move(end,side,-.012),.09,1,petal)
    g.point(move(end,side,.012),.91,1,petal)
    g.idx.push(n,n+1,n+2)
   }
  }
  return g.finish()
 }
 if(groundOnly)return {fern:bracken(),bloom:scrub(true),brush:scrub(false)}
 function vines(){
  const g=mesh('Climbing liana'),r=stream(101)
  const path=[],radii=[]
  for(let i=0;i<=12;i++){
   const t=i/12,p=dir(t*5.2).multiplyScalar(.48+1.46*Math.sin(Math.PI*t)**2)
   p.y=-.61+t*10.1
   path.push(p);radii.push(.047-.025*t)
   if(i>0&&i<12)for(const side of [-1,1]){
    blade(g,p,t*5.2+side*.85,.29+.25*r(),-.17+.26*r(),.13,.12,[.12,.28,.042],near?8:3)
   }
  }
  g.tube(path,radii,3,[.105,.078,.032],.06)
  return g.finish()
 }
 return {trees:[...hardwoods.map((d,i)=>d?hardwood(i):palm()),palm(true),bamboo()],
   undergrowth:understory(0),taro:understory(1),ginger:understory(2),vines:vines(),litter:litter()}
}


