import {lookup,visitedList} from './expedition.js'
import {all, clean, earth, solar, sun, LY} from './catalog.js'
import {icon} from './icon.js'

// Prefer a short tour on first open. Everything else follows in the order
// of the catalog, including host stars that have no separate HYG entry.
const tour=['s3','s9','s4','s6','bh:1','bh:2','eProxima Cen b','eTRAPPIST-1 e','h32263','mw','gNGC 224','qTON 618',
 's0','s5','s13','s17','h70666','h90979','gNGC 598','gNGC 5194','gNGC 3031']
const filters=['All','Solar System','Stars','Exoplanets','Galaxies','Quasars','Generated','Black holes']
const aliases={
 'Rigil Kentaurus':['alphacentauri','alphacentauria','alphacena'],
 Toliman:['alphacentaurib','alphacenb'],
 'Proxima Centauri':['alphacentauric','alphacenc'],
 'Proxima Cen':['proximacentauri'],
 Sirius:['dogstar','alphacanismajoris'],
 Polaris:['northstar'],Moon:['themoon'],Sun:['thesun']
}
let ordered=[],size=0
function catalog(){
 if(size!==all.size){
   const first=tour.map(id=>all.get(id)).filter(Boolean)
   const seen=new Set(first)
   ordered=first.slice()
   for(const o of all.values())if(!seen.has(o))ordered.push(o)
   size=all.size
 }
 return ordered
}

function inTab(o,tab){
 if(tab===0)return true
 if(tab===6)return !!o.generated
 if(o.generated)return false
 if(tab===2)return o===sun||o.category==='Stars'||o.category==='Host stars'
 return o.category===filters[tab]
}
function find(source,q,tab,saved){
 if(!q&&!tab)return source
 const exact=[],prefix=[],rest=[]
 for(const o of source){
   if(!inTab(o,tab))continue
   if(!q){rest.push(o);continue}
   // The key already contains the catalog's normalized aliases. Reject
   // nonmatches before doing any per-record text processing.
   const extra=o.i!==undefined||o.name!==o.label&&!o.gal?aliases[o.name]:null
   if(!(o.key||clean(o.name+' '+o.id)).includes(q)&&!extra?.some(s=>s.includes(q)))continue
   if(saved){rest.push(o);continue}
   const title=clean(o.name),label=o.label&&clean(o.label)
   const match=title===q||label===q||extra?.includes(q)
     ||(o.m&&(q==='m'+o.m||q==='messier'+o.m))
     ||(o.hd&&q==='hd'+o.hd)||(o.hip&&q==='hip'+o.hip)
     ||(o.id[0]==='h'&&q==='hyg'+o.id.slice(1))
     ||(o.i!==undefined&&o.key.slice(title.length)===q)
   if(match)exact.push(o)
   else if(title.startsWith(q)||label?.startsWith(q))prefix.push(o)
   else rest.push(o)
 }
 return exact.concat(prefix,rest)
}

function subtitle(o){
 if(o.generated)return 'Generated · '+o.kind
 if(o.i!==undefined)return o.parent?'Moon of '+solar[o.parent].name:o.kind
 if(o.gal&&o.m)return o.kind+' · M'+o.m
 if(o.planets)return 'Host star · '+o.planets.length+(o.planets.length===1?' planet':' planets')
 if(o.label&&o.name!==o.label)return o.kind+' · '+o.label
 if(o.host)return 'Exoplanet · '+o.host
 return o.kind
}

