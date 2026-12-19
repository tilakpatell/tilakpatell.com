import {terrainPatch,terrainHeight,inlandWater} from './terrain.js'
import {surfaceLight} from './photometry.js'
import {basaltLight,coolingJoint,createLavaGrid} from './basalt.js'
import {elevated} from './elevate.js'
import {STONE_SETS,loadStones,scannedMaterial,stonesOf} from './stones.js'
import {planesOf} from './depthplanes.js'

const tau=Math.PI*2, sat=x=>Math.max(0,Math.min(1,x))
// the farthest scanned boulders on High and up, in metres (0.59 of it below), and the far grounds asked a rebuild
export const FAR_REACH=1100, FAR_ASKS=250
// The far tier is off until the stones read Astra's air (the air lane's aerial-perspective volume, #3097): without
// it a boulder 800 m off is drawn unhazed, a black speck on a hazy slope.
export const FAR_TIER=false
const fade=x=>{x=sat(x);return x*x*(3-2*x)}
function random(x,z,seed){
 let h=Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(seed,2246822507)
 h=Math.imul(h^(h>>>16),2246822507);h=Math.imul(h^(h>>>13),3266489909)
 return ((h^(h>>>16))>>>0)/4294967296
}

// Clip against fracture planes, then weather two- and three-face corners
// more than intact faces. Some pieces split along weak bedding instead.
// https://pubs.usgs.gov/of/2004/1007/granite.html
function fragment(T,seed,detail){
 const geo=new T.IcosahedronGeometry(1,detail),p=geo.attributes.position
 let k=0
 const rnd=()=>random(seed,k++,431)
 const planes=[],V=T.Vector3,a=new V(),b=new V(),c=new V()
 for(let i=0;i<15;i++){
  const v=new V(rnd()-.5,rnd()-.5,rnd()-.5).normalize().divideScalar(.59+.5*rnd())
  planes.push(v)
 }
 const map=new Map(),sums=[],phase=rnd()*tau
 const type=seed%6,round=type===2||type===5,slab=type===1||type===4
 const erosion=round?.78:slab?.29:.08
 const tilt=.31*Math.cos(phase),skew=.25*Math.sin(phase)
 geo.name=round?'Weathered corestone':slab?'Split bedding':'Joint block'
 for(let i=0;i<p.count;i++){
  a.fromBufferAttribute(p,i)
  const key=[a.x,a.y,a.z].map(v=>Math.round(v*1e5)).join('/')
  if(!map.has(key))map.set(key,new V())
  sums.push(map.get(key))
  const slice=a.y+tilt*a.x+skew*a.z
  let clip=Math.max(.88,Math.abs(slice)*(slab?1.71:1.16))
  for(const n of planes)clip=Math.max(clip,a.dot(n))
  const wave=.07*Math.sin(a.z*6.7+a.x*4.9+phase)*Math.sin(a.y*6.8+a.x*3.4)
  const bed=Math.sin((15+type)*slice+phase)
  const breakLine=Math.abs(slice+.18*Math.cos(3.4*a.x+phase)+.035*Math.sin(11*a.z))
  const recess=(slab?.16:.078)*Math.exp(-34*breakLine)*sat(.58+a.z)
  const textureScale=1-.53*erosion
  const chipped=1+textureScale*(wave+(slab?.048:.024)*bed+.034*Math.cos(14*a.z-5*a.x)-recess)
  a.multiplyScalar(chipped/((1-erosion)*clip+erosion))
  p.setXYZ(i,a.x+(.12+tilt)*a.y,a.y,a.z+skew*a.x)
 }
 geo.computeVertexNormals()
 const normal=geo.attributes.normal
 for(let i=0;i<p.count;i++)sums[i].add(a.fromBufferAttribute(normal,i))
 for(let i=0;i<p.count;i++){
  b.fromBufferAttribute(normal,i)
  c.copy(sums[i]).normalize().lerp(b,round?.11:slab?.31:.47).normalize()
  normal.setXYZ(i,c.x,c.y,c.z)
 }
 geo.computeBoundingSphere()
 return geo
}

