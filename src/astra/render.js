import {loadEarth,earthSample,glacierCover} from './earthrelief.js'
import {createIcebergs} from './icebergs.js'
import {dustUniforms} from './dustlight.js'
import {skyField,starNeighbours} from './skyfield.js'
import {tracksUniforms,sampleAtmosphere} from './meteorology.js'
import {edgeResolve} from './resolve.js'
import {drawMudslide} from './mudslide.js'
import {drawSplashes} from './splashes.js'
import {marshAt,marshFrame} from './marsh.js'
import {createBackwater} from './backwater.js'
import {giantUniforms} from './giant.js'
import {prepareVent} from './lava.js'
import {lavaUniforms} from './lavaflow.js'
import {drawEruption} from './eruption.js'
import {waveFields} from './ocean.js'
import {ecoCover} from './ecology.js'
import {createRocks} from './rocks.js'
import {drawFlight} from './effects.js'
import {createGrove,hasWoodland} from './grove.js'
import {createNebula} from './nebula.js'
import {surfaceLight} from './photometry.js'
import {skyBodies} from './companions.js'
import * as T from 'three'
import {climateAt} from './climate.js'
import {eventPower} from './events.js'
import {applyStorm} from './storms.js'
import {createWeather} from './weather.js'
import {createWeatherCover} from './weathercover.js'
import {lightningAt,lightningRate} from './lightning.js'
import {stepWetness} from './wetness.js'
import {galactic,clamp,earth,sun,solar,LY,AU,PC,kelvin,stars,galaxies,milky,vec} from './catalog.js'
import {createAirTexture} from './air.js'
import {inlandWater,createTerrainTexture,terrainPatch,terrainHeight,forestCover,drainage,plateUniforms,reliefUniforms,drainageSampler,streamWindow} from './terrain.js'
import {createCraft} from './craft.js'
import {vert,skyFrag,mainFrag} from './shader.js'
import {createGalaxy} from './galaxy.js'
import {elevated} from './elevate.js'
import {COVER_KINDS,createCover,coverLevel,coverMaterials,coverRows,COVER_SIZE,COVER_DEPTH,COVER_ROWS} from './cover.js'
import {createAirAtlas} from './airatlas.js'
import {createCloudPass} from './cloudpass.js'
import {precipUniform} from './precip.js'
import {fogUniform} from './fog.js'
import {planesOf} from './depthplanes.js'
import {crystals} from './halo.js'
import {squallUniform} from './squall.js'
import {boltUniform} from './bolt.js'
const V=T.Vector3
const special={earthdem:'earthdem.gz',glaciers:'glaciers.png',khumbu:'khumbu.png',quasars:'quasars.gz',earth:'earth.jpg',topo:'topo.jpg',rings:'rings.png',hyg:'hyg.gz',galaxies:'galaxies.gz',exoplanets:'exoplanets.gz'}
const packed=window.ASSETS||{}
export const assets=new Proxy({},{get:(_,k)=>packed[k]||'./assets/'+(special[k]||k+'.webp')})
const uniform=value=>({value})
const skyPoints=`
precision highp float;
uniform mat3 uInv;
uniform vec2 uScale;
uniform vec3 uOrigin;
uniform float uShift,uPixel,uGain,uSkip,uGal;
in vec3 position;
in vec3 tint;
in float lum;
in float indexA;
out vec3 vColor;
out float vAmp;
void main(){
 vec3 rel=position-uOrigin;
 float d=max(.000001,length(rel));
 vec3 q=uInv*(rel/d);
 gl_Position=vec4(q.xy/uScale+vec2(uShift*q.z,0.),0.,q.z);
 float mag=lum+5.*log(d*.1)/log(10.);
 float flux=exp2(clamp((5.7-mag)*.81,-12.,6.6));
 if(uGal>.5) flux=clamp(.25/(.001+d*d*.003),.015,15.)*(.3+lum);
 vAmp=min(2.1,flux)*uGain;
 vColor=tint;
 float r=1.3+min(7.,pow(flux,.46));
 gl_PointSize=max(1.,uPixel*r*2.4);
 if(q.z<0.||indexA==uSkip||vAmp<.021){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;}
}`
const pointFrag=`
precision highp float;
in vec3 vColor;
in float vAmp;
out vec4 frag;
void main(){
 float r=length(gl_PointCoord-.5)*2.;
 float s=exp(-r*r*25.)+.13*exp(-r*r*5.5);
 frag=vec4(vColor*s*vAmp,1.);
}`
export async function renderer(canvas,host={}){
 const gl=host.gl||new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
 if(!host.gl){gl.autoClear=false;gl.toneMapping=T.ACESFilmicToneMapping}
 const loader=new T.TextureLoader(),cache=new Map(),decoding=new Map()
 function texture(key){
  if(!cache.has(key)){
   let resolve,reject
   const wait=new Promise((ok,bad)=>{resolve=ok;reject=bad})
   decoding.set(key,wait)
   // A body is never presented with an uninitialized surface sampler.
   let t=loader.load(assets[key],resolve,undefined,()=>reject(new Error('Could not load '+key))); t.wrapS=T.RepeatWrapping;if(key.startsWith('forest')||key.startsWith('strata')||key.startsWith('melt')||key==='seadetail'||key==='relief')t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(4,gl.capabilities.getMaxAnisotropy());cache.set(key,t)
  }return cache.get(key)
 }
 let surfaceReady=false,wet=null
 let target=new T.WebGLRenderTarget(1,1,{depthBuffer:false}),sky=new T.Scene(),scene=new T.Scene(),orbit=new T.Scene(),cam=new T.Camera()
 const companions=skyBodies(sky),drawIcebergs=createIcebergs()
 const worldData=host.noEarth?Promise.resolve((d=>({global:d,regional:d}))(Object.assign(new T.DataTexture(new Uint8Array([0,0,0,255]),1,1),{needsUpdate:true}))):loadEarth(assets,gl.capabilities.maxTextureSize)
 const sea=waveFields(gl)
 const u={}
 for(let k of 'uOtherLight uDustSun uDustPlane uDustTint uDiscEye uSpiral uCloudKey uSector uPc uResidents uLoops uMarshX uMarshY uBackwater uSeaState uSurfaceWind uGiantCells uGiantDynamics uGiantMap uVentChart uVentX uVentY uHotEdge uIceZone uStormTracks uStormPower uStormShape uWeatherPhase uSkyTime uIceDays uWeatherClock uWaveCycle uFlowField uCirrus uPatchOrigin uSoak uUnderfoot uTalusTaps uEruption uContours uOctaves uSpace uGalacticDetail uHabitat uHerbs uSoil uSwell uChop uCirculation uSeaDetail uAnchor uDrift uRelief uFlash uDesert uStress uWeather uRegion uBasinCount uRidgeTaps uContactTaps uNormalTaps uShadowTaps uBasins uDownstream uPlateSite uPlateSpin uPlateCount uReliefPhase uReliefCharacter uReliefGround uReliefPixel uTide uTideAxis uGrove uGroveProjection uGroveShadow uForestNormal uForestFloor uForest uHole uLocalSlope uShift uScale uStars uSky uEye uLight uSource uColor uTint uMapped uKind uSeed uRadius uQuality uExposure uRings uEarth uClimate uCount uParentInfo uParentFrame uParentMap uOthers uPoles uShades uSunSize uDraw uPx uContrast uAir uRay uCloud uTime uNight uMap uRingTex uAirNoise uTerrainNoise uTerrainLo uClearance uDEM uFade uPower uInv uPixel uCover uCoverInfo'.split(' '))u[k]=uniform(0)
 // Elevation 'air': the planet's scattering tables, in the ring's sampler unit.
 const airAtlas=elevated('air')?createAirAtlas(T,gl.capabilities.maxTextureSize):null
 const snowDrift=elevated('weather')
 if(airAtlas)for(const k of ['uAirTable','uAirAbs','uAirOzone','uAirBase'])u[k]=uniform(0)
 if(elevated('clouds'))for(const k of ['uAirFrame','uCloudTaps'])u[k]=uniform(k==='uCloudTaps'?2:0)
 if(elevated('clouds'))u.uPrecip=uniform(new T.Vector4())
 if(elevated('clouds')){u.uFog=uniform(new T.Vector4());u.uFogIce=uniform(new T.Vector2());u.uSquall=uniform(new T.Vector4());u.uBolt=uniform(new T.Vector4());u.uBoltSpan=uniform(new T.Vector2())}
 // Elevation 'dunes': the world's share of sand sea (terrain.js's reliefUniforms).
 if(elevated('dunes'))u.uReliefSand=uniform(0)
 // Elevation 'landforms': a world's craters, ice tectonics, maria, layered rock and dry lakes (terrain.js's reliefUniforms).
 if(elevated('landforms')){u.uLandform=uniform(new T.Vector4());u.uIcePoles=uniform([new T.Vector3(0,1,0),new T.Vector3(0,1,0)]);u.uCold=uniform(new T.Vector4(0,0,1,0));u.uMare=uniform(new T.Vector4(2,0,1,0));u.uDryland=uniform(new T.Vector4());u.uStrata=uniform(0)}
 // Elevation 'landforms': a world's craters and ice tectonics (terrain.js's reliefUniforms).
 if(elevated('landforms')){u.uLandform=uniform(new T.Vector4());u.uIcePoles=uniform([new T.Vector3(0,1,0),new T.Vector3(0,1,0)]);u.uCold=uniform(new T.Vector4(0,0,1,0));u.uMare=uniform(new T.Vector4(2,0,1,0))}
 // Elevation 'streams' (with 'drainage'): the nodes round the eye (terrain.js's streamWindow).
 if(elevated('streams')&&elevated('drainage')){u.uStreams=uniform(null);for(const k of ['uStreamCell','uStreamC','uStreamE1','uStreamE2'])u[k]=uniform([0,1,2].map(()=>k==='uStreamCell'?new T.Vector4():new T.Vector3()))}
 // Elevation 'cover': the layers' sizes and a world's own rule table (cover.js's coverMaterials).
 if(elevated('cover'))for(const k of ['cvSize','cvDepth','cvOwn','uCoverWorld','uCoverRows'])u[k]=uniform(0)
 // A host's depth planes (v.depth, m), which the ground writes its depth between; none given, its own (depthplanes.js).
 if(elevated('host-depth'))u.uDepthPlanes=uniform(new T.Vector2())
 const basis=uniform(new T.Matrix3()),planet=uniform(new T.Matrix3())
 u.uInv.value=new T.Matrix3()
 u.uContours.value=new Float32Array([3.1,1,7.4,.46,16.2,.23,41.9,.121,116,.065,234,.031,562,.014])
 u.uOctaves.value=7
 u.uLoops.value=new Int32Array([7,6,65,10])
 const dummy=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);dummy.needsUpdate=true
 const atlas=gl.capabilities.maxTextureSize>=8192
 u.uGalacticDetail.value=atlas?texture('galactic16'):dummy
 const neighbours=starNeighbours(sky,u)
 u.uSky.value=target.texture;u.uStars.value=texture('stars_milky_way');u.uMap.value=texture('earth')
 u.uNight.value=texture('earth');u.uRingTex.value=texture('rings')
 u.uSeaDetail.value=texture('seadetail')
 u.uRelief.value=texture('relief')
 const grids=await worldData
 u.uDEM.value=grids.global
 u.uTerrainNoise.value=createTerrainTexture(T);u.uAirNoise.value=createAirTexture(T)
 const quad=new T.PlaneGeometry(2,2)
 const reflectGrove=createBackwater()
 // Elevation 'clouds': the air and cloud march in its own target.
 // The aerial-perspective volume is filled whenever the march runs: a host's
 // things read it (host.air), and so do Astra's own drawn after its film, the
 // grove, the rocks and the icebergs, through u's three uniforms below
 // (airvolume.js's airReadGLSL; uAstraAirScale 1, their light is Astra's own).
 // A host that wants none says air: false.
 const cloudPass=elevated('clouds')?createCloudPass(T,u,quad,cam,{air:host.air!==false}):null
 if(cloudPass?.air){u.uAstraAirGlow=uniform(cloudPass.air.glow);u.uAstraAirThrough=uniform(cloudPass.air.through);u.uAstraAirScale=uniform(1)}
 const fogBase={world:null,km:0,at:0}
 const resolve=edgeResolve(T,quad,vert,cam)
 const ctx=gl.getContext(),debug=ctx.getExtension('WEBGL_debug_renderer_info')
 const highEnd=!!(debug&&/RTX (?:4090|50[89]0|6000)/i.test(ctx.getParameter(debug.UNMASKED_RENDERER_WEBGL)))
 const programs=[]
 function pass(scene,fragmentShader,uView){
 let material=new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:{...u,uView},vertexShader:vert,fragmentShader,depthTest:scene!==sky,depthWrite:scene!==sky,depthFunc:T.AlwaysDepth})
 let m=new T.Mesh(quad,material);m.frustumCulled=false;m.renderOrder=-100;scene.add(m)
 if(scene!==sky)programs.push(material)
 }
 // With 'variants' on, the ground and orbit programs are built for one world's kind and one level's
 // quality as constants, so each compiles only what that world draws (elevate.js). Off, nothing changes.
 // A variant draws one kind at one quality: draw() checks what it is given against `built`, and where they
 // differ (another body, another level) goes back to the program for every world, so no picture is ever wrong.
 let built=null
 function variant({kind,quality}={},hold=true){
  if(!elevated('variants'))return false
  const k=Number.isFinite(kind)?kind.toFixed(1):null,q=Number.isFinite(quality)?quality.toFixed(3):null
  built=k===null&&q===null?null:{kind:k===null?null:kind,quality:q===null?null:quality}
  let changed=false
  for(const m of programs){
   const d={...m.defines}
   if(k===null)delete d.ASTRA_KIND;else d.ASTRA_KIND=k
   if(q===null)delete d.ASTRA_QUALITY;else d.ASTRA_QUALITY=q
   if(d.ASTRA_KIND!==m.defines?.ASTRA_KIND||d.ASTRA_QUALITY!==m.defines?.ASTRA_QUALITY){m.defines=d;m.needsUpdate=true;changed=true}
  }
  if(changed&&hold)surfaceReady=false
  return changed
 }
 // High orbits use the same surface, weather, height and illumination.
 // Only compile the local ray intersections for the descent program.
 pass(sky,skyFrag,basis);pass(orbit,'#define ASTRA_ORBIT 1\n'+mainFrag,planet);pass(scene,mainFrag,planet)
 function points(group,isGal){
 let geo=new T.BufferGeometry(),pos=[],lum=[],tint=[],ids=[]
 group.forEach((o,i)=>{
 let v=o.pos.clone().multiplyScalar(1/(isGal?1e6*LY:PC));pos.push(...v.toArray());lum.push(isGal?o.seed%9/6:o.abs)
 tint.push(...(isGal?[.87,.81,.74]:kelvin(o.temp).map(c=>.25+.75*c)));ids.push(i);o.slot=i
 })
 for(let [name,list,n] of [['position',pos,3],['tint',tint,3],['lum',lum,1],['indexA',ids,1]])geo.setAttribute(name,new T.Float32BufferAttribute(list,n))
 let p={...u,uGal:uniform(+isGal),uGain:uniform(1),uOrigin:uniform(new V()),uSkip:uniform(-1)}
 let mesh=new T.Points(geo,new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:skyPoints,fragmentShader:pointFrag,uniforms:p,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending}))
 mesh.frustumCulled=false;sky.add(mesh);return {p,mesh}
 }
 let sp,gp,gal,neb,craft,cs,cc,cl,ambient
 function addPoints(){sp=points(stars,false);gp=points(galaxies,true)}
 function drawCraft(v,light){
 if(!craft){
  craft=createCraft(T);cs=new T.Scene();cc=new T.PerspectiveCamera(41,1,.1,100)
  cl=new T.DirectionalLight(0xfff0da,3.45);ambient=new T.HemisphereLight(0xbad6ff,0x8f725b,1.23);cs.add(cl,ambient,craft.group)
 }
 cc.aspect=v.w/v.h;cc.position.set(v.flying?.65:3.4,6.3,Math.max(v.flying?28:21,20/cc.aspect))
 cc.lookAt(0,0,0);cc.setViewOffset(v.w,v.h,-v.w*v.shift/2,-.203*v.h,v.w,v.h);cc.updateProjectionMatrix()
 let dir=light.clone().applyMatrix3(u.uInv.value);dir.z*=-1
 let [r,g,b]=v.obj.k===7?kelvin(v.obj.temp):surfaceLight(v.obj)
 cl.color.setRGB(r,g*.96,b*.9)
 cl.position.copy(dir.applyQuaternion(cc.quaternion));cl.intensity=3.7*v.day+.35
 ambient.intensity=.65+v.day*.83
 craft.update(v.time,v.thrust,v,{gl,cs,cc,cl,ambient})
 gl.clearDepth();gl.render(cs,cc)
 }
 let grove,thumb,weather,rocks,weatherCover,wetNow=0,wetClock=0,wetWorld=null
 // The cover elevation's layer array. Its size follows the quality level;
 // a change of level rebuilds it once the level has held for two seconds.
 const coverOn=elevated('cover')
 let layers=null,coverQuality=1,coverSince=0
 // A world's own ground materials (its `materials`, cover.js's coverMaterials), read once a world.
 // A world whose block is wrong draws Astra's own six, and says why once.
 const worldCover=new Map(),coverNone={key:'',size:COVER_SIZE,depth:COVER_DEPTH,own:COVER_SIZE.map(()=>0),rows:[]}
 const noRows=Array.from({length:3*COVER_ROWS},()=>new T.Vector4())
 // (a world that brings no ground of its own draws its kind's, where its kind has one: cover.js's COVER_KINDS)
 function materialsOf(o){
  const spec=o&&(o.materials||COVER_KINDS[o.k])
  if(!spec)return coverNone
  let m=worldCover.get(spec)
  if(!m){
   try{m=coverMaterials(spec)||coverNone}catch(e){console.warn('Astra: '+e.message);m=coverNone}
   if(m!==coverNone){const t=coverRows(m);m.vectors=noRows.map((_,i)=>new T.Vector4(t[4*i],t[4*i+1],t[4*i+2],t[4*i+3]))}
   worldCover.set(spec,m)
  }
  return m
 }
 function coverVars(quality,o){
  coverQuality=quality
  const level=coverLevel(quality),world=materialsOf(o)
  // Another level's size, or another world's materials: built beside the one drawn, swapped in when
  // its scans are in. A level must hold two seconds first; a world's own ground does not wait.
  const resize=layers.size!==level.size,other=layers.key!==world.key
  if((resize||other)&&layers.loaded&&!layers.next){
   if(!other&&!coverSince)coverSince=performance.now()
   else if(other||performance.now()-coverSince>2000){
    const old=layers,next=old.next=createCover(T,gl,assets,quality,world===coverNone?null:world)
    next.ready.then(()=>{next.loaded=true;if(layers===old){layers=next;old.texture.dispose()}},()=>{old.next=null;const spec=o&&(o.materials||COVER_KINDS[o.k]);if(spec)worldCover.set(spec,coverNone);console.warn('Astra: a world\'s ground maps did not load; Astra\'s own are drawn')})
    coverSince=0
   }
  }else if(!resize)coverSince=0
  // the rules and sizes follow the layers drawn: a world's table is read only once its own scans are in
  const drawn=layers.key===world.key?world:coverNone
  return {uCover:layers.texture,uCoverInfo:new T.Vector4(level.taps,level.steps,layers.size,+!!globalThis.__ASTRA_COVER_REGIONS__),
   cvSize:drawn.size,cvDepth:drawn.depth,cvOwn:drawn.own,uCoverWorld:new T.Vector4(drawn.rows.length,0,0,0),uCoverRows:drawn.vectors||noRows}
 }
 function earthCover(n){
  const metres=earthSample(n.x,n.y,n.z)
  if(metres<=0)return -1
  const x=(.5+Math.atan2(n.z,n.x)/(2*Math.PI))*4096
  const y=(.5-Math.asin(clamp(n.y,-1,1))/Math.PI)*2048
  const h=clamp((4150-metres)/1750,0,1)*clamp((.94-Math.abs(n.y))/.08,0,1)
  // Elevation 'plants': the map's texels are 7 to 10 km across; read four
  // and blend them, so a stand thins across a texel and never ends along
  // its straight edge.
  if(plantsOn)return h*mapCover(x-.5,y-.5)
  const i=4*((Math.floor(x)&4095)+4096*clamp(Math.floor(y),0,2047))
  const r=thumb[i],g=thumb[i+1],b=thumb[i+2]
  const v=clamp((g-r+11)/22,0,1)*clamp((g-b-1)/20,0,1)
  return h*v*clamp((164-r)/54,0,1)
 }
 const plantsOn=elevated('plants')
 function texelCover(x,y){
  const i=4*((x&4095)+4096*clamp(y,0,2047))
  const r=thumb[i],g=thumb[i+1],b=thumb[i+2]
  return clamp((g-r+11)/22,0,1)*clamp((g-b-1)/20,0,1)*clamp((164-r)/54,0,1)
 }
 function mapCover(x,y){
  const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0
  return (1-fy)*((1-fx)*texelCover(x0,y0)+fx*texelCover(x0+1,y0))+fy*((1-fx)*texelCover(x0,y0+1)+fx*texelCover(x0+1,y0+1))
 }
 function cover(v){
  const {obj:o,eye}=v
  if(![0,1,2,6].includes(o.k)||v.clearance*o.r>=48||v.clearance<0)return 0
  if(o!==earth){v.climate=climateAt(v);return forestCover(v)}
  if(!thumb){
   const pic=texture('earth').image
   if(!pic)return 0
   const c=document.createElement('canvas');c.width=4096;c.height=2048
   const ctx=c.getContext('2d');ctx.drawImage(pic,0,0,4096,2048)
   thumb=ctx.getImageData(0,0,4096,2048).data
  }
  const n=eye.clone().normalize()
  const x=(.5+Math.atan2(n.z,n.x)/(2*Math.PI))*4096
  const y=(.5-Math.asin(clamp(n.y,-1,1))/Math.PI)*2048
  const i=((Math.floor(x)&4095)+4096*clamp(Math.floor(y),0,2047))*4
  const rgb=thumb.subarray(i,i+3)
  v.earthCover=earthCover
  v.climate=climateAt(v,rgb)
  const c=v.climate,glacier=glacierCover(n)
  if(c.water)return 0
  const sheet=(n.y<-.996||n.y<-.92&&earthSample(n.x,n.y,n.z)>740||n.y>.82&&n.z<0&&n.x>0&&earthSample(n.x,n.y,n.z)>1400&&Math.atan2(n.z,n.x)<-.35&&Math.atan2(n.z,n.x)>-1.13)
  if(glacier>.42||sheet){
   c.biomeId='glacier';c.biome='Glacier';c.cover=0;c.snow=Math.max(c.snow,.76)
   return 0
  }
  if(c.biomeId==='glacier'){c.biomeId=Math.abs(n.y)>.81?'tundra':'alpine';c.biome=c.biomeId==='alpine'?'Alpine':'Tundra'}
  return Math.max(earthCover(n),forestCover(v,rgb))
 }
 function draw(v){
 let {w,h,time,obj:o,pos,local,eye,light,view,scale,shift,quality,exposure}=v
 if(built&&(built.kind!==null&&built.kind!==(o.k??-1)||built.quality!==null&&built.quality!==quality))variant({},false)
 coverQuality=quality
 let ratio=Math.min(v.dpr,4096/w,4096/h),W=Math.max(2,Math.round(w*ratio)),H=Math.max(2,Math.round(h*ratio))
 const kept=host.gl?{autoClear:gl.autoClear,toneMapping:gl.toneMapping,target:gl.getRenderTarget()}:null
 // A failed first draw gives the shared renderer back to the map too.
 try {
 if(kept){const size=gl.getDrawingBufferSize(new T.Vector2());W=size.x;H=size.y;gl.autoClear=false;gl.toneMapping=T.ACESFilmicToneMapping}
 else if(canvas.width!==W||canvas.height!==H)gl.setSize(W,H,false)
 // The sky target supplies only stars and the survey background. Full
 // resolution stays active at dusk, at night, in space and for photos.
 const cheap=o.air&&v.day>.88&&v.clearance*o.r<18&&v.quality<1
 const factor=cheap?.54:1
 const sw=Math.ceil(W*factor),sh=Math.ceil(H*factor)
 if(target.width!==sw||target.height!==sh)target.setSize(sw,sh)
 const field=skyField(v)
 v.skyField=field

 let d=eye.length(),dist=pos.length()/LY
 let L=light.clone().applyMatrix3(local).normalize()
 let map=o.map||'earth',s=pos.clone().negate().normalize(),close=o.i!=null||(!o.star&&!o.generated&&dist<.02)
 let tint=o.k===7?kelvin(o.temp):o.star?kelvin(o.star.temp).map(x=>.45+.55*x):[1,1,1]
 if(o.k>=0&&o.k<7)tint=surfaceLight(o)
 if(o.star)s=light.clone().multiplyScalar(o.generated?o.localPos.length():(o.axis||1)*AU).addScaledVector(eye.clone().applyMatrix3(local.clone().transpose()),-o.r)
 // Uniform loop bounds keep the shader compiler from unrolling nested
 // terrain and atmospheric samples into a huge startup program.
 if(airAtlas)airAtlas.begin(v,L,close&&o!==sun?Math.min(.23,sun.r/pos.length()):o.star?Math.min(.3,o.star.r/s.length()):0,texture('rings').image)
 v.marsh=marshAt(o,eye)
 v.forest=cover(v)
 sampleAtmosphere(v)
 if(v.clouds&&v.event)applyStorm(v,v.event)
 const climate=v.climate
 if(v.marsh?.weight>.35&&climate){
  const m=v.marsh
  climate.biomeId='wetland';climate.biome=m.type==='swamp'?'Cypress swamp':'Sawgrass marsh'
  climate.water=m.water
  climate.humidity=Math.max(.81,climate.humidity)
 }
 const soaking=v.event?.kind==='rain'||v.event?.kind==='mudslide'
 if(soaking&&v.clouds&&climate&&o.air){
  const e=v.event,p=e.strength*eventPower(e.kind,e.age,e.duration)
  climate.precipitation=Math.max(climate.precipitation,p*.94)
  climate.temp=Math.max(3,climate.temp-3*p)
  climate.humidity=Math.max(climate.humidity,.89*p)
  climate.cloud=Math.max(climate.cloud,.79*p)
  climate.wind=climate.wind*(1-.52*p)
  v.windVector?.setLength(climate.wind)
  if(climate.gust)climate.gust*=1-.52*p
 }
 if(climate&&o.k===2&&o.air&&(o.temp||o.eq||0)<650&&!climate.desert)climate.desert=.62
 const weight=climate?clamp((36-v.clearance*o.r)/29,0,1):0
 const precip=v.clouds&&climate?climate.precipitation*weight:0
 // A slow, single cloud illumination pulse. The same event clock is used
 // by the sound system, offset by the sound travel time.
 const charge=(time+(o.seed%47)*.72)%19.3
 if(snowDrift){
  // (the 'weather' switch: flashes at random moments at the rain's rate, each a flicker of strokes: lightning.js)
  const bolt=lightningAt(time,o.seed|0,lightningRate(precip,climate?.temp))
  v.thunder=bolt.thunder
  v.flash=v.reduced?0:.56*bolt.flash
 }else{
 v.thunder=precip>.71&&climate?.temp>7?charge:-1
 v.flash=!v.reduced&&v.thunder>=0?.56*Math.exp(-((charge-1.37)**2)/.038):0
 }
 if(v.storm){v.flash=v.storm.flash;v.thunder=v.storm.thunder}
 const region=new T.Vector4(),weatherInfo=new T.Vector2()
 if(u.uPrecip)precipUniform(v,o,climate,1,u.uPrecip.value)
 // Fog on the ground (fog.js). Its base is the ground about the eye, followed
 // slowly so the layer lies still while the eye crosses rough ground.
 if(u.uFog){
  const H=o===earth?8:Math.max((o.air||0)*.10,1e-6)*o.r,groundKm=(eye.length()-1-Math.max(0,v.clearance))*o.r,now=performance.now()
  if(fogBase.world!==o||!(now-fogBase.at<2000))fogBase.km=groundKm
  else fogBase.km+=(groundKm-fogBase.km)*(1-Math.exp(-(now-fogBase.at)/20000))
  fogBase.world=o;fogBase.at=now
  fogUniform(v,o,climate,weight,H,fogBase.km,u.uFog.value)
  // Its crystals in deep cold (halo.js): the forecast's temperature, or the place's.
  const temp=Number.isFinite(v.fog?.temp)?v.fog.temp:climate?.temp
  u.uFogIce.value.fromArray(crystals(temp))
 }
 // A squall line the host places (squall.js).
 if(u.uSquall)squallUniform(v,eye,o.r,u.uSquall.value)
 // A flash lights its cloud from inside (bolt.js), at the weather's stroke or Astra's own.
 if(u.uBolt)boltUniform(v,eye,o.r,o===earth?8:Math.max((o.air||0)*.10,1e-6)*o.r,u.uBolt.value,u.uBoltSpan.value)
 if(climate){
  region.set(climate.snow*weight,climate.jungle*weight,precip,clamp((climate.humidity-.53)*1.8,0,1)*weight)
  weatherInfo.set(((climate.cloud-.41)*.54+precip*.32)*weight,clamp(climate.wind/9,0,2))
  v.forest=clamp(Math.max(v.forest,climate.jungle),0,1)*clamp((.53-(climate.desert||0))/.41,0,1)
 }
 if(climate?.biomeId==='salt')climate.desert=0
 // Hot basalt belongs to the geological pass, including emissive contact and exclusion.
 v.forest=o.k===2&&(o.eq||o.temp)>1100?0:ecoCover(climate,v.forest)
 if(v.marsh?.weight>0)v.forest=Math.max(.064,v.forest)
 const woods=surfaceReady&&v.clearance*o.r<2.8&&(v.forest>.043||o===earth&&hasWoodland(v))
 if(woods&&!grove)grove=createGrove(texture)
 // A volcanic surface cannot grow a tree canopy or host an ocean. Reuse
 // those two sampler units to stay within WebGL2's portable limit.
 const molten=o.k===2&&(o.eq||o.temp)>1100
 const groveVars=woods?grove.prepare(gl,v):{uGrove:0,uGroveProjection:new T.Matrix4(),uGroveShadow:texture(molten?'melt':'earth')}
 const reflected=v.marsh&&woods?reflectGrove(gl,v,grove,W,H):null
 const id=climate?.biomeId,soil=+(v.forest>.12&&o.k===1)
 const habitat=new T.Vector4(+(id==='salt'),+(id==='wetland'),+(id==='mineral'),+(id==='luminous'))
 const vent=v.event?.kind==="eruption"?v.event:null
 const ventVars=prepareVent(v)
 v.waveFields=sea.draw(v,terrainHeight)
 const rainy=climate?.temp>0&&o.k===1?precip:0
 const sat=soaking&&v.clouds?Math.max(rainy,Math.min(1,v.event.age*.09)*v.event.strength):rainy
 if(sat>.12)wet={world:o,at:eye.clone().normalize(),strength:sat,start:performance.now()}
 const damp=wet?.world===o&&climate?.temp>0?wet.strength*Math.max(0,1-(performance.now()-wet.start)/45000)*Math.max(0,1-wet.at.distanceTo(eye.clone().normalize())*o.r/2):0
 let soakNow=Math.max(sat,damp)
 if(snowDrift){
  // (the 'weather' switch: the ground's wetness has a memory, wetting over minutes in rain and drying over
  // tens of minutes, faster in sun and wind, hardly when freezing: wetness.js; a mudslide's soak as before)
  const now=performance.now()/1000,dt=wetClock?Math.min(1,now-wetClock):0
  wetClock=now
  if(wetWorld!==o){wetWorld=o;wetNow=0}
  const sunUp=Math.max(0,v.light.clone().normalize().dot(eye.clone().normalize()))*(1-(climate?.cloud||0))
  wetNow=stepWetness(wetNow,dt,rainy,{sun:sunUp,wind:climate?.wind||0,temp:climate?.temp??10})
  soakNow=Math.max(soaking&&v.clouds?sat:0,wetNow)
 }
 const patch=v.clearance>=0&&v.clearance*o.r<.7&&[0,1,2,6].includes(o.k)?terrainPatch(v):null
 const marshBasis=v.marsh?marshFrame(v.marsh.type):null
 let vars={uRelief:o===earth?grids.regional:texture('relief'),...field,...dustUniforms(v),...ventVars,uMarshX:marshBasis?new T.Vector4(...marshBasis.across,v.marsh.x):new T.Vector4(),uMarshY:marshBasis?new T.Vector4(...marshBasis.along,v.marsh.y):new T.Vector4(),uBackwater:new T.Vector2(v.marsh?.weight||0,reflected?v.marsh.weight*(1.-clamp((v.clearance*o.r-.065)/.075,0,1)):0),uSeaDetail:texture(molten?'meltgrain':'seadetail'),uHotEdge:patch?.hotEdge||new V(9999,0,0),...v.waveFields,...tracksUniforms(v),...giantUniforms(v),uIceZone:new T.Vector4(climate?.biomeId==='glacier'?weight:0,climate?.temp??-90,climate?.annual??50,(climate?.biomeId==='tundra'||climate?.biomeId==='taiga')?weight:0),uCirrus:new T.Vector4(o.world?.haze??(o.map==='mars'?.51:.15),o.world?.jet||1,+!!o.world?.stellarLock,+(o.map==='mars'||o.k===2&&o.eq<485&&o.air>0)),uPatchOrigin:new T.Vector3(patch?.u||0,patch?.v||0,patch?.fade||0),uSoak:new T.Vector2(soakNow,v.event?.kind==='mudslide'?sat:0),uUnderfoot:new T.Vector2(eye.length()-1-v.clearance,+(v.clearance*o.r<1&&inlandWater(v)?.edge<0)),uTalusTaps:3,uEruption:vent?new T.Vector4(vent.age,vent.strength,vent.row,vent.col):new T.Vector4(0,0,0,0),uHabitat:habitat,uHerbs:weight*({grassland:.94,savanna:.47,temperate:.75,wetland:.89,tundra:.51}[id]||0),uSoil:coverOn?0:soil,uFlash:v.flash,uDesert:(climate?.desert||0)*weight,uStress:v.geology?.activity||0,uRegion:region,uWeather:weatherInfo,uBasinCount:o.k===1&&!o.map?6:0,...drainage(o),...plateUniforms(o),...reliefUniforms(v),...groveVars,...companions(v,v.dayNumber),uForest:v.forest,uForestFloor:texture(soil&&!coverOn?'forestfloor':'strata'),uForestNormal:texture(soil&&!coverOn?'forestnormal':'stratanormal'),...(layers?coverVars(quality,o):{}),uHole:o.hole||0,uLocalSlope:patch?.slope||new V(),uRidgeTaps:quality>.6?8:4,uNormalTaps:quality<.44?4:8,uContactTaps:quality>.6?14:9,uShadowTaps:quality>.93?5:quality>.48?3:2,uTide:v.tide||0,uTideAxis:v.water?.axis||new V(),uNight:reflected||texture(o===earth||o.i===9?"earth_nightmap":"earth"),uParentMap:texture(o===earth?"moon":o.parent?solar[o.parent]?.map||"earth":"earth"),uClimate:o.eq||o.temp||0,uSky:target.texture,uView:view,uMap:texture(o.qso?'stars_milky_way':map),uEye:eye,uLight:L,uSource:(close||o.star?s:light).clone().normalize().applyMatrix3(local),uTint:tint,uEarth:+(o===earth),uRadius:o.r,uMapped:+!!o.map,uKind:o.k??-1,uSeed:o.seed,uColor:new T.Color(o.tint||0xe2ad7a),uAir:o.air||0,uCloud:v.clouds?(o.cloud||0):0,uRay:o.ray||[0,0,0],uTime:time,uTerrainLo:new V(eye.x-Math.fround(eye.x),eye.y-Math.fround(eye.y),eye.z-Math.fround(eye.z)),uClearance:v.clearance,o,uQuality:quality,uExposure:exposure,uScale:scale,uShift:shift,uRings:+(o.i===6||o.rings===true),uSunSize:close&&o!==sun?Math.min(.23,sun.r/pos.length()):o.star?(Math.min(.3,o.star.r/s.length())):0,uDraw:+(!o.gal&&d<2400),uPx:2*scale.y/H,uPixel:Math.max(.74,sh/1220),uPower:v.starPower,uFade:field.uFade}
 if(elevated('lava')&&molten)Object.assign(vars,lavaUniforms(v))
 if(u.uDepthPlanes)u.uDepthPlanes.value.fromArray(planesOf(v,0,0))
 if(airAtlas)Object.assign(vars,airAtlas.uniforms(v,vars))
 // Elevation 'drainage': the world's river network in the uDEM unit, which
 // only Earth's grid reads.
 if(elevated('drainage'))vars.uDEM=drainageSampler(T,o)||grids.global
 // Elevation 'streams': a world without them still binds a table, with every level's W at 0.
 if(elevated('streams')&&elevated('drainage'))Object.assign(vars,streamWindow(T,o,eye)||{uStreams:dummy,uStreamCell:[0,1,2].map(()=>new T.Vector4())})
 for(let [k,a] of Object.entries(vars))if(u[k])u[k].value=a
 basis.value.copy(view);planet.value.multiplyMatrices(local,view);u.uInv.value.copy(view).transpose()
 if(sp){
  sp.p.uOrigin.value.copy(pos).multiplyScalar(1/PC)
  sp.p.uSkip.value=o.gal?-1:(o.star||o).slot??-1
  sp.p.uGain.value=v.starPower*.66*field.surveyGain
  sp.mesh.visible=sp.p.uGain.value>.003
  neighbours.visible=field.uResidents.x*v.starPower>.003
  gp.p.uOrigin.value.copy(pos).multiplyScalar(1/(LY*1e6));gp.p.uSkip.value=o.gal?o.slot:-1
  gp.p.uGain.value=clamp(dist/70000,0,1)*v.starPower;gp.mesh.visible=gp.p.uGain.value>.001
 }
 gl.setRenderTarget(target);gl.clear();gl.render(sky,cam)
 if(o.nebula){
  if(!neb){neb=createNebula(T);neb.scene=new T.Scene();neb.scene.add(neb.group);neb.cam=new T.PerspectiveCamera(43,w/h,.0001,5000)}
  let c=neb.cam;c.aspect=w/h;c.fov=2*Math.atan(scale.y)*180/Math.PI;c.setViewOffset(w,h,-w*shift/2,0,w,h)
  c.position.copy(eye).applyMatrix3(local.clone().transpose())
  let m=new T.Matrix4().setFromMatrix3(view)
  c.up.setFromMatrixColumn(m,1);c.lookAt(c.position.clone().add(new V().setFromMatrixColumn(m,2)));c.updateProjectionMatrix()
  neb.update(time,o.seed,quality);gl.render(neb.scene,c)
 }else if(o.gal||o.generated&&d*o.r>o.galaxy.r*.005||!o.generated&&dist>43000&&dist<3e7){
  if(!gal){gal=createGalaxy(T);gal.scene=new T.Scene();gal.scene.add(gal.group);gal.cam=new T.PerspectiveCamera(43,w/h,.00001,10000)}
  let g=o.gal?o:o.galaxy||milky
  let c=gal.cam;c.aspect=w/h;c.fov=2*Math.atan(scale.y)*180/Math.PI;c.setViewOffset(w,h,-w*shift/2,0,w,h)
  c.position.copy(pos).sub(g.pos).multiplyScalar(1/g.r)
  let m=new T.Matrix4().setFromMatrix3(view)
  c.up.setFromMatrixColumn(m,1);c.lookAt(c.position.clone().add(new V().setFromMatrixColumn(m,2)));c.updateProjectionMatrix()
  if(g===milky)gal.group.quaternion.setFromRotationMatrix(new T.Matrix4().setFromMatrix3(galactic));else gal.group.quaternion.identity();gal.update(time,g.seed,g.ratio,g.hub);gl.render(gal.scene,c)
 }
 if(v.storm&&surfaceReady&&v.clouds){weather??=createWeather(T,u.uAirNoise.value);weather.begin(gl,v)}
 else {gl.setRenderTarget(null);gl.clear()}
 if(cloudPass){u.uCloudTaps.value=quality>.6?6:quality>.4?3:2;cloudPass.render(gl,v,orbital(v)||!surfaceReady?orbit:scene,planet.value)}
 else gl.render(orbital(v)||!surfaceReady?orbit:scene,cam)
 if(surfaceReady&&o.k===1)drawIcebergs(gl,v)
 if(woods)grove.draw(gl)
 let rocksDrawn=false
 if(surfaceReady&&v.clearance*o.r<.45&&!(v.marsh?.weight>.2)&&[0,1,2,6].includes(o.k)&&(host.scatter?.(o)??true)){rocks??=createRocks(T,texture);rocks.draw(gl,v);rocksDrawn=true}
 if(surfaceReady&&(vent||v.ambientVent))drawEruption(gl,v)
 if(surfaceReady&&v.event?.kind==='mudslide')drawMudslide(gl,v)
 if(surfaceReady&&v.clouds)drawSplashes(gl,v)
 if(snowDrift)v.weatherCover=surfaceReady&&(woods||rocksDrawn)?(weatherCover??=createWeatherCover(T)).update(gl,v,[woods?grove.scene:null,rocksDrawn?rocks.scene:null]):null
 if(surfaceReady&&v.clouds&&(v.storm||precip>.005||climate?.desert>.5||(snowDrift&&climate?.snow>.25&&climate?.wind>5))){weather??=createWeather(T,u.uAirNoise.value);weather.draw(gl,v)}
 if(v.craft)drawCraft(v,light)
 if(v.pilot)drawFlight(gl,v)
 // Elevation 'host-depth': the ground's depth as the planet program wrote it between the host's planes, a texture
 // the size of the frame, for a pass of the host's own in its hook; none without the cloud pass (depthplanes.js).
 if(u.uDepthPlanes)v.groundDepth=cloudPass&&u.uDepthPlanes.value.x>0?{texture:cloudPass.depth(),planes:[u.uDepthPlanes.value.x,u.uDepthPlanes.value.y],size:[W,H]}:null
 host.beforeResolve?.(gl,v)
 if(v.quality>.39)resolve(gl,W,H,o.k===2&&(o.eq||o.temp)>1100&&v.clearance<.24)
 } finally {
  if(kept){gl.autoClear=kept.autoClear;gl.toneMapping=kept.toneMapping;gl.resetState();gl.setRenderTarget(kept.target)}
 }
 }
 const orbital=v=>v.obj.gal||v.obj.qso||[3,4,5,7].includes(v.obj.k)||v.clearance>=.48
 const warm=['melt','meltgrain','strata','stratanormal','seadetail','relief','forestfloor','forestnormal','bark','barknormal','pine','ash','oak']
 const yieldPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
 async function compile(stage=()=>{}){
  const programs=Promise.all([gl.compileAsync(orbit,cam),gl.compileAsync(sky,cam),cloudPass?.compile(gl)])
  for(const k of ['earth_nightmap','moon',...warm])if(!(coverOn&&k.startsWith('forest')))texture(k)
  stage('Resolving coastlines and cloud layers')
  await Promise.all([...decoding.values(),programs])
  gl.initTexture(u.uTerrainNoise.value);gl.initTexture(u.uDEM.value)
 }
 async function prepareGround(phase){
  await yieldPaint()
  const programs=Promise.all([gl.compileAsync(scene,cam),sea.compile()])
  grove=createGrove(texture)
  // Avoid a large batch of synchronous texture uploads in one frame.
  if(coverOn){const first=layers=createCover(T,gl,assets,coverQuality);first.ready.then(()=>{first.loaded=true})}
  for(const k of warm){
    if(coverOn&&k.startsWith('forest'))continue
    await yieldPaint()
    gl.initTexture(texture(k))
    phase("Loading materials "+(warm.indexOf(k)+1)+" / "+warm.length)
  }
  phase("Preparing terrain and weather")
  await programs
  if(layers)await layers.ready
  surfaceReady=true
 }
 return {gl,highEnd,addPoints,draw,texture,compile,prepareGround,orbital,variant,get terrainReady(){return surfaceReady},get air(){return cloudPass?.air??null}}
}
