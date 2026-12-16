import {createJungle,jungleRegion,jungleForm} from './jungle.js'
import {woodland} from './canopy.js'
import {treeForms,woodlandSpecies,marshForm,foldedSpray} from './woodland.js'
import {createFallingLeaves} from './leaves.js'
import {createDeadwood} from './deadwood.js'
import {marshOffset} from './marsh.js'
import {createEcology,habitat} from './ecology.js'
// Rebase the vegetation around the observer. Geometry is in metres.
// Canopies are assembled from tapered limbs, twigs and textured shoots.
import * as T from 'three'
import {leafShadow} from './penumbra.js'
import {standVisibility} from './stand.js'
import {terrainPatch,terrainHeight,createTerrainTexture,inlandWater} from './terrain.js'
import {elevated} from './elevate.js'
import {eachCell} from './cells.js'
import {coverSampler,coverWeights,coverGrowth,coverMaterials,coverWorldRule} from './cover.js'
import {surfaceLight} from './photometry.js'
import {SOURCED,LEVELS,HERBS,loadSourced,sourcedLevel,sourcedForm,herbForm,herbSpacing,herbAt,herbsFor,herbLevel} from './sourced.js'
const V=T.Vector3
const tau=2*Math.PI, Y=new V(0,1,0)
const radial=(a,h=0)=>new V(Math.cos(a),h,Math.sin(a))
const rnd=(a,b,c)=>{
 let i=(Math.imul(a,1597334677)^Math.imul(b,3812015801)^Math.imul(c,2246822507))>>>0
 i=Math.imul(i^(i>>>16),2246822507);i=Math.imul(i^(i>>>13),3266489909)
 return ((i^(i>>>16))>>>0)/4294967296
}
function stream(seed){let i=0;return ()=>rnd(i++,seed,638)}
function model(fold=false){
 const positions=[],indices=[],uvs=[],colors=[]
 const point=(p,u,v,col)=>{positions.push(p.x,p.y,p.z);uvs.push(u,v);colors.push(...col);return positions.length/3-1}
 function stem(path,radii,sides,tint=[.79,.73,.67]){
  let n=positions.length/3,dist=0
  for(let i=0;i<path.length;i++){
   let axis=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize()
   let normal=(Math.abs(axis.z)>.95?new V(1,0,0):new V(0,0,1)).cross(axis).normalize()
   let ortho=axis.clone().cross(normal)
   if(i)dist+=path[i].distanceTo(path[i-1])
   for(let j=0;j<=sides;j++){
    let angle=tau*j/sides,r=radii[i]*(1+.067*Math.sin(angle*5+.3*i))
    let p=path[i].clone().addScaledVector(normal,Math.cos(angle)*r).addScaledVector(ortho,Math.sin(angle)*r)
    point(p,j/sides,dist*.74,tint)
    if(i&&j){
     const q=n+i*(sides+1)+j
     indices.push(q-sides-2,q-sides-1,q,q,q-1,q-sides-2)
    }
   }
  }
 }
 function shoot(p,dir,side,width,color){
  let n=positions.length/3
  const end=p.clone().add(dir)
  if(fold)return foldedSpray(point,indices,p,end,side,width,color)
  const half=side.clone().multiplyScalar(.5*width)
  point(p.clone().sub(half),0,0,color);point(p.clone().add(half),1,0,color)
  point(end.clone().sub(half),0,1,color);point(end.clone().add(half),1,1,color)
  indices.push(n,n+1,n+3,n+3,n+2,n)
 }
 function blade(p,dir,w,bend,m,straw){
  const n=positions.length/3,broad=dir.clone().cross(Y).normalize().multiplyScalar(w)
  const mid=p.clone().addScaledVector(dir,.51),tip=p.clone().add(dir);tip.x+=bend
  point(p.clone().sub(broad),0,0,[.028,.039,.011]);point(p.clone().add(broad),1,0,[.03,.041,.012])
  const color=straw?[.23*m,.19*m,.072*m]:[.15*m,.205*m,.048*m]
  point(mid.clone().addScaledVector(broad,-.72),0,.6,color);point(mid.clone().addScaledVector(broad,.72),1,.6,color)
  point(tip,.5,1,straw?[.46*m,.39*m,.18*m]:[.36*m,.39*m,.097*m])
  indices.push(n,n+1,n+2,n+1,n+3,n+2,n+2,n+3,n+4)
 }
 function geometry(){
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g
 }
 return {stem,shoot,blade,geometry}
}
export function buildTree(index,near){
 const seed=index+251
 const {name,height:ht,conifer,spread,trunk,shape,foot,count,color:pigment}=treeForms[index]
 const willowy=shape==='weeping',clump=shape==='clump',column=shape==='column'
 const pine=shape==='umbrella'||shape==='windswept',cypress=shape==='swamp'
 let tree=model(),leaves=model(near),moss=near&&(cypress||willowy||index===17)?model():null
 // Branch origins and forks use an independent stream per whorl so the
 // silhouettes survive the change in shoot count at the near LOD.
 const segments=conifer?15:12
 const path=[],sizes=[]
 for(let i=0;i<=segments;i++){
  let t=i/segments
  const bend=shape==='windswept'?2.4*t*t:pine?.91*t*Math.sin(5*t):clump?1.21*t:.18*t
  path.push(new V(Math.sin(t*5+seed)*(.06+.26*t)+bend,i===0?-.94:t*ht,Math.sin(t*6+2*seed)*.15))
  sizes.push(trunk*Math.pow(1.01-t,.76)*(1+(cypress?1.82:.57)*(1-t)**10))
 }
 tree.stem(path,sizes,near?11:5)
 const leaders=[path]
 if(clump||willowy||shape==='dome'){
  for(let fork=0;fork<(clump?2:1);fork++){
   const a=2.2+fork*2.13,forkAt=clump?0:2
   const d=radial(a)
   const stem=path.map((p,i)=>{
    const t=Math.max(0,(i-forkAt)/(segments-forkAt))
    return p.clone().addScaledVector(d,(clump?3.24:2.41)*t**.76).addScaledVector(Y,-ht*t*(.13+.07*fork))
   })
   tree.stem(stem.slice(forkAt),sizes.slice(forkAt).map(r=>r*.73),near?8:4)
   leaders.push(stem)
  }
 }
 if(near)for(let j=0;j<(cypress?10:6);j++){
  const az=2.39996*j+.4*Math.sin(j+seed)
  const side=radial(az+1.57),out=radial(az)
  const d=trunk*((cypress?2.88:2.14)+.82*Math.cos(j*1.7))
  const base=path[1].clone().lerp(path[2],cypress?.95:.19)
  const toe=out.clone().multiplyScalar(d*1.22);toe.y=.22
  const tip=toe.clone().addScaledVector(out,.39+d).addScaledVector(side,.24)
  tip.y=-.24
  tree.stem([base,toe,tip],[trunk*.73,trunk*.36,.039],5)
  if(cypress){
   for(let k=0;k<(j%2?2:1);k++){
    const heel=tip.clone().addScaledVector(out,.58*k).addScaledVector(side,.22*Math.sin(j))
    heel.y=-.59
    const knee=heel.clone().addScaledVector(out,.12)
    knee.y=1.02+.59*Math.sin(10*j+3*k+index)
    const bend=heel.clone().lerp(knee,.68).addScaledVector(side,.07)
    const peak=knee.clone().addScaledVector(Y,.09)
    const width=.19+.058*Math.sin(j*3+k)
    tree.stem([heel,bend,knee,peak],[width*1.6,width*.82,width*.46,.008],7)
   }
  }
 }
 for(let j=0;j<count;j++){
  const r=stream(seed*751+j)
  let frac=(j+r()*.6)/count,angle=2.399963*j+r()*.76
  const tier=shape==='tier'||shape==='whorl'
  if(tier)frac=.09*Math.floor(frac*11)+.017*r()
  const start=foot+((conifer?.992:.94)-foot)*frac,i=Math.floor(start*segments)
  const leader=leaders[j%leaders.length]
  const orig=leader[i].clone().lerp(leader[i+1],start*segments-i)
  const arc=clump||column?Math.sqrt(Math.max(0,1-(frac*1.7-.81)**2)):
    pine?.54+.44*Math.sin(frac*2.8):conifer?.08+.96*(1-frac)**.69:Math.sqrt(1-.75*frac)
  const width=spread*arc*(.74+.34*r())*(shape==='windswept'?1+.63*Math.cos(angle):1)
  const slope=willowy?.51+.26*frac:pine?.29+.31*frac:conifer?-.27+.44*frac+r()*.17:
    (column?.86:.54)+.52*frac+r()*.32
  const end=radial(angle,slope).multiplyScalar(width).add(orig)
  const mid=orig.clone().lerp(end,.58);mid.y-=width*(.14+.12*r())
  const side=radial(angle+Math.PI*.5)
  const off=side.clone().multiplyScalar((r()-.5)*width*.22);mid.add(off)
  if(near||!conifer||pine){
   const thick=trunk*(conifer?.24:.38)*(1-.5*frac)
   tree.stem([orig,mid,end],[thick,.56*thick,.012],near?5:3)
  }
  if(moss&&j%3===1){
   // Spanish moss hangs in loose curtains from shaded branch crotches.
   // https://sfyl.ifas.ufl.edu/natural-resources/sustainability-spanish-moss/
   const rand=stream(8201+j*411+index)
   const fall=Math.min(mid.y-.62,1.61+2.78*rand())
   for(let k=0;k<9;k++){
    const source=mid.clone().lerp(end,.06+.51*k/9),span=fall*(.38+.71*rand())
    const side=radial(angle+rand()*.47)
    let previous=source
    const phase=rand()*tau
    for(let i=1;i<=7;i++){
     const t=i/7
     const next=source.clone().addScaledVector(Y,-span*t)
       .addScaledVector(side,.18*Math.sin(phase+8*t)*t).addScaledVector(off,.16*Math.sin(14*t))
     const w=(.039+.057*rand())*(1.13-.67*t),shade=.53+.44*rand()
     moss.shoot(previous,next.clone().sub(previous),side,w,[.205*shade,.262*shade,.161*shade])
     previous=next
    }
   }
  }
  let lim=near?(conifer?7:11):(conifer?4:7)
  for(let m=0;m<lim;m++){
   const u=(m+r())/lim,sideSign=m%2?1:-1
   const anchor=u<.58?orig.clone().lerp(mid,u/.58):mid.clone().lerp(end,(u-.58)/.42)
   const len=(conifer?pine?1.29:.96:column||clump?1.23:1.58)*(near?1:1.39)*(.75+.52*r())*(1.19-.25*u)
   const branch=radial(angle+sideSign*(.3+.96*r()),willowy?-.41:conifer?-.26+r()*.68:.28+r()*1.17).normalize().multiplyScalar(len)
   const tip=anchor.clone().addScaledVector(branch,.76)
   let tone=(.34+.59*frac+.32*r())*(.67+.44*u)
   const color=pigment.map(c=>tone*c)
   if(!conifer&&near&&m%2===0)tree.stem([anchor,tip],[.037,.008],3)
   const orientation=radial(angle+sideSign*1.7,(r()-.5)*.8).normalize()
   leaves.shoot(anchor,branch,orientation,len*1.22,color)
   leaves.shoot(anchor,branch.clone().addScaledVector(Y,.18*len),branch.clone().cross(orientation).normalize(),len*1.02,color)
   if(near){
    const extension=branch.clone().multiplyScalar(.81);extension.y+=.25*len
    leaves.shoot(tip,extension,orientation,len*.81,color)
   }
   if(willowy&&u>.46){
    const drop=radial(angle,.01).multiplyScalar(.27)
    drop.y=-Math.min(tip.y-.84,2.31+2.12*u)
    const bend=tip.clone().addScaledVector(drop,.51).addScaledVector(side,.21)
    if(near)tree.stem([tip,bend,tip.clone().add(drop)],[.023,.012,.006],3)
    const n=near?4:2
    for(let k=0;k<n;k++){
     const base=tip.clone().addScaledVector(drop,k/n)
     leaves.shoot(base,drop.clone().multiplyScalar(1.21/n),side,near?.64:.89,color)
    }
   }
  }
 }
 const wood=tree.geometry(),crown=leaves.geometry()
 wood.name=name+' bark';crown.name=name+' crown'
 crown.computeBoundingBox()
 const pair=[wood,crown]
 if(moss){const drape=moss.geometry();drape.name=name+' Spanish moss';pair.push(drape)}
 return pair
}
function grassGeometry(straw=false){
 const grass=model(),r=stream(straw?138:83)
 for(let i=0;i<(straw?31:48);i++){
  const a=r()*tau,dist=Math.sqrt(r())*.23,p=radial(a).multiplyScalar(dist);p.y=-.047
  const b=a+.7*r(),d=radial(b).multiplyScalar(.04+.15*r());d.y=.14+r()*.31
  if(straw)d.y*=1.42
  grass.blade(p,d,.006+.012*r(),(r()-.5)*.13,.5+.75*r(),straw||r()<.067)
 }
 return grass.geometry()
}
// Elevation 'plants': a wider tuft for the sward past the near clumps,
// blades of mixed heights with dead thatch among them, so a cell of ground
// is covered and not dotted.
function swardGeometry(wide=1,count=36){
 const grass=model(),r=stream(197+count)
 for(let i=0;i<count;i++){
  const a=r()*tau,dist=Math.sqrt(r())*.55,p=radial(a).multiplyScalar(dist);p.y=-.04
  const b=a+.9*r(),d=radial(b).multiplyScalar(.05+.17*r());d.y=.12+r()*.4
  const thatch=r()<.22
  if(thatch){d.y*=.55;d.multiplyScalar(1.3)}
  grass.blade(p,d,(.007+.013*r())*wide,(r()-.5)*.16,.45+.8*r(),thatch)
 }
 return grass.geometry()
}
// How far a level draws blades, and how many: only as far as a blade still
// resolves, past which the ground's own shading is the sward (cover.js).
// The same sward on every level, its blades nearer and thinner where a
// machine is weaker.
export function swardLevel(quality){
 return quality>.6?{reach:30,density:.86}:quality>.44?{reach:26,density:.8}:{reach:22,density:.5}
}
// Share of the ground a ring of tufts covers, from the planted instances:
// each tuft a disc of its radius times its size, clipped at full cover.
export function swardCover(tufts,inner,outer){
 let area=0
 for(const [x,z,r] of tufts){const d=Math.hypot(x,z);if(d>=inner&&d<outer)area+=Math.PI*r*r}
 return Math.min(1,area/(Math.PI*(outer*outer-inner*inner)))
}
// Elevation 'plants', light in shade. SHADE_SKY: the share of the open sky's
// light that still reaches a surface the canopy shades from the star (a
// closed broadleaf canopy passes 5 to 10 % of the sun but most of the sky's
// diffuse light arrives from the sides and through gaps; with the leaves'
// own scattered light, about two thirds of the open value under a wood's
// edge, which is where a walker's eye mostly is).
export const SHADE_SKY=.66
// LEAF_THROUGH: sky light a thin leaf passes to its underside, per unit of
// the leaf's own reflectance: the sky's ambient radiance for a white
// surface in this scene (HemisphereLight 1.53 x its colour 0.6, over pi:
// 0.29) times a leaf's transmittance over its reflectance in red, green and
// blue (about 0.5, 1.2, 0.7: Gates et al. 1965, Applied Optics 4, 11).
export const LEAF_THROUGH=[.29*.5,.29*1.2,.29*.7]
// The light on a surface in full shade as a share of the same surface in
// the open under the sky alone, at a shadow factor (0.31 where the star is
// fully hidden) and a wetness: the baseline's, and with 'plants'.
export function shadeShare(factor,wet=0,plants=true){
 const dim=factor+(1-factor)*wet*.65
 return dim+(plants?(1-dim)*SHADE_SKY:0)
}
// Skip the heavy instanced pass on open ocean. Within sight of a forested
// shore, keep the distant stands independent of the habitat under the eye.
const shoreUp=new V(),shoreEast=new V(),shoreNorth=new V(),shorePoint=new V()
export function hasWoodland(v){
 if(!v.earthCover||v.obj.k!==1||!v.obj.map||v.clearance<0||v.clearance*v.obj.r>=2.8)return false
 const u=shoreUp.copy(v.eye).normalize()
 if(Math.abs(u.y)>.942)return false
 const e=shoreEast.set(-u.z,0,u.x).normalize(),n=shoreNorth.crossVectors(e,u)
 for(let ring=0;ring<2;ring++){
  const d=(ring?4.45:1.21)/v.obj.r
  for(let p=0;p<8;p++){
   const a=p*tau/8
   const dir=shorePoint.copy(u).addScaledVector(e,d*Math.cos(a)).addScaledVector(n,d*Math.sin(a)).normalize()
   if(v.earthCover(dir)>.18)return true
  }
 }
 return false
}
export function createGrove(texture){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(43,1,.045,5500)
 const sun=new T.DirectionalLight(0xffe3bf,3.5),ambient=new T.HemisphereLight(0xc4daff,0xbb9776,1.02)
 scene.add(ambient,sun)
 scene.fog=new T.FogExp2(0x7d94a6,.00047)
 const wood=texture('bark'),norm=texture('barknormal')
 wood.wrapS=wood.wrapT=norm.wrapS=norm.wrapT=T.RepeatWrapping
 wood.colorSpace=T.SRGBColorSpace
 const shadowCam=new T.OrthographicCamera(-47,47,47,-47,.1,245)
 const shadowTarget=new T.WebGLRenderTarget(2048,2048,{minFilter:T.NearestFilter,magFilter:T.NearestFilter})
 shadowTarget.depthTexture=new T.DepthTexture(2048,2048,T.UnsignedIntType)
 const shadowMat=new T.Matrix4(),toClip=new T.Matrix4()
 const trees=[],all=[],cache=new Map(),emitters=[]
 const falling=createFallingLeaves(scene)
 const daylight={value:1},wave={value:0},frost={value:0},wind={value:1},wet={value:0}
 const gust={value:new T.Vector2()},sunDirection={value:new V()},sunlight={value:new T.Color()}
 const humidity={value:0}
 // `own`: a sourced species' piece (sourced.js), its own colour and normal
 // maps and roughness, wood when it is not cut out; it has no vertex colours.
 function material(key,own=null){
  if(cache.has(key))return cache.get(key)
  const solid=!own&&['glow','solid','crystal','heartwood'].includes(key),bark=own?!own.cutout:['bark','birch','decay'].includes(key),grass=!own&&['grass','under','vine','litter','flower','pad','moss'].includes(key),map=own?own.map:grass||solid?null:bark?wood:texture(key)
  if(map)map.colorSpace=T.SRGBColorSpace
  const wax=key==='under'||key==='flower'||key==='vine'
  const mat=new T.MeshStandardMaterial({vertexColors:!own,roughness:own?own.roughness:key==='pad'?.30:key==='crystal'?.22:bark?.94:.85,side:T.DoubleSide,map,alphaTest:bark||!map?0:.34,normalMap:own?own.normal:bark?norm:null,flatShading:key==='crystal'})
  if(own?.colour)mat.color.setRGB(...own.colour)
  mat.alphaToCoverage=!!map&&!bark
  mat.onBeforeCompile=shader=>{
    shader.uniforms.groveSun={value:shadowTarget.depthTexture}
    shader.uniforms.groveGrain={value:norm}
    shader.uniforms.groveMat={value:shadowMat}
    shader.uniforms.daylight=daylight
    shader.uniforms.tick=wave
    shader.uniforms.gust=gust
    shader.uniforms.groveDirection=sunDirection
    shader.uniforms.groveLight=sunlight
    shader.uniforms.groveHumidity=humidity
    shader.uniforms.frost=frost;shader.uniforms.wind=wind;shader.uniforms.wet=wet
    shader.vertexShader='varying vec2 leafUV;varying vec3 vGrove;uniform float tick,wind;uniform vec2 gust;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     ${elevated('plants')&&own?`
     // A sourced tree sways as one: nothing at the trunk, its limbs and
     // leaves by their reach from it and their height, so leaf and twig stay joined.
     float phase=tick*1.68+dot(instanceMatrix[3].xz+gust,vec2(.36,.24));
     float flow=.37+.48*sin(phase)+.24*sin(phase*1.87+position.z*.88);
     transformed.xz+=vec2(1.,-.32)*flow*wind*min(.07,.0055*length(position.xz))*smoothstep(1.,5.,position.y);`:
     bark||solid||key==='litter'||key==='pad'?'':`
     float phase=tick*1.68+dot(instanceMatrix[3].xz+gust,vec2(.36,.24));
     float flow=.37+.48*sin(phase)+.24*sin(phase*1.87+position.z*.88);
     transformed.xz+=vec2(1.,-.32)*flow*wind*${grass?'min(.047,max(0.,position.y)*.064)':'uv.y*.055'};`}
     leafUV=uv;
     vGrove=(instanceMatrix*vec4(transformed,1.)).xyz;`)
    shader.fragmentShader='varying vec2 leafUV;varying vec3 vGrove;uniform sampler2D groveSun,groveGrain;uniform mat4 groveMat;uniform vec3 groveDirection,groveLight;uniform float groveHumidity,frost,wet,daylight,tick;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     ${solid||key==='pad'?'':`roughnessFactor=mix(roughnessFactor,${bark?'.55':'.37'},wet*.73);`}`).replace('#include <opaque_fragment>',`
     vec3 sc=(groveMat*vec4(vGrove,1.)).xyz*.5+.5;
     float factor=1.;
     if(all(lessThan(abs(sc.xy-.5),vec2(.4999)))){
      ${leafShadow('groveSun','.00057')}
      factor=mix(.31+.69*occ,1.,smoothstep(.39,.5,max(abs(sc.x-.5),abs(sc.y-.5))));
     }
     ${bark?`
      // Bark grain and moss follow object coordinates, preserving surface
      // phase when a distant tree is rebuilt around the camera origin.
      vec3 barkP=groveSurface;
      vec2 coat=texture2D(groveGrain,barkP.xz*.34+barkP.y*vec2(.036,.21)).rg-.5;
      vec2 lichen=texture2D(groveGrain,barkP.xy*.109+barkP.z*.29+coat*.12).rg-.5;
      float moss=${key==='decay'?'1.':'groveHumidity'}*smoothstep(-.13,.23,coat.x+lichen.y+.09*sin(barkP.y*2.31));
      moss*=1.-smoothstep(.38,6.3,barkP.y);
      outgoingLight*=mix(vec3(1.),vec3(.66,1.28,.54),moss)*clamp(.97+.64*coat.y+.46*lichen.x,.62,1.24);
     `:''}
     ${wax?`
      float blade=abs(leafUV.x-.5);
      float petal=${key==='flower'?'1.-smoothstep(.0,.052,diffuseColor.g-max(diffuseColor.r,diffuseColor.b))':'0.'};
      float phaseVein=mix(leafPhase,(leafUV.x-.5)*(34.+11.*leafUV.y)+.78*sin(leafUV.y*6.),petal);
      float nearDetail=1.-smoothstep(.68,2.94,fwidth(phaseVein));
      float veins=mix(.58,abs(sin(phaseVein)),nearDetail);
      float rib=(1.-smoothstep(.003,.025,blade))*(1.-smoothstep(.01,.13,fwidth(leafUV.x)));
      float margin=smoothstep(.415,.5,blade);
      vec3 foliage=mix(vec3(.97,1.,.81),vec3(1.07,1.,1.),petal);
      float discolor=smoothstep(.06,.31,lamina.x+margin*.07+lamina.y*.42);
      foliage=mix(foliage,vec3(1.64,1.08,.58),discolor*(1.-petal)*.8);
      outgoingLight*=foliage*(.86+.16*veins+.16*clamp(leafUV.y,0.,1.)+.19*rib+.52*lamina.y);
      // Soft skylight reflections are visible beneath the canopy even
      // where the sun is occluded. Glaze is stronger on the top surface.
      float incidence=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float skyWindow=smoothstep(-.23,1.,reflected.y+.45*lamina.y);
      float glaze=(.005+.033*pow(1.-incidence,3.))*(.63+.68*skyWindow)*(.62+.58*groveHumidity);
      outgoingLight+=daylight*(.59+.41*factor)*(diffuseColor.rgb*(.23*rib+.066*petal*clamp(leafUV.y,0.,1.))+vec3(.75,.93,.95)*glaze);
      outgoingLight+=daylight*diffuseColor.rgb*vec3(.13,.10,.064)*groveHumidity*(.5+.52*veins+.53*lamina.x);
     `:''}
     ${key==='heartwood'?`
      vec2 faceUV=leafUV-.5;
      float ageRing=172.*length(faceUV+vec2(.031,-.016))+.69*sin(faceUV.x*31.)+.61*cos(faceUV.y*41.);
      float line=(1.-smoothstep(.68,2.28,fwidth(ageRing)))*pow(.5+.5*cos(ageRing),6.);
      float fracture=abs(sin(3.*atan(faceUV.y,faceUV.x+.00001)+.13*cos(47.*length(faceUV))));
      float split=(1.-smoothstep(.0,.066,fracture))*smoothstep(.083,.25,length(faceUV));
      outgoingLight*=max(.16,1.-.32*line-.67*split);`:''}
     ${solid&&key!=='heartwood'?`
     vec2 grain=texture2D(groveGrain,groveSurface.xz*.6+groveSurface.y*vec2(.21,.133)).rg-.5;
     vec2 fibers=texture2D(groveGrain,groveSurface.xy*vec2(.27,.093)+groveSurface.z*vec2(.52,.121)).rg-.5;
     float bands=sin(55.*groveSurface.y+18.*grain.y+7.*fibers.x);
     float flecks=smoothstep(.08,.25,grain.x+fibers.y)*.36;
     outgoingLight*=clamp(.94+grain.x*.82+fibers.x*.75+bands*.073,.52,1.36);
     outgoingLight+=vec3(.37,.28,.139)*flecks*daylight*factor;
     `:''}
     vec3 groveNormal=inverseTransformDirection(normal,viewMatrix);
     float upness=groveNormal.y;
     float deposit=frost*smoothstep(.21,.78,upness+.14*sin(dot(vGrove.xz,vec2(6.1,5.7))));
     outgoingLight=mix(outgoingLight*(1.-.22*wet),vec3(.43,.52,.62)*min(1.,.018+length(outgoingLight)*6.),deposit*.87);
     outgoingLight*=mix(factor,1.,wet*.65);${elevated('plants')?`
     // Elevation 'plants': what shades a leaf or a trunk from the star does
     // not put out the sky. The line above dims the sky's light with the
     // star's; this gives back the share of it a canopy lets through, so
     // bark and needles in shade stay a dark colour and never go to black.
     outgoingLight+=reflectedLight.indirectDiffuse*(1.-mix(factor,1.,wet*.65))*${SHADE_SKY.toFixed(2)};`:``}
     ${bark||solid||key==='litter'?'':`
      // Leaf transmission is strongest when viewing the star through
      // a backlit blade. The shadow map attenuates this lobe as well.
      vec3 toEye=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
      float through=clamp(-dot(groveNormal,groveDirection),0.,1.);
      float forward=pow(max(0.,-dot(groveDirection,toEye)),4.);
      float bladeLight=through*(.36+.45*forward)*(.21+.79*factor);
      outgoingLight+=diffuseColor.rgb*groveLight*vec3(.84,1.15,.48)*bladeLight;
      outgoingLight+=diffuseColor.rgb*vec3(.104,.154,.092)*daylight*(.41+.59*factor);${elevated('plants')?`
      // Elevation 'plants': thin leaves pass the sky's own diffuse light
      // through to their undersides, strongest looking up into a crown, so a
      // canopy against an overcast sky reads green-grey and never black.
      float skyBehind=clamp(-toEye.y,0.,1.);
      outgoingLight+=diffuseColor.rgb*vec3(${LEAF_THROUGH.map(c=>c.toFixed(3))})*daylight*(.35+.65*skyBehind)*(1.-.4*through);`:''}
     `}
     ${key==='glow'?`
     float phase=tick*1.38+vGrove.y*1.7;
     float pulse=.88+.12*sin(phase);
     vec3 pigment=mix(vec3(.03,.91,.61),vec3(.05,.25,1.12),.5+.5*sin(leafUV.y*4.86+vGrove.y));
     pigment=mix(pigment,vec3(.34,.11,.87),smoothstep(.1,.44,grain.y-fibers.x));
     outgoingLight+=pigment*pulse*(.16+1.46*(1.-daylight))*leafUV.x*(.91+.34*grain.x+.18*bands);`:''}
     ${key==='crystal'?`
     float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
     outgoingLight+=daylight*(.07+edge*.34)*vec3(.47,.71,.98);
     outgoingLight*=.89+.11*sin(leafUV.y*58.);`:''}
     #include <opaque_fragment>`)
    if(solid||bark||wax){
     shader.vertexShader='varying vec3 groveSurface;\n'+shader.vertexShader.replace('leafUV=uv;','leafUV=uv; groveSurface=position;')
     shader.fragmentShader='varying vec3 groveSurface;\n'+shader.fragmentShader
    }
    if(wax){
     // Tangent slopes and venation follow each blade's UV chart. Filter
     // unresolved veins before shading so they do not sparkle in motion.
     shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec2 patchLeaf=groveSurface.xz*.137+groveSurface.y*vec2(.17,-.09);
      vec2 lamina=texture2D(groveGrain,patchLeaf).rg-.5;
      vec2 pore=texture2D(groveGrain,patchLeaf*4.7+vec2(.4,.51)).rg-.5;
      lamina=clamp(lamina+.42*pore,vec2(-.38),vec2(.38));
      float leafSide=abs(leafUV.x-.5);
      float leafPhase=leafUV.y*82.-16.*leafSide-9.*leafSide*leafSide+.45*sin(17.*leafUV.y)+.49*lamina.x;
      float taper=1.-smoothstep(.42,2.,fwidth(leafPhase));
      float heightLeaf=.018*abs(sin(leafPhase))*taper+.091*lamina.y;
      vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);
      vec3 du=cross(dpdy,normal),dv=cross(normal,dpdx);
      float detLeaf=dot(dpdx,du);
      vec3 tiltLeaf=sign(detLeaf)*(du*dFdx(heightLeaf)+dv*dFdy(heightLeaf));
      normal=normalize(normal-tiltLeaf*(.014*taper/max(abs(detLeaf),1.e-8)));
      roughnessFactor=clamp(.55+.39*lamina.x-.23*wet,.29,.76);`)
    }
    if(map&&!bark&&!own){
     // Recover fine directional relief from the resolved leaf pigment
     // without extra atlas fetches. Fade this slope before the mip tail.
     shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float detailFade=1.-smoothstep(.003,.019,length(fwidth(leafUV)));
      float pigment=diffuseColor.g+.24*diffuseColor.r;
      vec2 facets=clamp(vec2(dFdx(pigment),dFdy(pigment))*4.3,vec2(-.26),vec2(.26));
      vec3 crease=vec3(-facets,0.);
      normal=normalize(normal+detailFade*(crease-normal*dot(normal,crease)));
      roughnessFactor=mix(roughnessFactor,.66-.25*wet,detailFade*.64);`)
    }
    if(bark&&!own){
     // Move both albedo and tangent normal together. Rotation is planted
     // with the tree and remains stable across camera-relative rebases.
     shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vec2 ringPhase=fract(normalize(instanceMatrix[0].xz)*vec2(31.83,67.32));
      vMapUv+=ringPhase;
      vNormalMapUv+=ringPhase;`)
     if(key==='birch')shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 barkScale=groveSurface*vec3(1.4,6.1,1.4);
      vec2 treeSkin=texture2D(groveGrain,barkScale.xy+barkScale.z*vec2(.74,.18)).rg;
      float tear=smoothstep(.58,.73,treeSkin.r+.14*treeSkin.g);
      float lightBark=smoothstep(.04,2.14,groveSurface.y+treeSkin.r-.64);
      vec3 paper=vec3(.56,.53,.47)*(.58+.69*treeSkin.g)*(1.-.82*tear);
      diffuseColor.rgb=mix(diffuseColor.rgb,paper*vColor.rgb,.94*lightBark);`)
    }
  }
  // Pieces of a sourced species share two programs: wood and leaf.
  const program=own?'sourced-'+(bark?'wood':'leaf'):key
  mat.customProgramCacheKey=()=>program
  cache.set(key,mat)
  return mat
 }
 const mesh=(geometry,key,capacity,own)=>{
  const m=new T.InstancedMesh(geometry,material(key,own),capacity)
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  m.count=0;m.frustumCulled=false;scene.add(m)
  m.beauty=m.material
  m.skipPartition=key==='glow'
  m.depth=new T.MeshDepthMaterial({map:m.material.map,alphaTest:m.material.alphaTest,side:T.DoubleSide})
  all.push(m);return m
 }
 for(let i=0;i<treeForms.length;i++){
  const make=near=>{
   const [wood,leaf,moss]=buildTree(i,near)
   const pair=[mesh(wood,i===7||i===8?'birch':'bark',near?146:530),mesh(leaf,treeForms[i].texture,near?146:530)]
   if(moss)pair.push(mesh(moss,'moss',146))
   return pair
  }
  trees.push([make(true),make(false)])
 }
 // Elevation 'plants': the sourced species (sourced.js), loaded on the
 // first frame at its quality's maps. `sourced[form]` is, once in, the
 // species' grown forms, each three levels of pools, one a piece.
 const sourced={}
 const SOURCED_CAP=[48,150,320]
 function loadSpecies(quality,gl){
  for(const [form,species] of Object.entries(SOURCED)){
   if(sourced[form]!==undefined)continue
   sourced[form]=null
   // What a proof waits for before its frame (scripts/astra-cover-proof.mjs).
   const state=globalThis.__ASTRA_SOURCED__??={pending:0,loaded:[],failed:[]}
   state.pending++
   loadSourced(species,quality,Math.min(8,gl.capabilities.getMaxAnisotropy())).then(({info,forms,maps,pieces})=>{
    const rows={}
    for(const [name,levels] of Object.entries(forms)){
     rows[name]=levels.map((byPiece,level)=>pieces.filter(p=>byPiece[p.name]).map(p=>
      mesh(byPiece[p.name],species+'/'+p.name,SOURCED_CAP[level],{...p,...maps[p.name]})))
    }
    sourced[form]={info,rows}
    oldSite=null
    state.loaded.push(species)
   }).catch(e=>{state.failed.push(species);console.warn('astra: '+species+' not loaded, its kind keeps Astra\'s form',e)}).finally(()=>state.pending--)
  }
 }
 // A world's own ground herbs (its row's cover.herbs, sourced.js's HERBS): each species' living forms at their three
 // levels, a pool a piece, loaded the first time a world names it.
 const herbal={}
 const HERB_CAP=[60,180,360]
 function loadHerbs(rules,quality,gl){
  for(const rule of rules){
   const folder=HERBS[rule.species]
   if(!folder||herbal[rule.species]!==undefined)continue
   herbal[rule.species]=null
   const state=globalThis.__ASTRA_SOURCED__??={pending:0,loaded:[],failed:[]}
   state.pending++
   loadSourced(folder,quality,Math.min(8,gl.capabilities.getMaxAnisotropy()),herbForm).then(({info,forms,maps,pieces})=>{
    const rows={}
    for(const [name,levels] of Object.entries(forms))
     rows[name]=levels.map((byPiece,level)=>pieces.filter(p=>byPiece[p.name]).map(p=>
      mesh(byPiece[p.name],folder+'/'+p.name,HERB_CAP[level],{...p,...maps[p.name]})))
    herbal[rule.species]={info,rows,names:Object.keys(rows)}
    oldSite=null
    state.loaded.push(folder)
   }).catch(e=>{state.failed.push(folder);console.warn('astra: '+folder+' not loaded, the world goes without it',e)}).finally(()=>state.pending--)
  }
 }
 const wild=createJungle(T,true,true)
 const herbs=mesh(grassGeometry(),'grass',4800),hay=mesh(grassGeometry(true),'grass',2048)
 const plantsOn=elevated('plants'),sward=plantsOn?mesh(swardGeometry(),'grass',3600):null
 const fern=mesh(wild.fern,'grass',1160),bloom=mesh(wild.bloom,'grass',240),brush=mesh(wild.brush,'grass',560)
 let tropical
 function rainforest(){
  const near=createJungle(T,true),far=createJungle(T,false)
  tropical={
   rows:near.trees.map((_,i)=>[near,far].map((bank,k)=>{
    const cap=k?570:142
    const [trunk,leaf,details]=bank.trees[i]
    const key=i===2||i>=8?'under':i===3||i===6||i===7?'ash':'oak'
    const pair=[mesh(trunk,'bark',cap),mesh(leaf,key,cap)]
    if(details)pair.push(mesh(details,'under',cap))
    return pair
   })),
   understory:[near.undergrowth,near.taro,near.ginger].map(g=>mesh(g,'under',430)),
   liana:mesh(near.vines,'vine',165),
   litter:mesh(near.litter,'litter',720)
  }
 }
 const canopy=woodland(stream,rnd)
 canopy.frustumCulled=false;scene.add(canopy)
 const temp=new T.Object3D(),col=new T.Color()
 const axes=new T.Matrix3(),rot=new T.Matrix4(),cameraRot=new T.Matrix4(),id=new T.Matrix4()
 let U=null,W=null,above=0,oldSite='',oldSun=null,oldPlane=null
 function place(m,yaw,size,p,hue,stretch=1){
  if(m.count>=m.instanceMatrix.count)return
  temp.rotation.set(0,yaw,0);temp.scale.set(size,size*stretch,size);temp.position.copy(p);temp.updateMatrix()
  m.setMatrixAt(m.count,temp.matrix)
  col.setRGB(hue*1.03,hue,Math.pow(hue,1.28));m.setColorAt(m.count,col);m.count++
 }
 const ecology=createEcology({mesh,place,rnd,scene,wave,daylight,herbs,hay,fern,bloom,brush,
  palm(){if(!tropical)rainforest();return tropical.rows[2][1]}})
 const deadwood=createDeadwood(mesh,rnd)
 const cull=standVisibility()
 let lastHabitat=''
 // With the cover elevation, plants ask the ground's rule table where they
 // can stand. Answers are kept per planted cell, which never moves.
 const coverOn=elevated('cover')
 const fields=coverOn?coverSampler(createTerrainTexture(T).image.data):null
 // Plants stand where the ground drawn lets them: by the world's own rule table where it has one
 // (cover.js's coverMaterials), read once a world; a block that is refused draws Astra's own, as in render.js.
 const worldRules=new WeakMap()
 function worldRule(o){
  if(!o.materials)return undefined
  let rule=worldRules.get(o.materials)
  if(!rule){
   try{rule=coverWorldRule(coverMaterials(o.materials))}catch{rule=coverWorldRule(null)}
   worldRules.set(o.materials,rule)
  }
  return rule
 }
 const standing=new Map()
 let standingSite=''
 function prepare(gl,v){
  if(plantsOn)loadSpecies(v.quality??1,gl)
  const patch=terrainPatch(v)
  let {up,height,scale,u,v:w,i,j}=patch
  const altitude=v.clearance*v.obj.r*1000
  const ex=new V();ex[i]=1;ex.projectOnPlane(up).normalize()
  const ez=up.clone().cross(ex).normalize()
  axes.set(ex.x,ex.y,ex.z,up.x,up.y,up.z,ez.x,ez.y,ez.z)
  const toWorld=axes.clone().multiply(v.local)
  const orientation=toWorld.clone().multiply(v.view)
  for(let n=6;n<9;n++)orientation.elements[n]*=-1
  cam.quaternion.setFromRotationMatrix(cameraRot.setFromMatrix3(orientation))
  cam.position.set(0,altitude,0)
  cam.fov=Math.atan(v.scale.y)*360/Math.PI;cam.aspect=v.w/v.h;cam.updateProjectionMatrix()
  const L=v.light.clone().applyMatrix3(toWorld).normalize()
  sun.position.copy(L);sun.intensity=3.25*clamp01(L.y*9+.07)*v.exposure
  ambient.intensity=(.008+clamp01((L.y+.08)*3)*1.53)*v.exposure
  // Match the ground's host spectrum. Slant extinction warms transmitted
  // light near sunset. Multiply the same three spectral bands into skylight.
  const [red,green,blue]=surfaceLight(v.obj)
  const [r,g,b]=v.obj.ray||[.052,.122,.296]
  const airPath=v.obj.air?1/Math.sqrt(Math.max(0,L.y)**2+.007):0
  sun.color.setRGB(red*Math.exp(-r*airPath),green*Math.exp(-g*airPath),blue*Math.exp(-b*airPath))
  ambient.color.setRGB(red*(.32+1.13*Math.sqrt(r)),green*(.32+1.09*Math.sqrt(g)),blue*(.32+1.25*Math.sqrt(b)))
  ambient.groundColor.setRGB(red*.48,green*.31,blue*.18)
  // A rainy horizon is dimmer and less blue than the clear-sky source.
  // Let canopy and understorey share its attenuated light, including
  // during overcast approaches where the fog is visible between crowns.
  const overcast=v.clouds?clamp01(.7*(v.climate?.cloud||0)+.4*(v.climate?.precipitation||0)):0
  scene.fog.color.setRGB((.22-.06*overcast)*red*v.day,(.30-.11*overcast)*green*v.day,(.41-.19*overcast)*blue*v.day)
  if(v.airTables){
   // Elevation 'air': the trees take the sun's colour, the hour's sky light
   // and the twilight exposure from the planet's tables, as the ground does.
   const t=v.airTables,direct=t.sunLight(v.eye.length(),L.y),sky=t.skyLight(L.y),noon=t.skyLight(1),open=v.exposure*v.airGain
   const hour=sky.map((c,i)=>c/Math.max(1e-6,noon[i])),mean=(hour[0]+hour[1]+hour[2])/3
   sun.color.setRGB(red*direct[0],green*direct[1],blue*direct[2]);sun.intensity=3.25*open
   ambient.intensity=1.538*open
   ambient.color.setRGB(ambient.color.r*hour[0],ambient.color.g*hour[1],ambient.color.b*hour[2])
   ambient.groundColor.multiplyScalar(mean)
   scene.fog.color.multiplyScalar(mean*v.airGain/Math.max(.001,v.day))
  }
  const jungle=v.climate?.jungle||0
  const wood=v.climate?.wood||0,maritime=v.climate?.maritime||0
  const mapCover=v.obj.map&&v.obj.k===1?v.earthCover:null
  const marsh=v.marsh?.weight>0?v.marsh:null
  const biome=marsh?'wetland':mapCover&&v.climate?.water?'ocean':habitat(v.climate)
  // the herbs this ground plants (sourced.js's herbsFor): its row's own, or its habitat's
  const herbRules=plantsOn?herbsFor(v.obj,biome):[]
  if(plantsOn)loadHerbs(herbRules,v.quality??1,gl)
  const showCanopy=!biome||!!marsh||hasWoodland(v)
  const region=jungleRegion(v.obj,v.climate,up,(v.eye.length()-1-v.clearance)*v.obj.r)
  const habitatKey=marsh?.type||biome
  if(habitatKey!==lastHabitat){oldSite=null;lastHabitat=habitatKey}
  const latitude=Math.abs(up.y)
  // Plant identity follows long-term soil moisture and habitat. Passing
  // rain or a snow squall changes the coating, never the tree species.
  const moisture=clamp01((v.climate?.moisture??.58)*.69+.31*v.forest)
  const alpine=clamp01(((v.eye.length()-1-v.clearance)*v.obj.r-1.25)*.54)
  const pine=clamp01(.088+1.21*latitude*latitude+alpine*.47+(v.climate?.biomeId==='taiga'?.25:0)-jungle*.67+.21*maritime)
  const dry=clamp01((.69-moisture)*1.81)
  const shore=(v.eye.length()-1-v.clearance)*v.obj.r*1000-(v.tide||0)
  const flatLand=v.obj.map&&shore<8.5&&v.forest>.14&&!v.climate?.water&&v.climate?.biome!=='Ocean'
  const coast=flatLand?1:clamp01((shore-1.1)/7.5)
  // Anchor gusts to the same two grid coordinates as the planted clumps.
  const windAnchor=new V()
  const plane=['x','y','z'].find(k=>k!==i&&k!==j)
  windAnchor[i]=u/scale;windAnchor[j]=w/scale
  windAnchor[plane]=-(windAnchor[i]*up[i]+windAnchor[j]*up[j])/up[plane]
  windAnchor.applyMatrix3(axes)
  gust.value.set(windAnchor.x,windAnchor.z)
  if(!biome&&jungle>.001&&!tropical)rainforest()
  daylight.value=v.day
  frost.value=v.climate?.snow||0
  // Stylised hydraulic limit. More gravity increases the water potential
  // cost of height, so the same stand tends to be shorter on heavy worlds.
  const stature=Math.max(.74,Math.min(1.36,(9.81/(v.obj.g||9.81))**.29))*(1+.16*wood+.56*maritime)
  canopy.material.userData.climate.value.set(pine,jungle,frost.value,stature)
  canopy.material.userData.rainforest.value.set(region.mountain,region.palms,region.wet,
   marsh?.type==='glades'?-2:marsh?-1:region.province)
  const R=v.obj.r*1000
  canopy.material.userData.profile.value.set(patch.slope.dot(ex),patch.slope.dot(ez),1/R,Math.min(.024*R,8500))
  wind.value=clamp01((v.climate?.wind||4)*.065)*1.9+.48
  wet.value=v.clouds?v.climate?.precipitation||0:0
  sun.intensity*=1-.76*wet.value
  sunDirection.value.copy(L)
  sunlight.value.copy(sun.color).multiplyScalar(sun.intensity/3.25)
  humidity.value=marsh?.weight||Math.max(jungle*region.wet,.62*wood+.3*maritime)
  ambient.intensity=ambient.intensity*(1+.18*wet.value+.41*jungle)+(v.flash||0)*1.85
  const groundMist=1-.86*clamp01((altitude-140)/1200)
  scene.fog.density=.00016+groundMist*(.00008+.000105*(v.obj.world?.haze||0)+wet.value*.00044+jungle*(.00062+.00085*region.mountain+.0013*wet.value))
  wave.value=v.time
  // Quality changes affect the screen's sample budget, not tree positions.
  // Range transitions for the detail meshes overlap the impostors below.
  canopy.material.userData.cover.value=marsh?marsh.weight:mapCover?1:v.forest
  if(showCanopy)canopy.prepare(v,axes,patch,plane)
  const rebuild=oldSite!==v.obj.id||oldPlane!==plane||
    (altitude<370||above<370)&&(Math.abs(u-U)+Math.abs(w-W)>.025||Math.abs(altitude-above)>.12)
  if(rebuild){
   U=u;W=w;above=altitude;oldPlane=plane;oldSite=v.obj.id
   emitters.length=0
   for(const m of all)m.count=0
   const alt=altitude,missing=plane,groundFade=clamp01((38-alt)/20)
   const offset=new V(),probe=new V()
   // Test the root, not just the eye, on the map's land mask. This excludes
   // narrow estuaries even when a tree's 65 m height sample straddles a bank.
   const landAt=mapCover?(x,z)=>{
    probe[i]=x;probe[j]=z;probe[missing]=-(x*up[i]+z*up[j])/up[missing]
    return mapCover(probe.multiplyScalar(1/R).add(up).normalize())>=0
   }:null
   const peat=(x,z)=>{
    probe[i]=x;probe[j]=z
    probe[missing]=-(x*up[i]+z*up[j])/up[missing]
    return marshOffset(v.obj,up,probe.x,probe.y,probe.z)
   }
   const point=(x,z,base)=>{
    offset[i]=x;offset[j]=z;offset[missing]=-(x*up[i]+z*up[j])/up[missing]
    const y=height(offset.x,offset.y,offset.z)
    return offset.applyMatrix3(axes).setY(y-base)
   }
   const seed=Math.floor(v.obj.seed*57)
   const sparse=biome==='wetland'||biome==='coast'
   const relief=Math.min(.024,(v.obj.k===1?8.5:v.obj.k===2?10:6)/v.obj.r)
   if(standingSite!==v.obj.id+missing||standing.size>90000){standing.clear();standingSite=v.obj.id+missing}
   const growth=(key,x,z)=>{
    let g=standing.get(key)
    if(g!==undefined)return g
    const y=point(x,z,0).y,s=Math.hypot(point(x+1.2,z,0).y-y,point(x,z+1.2,0).y-y)/1.2
    probe[i]=x;probe[j]=z;probe[missing]=-(x*up[i]+z*up[j])/up[missing]
    const n=probe.multiplyScalar(1/R).add(up).normalize()
    const zr=(patch.ground+y/R)/relief
    const c=v.obj.map?{moisture:.6,warmth:.4}:fields.climate(v.obj,n,zr)
    const bank=inlandWater({obj:v.obj,eye:n})?.edge??4
    const water=bank<.24?bank*.041*relief*R:flatLand?40:y+shore
    const [n0,n1,n2]=fields.jitter(u+x*scale,w+z*scale)
    g=coverGrowth(coverWeights(v.obj.k,{s,z:zr,shore:water,wet:1-clamp01((water-.5)/2.7),wood:fields.wood(c,zr),moisture:c.moisture,warmth:c.warmth},4,n0,n1,n2,worldRule(v.obj)))
    standing.set(key,g)
    return g
   }
   const grow=(step,reach,grass)=>{
    const stride=step*scale,ix=Math.floor(u/stride),iy=Math.floor(w/stride),R=Math.ceil(reach/step)+1
    // Preserve the site's normal cell identities and jitter across the 8192
    // unit terrain chart boundary. Only the last cell has irregular width.
    const N=Math.round(8192/stride),seedShift=(v.obj.seed*.135-Math.floor(v.obj.seed*.135))*84
    const first=Math.floor(seedShift/stride),end=first+N-1,last=8192-(N-1)*stride
    eachCell(ix,iy,R,(ai,bi)=>{
      const xTile=Math.floor((ai-first)/N),zTile=Math.floor((bi-first)/N)
      const a=ai-N*xTile,b=bi-N*zTile
      let d=rnd(a,b,seed)
      const density=marsh?marsh.weight:(grass?.77+.13*wood:sparse?(biome==='wetland'?.24:.12):Math.min(.89,.11+.65*v.forest+.17*wood))*coast
      if(d>density)return
      let x=(a*stride+xTile*8192+rnd(a,b,77)*(a===end?last:stride)-u)/scale
      let z=(b*stride+zTile*8192+rnd(b,a,919)*(b===end?last:stride)-w)/scale
      const range=Math.hypot(x,z,grass?0:alt*.68)
      if(range>=reach||landAt&&!landAt(x,z))return
      if(coverOn&&!marsh&&rnd(a,b,907)>=growth(step+':'+a+':'+b,x,z))return
      const k=rnd(a,b,574),q=rnd(a,b,35),f=clamp01((reach-range)/(reach*.22))
      const patch=.50+.26*Math.sin(a*step*.45+b*step*.21+seed)+.24*Math.sin(b*step*.72-a*step*.22)
      const tone=.68+.41*rnd(a,b,53)+.14*patch
      if(grass){
       if(range<.24||frost.value>.91)return
       let m=point(x,z,.023)
       if(!flatLand&&m.y+shore<.85)return
       const avoid=clamp01((range-.24)/1.36)
       const size=(.48+q*.88)*f*groundFade*(1-.86*frost.value)*(.73+.47*patch)
       const pick=rnd(a,b,155)
       let plant=herbs,height=size
       if(jungle>.001&&rnd(a,b,88)<jungle*.86){
        if(pick<.093+.068*wood){
         const species=.63*rnd(a,b,811)+.37*patch
         plant=tropical.understory[species<.371?2:species<.63?0:1]
         height*=1.1*avoid
        }
        else if(pick<.197+.109*wood){plant=fern;height*=1.48*avoid}
        else if(pick<.309+.14*wood){plant=tropical.litter;height*=.85}
        else return
       }else if(pick<.045+.062*dry){plant=brush;height*=.96*avoid}
       else if(pick<.057+.064*dry+.113*moisture*patch+.067*wood){plant=fern;height*=(1.16+.2*maritime)*avoid}
       else if(pick<.093+.04*dry+.105*moisture*patch&&patch>.46&&frost.value<.12&&latitude<.83)plant=fern
       else if(rnd(a,b,180)<.04+.74*dry+.28*patch*patch){plant=hay;height*=.81}
       if(height>.023)place(plant,tau*k,height,m,tone)
      }else{
       const elevation=marsh?peat(x,z):0
       const pool=marsh?marshForm(marsh.type,elevation,patch,k,d/density):null
       if(marsh&&!pool)return
       const m=point(x,z,.32)
       if(marsh){
        // Bury each root in the peat datum, including when submerged.
        const ground=elevation-Math.max(0,marsh.elevation)-.11
        m.y+=marsh.weight*(ground-m.y)
       }
       if(!flatLand&&m.y+shore<1.5+4*q)return
       const tropicalTree=!sparse&&jungle>.001&&rnd(a,b,111)<jungle
       const mix=rnd(a,b,77+seed)
       const form=tropicalTree?jungleForm(region,a,b,seed,k,q,mix):null
       const which=pool?pool.species:tropicalTree?form.species:
         woodlandSpecies(v.climate?.biomeId,pine,moisture,alpine,patch,k,mix)
       const pair=(tropicalTree?tropical.rows:trees)[which][range<36+15*rnd(a,b,21)?0:1]
       const rootRoom=clamp01((range-.67-.43*maritime)/(1.18+.42*maritime))
       const size=(pool?.64+.58*q:tropicalTree?form.size:.37+.91*q**1.26)*f*(sparse?.91:clamp01(v.forest*5))*rootRoom
       if(size<.045)return
       const yaw=tau*rnd(a,b,713)
       const stretch=stature*(pool?.stretch??form?.stretch??1)
       if((!sparse||pool&&elevation>-.19)&&deadwood(a,b,seed,x,z,range,point,shore,flatLand,size,stretch))return
       if(form?.epiphytes&&which!==2&&range<43)place(tropical.liana,yaw,size,m,.93,stretch)
       const own=!tropicalTree&&!pool&&sourced[which]
       if(own){
        // The sourced species: its grown form nearest this tree's height,
        // at the level its distance asks; Astra's form if that pool is full.
        const tall=treeForms[which].height*size*stretch
        const pick=sourcedForm(own.info.forms,tall,sparse||v.forest<.3)
        const row=pick&&own.rows[pick.name][sourcedLevel(range,v.quality??1)]
        if(row&&row.every(p=>p.count<p.instanceMatrix.count)){
         for(const piece of row)place(piece,yaw,pick.scale,m,.9+.1*tone,1)
         if(range<51)emitters.push({id:v.obj.id+'@'+missing+':'+a+':'+b,x:m.x,y:m.y,z:m.z,height:tall,
          radius:.5*own.info.forms[pick.name].spread*pick.scale,family:treeForms[which].conifer?'conifer':'deciduous'})
         return
        }
       }
       for(let idx=0;idx<pair.length;idx++){
        if(idx===2&&(form?!form.epiphytes:mix>(pool?.88:.36)))continue
        place(pair[idx],yaw,size,m,tone*(form?.shade??1),stretch)
       }
       if(range<51){
        const family=tropicalTree?(which===2||which===8?'palm':which===9?'bamboo':'jungle'):
          treeForms[which].conifer?'conifer':'deciduous'
        const box=(tropicalTree?tropical.rows:trees)[which][0][1].geometry.boundingBox
        const height=box.max.y*size*stretch
        const radius=.24*size*(box.max.x-box.min.x+box.max.z-box.min.z)
        emitters.push({id:v.obj.id+'@'+missing+':'+a+':'+b,x:m.x,y:m.y,z:m.z,height,radius,family})
       }
      }
    })
   }
   // Elevation 'plants': the sward goes on past the near clumps in wider
   // tufts, a ring at a time, each tuft as wide as its cell.
   const tufts=plantsOn?[]:null
   const spread=(step,inner,reach,density,into)=>{
    const stride=step*scale,ix=Math.floor(u/stride),iy=Math.floor(w/stride),R=Math.ceil(reach/step)+1,wide=step/.95
    eachCell(ix,iy,R,(a,b)=>{
     if(rnd(a,b,seed+311)>density*(.77+.13*wood)/.77)return
     const x=(a*stride+rnd(a,b,79)*stride-u)/scale,z=(b*stride+rnd(b,a,917)*stride-w)/scale
     const range=Math.hypot(x,z)
     if(range<inner-3||range>=reach||landAt&&!landAt(x,z))return
     if(coverOn&&rnd(a,b,907)>=growth('s'+step+':'+a+':'+b,x,z))return
     const m=point(x,z,.02)
     if(!flatLand&&m.y+shore<.85)return
     const patch=.50+.26*Math.sin(a*step*.45+b*step*.21+seed)+.24*Math.sin(b*step*.72-a*step*.22)
     const size=(.82+.42*rnd(a,b,41))*(.8+.3*patch)*clamp01((range-inner+3)/6)*clamp01((reach-range)/10)*(1-.86*frost.value)*wide
     if(size<.05)return
     place(into,tau*rnd(a,b,574),size,m,.68+.41*rnd(a,b,53)+.14*patch,1/wide)
     tufts.push([x,z,.55*size])
    })
   }
   ecology.plant(biome,{u,w,scale,alt,quality:1,seed,point,shore,v,axes,patch,landAt,growth:coverOn?growth:null})
   if(sparse&&alt<(marsh?.type==='glades'?406:300))grow(marsh?6.03:8.75,marsh?.type==='glades'?272:marsh?200:158,false)
   if(!biome){
    if(alt<195)grow(5.55,131,false)
    if(alt<38)grow(.47,17+3*wood,true)
   }
   // The sward wherever the region is open grass: the near clumps are
   // grove's own or ecology's, and the tufts carry them on.
   const grassy=!biome?1:{grassland:1,temperate:.8,savanna:.55,tundra:.55}[biome]||0
   if(sward&&alt<38&&grassy>0){
    const level=swardLevel(v.quality??1),near=17+3*wood
    spread(.95,near,level.reach,level.density*grassy,sward)
   }
   // A world's own herbs: one a cell of the side its density asks, nearest first, where its row's dryness and slope
   // allow; each the level its distance asks, sunk a little, turned and sized at random.
   const herbsPlanted={}
   for(const rule of alt<120?herbRules:[]){
    const kind=herbal[rule.species]
    if(!kind)continue
    // a herb that stands for one of Astra's own takes its place
    if(rule.replaces==='fern')fern.count=0
    const step=herbSpacing(rule.per100m2),reach=(rule.reach??95)*((v.quality??1)<.5?.63:1)
    const stride=step*scale,ix=Math.floor(u/stride),iy=Math.floor(w/stride),R=Math.ceil(reach/step)+1
    const salt=seed+7*kind.names.length+911
    eachCell(ix,iy,R,(a,b)=>{
     const x=(a*stride+rnd(a,b,salt)*stride-u)/scale,z=(b*stride+rnd(b,a,salt+3)*stride-w)/scale
     const range=Math.hypot(x,z)
     if(range>=reach||range<.8||landAt&&!landAt(x,z))return
     const y0=point(x,z,0).y,slope=Math.hypot(point(x+1,z,0).y-y0,point(x,z+1,0).y-y0)
     if(!herbAt(rule,dry,slope))return
     const pools=kind.rows[kind.names[Math.floor(rnd(a,b,salt+5)*kind.names.length)]][herbLevel(range,v.quality)]
     if(!pools.length||pools.some(m=>m.count>=m.instanceMatrix.count))return
     const m=point(x,z,.04),yaw=tau*rnd(a,b,salt+7),size=(.8+.4*rnd(a,b,salt+9))*clamp01((reach-range)/8),tone=.88+.2*rnd(a,b,salt+11)
     for(const piece of pools)place(piece,yaw,size,m,tone,1)
     herbsPlanted[rule.species]=(herbsPlanted[rule.species]||0)+1
    })
   }
   if(tufts){
    // What the sward covers at 5, 20 and 80 m, for the pictures' check.
    for(let k=0;k<herbs.count;k++){herbs.getMatrixAt(k,temp.matrix);const e=temp.matrix.elements;tufts.push([e[12],e[14],.23*Math.hypot(e[0],e[2])])}
    const near=tufts.slice(tufts.length-herbs.count)
    globalThis.__ASTRA_SWARD__={sourcedHerbs:herbsPlanted,habitat:biome||'forest',dry:+dry.toFixed(2),cover5:swardCover(tufts,4,6),cover20:swardCover(tufts,18,22),cover80:swardCover(tufts,75,85),
     nearOnly:[swardCover(near,4,6),swardCover(near,18,22),swardCover(near,75,85)],tufts:sward.count,herbs:herbs.count}
   }
   for(const m of all){
    m.visible=m.count>0
    if(!m.visible)continue
    // Most regional species use only a fraction of a pool. Submit that
    // live prefix once and share it between the shadow and beauty passes.
    for(const attr of [m.instanceMatrix,m.instanceColor]){
     if(!attr)continue
     attr.clearUpdateRanges()
     attr.addUpdateRange(0,m.count*attr.itemSize)
     attr.needsUpdate=true
    }
   }
  }
  cull(cam,all,rebuild,!!marsh)
  if(rebuild||!oldSun||L.distanceToSquared(oldSun)>.000025){
   oldSun=L.clone()
   shadowCam.position.copy(L).multiplyScalar(116);shadowCam.lookAt(0,0,0);shadowCam.updateMatrixWorld()
   shadowMat.multiplyMatrices(shadowCam.projectionMatrix,shadowCam.matrixWorldInverse)
   canopy.visible=false
   falling.hide()
   ecology.glow(false)
   for(let m of all)m.material=m.depth
   gl.setRenderTarget(shadowTarget);gl.clear();gl.render(scene,shadowCam)
   for(let m of all)m.material=m.beauty
   canopy.visible=true
  }
  ecology.glow(true)
  falling.update(v,{patch,axes,trees:emitters,sun,ambient,shadowMat,shadowTarget})
  canopy.visible=showCanopy
  rot.setFromMatrix3(axes);rot.setPosition(0,altitude,0)
  toClip.multiplyMatrices(shadowMat,rot)
  return {uGrove:1,uGroveShadow:shadowTarget.depthTexture,uGroveProjection:toClip}
 }
 function draw(gl){
  // Only restrict the colour pass. Shadows, reflections and all queries on
  // the planted population must continue to see the complete ground cover.
  for(const m of all){m.plantedCount=m.count;m.count=m.viewCount??m.count}
  try{gl.render(scene,cam)}
  finally{for(const m of all)m.count=m.plantedCount}
 }
 return {prepare,scene,cam,draw}
}
const clamp01=x=>Math.min(1,Math.max(0,x))
