import * as T from './runtime.mjs'
import { GLTFLoader } from './runtime.mjs'
import { MeshoptDecoder } from './runtime.mjs'
import { portableDecoder } from './runtime.mjs'
import { studio,surround,addGlow } from './stage.mjs'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const load=$('#load'),status=t=>load.querySelector('span').textContent=t
const progress=t=>load.querySelector('b').style.width=t+'%'
let timer
function tell(text){let e=$('#note');e.textContent=text;e.style.opacity=1;clearTimeout(timer);timer=setTimeout(()=>e.style.opacity=0,2100)}
const tick=()=>new Promise(res=>requestAnimationFrame(res))
async function start(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,.006,50)
 const el=document.createElement('canvas'),ctx=el.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})
 if(!ctx)throw Error('WebGL 2 is unavailable')
 const renderer=new T.WebGLRenderer({canvas:el,context:ctx,antialias:true})
 el.tabIndex=0;el.setAttribute('aria-label','3D model. Drag to orbit, scroll or pinch to zoom. Right-drag or use two fingers to pan.')
 $('#stage').appendChild(el)
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13
 const envs=[],bg=surround(scene)
 let decoder=MeshoptDecoder
 try{if(!decoder.supported)decoder=portableDecoder;await decoder.ready}catch{decoder=portableDecoder}
 const loader=new GLTFLoader().setMeshoptDecoder(decoder)
 const modelPromise=window.modelData?loader.parseAsync(Uint8Array.from(atob(window.modelData),c=>c.charCodeAt(0)).buffer,''):loader.loadAsync('vader.glb',e=>progress(Math.min(70,10+60*e.loaded/(e.total||11e6))))
 let lights=new T.Group()
 scene.add(lights)
 function dir(col,x,y,z,I){let f=new T.DirectionalLight(col,I);f.position.set(x,y,z);lights.add(f);return f}
 let key=dir(0xedf7ff,3.2,5.6,3.1,1.22),edge=dir(0x9ebdff,2.25,2.76,-3.13,2.62),side=dir(0xff1717,-3.6,.37,-2,1.9)
 let glow=new T.PointLight(0xff0802,.17,1.28,1.76);glow.position.set(-.327,.745,.24);scene.add(glow)
 let tip=new T.PointLight(0xff0d05,.112,1.18,1.66);tip.position.set(-.35,.344,.458);scene.add(tip)
 let shade=0
 function setLights(n){
  shade=n;bg.mode.value=n
  $$('[id=lights] button').forEach((e,i)=>pressed(e,i===n))
  if(!envs[n])envs[n]=studio(n)
  scene.environment=envs[n]
  scene.environmentIntensity=[.81,1.12,.85][n]
  edge.color.set([0xabccff,0xe9f2ff,0xff260e][n]);side.color.set([0xff2120,0xf5f1e6,0xfe0802][n])
  key.intensity=[1.12,1.6,.98][n];side.intensity=[1.97,.87,3.17][n]
  edge.intensity=[2.12,1.5,2.44][n]
  renderer.toneMappingExposure=+$('#exposure').value/100*1.13
  lights.rotation.y=scene.environmentRotation.y=+$('#angle').value*Math.PI/180
 }
 function pressed(el,v){el.setAttribute('aria-pressed',String(v))}
 setLights(0)
 const gltf=await modelPromise
 progress(78);status('Preparing lighting')
 await tick()
 const model=gltf.scene
 scene.add(model)
 let blade
 const done=new Set()
 model.traverse(o=>{
  if(!o.isMesh)return
  let m=o.material
  if(m.name==='Crimson blade'){
   blade=o;o.material=new T.MeshBasicMaterial({color:0xffeeea,side:T.DoubleSide,toneMapped:false})
   return
  }
  if(done.has(m))return
  done.add(m)
  if(m.normalMap)m.normalMap.anisotropy=4
  if(m.roughnessMap)m.roughnessMap.anisotropy=4
  if(m.emissiveIntensity>1.3)m.emissiveIntensity*=.48
  if(m.name==='Smoked optical glass')m.envMapIntensity=.33
  m.onBeforeCompile=function(shader){
   // Retain the baked contact term in both specular and diffuse light.
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','').replace('#include <opaque_fragment>',`
   #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
     outgoingLight*=pow(max(vColor.rgb,vec3(.016)),vec3(1.14));
   #endif
   #include <opaque_fragment>
   `)
  }
 })
 let band=addGlow(scene,gltf.scene.userData.lamps||[])
 const allViews=$$('nav button'),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
 let lightOpen=false,turn=false,saber=true,view='portrait',paused=false
 let W=innerWidth,H=innerHeight,resizeDPR=1,frame=0,prev=0
 const cur={},to={},rad=25*Math.PI/360,tan=Math.tan(rad),clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
 let modeStamp=0
 function choose(v,cut=false){
  view=v;setSpin(false)
  const aspect=W/H,narrow=aspect<.82
  const measures={
   full:[.585,-.088,1.04,.023,2.625,1.47],
   portrait:[.576,-.141,1.58,.016,1.064,.66],
   mask:[.492,-.093,1.855,.043,.506,.427],
   panel:[-.255,-.026,1.411,.081,.634,.62]
  }
  let [a,b,y,z,h,width]=measures[v]
  if(narrow){a=v==='portrait'?.57:a;h*=1.08}
  let dist=Math.max(h,width/aspect)/(2*tan)
  if(v==='full'&&narrow)dist=Math.max(2.82,1.39/aspect)/(2*tan)
  if(narrow&&v==='mask')dist=Math.min(dist,.83/(2*tan))
  if(narrow&&v==='portrait')dist=Math.min(dist,1.34/(2*tan))
  if(narrow&&v==='panel')dist=Math.min(dist,1.05/(2*tan))
  if(v==='full'&&narrow)a=.54
  let x=v==='full'?-.024:.01
  if(narrow&&v==="full")x=.038
  if(v==='mask'&&narrow)x=.026
  if(v==='full')y=narrow?.988:.907
  if(v==='full'&&H<580){dist*=1.1;y=.865}
  let yaw=cur.a===undefined?a:a+Math.round((cur.a-a)/(2*Math.PI))*2*Math.PI
  Object.assign(to,{a:yaw,b,x,y,z,d:dist})
  if(cut||reduced)Object.assign(cur,to)
  allViews.forEach(e=>pressed(e,e.dataset.view===v));invalidate()
 }
 function aim(){
  let {a,b,x,y,z,d}=cur
  let w=Math.cos(b)*d
  camera.position.set(x+Math.sin(a)*w,y+Math.sin(b)*d,z+Math.cos(a)*w)
  if(camera.position.y<.056)camera.position.y=.056
  camera.lookAt(x,y,z);bg.a.value=a
 }
 let low=false,sw=false
 const db=ctx.getExtension('WEBGL_debug_renderer_info')
 if(db)sw=/swiftshader|llvmpipe/i.test(ctx.getParameter(db.UNMASKED_RENDERER_WEBGL))
 function quality(fast=false){
   let ratio=fast?Math.min(resizeDPR,Math.sqrt((sw?390000:2480000)/(W*H))):resizeDPR
   let w=Math.round(W*ratio),h=Math.round(H*ratio)
   if(el.width!==w||el.height!==h)renderer.setSize(w,h,false)
   low=fast
 }
 function resize(){
  W=innerWidth;H=innerHeight;resizeDPR=Math.min(Math.max(1,devicePixelRatio),2.25,Math.sqrt(8600000/(W*H)))
  camera.aspect=W/H;camera.updateProjectionMatrix();quality()
  if(view)choose(view,true)
  invalidate()
 }
 function invalidate(){if(!frame&&!paused)frame=requestAnimationFrame(animate)}
 function animate(t){
   frame=0
   if(paused)return
   let dt=clamp((t-(prev||t-16))*.001,.004,.083);prev=t
   if(turn)cur.a=to.a=to.a+dt*.255
   let moving=turn
   for(let k in to){
    let delta=to[k]-cur[k]
    if(Math.abs(delta)>.00016){moving=true;cur[k]+=delta*(1-Math.exp(-13*dt))}else cur[k]=to[k]
   }
   if(moving&&(!low&&t>modeStamp+35))quality(true)
   if(!moving&&low)quality(false)
   aim()
   renderer.render(scene,camera)
   if(moving)invalidate()
 }
 function setSpin(v){
  turn=v;pressed($('#spin'),v);if(v)invalidate()
 }
 function setBlade(v){
  saber=v;pressed($('#saber'),saber)
  band.visible=blade.visible=glow.visible=tip.visible=v;bg.saber.value=v?1:0
  invalidate()
 }
 function reset(){choose(W/H<.68?'full':'portrait');setBlade(true);setSpin(false);$('#angle').value=0;$('#exposure').value=100;updateLightUI(0);setPanel(false)}
 function setPanel(v){lightOpen=v;$('#panel').hidden=!v;$('#light').setAttribute('aria-expanded',v)}
 function updateLightUI(n){$('#deg').textContent=$('#angle').value+'°';$('#level').textContent=$('#exposure').value+'%';setLights(n);invalidate()}
 function custom(){setSpin(false);view='';allViews.forEach(e=>pressed(e,false))}
 function zoom(s,x=0,y=0){
  custom()
  let d=to.d,newD=clamp(d*s,.323,9.5)
  if(s<1&&d>.51){let shift=tan*(d-newD)
   to.y=clamp(to.y+shift*y,.08,2.02)
   let strafe=x*shift*W/H
   to.x=clamp(to.x+strafe*Math.cos(to.a),-.9,.69);to.z=clamp(to.z-strafe*Math.sin(to.a),-.45,.7)
  }
  to.d=newD;invalidate()
 }
 function pan(dx,dy){
  let k=tan*2*to.d/H
  to.y=clamp(to.y+dy*k,.01,2.1);to.x=clamp(to.x-dx*k*Math.cos(to.a),-1,.72);to.z=clamp(to.z+dx*k*Math.sin(to.a),-.6,.8)
 }
 const pointers=new Map()
 const span=()=>{let [a,b]=[...pointers.values()];return b?[Math.hypot(a.x-b.x,a.y-b.y),(a.x+b.x)/2,(a.y+b.y)/2]:[]}
 el.oncontextmenu=e=>e.preventDefault()
 el.onpointerdown=e=>{if(lightOpen)setPanel(false);el.setPointerCapture(e.pointerId);setSpin(false);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})}
 el.onpointermove=e=>{
  const pt=pointers.get(e.pointerId)
  if(!pt)return
  let before=span(),dx=e.clientX-pt.x,dy=e.clientY-pt.y
  Object.assign(pt,{x:e.clientX,y:e.clientY})
  if(!dx&&!dy)return
  custom()
  if(pointers.size>1){
    let after=span();zoom(Math.max(1,before[0])/Math.max(1,after[0]));pan(after[1]-before[1],after[2]-before[2])
  }else if(e.shiftKey||e.buttons===2||e.buttons===4){pan(dx,dy)}
  else{to.a-=dx*4.1/Math.min(W,H);to.b=clamp(to.b+dy*2.65/H,-1.28,1.43)}
  if(sw)Object.assign(cur,to)
  invalidate()
 }
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>pointers.delete(e.pointerId)
 el.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?.034:.00116),-.47,.47)),e.clientX/W*2-1,1-e.clientY/H*2)}
 el.ondblclick=e=>{let p=new T.Vector2(2*e.clientX/W-1,1-2*e.clientY/H),ray=new T.Raycaster();ray.setFromCamera(p,camera);let hit=ray.intersectObject(model,true)[0]
  if(hit&&cur.d>.71){custom();Object.assign(to,{x:hit.point.x*.86,y:hit.point.y,z:hit.point.z*.71,d:Math.max(.44,cur.d*.437)});invalidate()}else choose('full')
 }
 $('#spin').onclick=()=>setSpin(!turn)
 $('#saber').onclick=()=>{setBlade(!saber);if(to.y>1.4)choose('full')}
 $('#light').onclick=()=>setPanel(!lightOpen)
 $('#dismiss').onclick=()=>setPanel(false)
 $('#reset').onclick=reset
 $('#angle').oninput=$('#exposure').oninput=()=>updateLightUI(shade)
 $$('#lights button').forEach((e,i)=>e.onclick=()=>updateLightUI(i))
 allViews.forEach(e=>e.onclick=()=>{choose(e.dataset.view);setPanel(false)})
 $('#clean').onclick=()=>{setPanel(false);document.body.classList.add('clean')}
 $('#restore').onclick=()=>document.body.classList.remove('clean')
 $('#expand').onclick=async()=>{
   try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
   catch{document.body.classList.toggle('clean')}
 }
 document.onfullscreenchange=()=>{let state=!!document.fullscreenElement;$('#expand use').setAttribute('href',state?'#shrink':'#fullscreen');$('#expand').dataset.tip=state?'Exit full screen':'Full screen';$('#expand').setAttribute('aria-label',$('#expand').dataset.tip);resize()}
 $('#snap').onclick=async()=>{
   if(paused)return
   paused=true;tell('Preparing 4K image…')
   await tick();await tick()
   try{
    let maxDim=Math.min(3840,renderer.capabilities.maxTextureSize),k=maxDim/Math.max(W,H)
    renderer.setSize(Math.round(k*W),Math.round(k*H),false)
    aim();renderer.render(scene,camera)
    const blob=await new Promise(r=>el.toBlob(r,'image/png'))
    if(!blob)throw Error('Render size')
    const u=URL.createObjectURL(blob),link=document.createElement('a')
    link.href=u;link.download='Darth-Vader-'+(view||'detail')+'.png'
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(u),15000)
    tell('Image saved · '+el.width+' × '+el.height)
   }catch{tell('Image export unavailable on this device')}
   finally{quality();paused=false;invalidate()}
 }
 document.addEventListener('keydown',e=>{
   if(e.target.tagName==='INPUT'||e.ctrlKey||e.metaKey||e.altKey)return
   let k=e.key.toLowerCase()
   if(k==='escape'){setPanel(false);document.body.classList.remove('clean')}
   if(k==='r')reset()
   if(k==='l')setPanel(!lightOpen)
   if(k==='s')setBlade(!saber)
   if(k==='h')document.body.classList.toggle('clean')
   if(k===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();setSpin(!turn)}
   if(k==='='||k==='+')zoom(.85)
   if(k==='-')zoom(1.16)
   if(k.startsWith('arrow')){e.preventDefault();custom();to.a+=k==='arrowleft'?-.2:k==='arrowright'?.2:0;to.b=clamp(to.b+(k==='arrowup'?.104:k==='arrowdown'?-.104:0),-1.28,1.43);invalidate()}
   if(/^[1-4]$/.test(k))choose(allViews[Number(k)-1].dataset.view)
 })
 window.addEventListener('resize',resize)
 el.addEventListener('webglcontextlost',e=>{e.preventDefault();tell('Reconnecting renderer…')})
 el.addEventListener('webglcontextrestored',()=>location.reload())
 if(W/H<.68)view='full'
 resize();aim()
 progress(92)
 await tick()
 renderer.render(scene,camera)
 progress(100)
 await tick()
 load.classList.add('ready')
 setTimeout(()=>load.hidden=true,500)
}
function showStills(){
 const hero=new Image()
 hero.id='still'
 $('#stage').replaceChildren(hero)
 document.body.classList.add('gallery')
 load.hidden=true
 const note=document.createElement('span')
 note.id='stilltext'
 note.textContent='Still previews · Enable WebGL 2 for 3D'
 document.querySelector('main').append(note)
 const sources=window.stillData||{full:'full.jpg',portrait:'portrait.jpg',mask:'mask.jpg'}
 function chooseStill(view){
   hero.src=sources[view]
   hero.alt='Darth Vader — '+({full:'full figure',portrait:'portrait',mask:'helmet close-up'})[view]
   $$('nav button').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.view===view)))
 }
 $$('nav button').forEach(e=>e.onclick=()=>chooseStill(e.dataset.view))
 chooseStill(innerWidth<innerHeight?'full':'portrait')
}

start().catch(err=>{console.error(err);showStills()})
