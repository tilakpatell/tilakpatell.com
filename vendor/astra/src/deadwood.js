import * as T from 'three'

// Bark loss, branch retention and collapse into the litter follow the
// progression of coarse woody debris decay classes. Individual pieces
// represent different ages, rather than decaying while the camera moves.
// https://research.fs.usda.gov/sites/default/files/2023-02/2000_field_manual_western_washington.pdf
const {cos,sin,PI,max,min}=Math,tau=2*PI,V=T.Vector3,up=new V(0,1,0)
function part(name){
 const pos=[],uv=[],color=[],idx=[]
 function add(x,y,z,u,v,c){
  pos.push(x,y,z);uv.push(u,v);color.push(...c)
  return pos.length/3-1
 }
 const quad=(a,b,c,d)=>idx.push(a,b,c,a,c,d)
 function finish(){
  const g=new T.BufferGeometry()
  g.name=name
  for(const [key,array,n] of [['position',pos,3],['uv',uv,2],['color',color,3]])
   g.setAttribute(key,new T.Float32BufferAttribute(array,n))
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere()
  return g
 }
 return {add,quad,finish,idx}
}
export function deadwoodModel(kind,variant){
 const snag=kind==='snag',lying=kind==='log',base=part(kind+' bark'),cut=part(kind+' rings')
 const N=17,rows=lying?8:6,phase=variant*3.1+1
 const weathered=variant===1
 const cap=[]
 for(let i=0;i<=rows;i++){
  const f=i/rows
  const ring=[]
  const x=.16*sin(3*f+phase)*f,z=.19*f*sin(4*f+phase)
  for(let j=0;j<=N;j++){
   const a=j*tau/N
   const r=(1-.31*f+.37*(1-f)**7)*(1+.094*cos(7*a+phase)+.044*sin(4*a+3*f))
   const tip=sin(6*a+.57)+.87*cos(9*a-phase)+.57*sin(3*a)
   const y=f+(i===rows?(lying||snag?.018:.109)*tip:0)
   const px=x+r*cos(a),pz=z+r*sin(a)
   const tone=.54+.24*f+.16*sin(5*a+phase)
   const c=weathered?[tone*.63,tone*.98,tone*.51]:[tone,tone*.85,tone*.71]
   const p=base.add(px,y,pz,j/N,f*(snag||lying?3.7:1.),c)
   if(i&&j)base.quad(p-N-2,p-1,p,p-N-1)
   ring.push([px,y,pz])
  }
  if(!i||i===rows)cap.push(ring)
 }
 // The torn cap has an inset sapwood band, fractured fibres and an
 // irregular dark centre. Tips are shared with the outer bark strip.
 for(const [top,ring] of cap.entries()){
  const h=top?1:0,sign=top?1:-1
  const center=cut.add(0,h-sign*(lying||snag?.009:.112),0,.5,.5,[.11,.053,.019])
  let last
  for(const width of [.21,.86,1.]){
   const row=[]
   for(let j=0;j<=N;j++){
    const [x,y,z]=ring[j]
    const inset=width===1?0:width<.42?.82:.36
    const py=h+width*(y-h)-sign*inset*(lying||snag?.014:.127)
    const hue=.61+.24*width+.13*sin(j*8+phase)
    const bark=width===1?.37:1
    const c=[hue*.48*bark,hue*.24*bark,hue*.086*bark]
    const k=cut.add(width*x,py,width*z,.5+.38*width*x,.5+.38*width*z,c)
    if(j&&last)cut.quad(last[j-1],last[j],k,k-1)
    if(j&&!last)cut.idx.push(center,k-1,k)
    row.push(k)
   }
   last=row
  }
 }
 // Retained branches start as a broad collar, bend outward and terminate
 // in a splintered break. Shorter, older pieces have lost their forks.
 function limb(origin,a,span,bend,radius,slope,fork=false){
  const face=new V(cos(a),0,sin(a)),side=new V(-sin(a),0,cos(a))
  const n=fork?5:7,tip=[]
  let crotch
  const path=fork?[0,.47,1]:[0,.17,.48,.82,1]
  for(const f of path){
   const center=origin.clone().addScaledVector(face,f*span).addScaledVector(side,bend*span*f*f)
   center.y+=(.019*f+(.041*slope)*f*f)*span
   if(f===.48)crotch=center
   const rad=radius*(.47+.53*(1-f)**2+.38*(1-f)**9)
   for(let l=0;l<=n;l++){
    const angle=l*tau/n,rough=1+.078*sin(3*angle+2*a)
    const p=center.clone().addScaledVector(side,rad*rough*sin(angle))
    p.y+=rad*rough*cos(angle)*.066
    if(f===1){
     p.addScaledVector(face,rad*(.55*sin(angle+a)+.47*cos(3*angle+a)))
     tip.push(p)
    }
    const k=base.add(p.x,p.y,p.z,l/n,f*span*.34,[.61,.53,.43])
    if(f&&l)base.quad(k-n-2,k-n-1,k,k-1)
   }
   if(f===1){
    const mid=cut.add(center.x,center.y,center.z,.5,.5,[.21,.114,.06])
    tip.forEach((p,i)=>{
     const t=i*tau/n
     const id=cut.add(p.x,p.y,p.z,.5+.12*sin(t),.5+.12*cos(t),[.41,.24,.113])
     if(i)cut.idx.push(mid,id-1,id)
    })
   }
  }
  return crotch
 }
 if(lying||snag)for(let j=0;j<(snag?8:5);j++){
  const a=j*2.39996+phase+.34*sin(j*3.7),y=.19+.65*j/(snag?8:5)+.03*sin(3*j+phase)
  const length=(weathered?.73:1.)*(1+.47*cos(j*4))*(snag?3.8:2.04)
  const root=new V(.16*sin(3*y+phase)*y+.54*cos(a),y,.19*y*sin(4*y+phase)+.54*sin(a))
  const side=sin(a)>.2?-1:1
  const crotch=limb(root,a,length,.36*side,.326-.108*y,sin(2*a))
  if(!weathered&&length>2.55)limb(crotch,a-.72*side,length*.61,-.15*side,.135,1.2,true)
 }
 return [base.finish(),cut.finish()]
}

