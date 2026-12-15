import {flightEffects} from './effects.js'
import {icon} from './icon.js'
import {all,clean,AU,LY} from './catalog.js'
const $=id=>document.getElementById(id)
const unit=(value)=>value>=LY*1e9?(value/(LY*1e9)).toFixed(2)+' Gly/s':value>=LY*1e6?(value/(LY*1e6)).toFixed(2)+' Mly/s':value>=LY*1000?(value/(LY*1000)).toFixed(2)+' kly/s':value>=LY*.01?(value/LY).toFixed(3)+' ly/s':value>=AU*.08?(value/AU).toFixed(2)+' AU/s':value>=1?value.toLocaleString('en-US',{maximumFractionDigits:value>100?0:2})+' km/s':(value*1000).toFixed(1)+' m/s'
const highlights=['s3','s9','s6','u1:mw:0:2','u1:mw:0:3:0','cloud:mw:1','eProxima Cen b','eTRAPPIST-1 e','h32263','bh:1','mw','gNGC 224','gNGC 598','bh:2','qTON 618']
function courses(app){
 const {state:s,flight:f,escape:esc,lookup}=app
 if(!s.pilot)return app.close()
 const query=$('query'),box=$('panel')
 $('dialog').classList.add('wide')
 query.hidden=false
 const unique=items=>Array.from(new Map(items.filter(o=>o&&o.id!==s.o.id).map(o=>[o.id,o])).values())
 const local=unique(f.family(s.o)),saved=()=>unique((s.saved||[]).map(lookup))
 const realms=['x1','x2','x3'].map(id=>lookup(id)).filter(Boolean).map(gal=>{
   const star=lookup('u1:'+gal.id+':0')
   const planet=star?.planets.find(o=>o.k===1)||star?.planets[2]||star?.planets[0]
   return [gal,star,planet].filter(Boolean)
 })
 const home=['mw','u1:mw:0','u1:mw:0:2','s3'].map(lookup).filter(Boolean)
 const featured=unique(highlights.map(lookup))
 const extras=unique([...home,...local,...saved(),...featured,...realms.flat(),...(s.log||[]).slice(0,32).map(lookup)])
 for(const o of extras.slice())if(o.bodies)extras.push(...o.bodies)
 const tabs=['Local','Deep space','Universes','Saved']
 let tab=local.length?0:1,shown=32,results=[]
 query.innerHTML='<label>'+icon('search',18)+'<input type="search" id="courseQuery" autocomplete="off" spellcheck="false" aria-label="Search all flight destinations" placeholder="Search worlds, stars or a system address"></label><div class="tabs routeTabs">'+tabs.map((t,i)=>'<button data-courses="'+i+'">'+t+'</button>').join('')+'</div>'
 const input=$('courseQuery')
 function find(value){
  const q=clean(value),first=[],starts=[],rest=[]
  const direct=lookup(value)
  if(direct)first.push(direct)
  for(const list of [extras,all.values()])for(const o of list){
   if(!o?.name)continue
   const key=o.key||clean(o.name)
   if(!key.includes(q)&&!o.id.toLowerCase().includes(q))continue
   const name=clean(o.name)
   if(q===name||q===clean(o.id))first.push(o)
   else if(name.startsWith(q))starts.push(o)
   else rest.push(o)
  }
  return unique([...first,...starts,...rest])
 }
 function row(o){
   const d=f.crossesRealm(s.o,o)?'Realm jump':app.format(f.distanceTo(o))
   const origin=o.star?.name||o.galaxy?.name
   return '<button class="result" data-flight="'+esc(o.id)+'">'+app.orb(o)+'<div>'+esc(o.name)+'<small>'+esc((o.kind||o.category)+(origin?' · '+origin:''))+'</small></div><aside>'+d+'</aside>'+icon('right',14)+'</button>'
 }
 function draw(reset=true){
  const term=input.value.trim()
  for(const button of query.querySelectorAll('[data-courses]')){
   button.classList.toggle('active',!term&&Number(button.dataset.courses)===tab)
   button.setAttribute('aria-pressed',String(button.classList.contains('active')))
  }
  if(reset){shown=32;box.scrollTop=0}
  results=term?find(term):tab===0?local:tab===1?featured:tab===2?unique([...realms.flat(),...home]):saved()
  const route=s.pilot.route
  const note=route?'Routing to '+route.to.name:'From '+s.o.name
  let html='<div id="routeOrigin"><span>'+esc(note)+'</span><button class="small" id="openAtlas">'+icon('atlas',15)+' Atlas</button></div>'
  if(!term&&tab===2){
   html+='<p>Explore three simulated universes. Each has its own galaxy, star systems and planets.</p>'
   for(const group of [...realms,home])html+='<h3>'+esc(group===home?'Home universe':group[0].name)+'</h3>'+unique(group).map(row).join('')
  }else{
   if(term)html+='<h3>'+results.length.toLocaleString('en-US')+' destinations</h3>'
   if(!results.length)html+='<p>'+(!term&&tab===3?'Bookmark a destination to keep it here.':!term?'No other local bodies. Try Deep space or Universes.':'No matching destinations. Try another name or a full generated address.')+'</p>'
   html+=results.slice(0,shown).map(row).join('')
   if(results.length>shown)html+='<button class="small" id="routeMore">Show more '+icon('down',15)+'</button>'
  }
  box.innerHTML=html+'<p id="routeHint">Select a destination to fly there. Steer or brake to take control.</p>'
 }
 function go(o){if(o){app.close();f.course(o)}}
 input.oninput=()=>draw()
 input.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();app.close()}
  if(e.key==='Enter'){e.preventDefault();go(results[0])}
  if(e.key==='ArrowDown'){e.preventDefault();box.querySelector('[data-flight]')?.focus()}
 }
 for(const button of query.querySelectorAll('[data-courses]'))button.onclick=()=>{
  tab=Number(button.dataset.courses);input.value='';draw()
 }
 box.onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  if(button.id==='openAtlas'){app.close();$('atlas').click();return}
  if(button.id==='routeMore'){shown+=32;draw(false);return}
  go(lookup(button.dataset.flight))
 }
 draw()
 if(innerWidth>740)input.focus()
}
export function initFlightHUD(app){
 const {state:s,flight:f}=app
 const effects=flightEffects()
 app.launch=o=>s.flying?(o&&o.id!==s.o.id?f.course(o):undefined):f.launch(o)
 app.landHere=(o,coords,fly=true)=>{
  app.close();app.nav.select(o,coords,true)
  if(fly&&s.jump?.queued){s.jump.launchOnArrival=()=>f.launch();return}
  if(fly){
   const frame=app.nav.tick(0)
   f.launch()
  }
 }
 app.coursePanel=()=>courses(app)
 const hud=document.createElement('div')
 hud.id='flightHUD'
 $('hud').appendChild(hud)
 hud.innerHTML=`<div class="fTitle"><div class="micro"><i></i> FLIGHT <span id="fMode"></span></div><span id="fWorld"></span>
 <div class="fpills"><button id="course">${icon('orbit',16)}Set course</button><button id="landing">Descend</button></div></div>
 <div id="airInfo"></div>
 <div id="touchdown" hidden><div class="micro"></div><h2></h2><p></p><div class="fpills"><button id="recover"></button><button id="toOrbit"></button></div></div>
 <div class="cross"><svg width="68" height="32" viewBox="0 0 68 32" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M1 16h13l4 3m32 0 4-3h13M34 3v4"/><circle cx="34" cy="16" r="4"/><circle cx="34" cy="16" r="1" stroke="none" fill="currentColor"/></svg></div>
 <div class="fBearing"><span id="bearing"></span><i></i></div>
 <section class="fSpeed"><div class="micro">Speed <small id="speedFactor"></small></div><strong id="velocity"></strong><div id="powerTrack"><i></i></div></section>
 <section class="fBottom"><div class="micro">Altitude</div><strong id="height"></strong><div id="climb"></div></section>
 <div class="fTools"><button data-f="t"><kbd>T</kbd>Cruise</button><button data-f=" "><kbd>Space</kbd>Brake</button><button data-f="c"><kbd>C</kbd>Camera</button><button data-f="v"><kbd>V</kbd>Exit flight</button></div>
 <div class="fGuide">WASD thrust &nbsp; · &nbsp; Drag to steer &nbsp; · &nbsp; Q / E altitude &nbsp; · &nbsp; Shift boost &nbsp; · &nbsp; <button id="flightHelp">All controls &nbsp; ?</button></div>
 <div class="fTouch">${[['KeyA','←'],['KeyW','↑'],['KeyD','→'],['KeyQ','−'],['KeyS','↓'],['KeyE','+']].map(([k,n])=>'<button data-move="'+k+'">'+n+'</button>').join('')}</div>
 <div id="pathBar" hidden><span></span><button id="abortFlight" title="Stop autopilot" aria-label="Stop autopilot">×</button><i></i></div>`
 $('abortFlight').onclick=f.brake
 $('course').onclick=()=>app.open('course')
 $('landing').onclick=f.land
 $('recover').onclick=()=>s.pilot?.contact?.crash?f.recover():f.leave()
 $('toOrbit').onclick=()=>s.pilot?.contact?.crash?f.recover(true):f.land()
 $('flightHelp').onclick=()=>app.open('help')
 for(const btn of hud.querySelectorAll('[data-f]'))btn.onclick=()=>btn.dataset.f==='v'?f.leave():f.toggle(btn.dataset.f)
 for(const btn of hud.querySelectorAll('[data-move]')){
  btn.onpointerdown=e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);f.controls.add(btn.dataset.move)}
  btn.onlostpointercapture=btn.onpointerup=btn.onpointercancel=()=>f.controls.delete(btn.dataset.move)
 }
 let then=0
 return v=>{
  effects(v,s)
  if(!v.pilot||performance.now()-then<48)return
  then=performance.now()
  const p=v.pilot
  const label=p.contact?(p.contact.crash?'Impact':'Landed'):p.route?'Autopilot':p.land?(p.land==='up'?'Ascent':'Descent'):p.boost?'Boost':p.cruise?'Cruise':p.assist?'Assisted':'Inertial'
  $('fWorld').textContent=s.o.name
  $('fMode').textContent=' / '+label
  $('velocity').textContent=v.preparing?'Holding':unit(p.speed)
  $('speedFactor').textContent=+p.trim.toFixed(2)+'×'
  $('height').textContent=app.format(s.h)
  $('climb').textContent=(p.vertical>=0?'↗  ':'↘  ')+unit(Math.abs(p.vertical))
  $('powerTrack').firstChild.style.transform='scaleX('+Math.max(.02,Math.min(1,p.speed/p.limit))+')'
  $('bearing').textContent=String(Math.round(p.heading)%360).padStart(3,'0')+'°  /  '+(p.incline>0?'+':'')+Math.round(p.incline)+'°'
  $('landing').hidden=!!p.route||s.o.gal||s.o.qso
  $('landing').textContent=p.land?'Cancel':p.contact||s.h<.0011?'Ascend':app.canSurvey?.(s.o)?'Auto land':'Descend'
  const contact=p.contact
  hud.classList.toggle('touched',!!contact)
  $('touchdown').hidden=!contact
  const warning=!p.land&&!p.route&&s.h<.17&&p.vertical<-.006
  $('airInfo').textContent=warning?'Sink rate high · Brake with Space':p.air>.000001?(p.heat>.2?'Atmospheric entry':p.land==='down'?'Landing assist':'Atmosphere')+'   ·   '+(p.air<.01?p.air.toExponential(1):p.air.toFixed(2))+' kg/m³':''
  if(v.climate&&s.h<8&&!warning&&!p.land&&!p.contact){
   const c=v.climate
   $('airInfo').textContent=c.biome+'  ·  '+Math.round(c.temp)+' °C  ·  Wind '+Math.round(c.wind)+' m/s'
  }
  if(p.heat>.08&&p.dynamicPressure>50&&!warning)$('airInfo').textContent+='  ·  '+(p.dynamicPressure/1000).toFixed(1)+' kPa'
  $('airInfo').classList.toggle('alert',warning||p.heat>.3)
  if(contact){
   const box=$('touchdown')
   box.classList.toggle('damage',contact.crash)
   box.querySelector('.micro').textContent=contact.crash?'Impact detected':'Descent complete'
   box.querySelector('h2').textContent=contact.crash?'Crash landing':contact.sea?'Splashdown':'Touchdown'
   box.querySelector('p').textContent='Vertical '+contact.impactV.toFixed(1)+' m/s   ·   Lateral '+contact.sideways.toFixed(1)+' m/s'+(contact.crash?'\nLand below 6 m/s vertically and 14 m/s sideways.':'')
   $('recover').textContent=contact.crash?'Retry approach':'Explore surface'
   $('toOrbit').textContent=contact.crash?'Return to orbit':'Lift off'
  }
  hud.querySelector('[data-f=t]').classList.toggle('active',!!p.cruise)
  $('pathBar').hidden=!p.route
  if(p.route){$('pathBar').firstChild.textContent=p.route.phase+'  ·  '+p.route.to.name+'   ·   '+Math.ceil((1-p.route.t)*p.route.duration)+' s';$('pathBar').lastChild.style.transform='scaleX('+p.route.t+')'}
 }
}
