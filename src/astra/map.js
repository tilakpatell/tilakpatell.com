import {earth,sun,solar,galaxies,stars,milky,quasars,LY,AU,rad,clamp} from './catalog.js'
import {ensureSystem} from './expedition.js'
import {elements} from './elements.js'
import {generatedStar} from './generate.js'
import {icon} from './icon.js'

const $=id=>document.getElementById(id)
const levels=[[-1,'globe','Moons'],[0,'orbit','System'],[1,'star','Stars'],[2,'atlas','Galaxy'],[3,'explore','Galaxies'],[4,'focus','Quasars']]
const planetOf=o=>o.primary||(o.parent?solar[o.parent]:o)
const hostOf=o=>o.i!=null?sun:o.star||(o.planets?o:null)
const planets=o=>o===sun?solar.slice(1,9):o.planets||[]
const moons=o=>o.i>0?solar.filter(b=>b.parent===o.i):o.moons||[]
const axis=o=>o.i!=null?o.i===9?384400:o.axis||(elements[o.i-1]?.[0]||0)*AU:(o.axis||0)*AU
const extent=o=>axis(o)*(1+(o.e||elements[o.i-1]?.[1]||0))
const sep=n=>n.toLocaleString('en-US')
const badge=(o)=>o.qso?'focus':o.gal?'atlas':o.k===7?'star':o.rings||o.i===6?'orbit':'globe'
const mark=(action,i,title)=>'<button data-act="'+action+'" title="'+title+'" aria-label="'+title+'">'+icon(i,17)+'</button>'