// Keep Three's standard dielectric GGX lighting and vary mineral roughness,
// bedding and grain in the same object-space chart on every exposed face.
function stoneMaterial(T,texture,climate,water,basalt){
 const material=new T.MeshStandardMaterial({roughness:.84,metalness:0})
 if(basalt)material.defines.VOLCANIC_ROCK=1
 material.onBeforeCompile=s=>{
  Object.assign(s.uniforms,basalt||water)
  s.uniforms.rockWeather=climate
  s.uniforms.stoneField={value:texture('relief')}
  s.uniforms.bedrockColor={value:texture('strata')}
  s.uniforms.bedrockSurface={value:texture('stratanormal')}
  s.vertexShader=`
   varying vec3 rockP,rockN,rockAt;
   varying vec2 bedding;
   #ifdef VOLCANIC_ROCK
    attribute vec4 lavaLobe;
    attribute float meltGap;
    varying vec4 bank;
   #endif
  `+s.vertexShader.replace('#include <begin_vertex>',`
   float phase=fract(dot(instanceColor,vec3(59.3,16.7,32.9)));
   vec3 transformed=position;
   #ifdef VOLCANIC_ROCK
    bank=lavaLobe;
    transformed.xz+=position.y*vec2(.14*phase-.07,.073*sin(phase*15.));
    transformed*=1.+.074*sin(phase*15.+dot(position,vec3(4.1,9.2,6.3)));
   #else
    transformed.xz+=position.y*vec2(.34*phase-.17,.14*sin(phase*15.));
    transformed*=1.+.054*sin(phase*15.+dot(position,vec3(3.9,6.2,4.1)));
   #endif
   vec3 meters=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   vec3 localOffset=mat3(instanceMatrix)*transformed;
   #ifdef VOLCANIC_ROCK
    vec2 faceDirection=bank.xy*inversesqrt(max(1.e-5,dot(bank.xy,bank.xy)));
    rockAt=vec3(meltGap-dot(faceDirection,localOffset.xz),localOffset.y,meters.x);
   #else
    rockAt=instanceMatrix[3].xyz+localOffset;
   #endif
   rockN=normalize(normal/meters);
   rockP=transformed*meters;
   float theta=31.285*phase;
   mat2 rotation=mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
   rockP.xz=rotation*rockP.xz;
   rockN.xz=rotation*rockN.xz;
   bedding=vec2(position.y,phase);
  `)
  s.fragmentShader=`
   varying vec3 rockP,rockN,rockAt;
   varying vec2 bedding;
   uniform sampler2D stoneField,bedrockColor,bedrockSurface;
   uniform vec3 rockWeather;
   #ifdef VOLCANIC_ROCK
    varying vec4 bank;
    uniform vec4 rockHaze;
    uniform vec2 rockEnergy;
    // Gas vesicles in fresh scoria. Each void is contained in its cell,
    // and disappears below pixel resolution without a noisy silhouette.
    float vesicle(vec3 p,float footprint){
     vec3 h=fract(floor(p)*vec3(.1031,.103,.0973));
     h+=dot(h,h.yzx+33.33);
     h=fract((h.xxy+h.yzz)*h.zyx);
     float r=.075+.26*h.x;
     vec3 d=fract(p)-.5-(.85-2.*r)*(h.yzx-.5);
     return (1.-smoothstep(.5*r,r+.07,length(d)))*(1.-smoothstep(.075,.48,footprint));
    }
   #else
    uniform vec4 rockHydro,rockChart;
    uniform vec2 rockAnchor;
    uniform sampler2D rockSwell,rockChop;
    // Match ocean.js's advected long- and short-wave displacement in
    // the same patch basis. The rock itself stays fixed at the bed.
    float rockWave(){
     vec2 p=rockAnchor+vec2(dot(rockAt.xz,rockChart.xy),dot(rockAt.xz,rockChart.zw));
     float a=(textureLod(rockSwell,p/240.,0.).r-.5)/.23;
     float b=(textureLod(rockChop,mat2(.8,.6,-.6,.8)*p/24.,0.).r-.5)/1.8;
     return rockHydro.z*(rockHydro.x>1.5?.075*a+.44*b:1.42*a+b);
    }
   #endif
   // Preserve the physical scale of the tangent normal when switching
   // projections. RG is OpenGL XY, blue is perceptual roughness.
   vec2 stoneSlope(vec2 xy){
    vec2 n=xy*2.-1.;
    return n*inversesqrt(max(.18,1.-dot(n,n)));
   }
   vec3 mineral(vec3 p,vec3 w){
    return texture2D(stoneField,p.yz).rgb*w.x+texture2D(stoneField,p.zx).rgb*w.y+texture2D(stoneField,p.xy).rgb*w.z;
   }
  `+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 axes=rockN*rockN;
   axes=axes*axes; axes/=max(.0001,axes.x+axes.y+axes.z);
   vec3 origin=fract(vec3(97.7,58.6,33.7)*bedding.y);
   float tileScale=mix(.225,.462,fract(12.53*bedding.y));
   vec3 st=rockP*tileScale+origin;
   vec3 scanned=texture2D(bedrockColor,st.yz).rgb*axes.x
               +texture2D(bedrockColor,st.zx).rgb*axes.y
               +texture2D(bedrockColor,st.xy).rgb*axes.z;
   vec3 sxMap=texture2D(bedrockSurface,st.yz).rgb;
   vec3 syMap=texture2D(bedrockSurface,st.zx).rgb;
   vec3 szMap=texture2D(bedrockSurface,st.xy).rgb;
   vec3 scanSlope=vec3(0.,stoneSlope(sxMap.rg))*axes.x
                 +vec3(0.,stoneSlope(syMap.rg)).zxy*axes.y
                 +vec3(stoneSlope(szMap.rg),0.)*axes.z;
   float roughScan=dot(axes,vec3(sxMap.b,syMap.b,szMap.b));
   vec3 mineralRatio=clamp(pow(scanned,vec3(2.2))/vec3(.289,.231,.171),.19,2.5);
   float mineralLuma=dot(mineralRatio,vec3(.24,.69,.07));
   vec3 veins=mineral(rockP*.144+origin,axes);
   float grain=clamp(mineralLuma-1.,-.65,.88);
   float layer=dot(rockP,vec3(.18,.94,.12))*17.8+veins.r*3.+.5*veins.b+16.*bedding.y;
   float band=sin(layer+.13*sin(7.*layer)+veins.g*.39);
   float seam=1.-smoothstep(.036,.13+min(.7,fwidth(layer)),abs(band));
   seam*=smoothstep(.31,.73,veins.r)*(1.-smoothstep(.26,1.,fwidth(layer)));
   float dirt=1.-smoothstep(.04,.61,bedding.x+.17*veins.g);
   float cap=smoothstep(.21,.8,rockN.y+.34*(veins.g-.5)+.12*grain)*rockWeather.x;
   float filmWet=rockWeather.y;
   #ifdef VOLCANIC_ROCK
   float scoria=bank.w;
   float footprint=max(length(dFdx(rockP)),length(dFdy(rockP)));
   vec3 pitted=rockP+origin+.004*scanSlope;
   float pits=vesicle(pitted*23.,footprint*23.)+.67*vesicle(pitted*54.,footprint*54.);
   pits*=scoria*smoothstep(.17,.64,veins.g+.24*grain);
   float glass=(1.-scoria)*smoothstep(.26,.8,veins.r-.27*grain);
   // The clinker at a lava margin is dark externally. Thin fissures near
   // the contact remain incandescent where the crust breaks apart.
   float heightAbove=rockAt.y-.12*rockAt.z;
   float hotContact=(1.-smoothstep(-.04,.46,rockAt.x+.135*grain))*
    (1.-smoothstep(.0,.45,heightAbove+.085*(veins.r-.5)))*smoothstep(.03,.6,bank.z);
   float joint=abs(.73*veins.g+.27*veins.r-.5+.23*grain);
   float heatedSeam=(1.-smoothstep(.005,.042+min(.06,fwidth(joint)),joint))*(1.-smoothstep(.011,.052,footprint));
   float oxide=smoothstep(.4,.93,scoria+.35*(veins.g-.5)-.23*grain);
   diffuseColor.rgb*=mix(vec3(1.),vec3(1.94,.75,.48),oxide);
   diffuseColor.rgb*=clamp(.86+.36*veins.g+.54*grain-.53*pits-.33*glass,.18,1.88);
   diffuseColor.rgb*=1.-.42*hotContact;
   seam=0.;
   float dust=0.;
   #else
   diffuseColor.rgb*=.81+.29*veins.g+.14*veins.r+.071*band;
   diffuseColor.rgb*=mix(vec3(1.),mix(mineralRatio,vec3(mineralLuma),.62),.64);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.375,.308),.35*seam);
   float dust=rockWeather.z*smoothstep(.0,.86,dirt+.36*rockN.y+.23*grain);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.246,.113)*(.87+.23*grain),.68*dust);
   // Splash and intertidal zones follow elevation rather than the
   // boulder's own up axis. A thin reflective film follows the current
   // wave while the broader mineral and algal boundary persists.
   float line=rockAt.y-rockHydro.y;
   float seaBand=0.,froth=0.,wash=0.;
   float crust=.45*veins.g+.33*veins.r+.22*veins.b+.16*grain;
   if(rockHydro.x>.5){
    float wave=rockHydro.z>.0?rockWave():.0;
    float runup=rockHydro.x>1.5?.106+.09*rockHydro.z:.245+.49*rockHydro.z;
    float level=line-wave;
    float stain=line+.128*(crust-.5);
    wash=1.-smoothstep(.007,.084+runup*.32,level);
    seaBand=1.-smoothstep(runup*.24,runup*1.17,stain);
    filmWet=max(filmWet,max(.66*seaBand,wash));
    float fringe=.013+min(.041,fwidth(line));
    froth=(1.-smoothstep(.0,fringe,abs(level)))*smoothstep(.26,.65,crust)*min(1.,1.4*rockHydro.z);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.054,.021)*(.7+crust),
     rockHydro.w*seaBand*(.51+.23*grain));
    cap*=1.-wash;
   }
   float growth=rockHydro.w*(1.-seaBand)*(1.-.88*dirt)*(1.-cap);
   float lichen=growth*smoothstep(.55,.73,crust+.057*band)*smoothstep(.03,.58,rockN.y+.13);
   vec3 colony=mix(vec3(.18,.206,.095),vec3(.34,.259,.087),smoothstep(.46,.75,veins.b));
   diffuseColor.rgb=mix(diffuseColor.rgb,colony*(.86+.36*grain),lichen*.76);
   diffuseColor.rgb*=1.-.37*filmWet;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.59,.55),froth*.57);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.74,.82)*(.83+.25*veins.b),cap);
   #endif
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=clamp(roughScan-.16*seam+.055*dust,.32,.98);
   #ifdef VOLCANIC_ROCK
    roughnessFactor=clamp(.31+.39*roughScan+.26*scoria-.28*glass+.093*pits-.11*hotContact,.25,.97);
   #else
    roughnessFactor=mix(roughnessFactor,.18+.13*veins.r,filmWet);
    roughnessFactor=mix(roughnessFactor,.86,max(cap,lichen));
   #endif
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   float chip=.0016*veins.g+.00052*seam+.0008*veins.r;
   #ifdef VOLCANIC_ROCK
    chip-=.005*pits;
   #endif
   vec3 dp=-dFdx(vViewPosition),dq=-dFdy(vViewPosition);
   vec3 sx=cross(dq,normal),sy=cross(normal,dp);
   float det=dot(dp,sx);
   // Put the triplanar gradient in the tangent plane of the deformed
   // instance. Derivatives include its nonuniform scale and random yaw.
   vec2 dh=vec2(dot(scanSlope,dFdx(rockP)),dot(scanSlope,dFdy(rockP)));
   dh=vec2(dFdx(chip),dFdy(chip))-dh*max(.15,.75-.37*cap-.19*dust-.24*filmWet);
   vec3 slope=(sx*dh.x+sy*dh.y)*sign(det)/max(1.e-12,abs(det));
   normal=normalize(normal-slope*min(1.,.78/max(.01,length(slope))));
  `).replace('#include <opaque_fragment>',`
   #ifdef VOLCANIC_ROCK
    // An extended source beneath the rock's horizon. Weighted direction
    // favours lava-facing facets. The broad term survives opposing sources.
    vec3 toFlow=mat3(viewMatrix)*normalize(vec3(bank.x,-.29,bank.y));
    float nl=max(0.,dot(normal,toFlow));
    float energy=bank.z*rockEnergy.x*(1.-.56*smoothstep(.07,1.,bedding.x));
    vec3 bounce=diffuseColor.rgb*(.13+.87*nl);
    if(energy>.0001&&nl>0.)bounce+=min(vec3(.32),PI*nl*BRDF_GGX(toFlow,geometryViewDir,normal,material));
    outgoingLight+=bounce*energy*vec3(1.,.179,.023);
    outgoingLight+=vec3(1.,.093,.005)*hotContact*(.057+.73*heatedSeam)*(.47+nl)*rockEnergy.x*.21;
    outgoingLight=mix(outgoingLight,rockHaze.rgb,1.-exp(-length(vViewPosition)*rockHaze.w));
    outgoingLight*=rockEnergy.y;
   #endif
   outgoingLight*=1.-.44*dirt*dirt;
   #include <opaque_fragment>
  `)
  if(basalt)s.fragmentShader=s.fragmentShader.replace('#include <tonemapping_fragment>',`
   vec3 basaltRGB=max(vec3(0.),gl_FragColor.rgb);
   gl_FragColor.rgb=pow(clamp(basaltRGB*(2.51*basaltRGB+.03)/(basaltRGB*(2.43*basaltRGB+.59)+.14),0.,1.),vec3(.46));
  `).replace('#include <colorspace_fragment>','')
 }
 return material
}
// Measured in metres relative to the tangent patch under the camera.
// Recover the nearshore bed by removing the tidal clip. The mapped Earth
// dataset has no seafloor elevation, so never invent rocks out at sea.
export function rockShore(v,patch){
 const o=v.obj,c=v.climate||{},R=o.r*1000
 const tide=v.tide||0
 const water=c.water||c.biome==='Ocean'||c.biomeId==='ocean'||c.biomeId==='freshwater'
 if(o.k!==1)return water?null:{kind:0}
 const H=Math.min(.024*R,8500),basin=inlandWater(v)
 const level=tide-patch.ground*R
 if(basin&&Math.abs(basin.edge)*H<360&&patch.ground>0){
  const dist=basin.edge*H
  if(dist< -110)return null
  const lakeLevel=basin.water*H-patch.ground*R
  if(Math.abs(lakeLevel)<35)return {kind:2,level:lakeLevel,bed:Math.min(0,dist*.079),wet:dist<0}
 }
 if(water&&o.map||water&&c.biomeId==='freshwater')return null
 if(level< -35)return {kind:0}
 if(level< -.002||o.map)return {kind:1,bed:0,level,wet:false}
 const bed=terrainHeight(patch.up,1,o.seed,o.r,false,o.eq||o.temp||0,-20000,true)*R-tide
 return bed< -7?null:{kind:1,level,bed:Math.min(0,bed),wet:true}
}

export function createRocks(T,texture){
 const V=T.Vector3,scene=new T.Scene(),cam=new T.PerspectiveCamera(43,1,.045,5500)
 const sun=new T.DirectionalLight(0xffffff,3),sky=new T.HemisphereLight(0xc8dfff,0xc09f84,1)
 scene.add(sun,sky)
 const water={rockHydro:{value:new T.Vector4()},rockChart:{value:new T.Vector4()},
   rockAnchor:{value:new T.Vector2()},rockSwell:{value:null},rockChop:{value:null}}
 const weather={value:new V()},stone=stoneMaterial(T,texture,weather,water)
 const haze={value:new T.Vector4()},energy={value:new T.Vector2()}
 const volcanic=stoneMaterial(T,texture,weather,null,{rockHaze:haze,rockEnergy:energy})
 const grid=createLavaGrid(T),lobe=new T.Vector4(),columns=[],identity=new T.Quaternion()
 const groups=[],all=[]
 function batch(g,m,n){
  const mesh=new T.InstancedMesh(g,m,n)
  mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);all.push(mesh)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
 }
 function addLobe(mesh){
  if(mesh.geometry.attributes.lavaLobe)return
  const attr=new T.InstancedBufferAttribute(new Float32Array(4*mesh.instanceMatrix.count),4)
  mesh.geometry.setAttribute('lavaLobe',attr.setUsage(T.DynamicDrawUsage))
  const gap=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count),1)
  mesh.geometry.setAttribute('meltGap',gap.setUsage(T.DynamicDrawUsage))
 }
 for(let k=0;k<3;k++){
  const row=[]
  for(let j=0;j<(k===2?7:4);j++)row.push(batch(fragment(T,j+43*k+9,[0,1,5][k]),stone,[530,230,64][k]))
  groups.push(row)
 }
 const shadow=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  vertexShader:`varying vec2 q;
   void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 q;
   void main(){float a=1.-smoothstep(.17,.99,dot(q,q));gl_FragColor=vec4(.009,.008,.007,a*.34);}`})
 shadow.forceSinglePass=true
 const contact=batch(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),shadow,3400)
 const point=new T.Object3D(),color=new T.Color(),axes=new T.Matrix3(),orient=new T.Matrix4()
 const ex=new V(),ez=new V(),offset=new V(),normal=new V(),Y=new V(0,1,0),far=new V()
 let previous=null
 // Elevation 'plants': scanned stones (stones.js) for the boulders, stones and pebbles of a world that is not
 // molten, in the set its ground would break into, each bank a pool a stone at its level; a set loads the first
 // time a world asks for it, and until it is in, or if a file fails, the fragments stand in.
 // globalThis.__ASTRA_STONES__ says whether any is still loading (the proof tools wait on it).
 const scans={},asked={}
 // A far stone's ground (the full height, relief and all, as the shader draws it) is asked once a cell: a few
 // hundred new cells a rebuild, the rest on the frames after (farGround, farOwed).
 const farGround=new Map()
 let farKey='',farOwed=false
 function ask(set,keepTint,quality){
  const key=set+(keepTint?'/own':'')
  asked[key]=true
  const state=globalThis.__ASTRA_STONES__??={pending:0,loaded:[],failed:[]}
  state.pending++
  loadStones(STONE_SETS[set],quality).then(list=>{
   scans[key]=[0,1,2].map(bank=>list.map(stone=>{
    const mesh=batch(stone.levels[bank],scannedMaterial(stone,weather,keepTint),[900,300,140][bank])
    mesh.visible=false
    return mesh
   }))
   previous=null;state.loaded.push(set)
  },e=>{state.failed.push(set);console.warn('Astra: scanned stones ('+set+') not loaded, the fragments stand in: '+(e?.message??e))})
   .finally(()=>{state.pending--})
 }
 function draw(gl,v){
  const o=v.obj,c=v.climate||{},radius=o.r*1000,alt=v.clearance*radius
  const hot=o.k===2&&(o.eq||o.temp)>1100
  // Elevation 'plants': stones are drawn by their distance from the eye and their size on screen, never by
  // the eye's height, so from as high as the farthest tier reaches (FAR_REACH)
  const anchoredOn=elevated('plants')&&!hot,farReach=FAR_TIER?(v.quality>.45?FAR_REACH:.59*FAR_REACH):116*(v.quality>.45?1:.69)
  if(![0,1,2,6].includes(o.k)||!(alt>=0&&alt<(hot?260:anchoredOn?farReach:130))||v.forest>.76||c.biomeId==='salt')return
  const patch=terrainPatch(v)
  const {up,scale,u,v:w,i,j,height,ground,peak,slope,edge}=patch
  const shore=rockShore(v,patch)
  if(!shore)return
  const plane=['x','y','z'].find(k=>k!==i&&k!==j)
  ex.set(0,0,0);ex[i]=1;ex.projectOnPlane(up).normalize()
  ez.crossVectors(up,ex).normalize()
  axes.set(ex.x,ex.y,ex.z,up.x,up.y,up.z,ez.x,ez.y,ez.z)
  const world=axes.clone().multiply(v.local),orientation=world.clone().multiply(v.view)
  for(let k=6;k<9;k++)orientation.elements[k]*=-1
  cam.quaternion.setFromRotationMatrix(orient.setFromMatrix3(orientation))
  cam.position.set(0,alt,0)
  cam.fov=Math.atan(v.scale.y)*360/Math.PI
  ;[cam.near,cam.far]=planesOf(v,hot?.065:.045,hot?125000:5500)
  cam.setViewOffset(v.w,v.h,-v.w*(v.shift||0)*.5,0,v.w,v.h)
  const light=sun.position.copy(v.light).applyMatrix3(world).normalize()
  const wet=v.clouds?c.precipitation||0:0,desert=c.desert||0,frost=c.snow||0
  const cold=o.k===6?Math.max(.42,frost):frost
  weather.value.set(cold,wet,desert)
  const waves=v.waveFields
  const dr=waves?.uDrift,anchor=waves?.uAnchor
  const film=shore.kind&&dr&&anchor&&waves.uSwell&&waves.uChop
  const life=o.k===1?sat(.24+.94*(c.moisture??.45)-.69*desert):0
  water.rockHydro.value.set(shore.kind,shore.level??-200,film?dr.z:0,life)
  water.rockChart.value.set(ex[i],ez[i],ex[j],ez[j])
  if(film)water.rockAnchor.value.set(anchor.x-dr.x*(v.time||0),anchor.y-dr.y*(v.time||0))
  water.rockSwell.value=waves?.uSwell||null
  water.rockChop.value=waves?.uChop||null
  const rgb=surfaceLight(o),gain=v.exposure??1
  const dusk=(1-fade((light.y-.025)*3.6))*(o.air?.8:0)
  sun.color.setRGB(...rgb)
  sun.color.g*=1.-dusk*.27;sun.color.b*=1.-dusk*.58
  sky.color.setRGB(rgb[0]*(o.air?.62:.89),rgb[1]*(o.air?.76:.87),rgb[2]*(o.air?1:.86))
  sky.groundColor.setRGB(rgb[0]*(.53+.28*desert),rgb[1]*(.46+.08*desert),rgb[2]*(.41-.12*desert))
  sun.intensity=3.1*fade((light.y+.035)*14)*gain*(1-.7*wet)
  sky.intensity=(.005+fade((light.y+.13)*3.9)*(o.air?.98:.27)+1.6*(v.flash||0))*gain
  if(hot){
   basaltLight(o,ground,light.y,rgb,sun,sky,haze.value)
   const t=v.reduced?0:v.time||0
   energy.value.set(5.4+.18*Math.sin(2.7*t)+.13*Math.sin(5.22*t),gain)
  }
  const high=v.quality>.45
  const key=[o.id,o.seed,i,j,high,hot,!!v.lavaField,c.biomeId,Math.round(desert*64),Math.round((v.forest||0)*12),shore.kind,shore.wet].join('/')
  if(!previous||key!==previous.key||Math.abs(u-previous.u)+Math.abs(w-previous.w)>.009*scale||Math.abs(alt-previous.alt)>(anchoredOn?Math.max(.13,.02*alt):.13)||farOwed){
   previous={u,w,alt,key}
   for(const mesh of all)mesh.count=0
   for(const row of groups)for(const mesh of row){
    mesh.material=hot?volcanic:stone
    if(hot)addLobe(mesh)
   }
   if(hot){
    if(!columns.length)for(const sides of [5,6,6,7]){
     const mesh=batch(coolingJoint(T,sides,971+columns.length*5829),volcanic,256)
     addLobe(mesh)
     columns.push(mesh)
    }
    grid.update(v.lavaField,patch,ex,ez,o.id||o.seed)
   }
   const {set,keepTint}=stonesOf(o,c.biomeId,desert),own=set+(keepTint?'/own':'')
   if(elevated('plants')&&!hot&&!asked[own])ask(set,keepTint,v.quality??1)
   const scanned=!hot&&scans[own]
   const seed=Math.floor((o.seed||0)*512),grade=sat(slope.length()*4+peak*.65)
   const surf=shore.kind?fade((13+shore.level)/13):0
   const dense=hot?.97:(o.k===1?.35+.67*grade+.38*surf:o.k===6?.44:.88)*(1-.76*desert)*(1-.83*(v.forest||0))
   const channel=!!(hot&&v.hotEdge&&Math.abs(patch.hotEdge.x)<180)
   // Compute the gradient of the seabed independently of the wave patch.
   // Survey four offsets once per rebuild rather than every small chip.
   let bedX=0,bedZ=0
   if(shore.wet){
    const q=up.clone()
    function probeBed(axis,step){
     q.copy(up).addScaledVector(axis,step/radius).normalize()
     if(shore.kind===2){
      const b=inlandWater({obj:o,eye:q})
      return b?b.edge*Math.min(radius*.024,8500)*.079:0
     }
     return terrainHeight(q,1,o.seed,o.r,false,o.eq||0,-20000,true)*radius
    }
    const derivative=axis=>Math.max(-.2,Math.min(.2,(probeBed(axis,9)-probeBed(axis,-9))/18))
    bedX=derivative(ex);bedZ=derivative(ez)
   }
   const palette=o.k===0?[.142,.133,.124]:o.k===6?[.248,.274,.314]:
    o.k===2?(hot?[.065,.059,.056]:[.245,.136,.078]):
    c.biomeId==='wetland'?[.123,.117,.085]:c.biomeId==='alpine'?[.192,.181,.166]:
    c.biomeId==='mineral'?[.242,.161,.137]:desert>.45?[.286,.184,.092]:
    c.biomeId==='grassland'||c.biomeId==='savanna'?[.216,.151,.082]:[.198,.165,.133]
   // Cluster cooling joints along broken flow margins. A coherent yaw
   // and local spacing bind each outcrop together. Only the exposed caps
   // share a height trend, the bases follow the terrain at each root.
   if(hot&&edge>0){
    const reach=high?243:156,stride=32,steps=Math.ceil(reach*scale/stride)+1
    const X=Math.floor(u/stride),Z=Math.floor(w/stride),k=seed+90139
    const fadeAlt=fade((260-alt)/103)
    for(let a=X-steps;a<=X+steps;a++)for(let b=Z-steps;b<=Z+steps;b++){
     const x=a&255,z=b&255,R=n=>random(x,z,k+n)
     if(R(0)>.118+.057*grade)continue
     const px=((a+R(1))*stride-u)/scale,pz=((b+R(2))*stride-w)/scale
     const dir=R(3)*tau,cs=Math.cos(dir),sn=Math.sin(dir)
     const width=.49+R(4)*1.21,tall=width*(1.58+3.25*R(5)),count=3+Math.floor(R(6)*6)
     const crust=.57+.59*R(7)
     for(let n=0;n<2*count;n++){
      const h=11*n+13
      if(n>=count&&R(h)<.32)continue
      const along=(n%count-count*.5+(n>=count?.49:0)+.24*R(h+1))*1.53*width
      const across=((n>=count?1.31:0)+.32*R(h+2))*width
      offset[i]=px;offset[j]=pz
      offset[plane]=-(px*up[i]+pz*up[j])/up[plane]
      offset.addScaledVector(ex,cs*along+sn*across).addScaledVector(ez,-sn*along+cs*across)
      const range=offset.length()
      if(range>=reach||range<width)continue
      grid.sample(offset[i],offset[j],lobe)
      const heat=grid.support(-1-((x*256+z)*16+n),v.lavaField,offset)
      const fadeSize=edge*fadeAlt*fade((reach-range)/(reach*.28))*fade((range-width)/(width*2))*fade((.54-heat)/.41)
      const r=width*(.86+.31*R(h+3))*fadeSize
      if(r<.047)continue
      const mesh=columns[Math.floor(4*R(h+4))]
      if(mesh.count>=mesh.instanceMatrix.count)continue
      const y=height(offset.x,offset.y,offset.z)
      const probe=axis=>height(offset.x+axis.x*r,offset.y+axis.y*r,offset.z+axis.z*r)
      normal.set((y-probe(ex))/r,1,(y-probe(ez))/r).normalize()
      offset.applyMatrix3(axes)
      const rise=tall*fadeSize*(.47+.63*R(h+5))*(1-Math.abs(along)/(width*count*1.3))*(n>=count?.61:1)
      point.position.set(offset.x,y-.087*r,offset.z)
      point.quaternion.setFromUnitVectors(Y,normal).slerp(identity,.78)
      point.rotateY(dir+.51+.15*R(h+6))
      point.scale.set(r,Math.max(.65*r,rise),r*(.86+.29*R(h+7)))
      point.updateMatrix()
      const tone=crust*(.61+.6*R(h+8))
      color.setRGB(.057*tone,.056*tone,.061*tone)
      mesh.geometry.attributes.meltGap.setX(mesh.count,1000)
      mesh.geometry.attributes.lavaLobe.setXYZW(mesh.count,lobe.x,lobe.y,lobe.z,.12+.2*R(h+9))
      mesh.setColorAt(mesh.count,color);mesh.setMatrixAt(mesh.count++,point.matrix)
      if(contact.count<contact.instanceMatrix.count&&range<100){
       point.position.y=y+Math.min(.071,.014+.045*r)
       point.quaternion.setFromUnitVectors(Y,normal)
       point.scale.set(1.38*r,1,1.38*r)
       point.updateMatrix();contact.setMatrixAt(contact.count++,point.matrix)
      }
     }
    }
   }
   // Use integer periods of the same split chart as the ray-marched patch.
   // Large fragments shed smaller, related pieces at their feet.
   // With scans, a fourth tier of boulders out to the far reach, each on its own ground
   const anchored=!!scanned
   if(anchored&&farKey!==key){farGround.clear();farKey=key}
   if(farGround.size>40000)farGround.clear()
   let farAsked=0
   farOwed=false
   const eyeGround=anchored?terrainHeight(up,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0,v.tide||0):0
   for(let tier=anchored&&FAR_TIER?3:2;tier>=0;tier--){
    const stride=[.5,2,8,32][tier],limit=tier===3?farReach:[17,52,116][tier]*(high?1:.69)
    if(anchored?alt>limit:alt>limit*1.2)continue
    const size=limit*scale/stride,steps=Math.ceil(size)+1,period=8192/stride-1
    const X=Math.floor(u/stride),Z=Math.floor(w/stride)
    for(let a=X-steps;a<=X+steps;a++)for(let b=Z-steps;b<=Z+steps;b++){
     const x=a & period,z=b & period,k=seed+7049*tier
     const scatter=.51+.28*Math.sin(.113*x*stride+.26*z*stride+seed)+.21*Math.cos(.071*x*stride-.31*z*stride)
     if(random(x,z,k)>(.18+.65*scatter)*dense*(tier===3?.45:1))continue
     const px=((a+random(x,z,k+1))*stride-u)/scale,pz=((b+random(x,z,k+2))*stride-w)/scale
     const s0=tier===3?(1.1+2.2*random(x,z,k+3)**2)*(.76+.44*scatter):(.054+.286*random(x,z,k+3)**2)*stride*(tier===1?1.33:1)*(.76+.44*scatter)
     const fragments=tier===3?1+Math.floor(2*random(x,z,k+4)):tier===2?2+Math.floor(4*random(x,z,k+4)):tier===1?1+Math.floor(3*random(x,z,k+4)):1
     const direction=tau*random(x,z,k+5)
     for(let f=0;f<fragments;f++){
      const hash=k+f*241,R=n=>random(x,z,hash+n)
      const angle=direction+(R(9)-.5)*2.3
      const distance=f?s0*(.71+R(10)*1.52):0
      offset[i]=px+distance*Math.cos(angle)
      offset[j]=pz+distance*Math.sin(angle)
      offset[plane]=-(offset[i]*up[i]+offset[j]*up[j])/up[plane]
      const range=offset.length(),reach=anchored?Math.hypot(range,alt):range
      if(reach>limit||range<.37)continue
      let size=edge*s0*(f?.15+.53*R(11):1)*fade((limit-reach)/(.22*limit))*(anchored?1:fade((limit*1.2-alt)/(.39*limit)))*fade((range-.32)/Math.max(.5,s0*1.7))
      let gap=1000
      if(hot){
       grid.sample(offset[i],offset[j],lobe)
       if(channel){
        gap=v.hotEdge(offset.x,offset.y,offset.z)
        if(gap<-.02)continue
        // Loose blocks stop in the crust at the margins. Smaller
        // clinker can collect right at the edge of a molten channel.
        size*=fade((gap+.02)/(.12+.26*size))*(.76+.24*fade(gap/3))
       }else{
        const heat=tier>0?grid.support(((x*8192+z)*8+f)*2+tier,v.lavaField,offset):lobe.w
        size*=fade((.57-heat)/.49)
       }
      }
      // Lateral stone size increases where waves winnow the fines.
      if(surf>.0)size*=1.+surf*(tier===2?.36:tier===1?.21:-.24)
      if(size<.014||size<.0017*(anchored?reach:Math.max(alt,range)))continue
      const bank=anchored?(size>.58&&reach<49?2:size>.135&&reach<300?1:0):size>.58&&range<49?2:size>.135?1:0
      const pool=scanned?scanned[bank]:groups[bank]
      const mesh=pool[Math.floor(R(12)*pool.length)]
      if(mesh.count>=mesh.instanceMatrix.count)continue
      const depth=size*(.42+.55*R(13)),tall=size*(.29+.63*R(14)),yaw=direction+R(15)*1.7
      let y
      if(tier===3){
       // a far boulder on the ground at its own cell, not the tangent plane under the eye
       const cell=a+':'+b+':'+f
       let h=farGround.get(cell)
       if(h===undefined){
        if(farAsked>=FAR_ASKS){farOwed=true;continue}
        farAsked++
        far.copy(up).multiplyScalar(radius).add(offset).normalize()
        h=terrainHeight(far,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0,v.tide||0)
        farGround.set(cell,h)
       }
       far.copy(up).multiplyScalar(radius).add(offset).normalize()
       y=radius*(far.dot(up)*(1+h)-(1+eyeGround))
      }else y=height(offset.x,offset.y,offset.z)
      if(shore.wet){
       const x=offset.dot(ex),z=offset.dot(ez)
       // Waves move through a static field of bed-anchored rock. The
       // residual is reduced underwater so gravel cannot float on crests.
       y=shore.bed+bedX*x+bedZ*z+.23*(y-slope.dot(offset))
       y=Math.min(y,.01)
      }
      if(shore.kind&&y+.91*tall<shore.level-.44)continue
      // Estimate the support plane across the footprint, not a single
      // sub-pixel bump. Bury the wide base slightly in the regolith.
      const span=Math.max(.14,size*.66)
      const probe=axis=>height(offset.x+axis.x*span,offset.y+axis.y*span,offset.z+axis.z*span)
      if(tier===3)normal.copy(Y)
      else if(shore.wet)normal.set(-bedX,1,-bedZ).normalize()
      else normal.set((y-probe(ex))/span,1,(y-probe(ez))/span).normalize()
      offset.applyMatrix3(axes)
      // A scan stands on its own foot (stones.js): sunk a little into the ground, never squashed flat.
      if(scanned){
       point.position.set(offset.x,y-size*(.05+.07*R(23)),offset.z)
       point.quaternion.setFromUnitVectors(Y,normal);point.rotateY(yaw)
       point.scale.set(size,size*(.75+.5*R(14)),size*(.8+.35*R(13)))
      }else{
       point.position.set(offset.x,y-tall*(.135+.082*R(23)),offset.z)
       point.quaternion.setFromUnitVectors(Y,normal);point.rotateY(yaw)
       point.scale.set(size,tall,depth)
      }
      point.updateMatrix()
      const tone=(.55+.85*R(16))*(.83+.28*random(x,z,k+51)),iron=(R(17)-.5)*.51
      if(scanned&&keepTint){const t=.85+.3*R(16);color.setRGB(t,t,t)}
      else color.setRGB(palette[0]*tone*(1+iron),palette[1]*tone,palette[2]*tone*(1-iron*.72))
      if(hot){
       const scoria=sat(.68*random(x,z,k+61)+.27*R(18)+.32*scatter-.17+.33*(1-fade(gap/3)))
       mesh.geometry.attributes.meltGap.setX(mesh.count,gap)
       if(gap<6)lobe.z=Math.max(lobe.z,.76*(1.-fade(gap/6)))
       mesh.geometry.attributes.lavaLobe.setXYZW(mesh.count,lobe.x,lobe.y,lobe.z,scoria)
      }
      mesh.setColorAt(mesh.count,color);mesh.setMatrixAt(mesh.count++,point.matrix)
      if(contact.count<contact.instanceMatrix.count&&range<56&&(!shore.kind||y>shore.level+.037)&&gap>size*.82){
       point.position.y=y+Math.min(.057,.011+.052*size)
       point.scale.set(size*1.29,1,depth*1.28)
       point.updateMatrix();contact.setMatrixAt(contact.count++,point.matrix)
      }
     }
    }
   }
   for(const m of all){
    m.visible=m.count>0
    m.instanceMatrix.needsUpdate=true
    if(m.instanceColor)m.instanceColor.needsUpdate=true
    if(hot&&m.count&&m.geometry.attributes.lavaLobe){
     m.geometry.attributes.lavaLobe.needsUpdate=true
     m.geometry.attributes.meltGap.needsUpdate=true
    }
   }
  }
  gl.render(scene,cam)
 }
 // (the scene and the camera it was last drawn with, read-only: the weather's cover map draws them from above, as
 // it draws grove.js's)
 return {draw,scene,cam}
}

