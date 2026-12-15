import {sitesFor,ventNotes,ventView} from './ventviews.js'
import {giantTracks,giantView} from './giant.js'
import {nearestVolcano} from './volcano.js'
import {lookup} from './expedition.js'
import {rad,clamp} from './catalog.js'
import {startDate} from './nav.js'
import {icon} from './icon.js'
const $=id=>document.getElementById(id)
const pelara='u1:mw:0:2',vey='u1:mw:0:0'
const fade=(a,b,x)=>{let f=clamp((x-a)/(b-a),0,1);return f*f*(3-2*f)}
export const events={
 eruption:{name:'Volcanic eruption',duration:54,where:'Vey · Southern flank',hue:'#ff8851',description:'Lava fountains, ash and gravity-driven flows',radius:800},
 cyclone:{name:'Tropical cyclone',duration:58,where:'Pelara · Open ocean',hue:'#71b6d9',description:'Eyewall winds, lightning and a calm eye',radius:185,site:[-178,-14,.014,.14,1.76]},
 dust:{name:'Dust storm',duration:42,where:'Pelara · Dune sea',hue:'#e3af76',description:'An advancing wall of windblown sediment',radius:18,site:[-146.4,-27.18,.011,.1,1.73]},
 blizzard:{name:'Blizzard',duration:44,where:'Pelara · High ice field',hue:'#c4dae7',description:'Wind, spindrift and whiteout conditions',radius:24,site:[-147.84,-61.84,.048,.045,-2.09]},
 rain:{name:'Heavy rain',duration:48,where:'Pelara · Grassland',hue:'#78bbb1',description:'Raindrop impacts and saturating soil',radius:10,site:[-151.2,-27.91,.0016,-.18,.09]},
 mudslide:{name:'Debris flow',duration:48,where:'Pelara · Mountain slope',hue:'#be8967',description:'Saturated soil and entrained debris',radius:4,site:[-102.48,-30.33,.014,.155,-1.07]},
 quake:{name:'Earthquake',duration:0,where:'Pelara · Forest',hue:'#c5bb99',description:'Seismic waves and a live seismogram',site:[-160.2,-28.2,.002,.085,0]}
}
export function localEvents(o,c,h){
 if(!o||o.gal||o.qso||![0,1,2,6].includes(o.k))return []
 let available=[]
 if(o.k===2&&(o.eq||o.temp)>1100)available.push('eruption')
 if(h<3&&c&&o.air&&o.pressure!==0){
  if((c.desert>.22||o.k===2)&&c.temp<250)available.push('dust')
  if(o.k===1&&c.temp<6)available.push('blizzard')
  if(o.k===1&&c.temp>=1)available.push('rain')
  if(o.k===1&&c.water&&c.temp>16&&c.biomeId!=='freshwater')available.push('cyclone')
 }
 if(h<1)available.push('quake')
 return available
}
export function eventPower(kind,t,duration){
 const life=clamp(t/duration,0,1)
 if(kind==='rain'||kind==='mudslide')return (.22+.78*fade(0,.21,life))*(1-fade(.73,1,life))
 return 1
}
export function eruptionSite(o,center){
 const v=nearestVolcano(o,center)
 if(!v)return null
 // Preserve viewing angle at small flank vents on moons with weaker relief.
 const size=v.scale*Math.min(1,.0024*o.r),offset=Math.min(.13,28*size/o.r)
 const sign=v.b< -1.32?-1:1
 return {vent:v,coords:{a:v.a,b:v.b-sign*offset,h:11.6*size,look:.027,heading:sign===1?0:Math.PI}}
}
export function createEvents(app){
 const s=app.state,bar=document.createElement('section')
 bar.id='eventBar';bar.hidden=true
 bar.innerHTML='<div><button id="eventMore" title="Choose another event"></button><small></small><button id="eventPlay" title="Pause event"></button><button id="eventEnd" title="End event" aria-label="End event">'+icon('close',14)+'</button></div><input type="range" min="0" max="1000" step="1" value="0" aria-label="Event timeline">'
 $('hud').appendChild(bar)
 const time=bar.querySelector('small'),scrub=bar.querySelector('input'),play=$('eventPlay')
 let live=null,tick=-1,waiting=false
 function stop(){
  if(live?.cloudOverride)s.clouds=false
  live=null;s.event=null;bar.hidden=true;waiting=false
 }
 function pause(hold){
   if(!live)return
   live.paused=hold
   play.title=hold?'Resume event':'Pause event'
   play.setAttribute('aria-label',play.title)
   play.innerHTML=icon(hold?'play':'pause',13)
 }
 $('eventEnd').onclick=stop
 $('eventMore').onclick=()=>app.open(live?.kind==='eruption'?'vents':'events')
 play.onclick=()=>{if(live){if(live.age>=live.duration)live.age=0;pause(!live.paused)}}
 scrub.oninput=()=>{if(live){live.age=live.duration*Number(scrub.value)*.001;tick=-1;pause(true)}}
 scrub.onchange=()=>scrub.blur()
 function begin(kind,here=false,visit=null){
   stop()
   const def=events[kind]
   if(!def)return
   const o=visit?.o||(here?s.o:lookup(kind==='eruption'?vey:pelara))
   const eruption=kind==='eruption'?(visit||eruptionSite(o,here?s.last?.eye:undefined)):null
   if(kind==='eruption'&&!eruption)return
   const [a,b,h,look,heading]=def.site||[]
   const coords=eruption?.coords||(here?{a:s.a,b:s.b,heading:s.heading,h:s.h,look:s.look}:{a:a*rad,b:b*rad,h,look,heading})
   app.close()
   if(!here||eruption){
    s.spin=false;s.craft=false
    if(!here)s.date=startDate
    app.setRate(1)
    app.nav.select(o,coords)
   }else if(!s.rate)app.setRate(1)
   if(s.quakeActive)app.quake()
   live={...coords,...eruption?.vent,kind,age:0,duration:def.duration,strength:1,world:o.id,origin:{a:coords.a,b:coords.b,heading:coords.heading},cloudOverride:kind!=='eruption'&&kind!=='quake'&&!s.clouds}
   if(live.cloudOverride)s.clouds=true
   waiting=!!s.jump
   s.event=live
   $('eventMore').textContent=eruption?.vent?.type||def.name
   bar.style.setProperty('--accent',def.hue)
   pause(false);tick=-1
 }
 function visitVent(o,vent,mode,erupt=false){
   if(!vent)return
   const coords=ventView(o,vent,mode)
   if(erupt){begin('eruption',false,{o,vent,coords});return}
   stop();app.close()
   s.spin=false;s.craft=false;s.date=startDate
   app.setRate(1)
   app.nav.select(o,coords)
 }
 function vents(){
   const local=s.o?.k===2&&(s.o.eq||s.o.temp)>1100
   const o=local?s.o:lookup(vey),p=$('panel')
   const ref=local&&!s.jump&&!s.map&&s.h<140&&s.o.id!==vey?s.last?.eye:undefined
   const sites=sitesFor(o,ref)
   let mode='rim',erupt=false
   const buttons=[['rim','Lava lake'],['flow','Flow bank'],['summit','Crater'],['full','Flank']]
   p.innerHTML='<div class="ventSelect"><div><b>'+o.name+'</b><span>Volcanic field</span></div><label><input id="eruptionOn" type="checkbox"> Start eruption</label></div>'+
     '<div class="ventTabs">'+buttons.map(([k,v])=>'<button class="small" data-look="'+k+'" aria-pressed="'+(mode===k)+'">'+v+'</button>').join('')+'</div>'+
     '<div class="ventRows">'+[4,2,3,0,1].map(i=>{
       const v=sites[i]
       if(!v)return ''
       return '<button class="ventRow" data-site="'+i+'"><i data-map="vent'+v.family+'"></i><div><strong>'+v.type+'</strong><span>'+ventNotes[v.family]+'</span></div>'+icon('right',15)+'</button>'
     }).join('')+'</div><p>Choose a vantage point, then a vent. Turn on Start eruption to watch the active phase with playback controls. The preview images show Vey.</p>'
   $('eruptionOn').onchange=e=>{erupt=e.target.checked}
   p.onclick=e=>{
     const b=e.target.closest('button')
     if(!b)return
     if(b.dataset.look){
       mode=b.dataset.look
       p.querySelectorAll('[data-look]').forEach(k=>k.setAttribute('aria-pressed',k===b))
     }else if(b.dataset.site!=null)visitVent(o,sites[+b.dataset.site],mode,erupt)
   }
 }
 function giantSite(o,index,level,lighting=false){
   const t=giantTracks(o,s.last?.skyTime||0)[index]
   if(!t)return
   stop();app.close()
   if(lighting)s.date=o.i===6?Date.UTC(2017,4,25):o.i===8?Date.UTC(2026,4,17,22,24):startDate
   s.spin=false;s.craft=false;s.clouds=true
   if(!s.rate||lighting)app.setRate(1)
   app.nav.select(o,giantView(o,t,level))
 }
 function giantPanel(){
   const p=$('panel'),o=s.o
   const local=giantTracks(o,s.last?.skyTime||0)
   const rows=(o,tracks,home)=>tracks.map((t,i)=>'<div class="stormTrack"><b>'+t.name+'</b><span>'+Math.round(t.wind)+' m/s</span><small>'+o.name+' &nbsp; · &nbsp; '+Math.round(t.radius*2).toLocaleString('en-US')+' km across</small><div data-body="'+o.id+'" data-cell="'+i+'" data-home="'+home+'"><button class="small" data-level="orbit">From orbit</button><button class="small" data-level="eye">Centre</button><button class="small" data-level="wall">Wind band</button></div></div>').join('')
   p.innerHTML=(local.length?'<h3>Storms on '+o.name+'</h3>'+rows(o,local,0):'')+
      '<h3>Giant planets</h3><p>Simulated winds peak around the storm centre. Explore the cloud deck from above or fly into the wind band.</p>'+
      [5,6,8,7].filter(i=>o.id!=='s'+i).map(i=>{const g=lookup('s'+i);return rows(g,giantTracks(g).slice(0,1),1)}).join('')+
      '<p>Storm locations and speeds are illustrative. The Solar System views use dates chosen for daylight.</p>'
   p.onclick=e=>{
     const btn=e.target.closest('button[data-level]')
     if(btn){const d=btn.parentElement.dataset;giantSite(lookup(d.body),+d.cell,btn.dataset.level,!!+d.home)}
   }
 }
 function chase(index,level){
   const t=s.last?.tracks?.[index]
   if(!t)return
   stop();app.close()
   s.spin=false;s.clouds=true;s.craft=false
   if(!s.rate)app.setRate(1)
   const wall=level==='wall',orbit=level==='orbit'
   const a=t.a+(wall?(t.rmw||.082*t.radius)/(s.o.r*Math.max(.12,Math.cos(t.b))):0)
   const h=orbit?Math.max(t.radius*2.45,s.o.r*.15):wall?.012:.024
   app.nav.select(s.o,{a,b:t.b,h,look:orbit?-.04:wall?.132:.182,heading:orbit?0:-Math.PI*.5})
 }
 function panel(){
   const def=events,p=$('panel')
   const local=s.map||s.jump?[]:localEvents(s.o,s.last?.climate,s.h)
   const btn=k=>'<button data-here="'+k+'" class="small">'+(k==='eruption'?'Nearest vent':def[k].name)+'</button>'
   const tracks=s.jump||s.map?[]:s.last?.tracks||[]
   const monitor=tracks.length?'<h3>Tracked storms on '+s.o.name+'</h3><p>These storms travel over warm water. View one from above or drop into its eye or eyewall.</p>'+
    tracks.map((t,i)=>'<div class="stormTrack"><b>Cyclone '+t.name+'</b><span>'+Math.round(t.radius*2).toLocaleString('en-US')+' km · '+Math.round(t.peakWind||0)+' m/s</span><div data-track="'+i+'"><button class="small" data-level="orbit">From orbit</button><button class="small" data-level="eye">Eye</button><button class="small" data-level="wall">Eyewall</button></div></div>').join(''):''
   p.innerHTML='<div class="localEvents"><button class="small" data-open="vents">Volcanoes '+icon('right',13)+'</button><button class="small" data-open="giants">Giant storms '+icon('right',13)+'</button></div>'+monitor+
    '<label class="field">World motion<select id="weatherSpeed">'+['Cinematic','Time lapse','Real time'].map(k=>'<option '+(s.motion===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label><p>Time lapse speeds up cloud travel and glacier flow. The simulation clock controls pause and planetary rotation.</p>'+
    (local.length?'<h3>On this world</h3><div class="localEvents">'+local.map(btn).join('')+'</div>':'')+
    '<h3>Field sites</h3><p>Choose a site to watch a simulated event. You can scrub through the sequence or fly while it unfolds.</p>'+
    Object.entries(def).map(([kind,item])=>'<button class="eventSite" data-event="'+kind+'" style="--accent:'+item.hue+'"><div><strong>'+item.name+'</strong><small>'+item.where+'</small><span>'+item.description+'</span></div><em>'+(item.duration?item.duration+' s':'Live')+'</em>'+icon('right',15)+'</button>').join('')+
    '<p>Events use compressed time. Lightning effects follow Reduce motion in View settings. These simulations do not represent live conditions.</p>'
   $('weatherSpeed').onchange=e=>{s.motion=e.target.value;if(!s.rate)app.setRate(1);app.persist()}
   p.onclick=e=>{
    let b=e.target.closest('button')
    if(b?.dataset.open){app.open(b.dataset.open);return}
    if(b?.dataset.level){chase(+b.parentElement.dataset.track,b.dataset.level);return}
    if(b?.dataset.event)begin(b.dataset.event)
    if(b?.dataset.here)begin(b.dataset.here,true)
   }
 }
 app.events={begin,stop,panel,chase,vents,visitVent,giantPanel,giantSite}
 return v=>{
   if(!live)return
   if(waiting&&s.jump)return
   if(waiting)waiting=false
   if(s.map||v.obj.id!==live.world||s.jump||s.pilot?.route){stop();return}
   if(!app.view.terrainReady||v.preparing)return
   if(live.kind==='quake'){stop();app.quake();return}
   if(!live.paused&&!s.panel&&s.rate&&!document.hidden)live.age+=Math.min(.067,v.dt||0)
   if(live.age>live.duration){stop();return}
   const n=v.eye.clone().normalize()
   const cos=Math.cos(live.b)
   const dot=n.x*cos*Math.cos(live.a)+n.y*Math.sin(live.b)+n.z*cos*Math.sin(live.a)
   const d=Math.acos(clamp(dot,-1,1))*v.obj.r
   const radius=events[live.kind].radius
   live.strength=1-fade(radius*.6,radius,d)
   if(live.strength>.001)v.event=live
   bar.hidden=s.hidden
   if(tick<0||Math.abs(live.age-tick)>.06){
    const t=live.age
    time.textContent=Math.floor(t)+' / '+live.duration+' s'
    scrub.value=Math.round(1000*t/live.duration)
    tick=t
   }
 }
}
