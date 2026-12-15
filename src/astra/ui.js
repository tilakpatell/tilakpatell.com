import {initFlightHUD} from './flightui.js'
import {initSurfaceMap} from './groundmap.js'
import {initMap} from './map.js'
import {skyPanel} from './observatory.js'
import {lookup,system,record,details,survey,miniature} from './expedition.js'
import {icon,brand} from './icon.js'
import {viewpoints,biomePanel} from './views.js'
import {search} from './search.js'
import {solar,earth,sun,LY,AU,stars,galaxies,exos,all,clamp,rad,DAY} from './catalog.js'
import {canLand,speed,startDate} from './nav.js'
import {assets} from './render.js'
import {panels} from './panels.js'
const $=id=>document.getElementById(id),num=(n,d=0)=>n.toLocaleString('en-US',{maximumFractionDigits:d})
export const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function format(n){
 let [x,u]=n>=LY*1e9?[n/LY/1e9,'Gly']:n>=LY*1e6?[n/LY/1e6,'Mly']:n>=LY*.05?[n/LY,'ly']:n>AU*.04?[n/AU,'AU']:n>=1?[n,'km']:[n*1000,'m']
 return num(x,x>=1000?0:x>=100?1:x>=1?2:4)+' '+u
}
const duration=d=>d>700?num(d/365.25,2)+' years':d<1?num(d*24,2)+' hours':num(d,2)+' days'
const btn=(id,i,title,c='iconBtn',w=19)=>'<button id="'+id+'" title="'+title+'" aria-label="'+title+'" class="'+c+'">'+icon(i,w)+'</button>'
const rails=[0,1,2,3,9,4,5,6,7,8].map(i=>solar[i])
const orb=o=>o.generated&&!o.nebula?miniature(o):o.map?'<i class="orb '+o.id+'" data-map="'+o.map+'"></i>':'<i class="symbol">'+icon(o.gal?'orbit':o.k===7?'star':'globe',22)+'</i>'
function row(k,v){return '<div class="stat"><span>'+k+'</span><strong>'+escape(v)+'</strong></div>'}
const properties=o=>{
 if(o.modelHole)return [['Mass',Number(o.mass.toPrecision(4)).toLocaleString('en-US')+' M☉'],['Galaxy',o.hostGalaxy.name],['Horizon radius',format(o.rs)]]
 if(o.generated)return details(o)
 if(o.hole)return [['Mass',o.hole===1?'4 million M☉':'6.5 billion M☉'],['Distance',format(o.dist*LY)],['Horizon radius','≈ '+format(o.rs)]]
 if(o.qso)return [['Redshift','z = '+o.red],['Comoving',format(o.dist*LY)],['Lookback',num(o.lookback/1e9,2)+' Gyr']]
 if(o.realm)return [['Domain','Procedural'],['Entry galaxy',o.hub],['Address',o.id.toUpperCase()]]
 if(o.gal)return [['Distance',format(o.dist*LY)],['Diameter','≈ '+format(2*o.r)],['Morphology',o.hub||'Unclassified']]
 if(o.k===7)return (o===sun?[['Radius',num(o.r)+' km'],['Gravity',o.g+' m/s²'],['Temperature','5,772 K']]:[['Distance',format(o.dist*LY)],['Spectrum',o.spec||'Unclassified'],['Temperature','≈ '+num(o.temp)+' K']])
 if(o.star)return [['Distance',format(o.dist*LY)],['Radius',o.er?num(o.er,2)+' R⊕':'Unknown'],['Orbital period',o.period?duration(o.period):'Unknown']]
 return [['Mean radius',num(o.r,2)+' km'],['Gravity',num(o.g,4)+' m/s²'],['Orbital period',duration(Math.abs(o.period))]]
}
export function initUI(app){
 const {state:s,nav}=app
 const dateLabel=()=>new Date(s.date).toISOString().slice(0,19).replace('T','  ')+' UTC'
 s.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const prefs=['date','rate','stars','exposure','clouds','fov','speed','graphics','motion','saved','worlds','log','labels','reduced','orbits']
 function persist(){
  try{let model=Object.fromEntries(prefs.map(k=>[k,s[k]]));model.rest={o:s.o.id,a:s.a,b:s.b,h:s.h,look:s.look,heading:s.heading,map:s.map,free:s.flying?false:s.free}
   if(s.flying)model.pilot=app.flight.snapshot()
   localStorage.setItem('astra.viewer.v1',JSON.stringify(model));return true
  }catch{return false}
 }
 let restored=null
 try{
  let old=JSON.parse(localStorage.getItem('astra.viewer.v1'))
  if(old&&Array.isArray(old.saved)){
   for(let k of prefs)if(k in old&&typeof old[k]===typeof s[k]&&k!=='date'&&k!=='rate')s[k]=old[k]
   if(old.rest&&lookup(old.rest.o)&&[old.rest.a,old.rest.b,old.rest.h,old.date].every(Number.isFinite)&&old.rest.h>0)restored=old
  }
 }catch{}
 window.addEventListener('pagehide',persist)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()})
 let timeout,was,rateNum=1,lastUpdate=-1,marks=[],beforeMap=null
 const notify=msg=>{clearTimeout(timeout);$('toast').textContent=msg;$('toast').hidden=false;timeout=setTimeout(()=>$('toast').hidden=true,2600)}
 app.notify=notify;app.persist=persist;app.lookup=lookup;app.format=format;app.orb=orb;app.escape=escape
 $('hud').innerHTML=`
 <header><button id="home" aria-label="Home · Earth">${brand}ASTRA</button>
 <nav><button id="explore" class="active">${icon('explore',18)}<span>Explore</span></button><button id="atlas">${icon('atlas',20)}<span>Atlas</span></button><button id="worlds" aria-label="Explore worlds" title="Explore worlds  (G)">${icon('star',18)}<span>Worlds</span></button><button id="saved">${icon('save',17)}<span>Saved</span></button></nav>
 <div class="hrow"><button id="searchOpen" aria-label="Search universe">${icon('search',18)}<span>Search universe</span><kbd>/</kbd></button>${btn('settings','adjust','View settings','iconBtn',21)}</div></header>
 <main><div class="micro eyebrow" id="context"></div><h1 id="name"></h1><div class="subtitle" id="kind"></div>
 <div id="specs"></div><div id="climate" hidden></div><div class="actions"><button class="cta" id="fly">${icon('ship',17)}Fly</button><button class="circle descent" id="action"></button>${btn('info','info','Object details','circle',20)}${btn('book','save','Save destination','circle',18)}</div><div id="quick"><button id="showViews">${icon('camera',15)}Viewpoints</button><button id="showEvents" title="Planetary events (1)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.75"><path d="M14 2 4 14h7l-1 8 10-12h-7Z"/></svg>Events</button><button id="showBiomes" title="Explore biomes (N)">${icon('orbit',15)}Biomes</button><button id="showSurface">${icon('globe',15)}Surface map</button></div></main><div id="preparing" hidden>Loading surface detail…</div>
 <div id="tools"><div>${btn('plus','plus','Zoom in  (+)','',18)}<hr>${btn('minus','minus','Zoom out  (−)','',18)}</div>${btn('focus','focus','Recenter  (R)','')}${btn('views','camera','Viewpoints  (P)','')}${btn('surface','globe','Surface map  (K)','')}${btn('ship','ship','Flight mode  (V)','')}${btn('skyView','star','Night sky & black holes  (4)','')}${btn('hide','eye','Hide interface  (H)','')}${btn('full','full','Fullscreen','',17)}</div>
 <div id="mapScales" class="seg" hidden>${['Solar System','Nearby stars','Milky Way','Galaxies','Quasars'].map((x,i)=>'<button data-level="'+i+'">'+x+'</button>').join('')}</div>
 <div id="transfer" hidden><span></span><i></i></div><footer><section id="clock"><button id="date" title="Simulation time"></button><div>${btn('slower','prev','Slower','',16)}${btn('pause','pause','Pause time','',16)}${btn('faster','next','Faster','',16)}<button id="rate" title="Time controls"></button>${btn('hintBtn','help','Controls  (?)','',16)}</div></section>
 <div id="dock"><div class="rail">${rails.map(o=>'<button data-id="'+o.id+'" title="'+o.name+'" aria-label="'+o.name+'">'+orb(o)+'<em>'+o.name+'</em></button>').join('')}</div></div>
 <div id="telemetry"><button id="tideReadout" title="Equilibrium tide model · Open time controls" hidden></button><div class="micro" id="altLabel">Altitude</div><div id="alt"></div></div></footer>`
 const thumb=new Map()
 function setImages(parent){
  for(let item of parent.querySelectorAll('[data-map]')){
   const key=item.dataset.map
   if(key.startsWith('disc'))item.classList.add('art')
   if(!thumb.has(key)){
    let url=assets[key]
    if(url.startsWith('data:')){
     let raw=atob(url.split(',')[1]),data=new Uint8Array(raw.length);for(let i=0;i<data.length;i++)data[i]=raw.charCodeAt(i)
     url=URL.createObjectURL(new Blob([data],{type:url.slice(5,url.indexOf(';'))}))
    }
    thumb.set(key,url)
   }
   item.style.backgroundImage='url("'+thumb.get(key)+'")'
   item.removeAttribute('data-map')
  }
 }
 setImages($('dock'));new MutationObserver(()=>setImages($('panel'))).observe($('panel'),{childList:true,subtree:true})
 for(let id of ['explore','atlas','saved'])$(id).setAttribute('aria-label',id)
 let lastFocus
 function close(){
  $('backdrop').hidden=true;$('panel').innerHTML='';$('query').innerHTML='';s.panel='';lastFocus?.blur();lastFocus=null
 }
 function open(id){
  if(s.panel===id){close();return}
  lastFocus=document.activeElement
  s.panel=id;$('panel').onclick=$('panel').onchange=$('panel').oninput=null;$('backdrop').hidden=false
  $('title').textContent=({search:'Search universe',saved:'Saved destinations',sky:'Night sky & black holes',worlds:'Explore worlds',settings:'View settings',views:'Viewpoints',events:'Planetary events',vents:'Volcanoes',giants:'Giant storms',biomes:'Explore biomes',info:s.o.name,help:'Flight controls',time:'Simulation time',course:'Set course',surface:'Surface map'})[id]
  $('dialog').classList.toggle('wide',id==='search'||id==='saved')
  $('panel').innerHTML='';$('panel').scrollTop=0;$('query').innerHTML='';$('query').hidden=id!=='search'&&id!=='saved'
  $('x').focus()
  if(id==='search'||id==='saved')search(app,id==='saved')
  else if(id==='sky')skyPanel(app)
  else if(id==='views')viewpoints(app)
  else if(id==='events')app.events.panel()
  else if(id==='vents')app.events.vents()
  else if(id==='giants')app.events.giantPanel()
  else if(id==='biomes')biomePanel(app)
  else if(id==='worlds')survey(app)
  else if(id==='course')app.coursePanel()
  else panels(app,id,properties(s.o),restored)
 }
 app.close=close;app.open=open
 $('x').innerHTML=icon('close')
 $('x').onclick=close;$('backdrop').onclick=e=>{if(e.target===$('backdrop'))close()}
 for(let [id,p] of Object.entries({date:'time',rate:'time',settings:'settings',views:'views',info:'info',worlds:'worlds',hintBtn:'help',saved:'saved',searchOpen:'search'}))$(id).onclick=()=>open(p)
 $('home').onclick=()=>{s.date=startDate;s.craft=false;s.spin=false;nav.select(earth)}
 const focus=()=>{s.spin=false;nav.select(s.o)}
 $('focus').onclick=focus
 $('book').onclick=()=>{
  let id=s.o.id,exists=s.saved.includes(id)
  if(exists)s.saved=s.saved.filter(k=>k!==id);else s.saved.unshift(id)
  notify((exists?'Removed ':'Saved ')+s.o.name+(persist()?'':' · this session only'))
  changed()
 }
 $('plus').onclick=()=>nav.zoom(-.74);$('minus').onclick=()=>nav.zoom(.74)
 $('dock').onclick=e=>{let target=e.target.closest('button');if(target)nav.select(lookup(target.dataset.id))}
 initSurfaceMap(app)
 const drawMap=initMap(app)
 function time(rate){
  s.rate=clamp(rate||0,0,speed.length-1)
  if(s.rate)rateNum=s.rate
  $('pause').innerHTML=icon(s.rate?'pause':'play',16)
  $('pause').title=s.rate?'Pause time':'Resume time';$('pause').setAttribute('aria-label',$('pause').title)
  $('rate').textContent=['Paused','1×','1 min/s','1 hour/s','1 day/s','1 week/s','30 days/s'][s.rate]
 }
 app.setRate=time;time(1)
 $('tideReadout').onclick=()=>open('time')
 $('pause').onclick=()=>time(s.rate?0:rateNum);$('slower').onclick=()=>time(s.rate-1);$('faster').onclick=()=>time(s.rate+1)
 function toggleHide(){
  s.hidden=!s.hidden;document.body.classList.toggle('hide',s.hidden);$('return').hidden=!s.hidden
  if(s.hidden)notify('Press H or tap below to show controls')
 }
 $('hide').onclick=$('return').onclick=toggleHide
 let timer
 function reveal(){if(s.hidden){document.body.classList.add('reveal');clearTimeout(timer);timer=setTimeout(()=>document.body.classList.remove('reveal'),1800)}}
 window.addEventListener('pointermove',reveal);window.addEventListener('pointerdown',reveal)
 $('fly').onclick=$('ship').onclick=()=>{
  if(s.map){app.leaveMap();return}
  if(s.flying)app.flight.leave();else app.launch()
 }
 $('showEvents').onclick=()=>open('events')
 $('showBiomes').onclick=()=>open('biomes')
 $('skyView').onclick=()=>open('sky')
 $('showViews').onclick=()=>open('views')
 $('showSurface').onclick=()=>$('surface').click()
 $('surface').onclick=()=>app.surfaceMap?.(s.o)
 $('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notify('Fullscreen unavailable in this browser')}}
 function primary(){
  if(canLand(s.o)){if(s.h<.03*s.o.r)focus();else nav.descend()}
  else if(s.o.gal||s.o.k===7||s.o.k>=3){if(s.h<.55*s.o.r)focus();else s.th=s.o.r*(s.o.gal?.135:s.o.qso?.49:.14)}
 }
 $('action').onclick=primary
 function changed(){
  let o=s.o
  if(!s.jump||s.jump.changed)record(app)
  const host=o.star||o
  const family=host.planets?.length&&o.i==null?[host,...host.planets]:rails
  let key=family[0].id
  if($('dock').dataset.show!==key){$('dock').dataset.show=key;$('dock').querySelector('.rail').innerHTML=family.map(d=>'<button data-id="'+escape(d.id)+'" title="'+escape(d.name)+'" aria-label="'+escape(d.name)+'">'+orb(d)+'<em>'+escape(d.name)+'</em></button>').join('');setImages($('dock'))}
  $('worlds').classList.toggle('active',!!o.generated)
  let ctx=o.modelHole?o.hostGalaxy.name:host.catalogModel||host.fieldStar?o.star?host.name:'Milky Way':o.generated?(o.nebula?'Generated region':(o.star?.name||o.galaxy.name)+' · '+((o.star||o).index+1).toLocaleString('en-US')):o.star?o.host:o.parent?solar[o.parent].name+' system':o.hole?(o.hole===1?'Milky Way core':'Messier 87 core'):o.qso?'Deep universe':o.gal?o.label||'Local group':o.i!==undefined?'Solar system':o.con||'Milky Way'
  $('context').textContent=ctx
  $('name').textContent=o.name
  $('name').className=o.name.length>=11?'long':o.name.length>=7?'medium':''
  $('kind').textContent=o.kind+(o.modelHole?' · Simulated':o.catalogModel&&!o.star?' · Catalog star':o.generated?' · Generated':o.star||o.gal||o.qso||(!o.map&&o.i!==undefined)?' · Illustrated':'')
  $('specs').innerHTML=properties(o).map(a=>row(...a)).join('')
  $('ship').classList.toggle('active',!!s.flying&&!s.map)
  $('showSurface').hidden=$('surface').hidden=s.map||!app.canSurvey?.(o)
  document.body.classList.toggle('flying',!!s.flying)
  $('ship').disabled=!!s.map
  $('book').classList.toggle('active',s.saved.includes(o.id))
  $('book').title=s.saved.includes(o.id)?'Remove from saved':'Save destination'
  $('book').setAttribute('aria-label',$('book').title)
  $('mapScales').hidden=!s.map
  document.body.classList.toggle('map',!!s.map);document.body.classList.toggle('pilot',!!s.flying)
  $('atlas').classList.toggle('active',!!s.map);$('explore').classList.toggle('active',!s.map&&!o.generated)
  for(let b of $('dock').querySelectorAll('button'))b.classList.toggle('active',o.id===b.dataset.id)
  lastUpdate=-1;was=''
 }
 app.changed=changed
 const drawPilot=initFlightHUD(app)
 changed()
 app.shortcut=e=>{
  if(e.code==='Escape'){
   if(s.panel)close()
   else if(s.hidden)toggleHide()
   else if(s.dive||s.jump)nav.stop()
   else if(s.map)app.leaveMap()
   else if(s.flying){if(s.pilot.route||s.pilot.land)app.flight.brake();else app.flight.leave()}
   else if(s.free||s.craft){s.free=s.craft=false;s.look=s.heading=0;changed()}
   return true
  }
  if(s.panel||e.repeat)return false
  let k=e.key.toLowerCase()
  if(k==='k'&&!$('surface').hidden){$('surface').click();return true}
  if(s.flying&&app.flight.toggle(k)){e.preventDefault();return true}
  const fn=({'1':()=>open('events'),'2':()=>open('vents'),'3':()=>open('giants'),'4':()=>open('sky'),y:()=>app.quake(),i:app.photo,'/':()=>open('search'),'?':()=>open('help'),n:()=>open('biomes'),p:()=>open('views'),g:()=>open('worlds'),m:()=>$('atlas').click(),b:()=>$('book').click(),h:toggleHide,v:()=>$('ship').click(),r:()=>s.map?app.atlasUI.refit():focus(),' ':()=>time(s.rate?0:rateNum),f:()=>{
   s.free=!s.free;s.look=s.heading=0;notify(s.free?'Free look · Drag to aim, WASD to move, Q / E for height':'Orbit camera')
  },l:()=>{s.labels=!s.labels;notify('Labels '+(s.labels?'on':'off'))}})[k]
  if(!fn)return false
  e.preventDefault();fn();return true
 }
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&s.panel&&e.target.tagName==='INPUT'){e.preventDefault();close()}})
 return v=>{
  const near=s.h<s.o.r*.55&&!s.o.gal&&!s.o.qso
  document.body.classList.toggle('near',near)
  const jump=s.jump;let fade=jump&&!jump.route?Math.max(0,1-Math.abs(jump.t-.42)*2.51):0
  $('veil').style.opacity=fade*fade
  const transfer=jump?.route
  $('transfer').hidden=!transfer
  if(transfer){$('transfer').firstElementChild.textContent=transfer.from.name+'   →   '+transfer.to.name;$('transfer').lastElementChild.style.transform='scaleX('+jump.t+')'}
  document.body.classList.toggle('travelling',!!transfer)
  drawMap?.(v);drawPilot(v)
  if(lastUpdate>0&&performance.now()-lastUpdate<80)return
  lastUpdate=performance.now()
  let o=s.o,desc=canLand(o),low=s.h<(desc?.03:.55)*o.r
  let title=low?(o.gal||o.qso?'Overview':'To orbit'):desc?'Descend':o.gal?'Fly inside':'Approach'
  if(was!==title){was=title;$('action').innerHTML=icon(low?'up':desc?'down':'arrow',17)+title}
  $('date').textContent=dateLabel()
  const climate=$('climate')
  const giant=v.giantTracks?.length&&s.h<o.r*.5&&!s.map?v.giantTracks.find(t=>t.normal.dot(v.eye) / v.eye.length()>Math.cos(1.52*t.radius/o.r)):null
  climate.hidden=!giant&&(!v.climate||s.h>=15||s.map)
  if(giant)climate.textContent=giant.name+(v.giantWeather?'   ·   Wind '+Math.round(v.giantWeather.wind)+' m/s':'')+'   ·   Peak '+Math.round(giant.wind)+' m/s'
  else if(!climate.hidden){
   const c=v.climate,weather=v.forecast?.storm&&v.forecast.strength>.19?'Cyclone '+v.forecast.storm.name:c.precipitation>.2&&v.clouds?(c.temp<1?'Snow':'Rain'):c.cloud>.62&&v.clouds?'Overcast':c.humidity>.85?'Humid':''
   climate.textContent=c.biome+'   ·   '+Math.round(c.temp)+' °C   ·   '+Math.round(c.wind)+' m/s wind'+(weather?'   ·   '+weather:'')+(v.storm?.kind==='cyclone'&&c.gust?'   ·   Gusts '+Math.round(c.gust)+' m/s':'')+(v.current?'   ·   '+v.current.speed.toFixed(1)+' m/s current':'')+(v.marsh?.water?'   ·   Water depth '+v.marsh.depth.toFixed(2)+' m':v.seaState&&c.water?'   ·   Waves '+v.seaState.significant.toFixed(1)+' m':'')
  }
  $('preparing').hidden=!v.preparing
  const tidal=$('tideReadout');tidal.hidden=!(o.k===1&&s.h<40&&!s.map&&v.water?.peak)
  if(!tidal.hidden){let w=v.water;tidal.textContent='Tide '+(w.level>=0?'+':'')+w.level.toFixed(2)+' m'+(w.moon?'  ·  '+w.moon.name+' '+Math.round(100*w.illumination)+'% lit':'')}
  let dist=s.map&&!o.gal?s.h+o.r:s.h
  $('altLabel').textContent=s.map?'Map distance':o.hole?'Core distance':o.qso?'Illustrative scale':o.gal?'Core distance':o.k>=3&&o.k!==6?'Above limb':'Altitude'
  $('alt').innerHTML=(o.qso&&!o.hole?num(s.h/o.r,2)+' units':format(dist)).replace(/ (\w+)$/,' <small>$1</small>')
  $('altLabel').title=''
  if(o.gal&&!o.nebula&&s.worlds&&s.h<o.r*12&&s.labels)$('altLabel').textContent=s.map?'Map · generated stars':'Core distance · generated stars'
  if(s.map&&s.o.planets){$('altLabel').textContent=(s.o.generated?'Generated · ':'Model · ')+s.o.name;$('altLabel').title=s.o.generated?'Modeled Keplerian paths':'Circular orbits with illustrative phases'}
  if($('fps'))$('fps').textContent=(s.fps||'…')+' fps · '+app.canvas.width+' × '+app.canvas.height
 }
}
