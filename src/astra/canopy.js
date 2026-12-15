// Eight silhouettes and their overhead views share one mipmapped atlas. At distance the
// same stand uses nine intersecting quads instead of thousands of twigs.
import * as T from 'three'
import {terrainHeight} from './terrain.js'
import {marshAt} from './marsh.js'
import {marshForm,KIND_LIFT} from './woodland.js'
import {elevated} from './elevate.js'
// Nested subsets of one planet-fixed lattice. A quarter of the stands
// survive to the middle distance, a sixteenth reach the outer foothills.
// Each site is submitted once. All bands share an atlas and a program.
const stride=10.8,side=36
const reach=[1880,1030,5120]
export function woodland(stream,rnd) {
 const c=document.createElement('canvas')
 c.width=4096;c.height=2048
 const ctx=c.getContext('2d'),r=stream(119)
 ctx.scale(1,2)
 const tau=Math.PI*2
 let pigment
 function tuft(x,y,width,height,tone,spray=0){
  for(let i=0;i<15;i++){
   const a=r()*tau,t=Math.sqrt(r()),dx=Math.cos(a)*t,dy=Math.sin(a)*t
   const v=tone*(.74+.36*r()-.19*dy)
   ctx.fillStyle='rgb('+pigment.map(c=>Math.round(c*v)).join(',')+')'
   ctx.beginPath()
   const w=(.11+.26*r())*width,h=(.15+.29*r())*height,twist=r()-.5
   if(spray){
    // Forked, hanging needle sprays. Fine tips resolve as gaps at the
    // close edge of the atlas band, while mip levels keep a solid core.
    const u=x+dx*width,s=y+dy*height,k=spray*(.93+twist)
    ctx.moveTo(u-k*w,s-h*.72)
    ctx.lineTo(u+k*w*1.37,s+h*(1.51+dy))
    ctx.lineTo(u+k*w*.09,s+h*.53)
    ctx.lineTo(u+k*w*.26,s+h*1.79)
    ctx.lineTo(u-k*w*1.22,s+h*.16)
   }else ctx.ellipse(x+dx*width,y+dy*height,w*.93,h*.86,twist,0,tau)
   ctx.fill()
  }
 }
 function palm(){
  ctx.strokeStyle='#584833';ctx.lineWidth=7
  ctx.beginPath();ctx.moveTo(231,503);ctx.quadraticCurveTo(257,378,256,116);ctx.stroke()
  for(let j=0;j<24;j++){
   const a=j*2.39996,L=129+83*r()
   const rise=63+112*r(),fall=101+131*r()
   for(let i=1;i<18;i++){
    const t=i/18,x=L*Math.cos(a)*t,y=L*Math.sin(a)*t
    const w=2+15*Math.sin(t*Math.PI),v=.49+.62*r()
    tuft(256+x,116-rise*t+fall*t*t,w*.97,w*1.26,v)
    tuft(256+x,768+y,w,w,.16+v)
   }
  }
 }
 for(let species=0;species<8;species++){
  pigment=[[61,85,41],[76,96,44],[66,99,45],[69,109,46],
   [89,112,47],[63,85,44],[59,87,46],[84,94,39]][species]
  ctx.save()
  ctx.translate(species*512,0)
  ctx.beginPath();ctx.rect(4,4,504,1016);ctx.clip()
  if(species===3){palm();ctx.restore();continue}
  ctx.fillStyle=species===4?'#bcb5a3':'#443626'
  // Tapered feet and a wider scaffold survive alpha-tested mip levels.
  const bole=species===5?13:species===2?10:8
  ctx.beginPath();ctx.moveTo(251,118);ctx.lineTo(261,118)
  ctx.lineTo(256+bole,462);ctx.lineTo(256+1.61*bole,505)
  ctx.lineTo(256-1.61*bole,505);ctx.lineTo(256-bole,462);ctx.fill()
  for(const sign of [-1,1]){
   ctx.beginPath();ctx.strokeStyle='#4b3b27';ctx.lineWidth=bole*.86
   ctx.moveTo(256,375);ctx.quadraticCurveTo(256+sign*12,272,256+sign*107,152);ctx.stroke()
  }
  const high=species===2||species===5,tier=species===6,column=species===4
  const needle=species===0||tier
  for(let j=0;j<118;j++){
   const f=j/118,a=2.4*j,base=420-372*f
   let span=needle?149*(1-f)**.74+8:Math.sqrt(1-(2*f-1)**2)*(high?198:171)
   if(tier)span*=1+.16*Math.cos(f*48.)
   if(species===5)span*=.76+.14*Math.cos(f*39.)+.1*Math.sin(11.*a)
   if(column)span*=.73
   if(species===7)span*=1+.12*Math.sin(3*a)
   const dx=Math.cos(a)*span*(.65+r()*.4),dy=(high?-31:species?-57:11)+r()*29
   ctx.beginPath();ctx.strokeStyle='#372b1c';ctx.lineWidth=2
   const y=tier?37*Math.round(base/37)+16+8*Math.cos(5*a):species===5?base*.69+51:high?base*.39+54:column?base*.84+53:species?base*.72+52:base
   ctx.moveTo(256,y);ctx.lineTo(256+dx,y+dy);ctx.stroke()
   for(let k=1;k<=4;k++)tuft(256+dx*k*.25,y+dy*k*.25,(needle||species===5?18:36)+r()*15,(high?20:needle?12:30)+r()*10,.42+.66*f+.27*r(),needle||species===5?Math.sign(dx):0)
  }
  for(let i=0;i<165;i++){
   const a=i*2.4,t=1-i/165,d=t*(169+36*r())*(high?1.+.09*Math.sin(3*a):species?1:.87)
   tuft(256+Math.cos(a)*d,768+Math.sin(a)*d,32,31,.63+.43*r()+.37*(1-t))
  }
  ctx.restore()
 }
 const tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace
 tex.anisotropy=2
 const pos=[],uv=[],index=[],norm=[],crown=[]
 for(let i=0;i<3;i++){
  const H=10+4*r(),W=i===1?9:11,x=i===0?0:(i===1?4:-4),z=i===0?0:4*r()-2
  for(let j=0;j<3;j++){
   const angle=i*1.55+j*1.57,top=j===2,start=pos.length/3
   for(let b=0;b<2;b++)for(let a=0;a<2;a++){
    const X=(a-.5)*W,Z=top?(b-.5)*W:0
    pos.push(x+X*Math.cos(angle)-Z*Math.sin(angle),top?H*.62:H*b,z+X*Math.sin(angle)+Z*Math.cos(angle))
    uv.push(.008+.984*a,((top?0:1)+.005+.99*b)*.5)
    norm.push((X*Math.cos(angle)-Z*Math.sin(angle))/W,top?.83:.44+.41*b,
      (X*Math.sin(angle)+Z*Math.cos(angle))/W)
    crown.push(i)
   }
   if(top){
    const apex=start+4
    pos.push(x,H*(.78+.09*r()),z)
    norm.push(0,1,0);uv.push(.5,.25);crown.push(i)
    index.push(start,start+1,apex,start+1,start+3,apex,start+3,start+2,apex,start+2,start,apex)
   }else index.push(start,start+1,start+3,start+3,start+2,start)
  }
 }
 const g=new T.BufferGeometry()
 for(let [key,list,size] of [['position',pos,3],['normal',norm,3],['uv',uv,2]])g.setAttribute(key,new T.Float32BufferAttribute(list,size))
 g.setAttribute('crown',new T.Float32BufferAttribute(crown,1))
 g.setIndex(index)
 const mat=new T.MeshLambertMaterial({side:T.DoubleSide,map:tex,alphaTest:.32})
 mat.alphaToCoverage=true
 const climate=mat.userData.climate={value:new T.Vector4(.5,0,0,1)}
 mat.userData.rainforest={value:new T.Vector4()}
 mat.userData.profile={value:new T.Vector4()}
 mat.userData.cover={value:1}
 mat.onBeforeCompile=s=>{
   s.uniforms.standCover=mat.userData.cover
   s.uniforms.groveClimate=climate
   s.uniforms.groveRegion=mat.userData.rainforest
   s.uniforms.crownTerrain=mat.userData.profile
   s.vertexShader='uniform float standCover; uniform vec4 groveClimate,groveRegion,crownTerrain; attribute float crown; varying float crownTint;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      float site=instanceMatrix[0].x*12.57+instanceMatrix[0].z*17.13;
      float variety=fract(site+crown*.382);
      float broad=step(groveClimate.x,variety);
      crownTint=fract(site*1.57+crown*.734);
      float tropical=groveRegion.w<0.?0.:step(fract(site*.814+crown*.259),groveClimate.y);
      float frond=tropical*step(variety,.29*groveRegion.y);
      float tall=tropical*(1.-frond)*step(crownTint,.42-.25*groveRegion.x);
      float pattern=fract(site*3.114+crown*.411);
      float needleForm=pattern<.39?0.:(pattern<.63?5.:6.);
      float broadForm=pattern<.4?1.:(pattern<.76?4.:7.);
      float family=mix(mix(needleForm,broadForm,broad),1.+tall+2.*frond,tropical);
      if(groveRegion.w<0.)family=pattern<.58?5.:(pattern<.83?1.:7.);
      vMapUv.x=.125*(family+mix(vMapUv.x,1.-vMapUv.x,step(.5,crownTint)));
   `).replace('#include <color_vertex>',`#include <color_vertex>
      vColor.rgb=vec3(instanceColor.r);`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 root=(modelMatrix*instanceMatrix[3]).xyz;
      float range=distance(cameraPosition,root);
      // Follow the same tangent-to-relief blend as trHit. A transition
      // on a steep hillside must not leave a pedestal under the trees.
      float H=crownTerrain.w;
      float tangent=(1.-smoothstep(.025*H,.065*H,cameraPosition.y))*
                    (1.-smoothstep(.04*H,.21*H,range));
      float slope=dot(root.xz,crownTerrain.xy)-.5*dot(root.xz,root.xz)*crownTerrain.z-1.26;
      float lift=tangent*(slope-root.y)/length(instanceMatrix[1].xyz);
      float edge=instanceColor.b;
      float blend=length(vec3(root.xz,.68*cameraPosition.y));
      float fade=(groveRegion.w< -1.5?smoothstep(193.,267.,blend):groveRegion.w<0.?smoothstep(137.,198.,blend):smoothstep(78.,126.,blend))
        *(1.-smoothstep(.66*edge,edge,range));
      fade*=1.-(groveRegion.w<0.?smoothstep(640.,1350.,cameraPosition.y):smoothstep(1550.,2800.,cameraPosition.y));
      fade*=smoothstep(instanceColor.g-.065,instanceColor.g+.065,standCover);
      fade*=smoothstep(.043,.21,standCover);
      transformed.y*=groveClimate.w*(.77+.42*crownTint+.27*groveClimate.y*step(0.,groveRegion.w)+.13*(1.-broad)
                    +1.26*tall-.24*frond-.28*tropical*groveRegion.x);
      transformed.xz*=(.89+.18*broad+.12*groveClimate.y+.27*tall-.34*frond);${elevated('plants')?`
      // Elevation 'plants': the near trees stand at their kind's true height
      // (woodland.js), and a card stands for them at the hand-over, so it
      // rises by the share its kind of stand rose; the tropical forms were
      // not changed.
      float kindLift=mix(groveRegion.w<0.?${KIND_LIFT.swamp.toFixed(3)}:mix(${KIND_LIFT.needle.toFixed(3)},${KIND_LIFT.broad.toFixed(3)},broad),1.,tropical);
      transformed.y*=kindLift;
      transformed.xz*=pow(kindLift,.7);`:``}
      if(family==4.){transformed.y*=1.29;transformed.xz*=.78;}
      if(family==5.)transformed.y*=1.33+.32*pattern;
      if(family==6.){transformed.y*=1.21+.31*variety;transformed.xz*=1.07+.22*crownTint;}
      if(family==7.){transformed.y*=.91;transformed.xz*=1.13;}
      // A wetland hummock supports one tree. Side crowns four metres
      // off this root would frequently hang over open water on both sides.
      if(groveRegion.w<0.){
       fade*=1.-step(.5,crown);
       transformed.y*=groveRegion.w< -1.5?.66:.91;
       transformed.xz*=groveRegion.w< -1.5?.81:.94;
      }
      transformed.xz*=1.+.48*step(1100.,edge)*smoothstep(640.,940.,range);
      transformed.xz*=1.+1.03*step(3000.,edge)*smoothstep(1210.,1820.,range);
      transformed.x+=transformed.y*(variety-.5)*.17;`)
   s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`transformed*=fade;
      transformed.y+=lift;
      #include <project_vertex>`)
   s.fragmentShader='varying float crownTint; uniform vec4 groveClimate,groveRegion;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb*=mix(vec3(.77,.79,.74),vec3(1.22,1.12,.93),crownTint);
      if(groveRegion.w<0.)diffuseColor.rgb*=vec3(1.41,1.68,1.21);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.45,.53),groveClimate.z*(.24+.44*crownTint));
    `).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
     // Keep the upward-facing envelope on the back of a cutout too.
     normal=gl_FrontFacing?normal:-normal;`)
 }
 const trees=new T.Group()
 trees.material=mat
 trees.prepare=streamStands(trees,g,mat,rnd)
 return trees
}