export function search(app,saved=false){
 const query=document.getElementById('query'), panel=document.getElementById('panel')
 const source=saved?(app.state.saved||[]).map(lookup).filter(Boolean):catalog().concat(visitedList(app.state))
 const esc=app.escape
 query.innerHTML=''
 panel.innerHTML=''
 panel.scrollTop=0
 if(saved&&!source.length){
   panel.innerHTML='<h3>No saved destinations yet</h3><p>Use the bookmark button on a planet, moon, star or galaxy to keep it here.</p>'
   return
 }
 const placeholder=saved?'Search saved destinations':'Search by name or catalog number'
 query.innerHTML=`<label>${icon('search',19)}<input type="search" placeholder="${placeholder}" aria-label="${placeholder}" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="destinations"></label>
 <div class="tabs" role="group" aria-label="Filter destinations">${filters.map((t,i)=>`<button type="button" data-tab="${i}">${t}</button>`).join('')}</div>`
 const input=query.querySelector('input'),tabs=query.querySelector('.tabs')
 panel.innerHTML=`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0 11px">
 <h3 style="margin:0" aria-live="polite"></h3><button type="button" class="small" title="Visit a random destination from these results">${icon('explore',15)}Random</button>
 </div><div id="destinations" role="listbox" aria-label="Destinations"></div>
 <p hidden></p><div style="text-align:center"><button type="button" class="small" style="margin-top:13px">Show more ${icon('down',14)}</button></div>`
 const list=panel.querySelector('#destinations'),[random,more]=panel.querySelectorAll('button')
 const heading=panel.querySelector('h3'),empty=panel.querySelector('p')
 let tab=0,results=[],cursor=-1,shown=0
 function visit(o){
   if(!o)return
   app.close()
   app.nav.select(o)
 }
 function row(o,index){
   const distance=o.dist?o.dist*LY:o.pos&&earth.pos?o.pos.distanceTo(earth.pos):0
   const aside=o===earth?'Home':distance?app.format(distance):''
   return `<button type="button" role="option" aria-selected="false" id="destination-${index}" class="result" data-row="${index}" tabindex="-1">
     ${app.orb(o)}<div>${esc(o.name)}<small>${esc(subtitle(o))}</small></div>
     <aside title="${o.dist?'Distance from the Sun':'Distance from Earth'}">${esc(aside)}</aside>${icon('right',15)}</button>`
 }
 function append(count=24){
   const end=Math.min(results.length,shown+count)
   let html=''
   for(;shown<end;shown++)html+=row(results[shown],shown)
   list.insertAdjacentHTML('beforeend',html)
   more.hidden=shown>=results.length
 }
 function highlight(index,scroll=false){
   const prev=list.children[cursor]
   if(prev){
     prev.classList.remove('active')
     prev.setAttribute('aria-selected','false')
   }
   cursor=index
   const el=list.children[index]
   if(!el){input.removeAttribute('aria-activedescendant');return}
   el.classList.add('active')
   el.setAttribute('aria-selected','true')
   input.setAttribute('aria-activedescendant',el.id)
   if(scroll)el.scrollIntoView({block:'nearest'})
 }
 function refresh(){
   const q=clean(input.value.trim())
   results=find(source,q,tab,saved)
   const address=input.value.trim()
   if(!saved&&/^(?:s1|c1|lens|u1|cloud):/.test(address)){
    const site=lookup(address)
    if(site&&inTab(site,tab))results=[site,...results.filter(item=>item.id!==site.id)]
   }
   const initial=!saved&&!q&&!tab
   for(const b of tabs.children){
     const active=Number(b.dataset.tab)===tab
     b.classList.toggle('active',active)
     b.setAttribute('aria-pressed',String(active))
   }
   heading.textContent=initial?'Recommended':results.length.toLocaleString()+(results.length===1?' destination':' destinations')
   empty.hidden=!!results.length
   empty.textContent=tab?'No matches in this category. Try All or another name.':'No matches. Try a shorter name or a catalog number.'
   random.hidden=!results.length
   list.replaceChildren()
   shown=0
   append(initial?10:24)
   highlight(results.length?0:-1)
   panel.scrollTop=0
 }
 tabs.onclick=e=>{
   const b=e.target.closest('[data-tab]')
   if(!b)return
   tab=Number(b.dataset.tab)
   refresh()
   input.focus({preventScroll:true})
 }
 list.onclick=e=>{
   const b=e.target.closest('[data-row]')
   if(b)visit(results[Number(b.dataset.row)])
 }
 random.onclick=()=>visit(results[Math.floor(Math.random()*results.length)])
 more.onclick=()=>{
   const start=shown
   append()
   heading.textContent=results.length.toLocaleString()+' destinations'
   input.focus({preventScroll:true})
   highlight(start,true)
 }
 input.oninput=refresh
 input.onkeydown=e=>{
   if(e.isComposing||!['ArrowDown','ArrowUp','Enter'].includes(e.key))return
   e.preventDefault()
   e.stopPropagation()
   if(!results.length)return
   if(e.key==='Enter'){visit(results[cursor]);return}
   if(e.key==='ArrowDown'&&cursor===shown-1&&shown<results.length)append()
   highlight((cursor+(e.key==='ArrowDown'?1:-1)+shown)%shown,true)
 }
 refresh()
 input.focus({preventScroll:true})
}