export function initMap(app) {
  const {state:s,nav,escape:esc,format}=app
  const bar=$('mapScales')
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label','Atlas scale')
  bar.innerHTML=levels.map(([n,i,t])=>'<button data-level="'+n+'" aria-label="'+t+'">'+icon(i,16)+'<span>'+t+'</span></button>').join('')
  const ui=document.createElement('aside')
  ui.id='skyAtlas'
  ui.setAttribute('aria-label','Universe atlas')
  ui.innerHTML=`
    <button id="atlasBack" data-act="back">${icon('left',16)}<span></span></button>
    <button id="atlasLayers" data-act="layers" aria-expanded="false">${icon('adjust',17)}<span>Layers</span></button>
    <div id="atlasOptions" hidden>${[['labels','Names'],['orbits','Orbit paths'],['worlds','Generated systems']].map(([key,title])=>'<label>'+title+'<input type="checkbox" data-setting="'+key+'"></label>').join('')}</div>
    <section id="atlasIndex">
      <button id="atlasToggle" data-act="index" aria-expanded="true">${icon('list',16)}<span></span>${icon('right',14)}</button>
      <div id="atlasDirectory"><h2></h2><div id="atlasSub"></div><div id="atlasList"></div><div id="atlasLinks"></div></div>
    </section>
    <section id="atlasSelection" aria-live="polite"></section>
    <div id="atlasRule"><span></span><i></i></div>
  `
  $('hud').append(ui)
  const compact=()=>innerWidth<=950||innerHeight<650
  let origin=null,anchor=null,host=sun,planet=earth,galaxy=milky,level=0
  let target=null,rows=[],dirty=true,previous=null,small=compact(),collapsed=small,inner=false,fitScale=1
  const originalFocus=$('focus').onclick
  const readOrigin=()=>({o:s.o,pilot:s.flying?app.flight.snapshot():null,a:s.a,b:s.b,h:s.h,heading:s.heading,look:s.look,free:s.flying?false:s.free,spin:s.spin})
  function context(o){
    if(o.gal&&!o.nebula)galaxy=o
    else if(o.galaxy)galaxy=o.galaxy
    else if(o.i!=null||o.star||o.planets)galaxy=milky
    const h=hostOf(o)
    if(h){
      host=h
      const p=planetOf(o)
      planet=moons(p).length?p:planets(h).find(p=>moons(p).length)||null
    }
  }
  function enter() {
    if(!s.map&&!s.jump?.preset?.map){
      origin=readOrigin()
      host=sun;planet=earth;galaxy=milky;context(s.o)
      collapsed=compact()
    }
    s.spin=false
    $('atlasOptions').hidden=true
    $('atlasLayers').setAttribute('aria-expanded','false')
  }
  function leave(){
    if(!s.map)return
    const restore=origin
    origin=null;anchor=null
    s.spin=!!restore?.spin
    nav.select(restore?.o||earth,restore||undefined,!!restore?.pilot)
    if(restore?.pilot)app.flight.resume(restore.pilot)
  }
  function fitRadius() {
    const margin=clamp(Math.min(innerWidth/(innerHeight*1.08),1)*.63,.26,.66)
    return Math.sqrt(1+1/(margin*Math.tan(s.fov*rad*.5))**2)
  }
  function show(n,subject=null,inside=false) {
    enter()
    level=n;inner=inside
    const fit=fitScale=fitRadius()
    let a=1.46,b=.99,h
    if(n===-1){
      const p=subject?planetOf(subject):planet
      if(!p||!moons(p).length)return show(0,host)
      context(p);anchor=p
      h=Math.max(p.r*11,fit*Math.max(...moons(p).map(extent)))
    } else if(n===0){
      const source=subject?hostOf(subject):host
      context(source||sun);anchor=host
      const orbits=planets(host).map(extent).filter(Boolean)
      const limit=inner?orbits.slice(0,Math.min(4,Math.ceil(orbits.length*.55))):orbits
      h=Math.max(host.r*11,fit*Math.max(0,...limit))
    } else if(n===1) {
      anchor=subject?.k===7&&!subject.generated?subject:sun
      b=.51;h=23*LY
    } else if(n===2) {
      if(subject?.gal&&!subject.nebula)galaxy=subject
      anchor=galaxy;a=1.14;b=-.92
      h=galaxy.r*Math.max(2.6,fit*.92)
    } else {
      anchor=sun;b=.51
      h=(n===3?(inside?17e6:390e6):62e9)*LY
    }
    target=subject||anchor
    if(n>=3&&!subject)target=n===3?milky:(app.lookup('qTON 618')||quasars[0]||milky)
    s.atlasSelection=target.id
    dirty=true
    nav.select(anchor,{map:true,a,b,h})
  }
  function open(n){
    if(n!=null)return show(n)
    const o=s.o
    if(o.hole)show(2,o.hostGalaxy)
    else if(o.qso)show(4,o)
    else if(o.gal)show(2,o.nebula?o.galaxy:o)
    else if(o.primary||o.parent)show(-1,o)
    else if(hostOf(o))show(0,o)
    else show(1,o)
  }
  function resolve(o){
    return o?.generated&&o.bodies?.length===0?app.lookup(o.id):ensureSystem(o)
  }
  function select(o){
    if(!o)return
    target=resolve(o)
    s.atlasSelection=target.id
    if(compact())collapsed=true
    if(hostOf(target)&&target!==host&&level!==-1)context(target)
    if(target.gal&&!target.nebula)galaxy=target
    dirty=true
  }
  function refit(){show(level,level===-1?anchor:level<=2?anchor:null,false)}
  function visit(o){
    if(origin?.pilot){leave();app.flight.course(o)}
    else nav.select(o)
  }
  function activate(o) {
    o=resolve(o)
    if(o.gal){s.worlds=true;show(2,o.nebula?o.galaxy:o)}
    else if(moons(planetOf(o)).length&&level!==-1)show(-1,o)
    else if(hostOf(o))show(0,o)
    else if(o.k===7)show(1,o)
    else visit(o)
  }
  const toggle=()=>{
    const on=$('atlasOptions').hidden
    $('atlasOptions').hidden=!on
    $('atlasLayers').setAttribute('aria-expanded',String(on))
    if(on&&compact())collapsed=true
    dirty=true
  }
  function updateTarget(){
    const o=target
    const info=o.generated?'Generated · '+o.kind:o.hole?o.kind:o.qso?'Quasar · z = '+o.red:
      o.parent?'Moon of '+solar[o.parent].name:o.kind
    const more=o.gal?'Map stars':moons(planetOf(o)).length&&level!==-1?'Show moons':hostOf(o)?'System':o.k===7?'Nearby stars':''
    const saved=s.saved.includes(o.id),saveLabel=saved?'Remove from saved':'Save destination'
    $('atlasSelection').innerHTML='<div class="mapTarget">'+icon(badge(o),25)+'<div><strong>'+esc(o.name)+'</strong><small>'+esc(info)+'</small></div></div>'+
      (more?'<button class="mapDrill" data-act="deeper">'+more+icon('right',13)+'</button>':'')+
      (app.canSurvey?.(o)&&app.surfaceMap?mark('surface','globe','Surface map'):'')+
      '<button class="cta" data-act="visit">'+icon('arrow',16)+(origin?.pilot?'Fly here':'Visit')+'</button>'+
      '<button data-act="save" aria-pressed="'+saved+'" title="'+saveLabel+'" aria-label="'+saveLabel+'">'+icon('save',17)+'</button>'
  }
  function list(){
    const visibility=level, p=anchor
    let title,sub,items,links=''
    const link=(id,i,t)=>'<button data-act="'+id+'">'+icon(i,15)+t+'</button>'
    if(visibility===-1){
      items=[p,...moons(p)];title=p.name
      sub=(items.length-1)+(items.length===2?' mapped moon':' mapped moons')
      links=link('parent','orbit','Full system')
    }else if(visibility===0){
      items=[p,...planets(p)]
      title=p===sun?'Solar System':p.name
      sub=(p.generated?'Generated':p===sun?'Solar System':'Exoplanet archive')+' · '+(items.length-1)+' planets'
      if(p===sun)sub='8 planets · '+(solar.length-9)+' mapped moons'
      if(items.length>5)links+=link('inner',inner?'full':'zoom',inner?'Fit full system':'Inner orbits')
    } else if(visibility===1){
      title='Nearby stars';sub='Stellar neighborhood'
      const familiar=['eProxima Cen b','eTRAPPIST-1 e','h32263','h70666','h90979'].map(app.lookup).filter(Boolean).map(o=>o.star||o)
      const nearest=stars.filter(o=>o.name!==o.label).sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos)).slice(0,8)
      items=[...new Set([p,...nearest,...familiar])].slice(0,12)
    } else if(visibility===2){
      title=p.name;sub=s.worlds?'Generated systems':'Catalog galaxy'
      items=s.worlds?[p,...Array.from({length:10},(_,i)=>generatedStar(p,i))]:[p]
      links=link('other','atlas','Next galaxy')+link('world','star',s.worlds?'All systems':'Enable stars')
    } else if(visibility===3){
      title=inner?'Local galaxies':'Galaxy catalog';sub=sep(galaxies.length)+' mapped galaxies'
      items=[...new Set([milky,...[31,33,51,81,82,87,101,104,32,110].map(n=>galaxies.find(g=>g.m===n)).filter(Boolean)])]
      if(items.length<5)items=galaxies.slice(0,12)
      links=link('inner',inner?'full':'zoom',inner?'Wider survey':'Local galaxies')
    } else {
      title='Quasars';sub=sep(quasars.length)+' catalog sources'
      const landmarks=quasars.filter(o=>o.name==='TON 618'||o.name==='3C 273'||o.red>7)
      items=[...new Set([...landmarks,...quasars.slice(0,10)])].slice(0,12)
    }
    rows=items
    if(visibility!==0||p!==sun)links+=link('solar','orbit','Solar System')
    $('atlasToggle').querySelector('span').textContent=collapsed?title:'Map index'
    $('atlasDirectory').hidden=collapsed
    $('atlasToggle').setAttribute('aria-expanded',String(!collapsed))
    $('atlasDirectory').querySelector('h2').textContent=title
    $('atlasSub').textContent=sub
    $('atlasLinks').innerHTML=links
    $('atlasList').innerHTML=items.map((o,i)=>{
      const measure=o.hole?o.name:o.qso?'z '+Number(o.red).toFixed(2):o===p?'Center':level<=0?(axis(o)?format(axis(o)):'—'):level===2?'№ '+i:format(o.pos.distanceTo(p.pos))
      return '<button data-row="'+i+'" class="'+(o.id===target.id?'active':'')+'" title="'+esc(o.name)+'">'+icon(badge(o),14)+'<span>'+esc(o.name)+'</span><small>'+esc(measure)+'</small></button>'
    }).join('')
  }
  function repaint(){
    $('atlasBack').querySelector('span').textContent='Return to '+(origin?.o||earth).name
    for(const el of bar.children){
      const n=+el.dataset.level
      el.disabled=n===-1&&!planet
      el.classList.toggle('active',n===level)
      el.setAttribute('aria-pressed',String(n===level))
    }
    for(const input of ui.querySelectorAll('[data-setting]'))input.checked=!!s[input.dataset.setting]
    list();updateTarget()
    app.atlasUI.bounds=['atlasIndex','atlasSelection','atlasOptions'].filter(id=>!$(id).hidden).map(id=>{
      const b=$(id).getBoundingClientRect()
      return {l:b.left-10,t:b.top-5,r:b.right+10,b:b.bottom+5}
    })
    dirty=false
  }
  ui.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.row!=null){
      const item=rows[+b.dataset.row]
      select(item)
      if(level<=0&&item!==anchor&&axis(item)>0&&!s.jump)s.th=Math.max(anchor.r*11,fitRadius()*extent(item))
      return
    }
    const action=b.dataset.act
    if(action==='back')leave()
    if(action==='index'){collapsed=!collapsed;dirty=true;if(!collapsed&&!$('atlasOptions').hidden)toggle()}
    if(action==='layers')toggle()
    if(action==='solar')show(0,sun)
    if(action==='parent')show(0,anchor)
    if(action==='inner')show(level,level===0?anchor:null,!inner)
    if(action==='other')show(2,galaxies[(galaxies.indexOf(anchor)+1)%galaxies.length])
    if(action==='world'){if(!s.worlds){s.worlds=true;dirty=true}else app.open('worlds')}
    if(action==='visit')visit(target)
    if(action==='surface')app.surfaceMap?.(target)
    if(action==='deeper')activate(target)
    if(action==='save'){
      const id=target.id, exists=s.saved.includes(id)
      s.saved=exists?s.saved.filter(k=>k!==id):[id,...s.saved]
      app.notify((exists?'Removed ':'Saved ')+target.name)
      app.persist();dirty=true
    }
  }
  ui.onchange=e=>{
    const k=e.target.dataset.setting
    if(k){s[k]=e.target.checked;dirty=true;app.persist()}
  }
  $('atlas').onclick=()=>s.map?leave():open()
  $('explore').onclick=()=>s.map?leave():app.open('search')
  $('focus').onclick=()=>s.map?refit():originalFocus()
  bar.onclick=e=>{
    const b=e.target.closest('button')
    if(b)show(+b.dataset.level)
  }
  app.leaveMap=leave
  app.system=h=>show(0,ensureSystem(h))
  app.atlasUI={open,leave,select,refit}
  window.addEventListener('resize',()=>{
    if(s.map&&level<=0&&!s.jump){
      const next=fitRadius()
      s.th*=next/fitScale
      fitScale=next
    }
    dirty=true
  })
  return v=>{
    if(!s.map){
      previous=null
      if(!s.jump){anchor=null;origin=null;s.atlasSelection=null}
      return
    }
    if(s.jump&&!s.jump.changed)return
    if(!anchor||anchor!==s.o){
      anchor=s.o;context(anchor)
      level=anchor.gal?2:s.h>3e9*LY?4:s.h>5e5*LY?3:s.h>.4*LY?1:moons(anchor).length?-1:0
      select(anchor)
    }
    const narrow=compact()
    if(narrow!==small){small=narrow;collapsed=narrow;dirty=true}
    const state=[s.labels,s.orbits,s.worlds,s.saved.length,anchor.id].join('|')
    if(dirty||state!==previous){repaint();previous=state}
    const kmPerPx=(s.h+(s.o.gal?0:s.o.r))*2*v.scale.y/v.h
    const width=kmPerPx*125,base=width>LY?LY:width>AU*.1?AU:1
    const q=10**Math.floor(Math.log10(width/base)),n=width/base/q
    const tick=(n>=5?5:n>=2?2:1)*q*base
    const rule=$('atlasRule')
    if(rule.dataset.tick!==String(tick)){
      rule.dataset.tick=tick;rule.firstElementChild.textContent=format(tick)
    }
    rule.lastElementChild.style.width=Math.round(tick/kmPerPx)+'px'
  }
}
