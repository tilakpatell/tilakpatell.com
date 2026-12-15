import {weatherClock} from './meteorology.js'
import {createEvents} from './events.js'
import {flightCamera} from './effects.js'
import {seismology} from './seismic.js'
import {brand} from './icon.js'
import {createSound} from './sound.js'
import {lookup} from './expedition.js'
import {createPicker} from './picker.js'
import {renderer,assets} from './render.js'
import {earth,all,catalogs,clamp} from './catalog.js'
import {makeNav,startDate} from './nav.js'
import {createChart} from './chart.js'
import {initUI} from './ui.js'
const load=document.querySelector('#load')
load.innerHTML='<div class="boot">'+brand+'ASTRA</div><small>Charting the sky</small>'
const field=document.createElement('div')
field.className='intro'
field.style.backgroundImage='linear-gradient(#02030816, #02030846),url("'+assets.horizon+'")'
load.prepend(field)
const stage=title=>{load.querySelector('small').textContent=title}
function error(e){
 load.style.opacity=1;load.hidden=false;load.style.padding='12%';load.style.letterSpacing='.03em'
 load.textContent='Astra could not start. Use an up-to-date browser with WebGL 2 and hardware acceleration enabled. '+e.message
 console.error(e)
}
async function start(){
 const canvas=document.getElementById('universe')
 const tables=catalogs(assets)
 const view=await renderer(canvas)
 const s={o:earth,date:startDate,rate:1,stars:1.55,exposure:.84,quality:1,dpr:1,clouds:true,fov:43,speed:1,offset:.215,labels:true,orbits:true,graphics:'Auto',motion:'Cinematic',saved:[],log:[],worlds:true,audio:false}
 const app={state:s,canvas,view,all,sound:createSound()}
 const nav=app.nav=makeNav(app)
 await tables;view.addPoints()
 stage('Loading elevation maps and surface materials')
 const start=performance.now()
 const loading=setInterval(()=>{const t=Math.floor((performance.now()-start)/1000);if(t>4)stage('Preparing terrain and shaders · '+t+' s')},1000)
 try{await view.compile(stage)}finally{clearInterval(loading)}
 const chart=createChart(app,document.getElementById('chart'))
 const picker=createPicker(app)
 app.hover=(x,y)=>canvas.style.cursor=chart.hover(x,y)?(picker.clear(),'pointer'):picker.hover(x,y)?'pointer':''
 app.pick=(x,y)=>chart.pick(x,y)||picker.pick(x,y)
 nav.reset(lookup('u1:mw:0:2'))
 stage('Entering the Asterin system')
 let photograph=false
 app.photo=()=>{
  if(s.map){app.notify("Leave the atlas to take a photo");return}
  if(s.jump){app.notify("Wait for arrival to take a photo");return}
  photograph=true
 }
 function savePhoto(f){
  const name='Astra-'+f.obj.name.replace(/[^a-zA-Z0-9_-]/g,'-')+'-4K.png'
  canvas.toBlob(blob=>{
   if(!blob){app.notify('Could not export photo');return}
   const url=URL.createObjectURL(blob),link=document.createElement('a')
   link.href=url;link.download=name;link.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
   app.notify('4K photo · 3840 × 2160')
  },'image/png')
 }
 let drawHud=initUI(app),earthquakes=seismology(app),events=createEvents(app)
 let terrainStage="Preparing descent"
 const highAuto=view.highEnd
 let prev=0,frames=0,ms=0,since=0,scale=1,ready=false
 function render(t){
 let raw=t-prev,dt=clamp(raw*.001,0,.067);prev=t
 if(raw<1500&&raw>1&&!document.hidden){ms+=raw;frames++}
 if((frames>=35&&ms>=600)||(frames>=5&&ms>=1500)){
  s.fps=Math.round(1000*frames/ms)
  if(s.graphics==='Auto'&&ready&&t-app.orbitMs>2600&&t-since>1200){
   let next=clamp(scale+(s.fps<33?-.066:s.fps>54?.042:0),highAuto?.69:.59,1)
   if(scale!==next){scale=next;since=t}
  }
  ms=0;frames=0
 }
 s.quality=s.graphics==='Ultra'||s.graphics==='4K'?1:s.graphics==='Eco'?.22:highAuto?1:clamp((scale-.5)*2,.24,1)
 s.dpr=s.graphics==='4K'?3840/Math.max(innerWidth,innerHeight):s.graphics==='Ultra'?Math.min(4096/Math.max(innerWidth,innerHeight),Math.max(1.8,devicePixelRatio*1.25)):s.graphics==='Eco'?.73:highAuto?3840/Math.max(innerWidth,innerHeight)*scale:Math.min(1.4,devicePixelRatio)*scale
 // Treat the first close approach as a pending operation until the
 // detailed program and its materials are both resident. No running the
 // landing integrator in the background while the view is still in orbit.
 const pending=s.jump?.preset
 const needsGround=!view.terrainReady&&!s.map&&(
    (pending&&!pending.map&&pending.h<.48*s.jump.o.r&&[0,1,2,6].includes(s.jump.o.k))||
    (s.h<.512*s.o.r&&[0,1,2,6].includes(s.o.k)))
 const launch=view.terrainReady&&s.jump?.launchOnArrival
 let f=nav.tick(needsGround||s.jump?.queued?0:dt)
 if(launch){launch();f=nav.tick(0)}
 f.preparing=needsGround||!view.terrainReady&&!view.orbital(f)
 if(f.preparing)document.getElementById('preparing').textContent=terrainStage+'  /  '+Math.floor((performance.now()-app.orbitMs)/1000)+' s'
 if(f.preparing&&!view.orbital(f)){
   document.getElementById('preparing').hidden=false
   requestAnimationFrame(render);return
 }
 f.reduced=s.reduced
 weatherClock(s,f)
 events(f)
 earthquakes(f)
 flightCamera(f,s)
 if(photograph&&!f.preparing&&(view.terrainReady||view.orbital(f))){
  photograph=false
  const high={...f,w:3840,h:2160,dpr:1,shift:0,quality:1,scale:f.scale.clone().setX(f.scale.y*16/9)}
  view.draw(high)
  savePhoto(high)
 }
 view.draw(f);chart.draw(f);drawHud(f);app.sound.update(f,s)
 if(!ready&&view.texture('earth').image){ready=app.ready=true;app.orbitMs=Math.round(performance.now())
  view.prepareGround(title=>terrainStage=title).then(()=>{app.groundMs=Math.round(performance.now())}).catch(error)
  load.style.opacity=0;setTimeout(()=>load.hidden=true,600)}
 requestAnimationFrame(render)
 }
 window.astra=app
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();app.notify('Graphics paused · restoring device')})
 canvas.addEventListener('webglcontextrestored',()=>app.notify('Graphics restored'))
 requestAnimationFrame(render)
}
start().catch(error)

