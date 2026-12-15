import {all,earth,solar,galaxies,LY,AU,milky,clamp,kelvin,hash,clean,archiveLink} from './catalog.js'
import {generatedById,systemFor,catalogDisk} from './generate.js'
import {fieldSystem} from './fieldstars.js'
import {darkSite} from './darksites.js'
import {icon} from './icon.js'

const MAX_SYSTEMS=12
let pool=new Map()
function remember(host){
 if(pool.has(host.id))pool.delete(host.id)
 pool.set(host.id,host)
 while(pool.size>MAX_SYSTEMS)pool.delete(pool.keys().next().value)
 return host
}
export function system(galaxy,index){
 const address='u1:'+galaxy.id+':'+index
 return remember(pool.get(address)||systemFor(galaxy,index))
}
export function mist(galaxy,number=1){
 const host=system(galaxy,number-1)
 const name=galaxy===milky&&number===1?'Aurelia':host.name+' Veil'
 return {name,kind:'Emission nebula',generated:true,nebula:true,gal:true,galaxy,seed:number,pos:host.pos.clone(),dist:host.dist,hub:'Ionized gas',ratio:.65,id:'cloud:'+galaxy.id+':'+number,category:'Generated nebulae',r:(12+number%21)*LY,index:number-1}
}
// Hydrate a selected catalogue star only. The base star used by the
// picker and search remains immutable and retains all of its aliases.
export function ensureSystem(o){
 if(!o||o.k!==7||o.planets||!/^h\d+$/.test(o.id))return o
 const cached=pool.get(o.id)
 if(cached){
  if(o.slot!=null)cached.slot=o.slot
  return remember(cached)
 }
 const link=archiveLink(o)
 if(link){
   const host=link.host
   return remember({...o,archiveHost:host,matchByPosition:link.score>=0,planets:host.planets,
    pos:host.pos,dist:host.dist,stellarMass:host.stellarMass})
 }
 return remember(catalogDisk(o))
}
export function lookup(id){
 if(all.has(id))return ensureSystem(all.get(id))
 if(typeof id!=='string')return
 const bits=id.split(':')
 if(bits[0]==='lens')return darkSite(all.get(bits[1]),Number(bits[2]),id)
 if(bits[0]==='s1'){
   if(bits.length<6||bits.length>8)return
   const key=bits.slice(0,6).join(':')
   const star=pool.get(key)||fieldSystem(key)
   if(!star)return
   return remember(star).bodies.find(o=>o.id===id)
 }
 if(bits[0]==='c1'){
   if(!/^c1:h\d+:\d(?::\d)?$/.test(id))return
   const host=ensureSystem(all.get(bits[1]))
   if(!host?.catalogModel)return
   const planet=host.planets[+bits[2]]
   return bits.length===3?planet:planet?.moons[+bits[3]]
 }
 if(bits[0]==='cloud'&&all.get(bits[1])?.gal&&Number.isSafeInteger(+bits[2])&&+bits[2]>0)return mist(all.get(bits[1]),+bits[2])
 const host=pool.get(bits.slice(0,3).join(':'))
 if(host)return host.bodies.find(o=>o.id===id)
 let obj=generatedById(id)
 if(obj)remember(obj.star||obj)
 return obj
}
export function visitedList(s){
 let selected=new Map()
 for(const o of system(milky,0).bodies)selected.set(o.id,o)
 const neb=mist(milky,1);selected.set(neb.id,neb)
 for(let id of [...s.saved,...s.log.slice(0,80)])if(id.startsWith('u1:')||id.startsWith('cloud:')||id.startsWith('c1:')||id.startsWith('s1:')||id.startsWith('lens:')){
   let o=lookup(id);if(o)selected.set(o.id,o)
 }
 if(s.o.generated&&!s.o.nebula)for(let o of (s.o.star||s.o).bodies)if(!all.has(o.id))selected.set(o.id,o)
 for(let o of selected.values())o.key=clean(o.name+' '+o.id+' '+o.kind+' '+(o.host||''))
 return [...selected.values()]
}
export function miniature(o){
 if(o.id==='u1:mw:0'||o.id.startsWith('u1:mw:0:')){
   return '<i class="orb '+(o.rings?'s6 ':'')+(o.k===7?'s0':'')+'" data-map="disc'+o.name+'"></i>'
 }
 const color='#'+(o.tint||0xb69474).toString(16).padStart(6,'0')
 const giant=o.k===3||o.k===4
 const pattern=o.k===1?'radial-gradient(ellipse 49% 40% at 30% 40%,#91ad74 27%,transparent 44%),radial-gradient(ellipse 38% 52% at 70% 60%,#90ac74 24%,transparent 41%),linear-gradient(160deg,#b7e3fc,#305485 58%,#437ec3)':giant?'repeating-linear-gradient(7deg,#fff4 0,#fff0 10%,#0002 19%,#ffffff20 22%)':o.k===7?'radial-gradient(circle at 41% 40%,#fff9d6,#f6b969)':o.k===2&&o.eq>1100?'radial-gradient(ellipse at 40% 30%,#ffb04e,#d63a0e 47%,#4f2414)':'radial-gradient(ellipse at 32% 30%,#fff5,transparent 60%),linear-gradient(25deg,#0001,#0003,#ffffff1a)'
 return '<i class="orb '+(o.rings?'s6 ':'')+(o.k===7?'s0':'')+'" style="background-color:'+color+';background-image:'+pattern+'"></i>'
}
export function details(o){
 const fmt=(n,d=1)=>Number(n).toLocaleString('en-US',{maximumFractionDigits:d})
 if(o.nebula)return [['Galaxy',o.galaxy.name],['Model radius',fmt(o.r/LY)+' ly'],['Region',String(o.seed)]]
 if(o.k===7)return [['Spectral type',o.spec],['Temperature',fmt(o.temp,0)+' K'],['Planets',o.planets.length]]
 return [['Mean radius',fmt(o.r,0)+' km'],['Gravity',fmt(o.g,2)+' m/s²'],[o.k===3||o.k===4?'Cloud temperature':'Temperature',fmt(o.temp,0)+' K']]
}
export function record(app){
 let {state:s}=app,o=s.o
 if(!o.generated)return
 let host=o.star||o
 if(!o.nebula)remember(host)
 if(s.log[0]!==o.id){
   s.log=[o.id,...s.log.filter(id=>id!==o.id)].slice(0,220)
   app.persist?.()
 }
}
export function survey(app,id){
 const panel=document.getElementById('panel'),s=app.state,esc=app.escape
 const here=s.o.i!=null?solar[0]:s.o.star||s.o
 const catalog=here.fieldStar?(here.planets?here:lookup(here.id)):
  here.k===7&&(!here.generated||here.catalogModel)?ensureSystem(here):null
 let galaxy=s.o.hostGalaxy||s.o.galaxy||here.galaxy||(s.o.gal?s.o:milky)
 let current=s.o.generated&&!catalog&&Number.isSafeInteger(here.index)?here.index:0
 let mode=id==='log'?'log':catalog?'catalog':'system'
 let currentHost
 function visit(o){
  if(!o)return
  app.close()
  s.worlds=true
  app.nav.select(o)
 }
 const hostName=g=>g===milky?'Milky Way':g.name
 const planets=star=>star===solar[0]?solar.slice(1,9):star.planets||[]
 const moons=p=>p.i>0?solar.filter(b=>b.parent===p.i):p.moons||[]
 const count=(n,noun)=>n+' '+noun+(n===1?'':'s')
 const au=n=>Number(n.toPrecision(3))+' AU'
 const row=(o,n,depth=false)=>{
  const satellites=moons(o).length
  let note=o.kind+(o.k===7?' · '+count(planets(o).length,'planet'):satellites?' · '+count(satellites,'moon'):'')
  let value=''
  if(o.nebula)value=app.format(o.r*2)
  else if(o.i>0){
   const distance=o.pos?.distanceTo(solar[o.parent].pos)
   if(distance)value=o.parent?app.format(distance):au(distance/AU)
  }else if(o.k===7)value=o.spec||''
  else if(o.axis>0)value=(o.modeledOrbit?'Model · ':o.estimatedAxis?'≈ ':'')+(o.primary?app.format(o.axis*AU):au(o.axis))
  return '<button data-path="'+esc(o.id)+'" class="result '+(depth?'moonRow':'')+(s.o.id===o.id?' active':'')+'">'+app.orb(o)+'<div>'+esc(o.name)+'<small>'+esc(note)+'</small></div><aside>'+esc(value||'')+'</aside>'+icon('right',15)+'</button>'
 }
 function systemRows(host){
  const list=planets(host)
  const map=host===solar[0]||list.some(o=>o.axis>0)
  let html='<div class="field"><b>'+esc(host===solar[0]?'Solar System':host.name+' system')+'</b>'+(map?'<button data-cmd="map" class="small">'+icon('orbit',16)+'Orbit map</button>':'')+'</div>'
  html+=row(host)
  for(const p of list){
   html+=row(p)
   for(const m of moons(p))html+=row(m,null,true)
  }
  return html
 }
 function show(){
  const tabs=[...(catalog?[['catalog','Local system']]:[]),['system',catalog?'Generated':'Star systems'],['nebula','Nebulae'],['log','Visit log'+(catalog?'':' · '+s.log.length)]]
  let page='<div class="tabs surveyTabs">'+tabs.map(([k,title])=>'<button data-cmd="'+k+'" class="'+(mode===k?'active':'')+'">'+title+'</button>').join('')+'</div>'
  if(mode==='catalog'){
    currentHost=catalog.archiveHost||catalog
    page+=catalog===solar[0]?'<h3>Solar System · Known bodies</h3><p>Visit a planet or one of its modeled moons. Distances are measured from the parent body.</p>':
      catalog.fieldStar?'<h3>'+esc(hostName(galaxy))+' · Generated system</h3><p>This star and its planets are fictional. Save any destination to return to the same system.</p>':
      catalog.catalogModel?'<h3>Catalog star · Generated planets</h3><p>This star has no planetary system listed in Astra’s catalog. Its fictional planets and moons return on every visit.</p>':
      '<h3>Catalog star · Archive planets</h3><p>Planets from the NASA Exoplanet Archive.'+(catalog.archiveHost?' '+(catalog.matchByPosition?'Approximate positional match to ':'Matched to ')+esc(currentHost.name)+'.':'')+(planets(catalog).some(p=>p.estimatedAxis&&!p.modeledOrbit)?' The ≈ symbol marks an estimated orbit size.':'')+(planets(catalog).some(p=>p.modeledOrbit)?' Model orbits are fictional.':'')+'</p>'
    page+=systemRows(catalog)
  }else if(mode==='climates'){
    page+='<h3>Planetary climates</h3><p>Visit a generated world to see how temperature, pressure and starlight shape its appearance. Open its information panel for the model estimates.</p>'
    const sites=[
     ['3:4','Water and ice scatter light above a ringed giant.'],
     ['13:2','The same hemisphere always faces the star. Warm air rises beneath the permanent sun.'],
     ['0:0','Molten rock lights up fractures in the night hemisphere.'],
     ['109:6:1','An amber haze hangs over a cold moon with methane clouds.'],
     ['3:3','A dense atmosphere traps heat below bright acid clouds.'],
     ['0:6','Volatile frost coats a world far from its star.'],
     ['0:3:1','Fractures and mineral deposits color an icy moon.'],
     ['15:0','A clear upper atmosphere exposes deeper, darker layers.'],
     ['47:0','Hot gas absorbs visible starlight above a deep cloud layer.'],
     ['295:0','Extreme temperatures allow rock vapor to condense into clouds.']
    ]
    for(const [address,note] of sites){
      const o=lookup('u1:mw:'+address)
      page+='<button class="worldStudy" data-path="'+esc(o.id)+'"><i data-map="field'+address.replaceAll(':','-')+'"></i><div><strong>'+esc(o.name)+'</strong> <em>'+Math.round(o.temp)+' K</em><small>'+esc(o.world.regime)+'</small><span>'+esc(note)+'</span></div>'+icon('right',15)+'</button>'
    }
    page+='<button class="small" data-cmd="system">Back to star systems</button>'
  }else if(mode==='log'){
    page+='<h3>Recent generated destinations</h3>'
    if(!s.log.length)page+='<p>Explore a generated world to start your log. Your latest 220 discoveries will appear here.</p>'
    page+=s.log.map(lookup).filter(Boolean).map(o=>row(o)).join('')
  }else{
    if(mode==='system')page+='<button class="studyLink" data-cmd="climates">'+icon('globe',18)+'Explore planetary climates'+icon('right',15)+'</button>'
    page+='<h3>Generated region</h3><div class="course"><button class="small" data-cmd="galaxy">'+icon('atlas',18)+esc(hostName(galaxy))+'</button><button class="small" data-cmd="nextGalaxy" title="Another galaxy">'+icon('right',15)+'</button></div>'
    page+='<form id="address"><button type="button" class="small" data-cmd="back" aria-label="Previous system">'+icon('left',16)+'</button><label>System<input aria-label="System number" required type="number" name="index" min="1" max="100000000000" value="'+(current+1)+'"></label><button type="submit" class="small">Go</button><button type="button" class="small" data-cmd="next" aria-label="Next system">'+icon('right',16)+'</button><button type="button" class="small" data-cmd="random">Random</button></form>'
    if(mode==='nebula'){
     page+='<p>Jump inside a modeled stellar nursery. Scroll to pass through the gas, or drag to orbit it.</p>'
     for(let n=1;n<=8;n++)page+=row(mist(galaxy,(current+n-1)%1e11+1))
    }else{
     currentHost=system(galaxy,current)
     page+=systemRows(currentHost)
    }
    page+='<p>These are fictional systems. The galaxy and system number always produce the same worlds.</p>'
  }
  panel.innerHTML=page;panel.scrollTop=0
  let form=document.getElementById('address')
  if(form)form.onsubmit=e=>{e.preventDefault();current=Math.min(99999999999,Math.max(0,Number(new FormData(form).get('index'))-1));show()}
 }
 panel.onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  if(b.dataset.path)return visit(lookup(b.dataset.path))
  const c=b.dataset.cmd
  if(c==='galaxy'){s.worlds=true;app.close();app.nav.select(galaxy);return}
  if(c==='nextGalaxy'){galaxy=galaxies[(1+galaxies.indexOf(galaxy))%galaxies.length];current=0}
  else if(c==='map'){s.worlds=true;app.close();app.system(currentHost);return}
  else if(c==='next')current=(current+1)%1e11
  else if(c==='back')current=Math.max(0,current-1)
  else if(c==='random')current=Math.floor(Math.random()*1e11)
  else if(c)mode=c
  else return
  show()
 }
 show()
}
