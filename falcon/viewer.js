import * as T from 'three'
import {createIcons, createElement, ArrowLeft, Box, DoorOpen, VolumeX, Volume2, Settings, Maximize, Minimize, Sun, ScanEye, Camera, Plus, Minus, RotateCcw, Orbit, Mouse, Hand, Info, EyeOff, Eye, X} from './icons.js'
import {exterior,interior} from './views'
import {controller} from './controls'
import {buildExterior,starField} from './exterior'
import {asset} from './asset.js'
import {spots,info} from './details'

const $=id=>document.getElementById(id)
const panel=$('panel'), body=$('contents'), canvas=$('viewport'), poster=$('poster')
const shots=document.querySelector('.shots')
createIcons({icons:{ArrowLeft, Box, DoorOpen, VolumeX, Settings, Maximize, Sun, ScanEye, Camera, Plus, Minus, RotateCcw, Orbit, Mouse, Hand, Info, EyeOff, Eye, X},nameAttr:'data-icon'})
const icon=(id,svg)=>$(id).replaceChildren(createElement(svg))
const press=(el,value)=>el.setAttribute('aria-pressed',String(value))
let active='',current,inside=false,selection=0,key='',ticket=0,mark=false,clean=false,busy=false,loading=false
let software=false
let renderer,sky,quality=0,exportSize=3840,lastMessage,queued=false
const camera=new T.PerspectiveCamera(34,1,.012,220)
const controls=controller(canvas,camera,requestRender)
const loaded={}
const lighting=[
  {mode:0,exposure:100,power:100,rotation:0},
  {mode:0,exposure:100,power:100,rotation:0}
]
const light=()=>lighting[+inside]
const views=()=>inside?interior:exterior
function status(text,delay=2200){
  clearTimeout(lastMessage)
  $('status').textContent=text
  if(delay) lastMessage=setTimeout(()=>$('status').textContent='',delay)
}
function init(){
  T.DefaultLoadingManager.setURLModifier(asset)
  const gl=canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance',alpha:false})
  if(!gl)return
  renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true})
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  software=debug&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();status('Graphics interrupted. Restoring the viewer…',0)})
  canvas.addEventListener('webglcontextrestored',()=>location.reload())
}
function cameraRail(){
  press($('exterior'),!inside);press($('interior'),inside)
  shots.replaceChildren()
  views().forEach((v,i)=>{
    const b=document.createElement('button')
    b.innerHTML='<img alt="" src="'+asset('/art/view'+(inside?6+i:i)+'.jpg')+'"><span>'+v.name+'</span>'
    b.onclick=()=>choose(inside,i)
    shots.append(b)
  })
  $('drag').textContent=inside?'Drag to look around':'Drag to rotate'
  $('pan').hidden=inside
}
async function loadScene(place){
  if(!sky&&place!=='hold')sky=starField()
  const data=await (place==='ship'?buildExterior():place==='hold'?(await import('./hold')).buildHold():(await import('./cockpit')).buildCockpit(software))
  if(place!=='hold')data.scene.add((await sky)())
  data.original=data.lights.map(l=>({intensity:l.intensity,color:l.color.clone(),position:l.position.clone()}))
  data.strengths=data.emissives.map(m=>m.emissiveIntensity)
  return data
}
function updateLight(){
  if(!current||loading)return
  const {mode,exposure,power,rotation}=light()
  renderer.toneMappingExposure=exposure/100
  current.lights.forEach((lamp,i)=>{
    const source=current.original[i]
    lamp.intensity=source.intensity
    lamp.color.copy(source.color)
    if(inside){
      if(mode===1){lamp.intensity*=1.45;lamp.color.lerp(new T.Color(0xd9eeff),.65)}
      if(mode===2){lamp.color.setHex(i<=1?0x544458:0xff3116);lamp.intensity*=i<=1?.52:1.3}
    }else{
      if(mode===1){
        lamp.color.setHex(i===1?0xd3dfff:0xfff8ef)
        lamp.intensity=[3.2,1.49,1.25,1.45][i]
      }
      if(mode===2){
        lamp.color.setHex([0x728ab6,0x698bce,0xffb16b,0x607da5][i])
        lamp.intensity=[1.24,.48,6.65,1][i]
      }
      const prev=lamp.position.clone()
      lamp.position.copy(source.position).applyAxisAngle(new T.Vector3(0,1,0),T.MathUtils.degToRad(rotation))
      if(i===0&&!prev.equals(lamp.position))renderer.shadowMap.needsUpdate=true
    }
  })
  current.emissives.forEach((m,i)=>m.emissiveIntensity=current.strengths[i]*power/100)
  current.setPower?.(power/100)
  requestRender()
}
async function choose(toInside,index){
  if(busy)return
  close()
  const id=++ticket
  if(inside!==toInside||!shots.children.length){
    inside=toInside;cameraRail()
  }
  selection=index
  Array.from(shots.children).forEach((b,i)=>press(b,i===selection))
  shots.children[selection].scrollIntoView({behavior:'smooth',inline:'nearest',block:'nearest'})
  const config=views()[selection]
  const place=config.place||'ship'
  const frame=inside?index+6:index
  const fallback=frame===0?'/art/overview.jpg':'/art/view'+frame+'.jpg'
  if(!renderer){
    poster.src=asset(fallback)
    status('WebGL 2 unavailable. Showing still previews.',0)
    return
  }
  loading=true
  $('markers').replaceChildren()
  if(!current||place!==key){
    poster.src=asset(fallback)
    poster.classList.remove('done')
  }
  const notice=setTimeout(()=>{if(loading&&ticket===id)status('Loading '+config.name.toLowerCase()+'…',0)},950)
  try{
    const data=await (loaded[place]??=loadScene(place))
    if(ticket!==id)return
    if(place!==key) renderer.shadowMap.needsUpdate=true
    key=place
    current=data
    controls.reset(inside?data.cameras[config.index]:config,inside)
    loading=false
    updateLight()
    showMarkers()
    status('')
  }catch(e){
    console.error(e)
    if(id===ticket){
      delete loaded[place];loading=false
      status('Could not load this scene. Select the view to retry.',0)
    }
  }finally{clearTimeout(notice)}
}
function requestRender(){
  if(queued||busy||!current||loading)return
  queued=true
  requestAnimationFrame(()=>{
    queued=false
    if(loading||busy)return
    let scale=quality?quality/Math.max(innerWidth,innerHeight):devicePixelRatio
    scale=Math.min(scale,7680/Math.max(innerWidth,innerHeight),Math.sqrt(33177600/(innerWidth*innerHeight)))
    const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
    if(canvas.width!==w||canvas.height!==h) renderer.setSize(w,h,false)
    controls.apply(w,h,clean)
    renderer.render(current.scene,camera)
    positionMarkers()
    poster.classList.add('done')
  })
}
function showMarkers(){
  $('markers').replaceChildren()
  press($('hotspots'),mark)
  $('hotspots').dataset.tip=mark?'Hide hotspots':'Show hotspots'
  if(!mark||!current||loading)return
  for(const entry of spots[key]){
    const b=document.createElement('button')
    b.className='marker'
    b.append(createElement(Plus))
    b.dataset.tip=entry[1]
    b.setAttribute('aria-label',entry[1])
    b.point=new T.Vector3(...entry[0])
    b.onclick=()=>{
      open('detail',entry[1],'<p>'+entry[2]+'</p>'+(entry[3]!==undefined?'<button class="cta" id="visit">View '+interior[entry[3]].name.toLowerCase()+'</button>':''))
      if($('visit'))$('visit').onclick=()=>choose(true,entry[3])
    }
    $('markers').append(b)
  }
  positionMarkers()
}
function positionMarkers(){
  const prev=[]
  for(const b of $('markers').children){
    const pt=b.point.clone().project(camera)
    const x=(pt.x+1)*innerWidth/2,y=(1-pt.y)*innerHeight/2
    b.hidden=pt.z>1||pt.z<0||x<20||x>innerWidth-35||y<74||y>innerHeight-95||
      (!inside&&b.point.dot(camera.position)<-3.5)||
      (key==='hold'&&(selection===5)!==(b.point.z< -4))||
      prev.some(([a,b])=>Math.hypot(a-x,b-y)<42)
    if(!b.hidden)prev.push([x,y])
    b.style.left=x+'px';b.style.top=y+'px'
  }
}
function close(){
  panel.hidden=true
  if($(active))$(active).classList.remove('active')
  active=''
}
function open(id,title,html){
  const toggle=active===id&&id!=='detail'
  close()
  if(toggle)return
  active=id
  panel.hidden=false;panel.className=id;panel.scrollTop=0
  panel.querySelector('h2').textContent=title
  body.innerHTML=html
  const credits=body.querySelector('[href="/credits.html"]')
  if(credits)credits.href=asset('/credits.html')
  if($(id))$(id).classList.add('active')
}
function options(labels,index,onChange){
  const row=document.createElement('div')
  row.className='options'
  const update=i=>Array.from(row.children).forEach((b,j)=>press(b,i===j))
  labels.forEach((text,i)=>{
    const b=document.createElement('button')
    b.textContent=text;b.onclick=()=>{update(i);onChange(i)}
    row.append(b)
  })
  body.append(row);update(index)
}
function slider(label,id,min,max,unit){
  const state=light()
  const wrapper=document.createElement('div')
  wrapper.innerHTML='<label for="'+id+'">'+label+'<output>'+state[id]+unit+'</output></label><input type="range" value="'+state[id]+'" id="'+id+'" min="'+min+'" max="'+max+'">'
  wrapper.lastElementChild.oninput=e=>{
    state[id]=Number(e.target.value)
    wrapper.querySelector('output').textContent=state[id]+unit
    updateLight()
  }
  body.append(wrapper)
}
function action(text,fn,secondary=false){
  const button=document.createElement('button')
  button.className=secondary?'link':'cta'
  button.textContent=text;button.onclick=fn
  body.append(button)
}
$('lighting').onclick=()=>{
  open('lighting','Lighting','')
  if(!active)return
  options(inside?['Original','Bright','Alert']:['Cinematic','Studio','Eclipse'],light().mode,i=>{light().mode=i;updateLight()})
  slider('Exposure','exposure',25,200,'%')
  if(!inside)slider('Light direction','rotation',-180,180,'°')
  slider(inside?'Instrument lights':'Engine glow','power',0,200,'%')
  action('Reset lighting',()=>{
    Object.assign(light(),{mode:0,exposure:100,power:100,rotation:0})
    updateLight();close();$('lighting').click()
  },true)
}
$('settings').onclick=()=>{
  open('settings','Settings','<h3>Render resolution</h3>')
  if(!active)return
  options(['Native','4K','8K'],[0,3840,7680].indexOf(quality),i=>{quality=[0,3840,7680][i];requestRender()})
  body.insertAdjacentHTML('beforeend','<small>4K and 8K render at 3,840 or 7,680 pixels on the long edge. High resolutions need more GPU memory.</small><h3>Shortcuts</h3><p>Arrow keys to look around<br>+ / − to zoom<br>R to reset the camera<br>H to hide or show controls<br>F for fullscreen</p>')
  action('Ship info & credits',showInfo,true)
}
$('capture').onclick=()=>{
  open('capture','Save image','<p>Export this camera angle without the viewer controls.</p>')
  if(!active)return
  options(['4K UHD','8K UHD'],+(exportSize===7680),i=>{exportSize=i?7680:3840;dims()})
  const note=document.createElement('small')
  function dims(){note.textContent=exportSize+' × '+exportSize*9/16+' px · JPEG · 16:9'}
  dims();body.append(note)
  action('Download image',capture)
}
async function capture(){
  if(!renderer){status('WebGL 2 is required for export.');return}
  if(!current||busy||loading){status('Wait for the scene to finish loading.');return}
  busy=true;close()
  const w=exportSize,h=w*9/16
  status('Rendering '+(w===3840?'4K':'8K')+' image…',0)
  await new Promise(resolve=>setTimeout(resolve,80))
  try{
    const target=document.createElement('canvas')
    target.width=w;target.height=h
    const context=target.getContext('2d',{alpha:false})
    const cam=camera.clone()
    controls.apply(w,h,true,cam)
    const cw=3840,ch=2160
    renderer.setSize(cw,ch,false)
    for(let y=0;y<h;y+=ch)for(let x=0;x<w;x+=cw){
      cam.setViewOffset(w,h,x,y,cw,ch)
      renderer.render(current.scene,cam)
      context.drawImage(canvas,x,y)
    }
    const blob=await new Promise(resolve=>target.toBlob(resolve,'image/jpeg',.98))
    if(!blob||renderer.getContext().isContextLost())throw new Error('Export failed')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download='Falcon-'+views()[selection].name.replaceAll(' ','-')+'-'+w+'.jpg'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    status('Image ready · '+w+' × '+h)
  }catch(e){console.error(e);status('Image export failed. Check available GPU memory.')}
  finally{busy=false;requestRender()}
}
function leave(){
  if(window.parent!==window) window.parent.postMessage({type:'falcon:close'},location.origin)
  else location.assign('/#/universe')
}
$('leave').onclick=leave
function showInfo(){open('info','Millennium Falcon',info)}
$('about').onclick=$('information').onclick=showInfo
$('close').onclick=close
canvas.addEventListener('pointerdown',close)
$('exterior').onclick=()=>choose(false,0)
$('interior').onclick=()=>choose(true,0)
$('hotspots').onclick=()=>{close();mark=!mark;showMarkers()}
$('plus').onclick=()=>controls.magnify(.81)
$('minus').onclick=()=>controls.magnify(1/.81)
$('reset').onclick=()=>{if(current&&!loading)controls.reset()}
function toggleClean(){
  close();clean=!clean;document.body.classList.toggle('clean',clean)
  requestRender()
}
$('clean').onclick=$('restore').onclick=toggleClean
$('fullscreen').onclick=async()=>{
  try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}
  catch{status('Fullscreen is unavailable here. Try opening in a new tab.')}
}
document.onfullscreenchange=()=>{
  icon('fullscreen',document.fullscreenElement?Minimize:Maximize)
  $('fullscreen').dataset.tip=document.fullscreenElement?'Exit fullscreen':'Fullscreen'
}
let audio
$('audio').onclick=async()=>{
  if(!audio){
    audio=new AudioContext()
    const main=audio.createGain()
    main.gain.value=.085;main.connect(audio.destination)
    for(const hz of [52,52.25,78,104,156.15,208.08,311.8]){
      const osc=audio.createOscillator(),gain=audio.createGain()
      osc.frequency.value=hz;gain.gain.value=(52/hz)**1.4
      osc.connect(gain).connect(main);osc.start()
    }
    const noise=audio.createBuffer(1,audio.sampleRate*4,audio.sampleRate)
    const arr=noise.getChannelData(0)
    for(let i=0;i<arr.length;i++)arr[i]=Math.random()*2-1
    const src=audio.createBufferSource(),filter=audio.createBiquadFilter()
    src.buffer=noise;src.loop=true;filter.frequency.value=620
    src.connect(filter).connect(main);src.start()
    await audio.resume()
  }else if(audio.state==='running')await audio.suspend()
  else await audio.resume()
  const enabled=audio.state==='running'
  icon('audio',enabled?Volume2:VolumeX);press($('audio'),enabled)
  $('audio').dataset.tip=enabled?'Sound on':'Sound off'
  $('audio').setAttribute('aria-label',enabled?'Mute ambient sound':'Enable ambient sound')
}
addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(clean)toggleClean();else if(active)close();else leave();return}
  if(e.target.matches('input,select,summary')||e.ctrlKey||e.altKey||e.metaKey)return
  const handler={r:'reset',f:'fullscreen',h:'clean','+':'plus','=':'plus','-':'minus'}[e.key.toLowerCase()]
  if(handler)$(handler).click()
  if(e.key.startsWith('Arrow')){
    e.preventDefault()
    controls.orbit(22*((e.key==='ArrowLeft')-(e.key==='ArrowRight')),22*((e.key==='ArrowUp')-(e.key==='ArrowDown')))
  }
})
addEventListener('resize',requestRender)
init()
const params=new URLSearchParams(location.search)
const initial=params.get('inside') || params.get('view')
const entry={cockpit:0,pilots:1,controls:2,hold:3,dejarik:4,corridor:5}[initial]
if(Number.isInteger(entry))choose(true,entry)
else choose(false,0)