// Only entering rows need new transforms. Frustum culling keeps tiles behind
// the observer off the GPU. The height grids never recenter on the eye,
// so refilling a tile cannot move its trees relative to a ridge.
export function streamStands(group,geometry,material,rnd){
 const tiles=new Map(),pool=[[],[],[]]
 const n=new T.Vector3(),p=new T.Vector3(),root=new T.Object3D(),color=new T.Color()
 const turn=new T.Matrix3()
 let state
 function fill(a,b,band){
  const {i,j,k,R,o,sign,origin,axes,marsh,cover}=state
  const span=band===2?side*3:side
  const mesh=pool[band].pop()||new T.InstancedMesh(geometry,material,span*span*(band===2?1/16:band===1?.75:.25))
  mesh.band=band
  mesh.count=0
  mesh.boundingSphere??=new T.Sphere()
  const bounds=new T.Box3()
  const seed=Math.floor(o.seed*57)
  const cells=band===2?12:6,cols=span/cells+1
  const heights=new Float64Array(cols*cols).fill(NaN)
  function normal(x,z){
   n[i]=x/R;n[j]=z/R
   n[k]=sign*Math.sqrt(Math.max(0,1-n[i]*n[i]-n[j]*n[j]))
   return n
  }
  function elevation(x,z){
   const idx=x*cols+z
   if(Number.isNaN(heights[idx])){
    const t=normal((a*span+x*cells)*stride,(b*span+z*cells)*stride)
    heights[idx]=R*terrainHeight(t,1,o.seed,o.r,!!o.map,o.eq||o.temp||0,0)
   }
   return heights[idx]
  }
  const hop=band===2?4:1
  for(let ix=0;ix<span;ix+=hop)for(let iz=0;iz<span;iz+=hop){
   let x=ix,z=iz
   if(band===2){
    const block=Math.floor(4*rnd((a*span+x)/4,(b*span+z)/4,seed+9162))
    x+=2*(block>>1);z+=2*(block&1)
   }
   let A=a*span+x,B=b*span+z
   const selected=Math.floor(4*rnd(Math.floor(A/2),Math.floor(B/2),seed+261))
   if(band===2){
    x+=selected>>1;z+=selected&1
    A=a*span+x;B=b*span+z
   }else{
    if(+(((A&1)*2+(B&1))!==selected)!==band)continue
    if(!marsh&&band===0&&(((A>>1)&1)*2+((B>>1)&1))===Math.floor(4*rnd(Math.floor(A/4),Math.floor(B/4),seed+9162)))continue
   }
   const cluster=.5+.24*Math.sin(.42*A+.27*B+seed)+.26*Math.cos(.18*A-.57*B)
   let thresh=(rnd(A,B,seed+47)+.02-.41*cluster)/.48
   if(thresh>=1.065)continue
   const x0=x+rnd(A,B,74),z0=z+rnd(B,A,931)
   const px=(a*span+x0)*stride,pz=(b*span+z0)*stride
   if(cover){
    const local=cover(normal(px,pz))
    if(local<.05)continue
    thresh+=.78*(1-local)
    if(thresh>=1.065)continue
   }
   const ax=Math.floor(x0/cells),az=Math.floor(z0/cells),fx=x0/cells-ax,fz=z0/cells-az
   let h
   if(marsh){
    const root=normal(px,pz)
    const wet=marshAt(o,root)
    if(!wet||wet.weight<rnd(A,B,87))continue
    if(!marshForm(wet.type,wet.elevation,cluster,rnd(A,B,746),rnd(A,B,4)*.86))continue
    h=wet.weight>.995?wet.level+wet.elevation:R*terrainHeight(root,1,o.seed,o.r,false,o.eq||o.temp||0,0)
   }else{
    h=(1-fz)*((1-fx)*elevation(ax,az)+fx*elevation(ax+1,az))+
       fz*((1-fx)*elevation(ax,az+1)+fx*elevation(ax+1,az+1))
    if(!o.map&&h<1.8+6*rnd(A,B,621))continue
   }
   normal(px,pz)
   root.position.copy(n).multiplyScalar(R+h-1.26).sub(origin).applyMatrix3(axes)
   bounds.expandByPoint(root.position)
   root.rotation.y=2*Math.PI*rnd(A,B,7)
   root.scale.setScalar(.58+.78*rnd(A,B,376))
   root.updateMatrix()
   mesh.setMatrixAt(mesh.count,root.matrix)
   color.setRGB(.73+.5*rnd(A,B,4),thresh,reach[band]*(.8+.11*cluster+.09*rnd(A,B,12)))
   mesh.setColorAt(mesh.count++,color)
  }
  if(mesh.count){
   bounds.expandByScalar(band===2?76:54).getBoundingSphere(mesh.boundingSphere)
   mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
   group.add(mesh)
  }
  return mesh
 }
 function evict(id,mesh){
   if(mesh.parent)group.remove(mesh)
   pool[mesh.band].push(mesh)
   tiles.delete(id)
 }
 return (v,axes,{up,ground,i,j},k)=>{
  const o=v.obj,R=o.r*1000,sign=Math.sign(up[k]),marsh=v.marsh?.type||''
  p.copy(up).multiplyScalar(R*(1+ground))
  if(!state||state.o!==o||state.marsh!==marsh||state.i!==i||state.j!==j||state.sign!==sign||state.origin.distanceToSquared(p)>6400*6400){
   for(const [id,mesh] of tiles)evict(id,mesh)
   state={o,i,j,k,sign,R,marsh,cover:o.map?v.earthCover:null,axes:axes.clone(),inverse:axes.clone().transpose(),origin:p.clone(),x:Infinity,z:Infinity}
  }
  group.matrixAutoUpdate=false
  group.matrix.setFromMatrix3(turn.multiplyMatrices(axes,state.inverse))
  group.matrix.setPosition(p.subVectors(state.origin,p).applyMatrix3(axes))
  group.matrixWorldNeedsUpdate=true
  const x=up[i]*R,z=up[j]*R
  if(Math.abs(x-state.x)+Math.abs(z-state.z)<82)return
  state.x=x;state.z=z
  const active=new Map()
  for(let band=0;band<(marsh?2:3);band++){
   const tileSize=(band===2?3:1)*side*stride
   const w=reach[band]+88
   for(let a=Math.floor((x-w)/tileSize);a<=Math.floor((x+w)/tileSize);a++)
    for(let b=Math.floor((z-w)/tileSize);b<=Math.floor((z+w)/tileSize);b++){
     const dx=Math.max(0,Math.abs(x-(a+.5)*tileSize)-.5*tileSize)
     const dz=Math.max(0,Math.abs(z-(b+.5)*tileSize)-.5*tileSize)
     if(dx*dx+dz*dz<=w*w)active.set(a+','+b+','+band,[a,b,band])
    }
  }
  for(const [id,mesh] of tiles)if(!active.has(id))evict(id,mesh)
  for(const [id,site] of active)if(!tiles.has(id))tiles.set(id,fill(...site))
 }
}