export function createDeadwood(mesh,rnd){
 const cache=new Map(),holder=new T.Object3D(),tint=new T.Color()
 function add(kind,variant,origin,axis,radius,length,tone){
  const key=kind+variant
  if(!cache.has(key)){
   const [bark,cut]=deadwoodModel(kind,variant)
   cache.set(key,[mesh(bark,variant?'decay':'bark',120),mesh(cut,'heartwood',120)])
  }
  holder.position.copy(origin)
  holder.quaternion.setFromUnitVectors(up,axis)
  holder.rotateY((tone-.67)*tau/.44)
  holder.scale.set(radius,length,radius)
  holder.updateMatrix()
  tint.setRGB(tone,tone,tone)
  for(const m of cache.get(key)){
   if(m.count>=m.instanceMatrix.count)continue
   m.setMatrixAt(m.count,holder.matrix)
   m.setColorAt(m.count++,tint)
  }
 }
 return (a,b,seed,x,z,range,point,shore,flat,size,stretch)=>{
  const kind=rnd(a,b,seed+13841)
  if(kind>.081)return false
  const scale=size*min(1,max(0,(99-range)/22))
  if(scale<.08)return true
  const decayed=+(rnd(a,b,731)>.49)
  const tone=.67+.44*rnd(a,b,604)
  const radius=(.259+.24*rnd(a,b,338))*scale*(1-.17*decayed)
  const foot=point(x,z,.19).clone()
  if(kind<.021){
   const height=scale*(5.2+4.7*rnd(a,b,857))*stretch
   const axis=new V(.13*sin(a),1,.16*cos(b)).normalize()
   add('snag',decayed,foot,axis,radius,height,tone)
   return true
  }
  const stump=scale*(.62+.91*rnd(a,b,716))+.17
  add('stump',decayed,foot,up,radius,stump,tone)
  if(kind<.037)return true
  const angle=tau*rnd(a,b,612),dx=cos(angle),dz=sin(angle)
  const offset=radius*2.05,length=scale*(3.37+4.52*rnd(a,b,519))
  const from=point(x+dx*offset,z+dz*offset,0).clone()
  const to=point(x+dx*(offset+length),z+dz*(offset+length),0).clone()
  if(!flat&&min(from.y,to.y)+shore<.4)return true
  const mid=point(x+dx*(offset+.5*length),z+dz*(offset+.5*length),0)
  // Do not bridge ravines. Support both ends on independently sampled
  // terrain, then lower older logs as their lower half rots into soil.
  if(Math.abs(mid.y-(from.y+to.y)*.5)>radius*.83)return true
  from.y+=radius*(.67-.42*decayed)
  to.y+=radius*(.49-.27*decayed)
  const axis=to.sub(from),d=axis.length()
  add('log',decayed,from,axis.normalize(),radius*.88,d,tone)
  return true
 }
}
