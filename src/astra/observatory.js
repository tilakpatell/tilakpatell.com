import {Vector3 as V} from 'three'
import {milky,frame,DAY,J2000,galactic,updateSolar,solar,exoOrbit} from './catalog.js'
import {updateGenerated} from './generate.js'
import {optics} from './darksites.js'
import {icon} from './icon.js'

export function aimSky(o,direction,day,up=new V(0,1,0)){
 const d=direction.clone().normalize()
 up=up.clone().projectOnPlane(d)
 if(up.lengthSq()<.0001)up.set(0,0,1).projectOnPlane(d)
 const transform=frame(o,day).transpose()
 const local=up.normalize().applyMatrix3(transform)
 const b=Math.max(-1.562,Math.min(1.562,Math.asin(Math.max(-1,Math.min(1,local.y)))))
 const a=Math.atan2(local.z,local.x)
 const east=new V(-Math.sin(a),0,Math.cos(a))
 const north=new V(-Math.cos(a)*Math.sin(b),Math.cos(b),-Math.sin(a)*Math.sin(b))
 const ray=d.applyMatrix3(transform)
 return {a,b,h:o.r*2.25,heading:Math.atan2(ray.dot(east),ray.dot(north)),look:0,free:true}
}
export function skyPanel(app){
 const s=app.state,here=s.o,e=app.escape
 const gal=here.hostGalaxy||here.galaxy||(here.gal&&!here.nebula?here:milky)
 const target=here.gal||here.qso?app.lookup('u1:'+gal.id+':0:0'):here
 const day=(s.date-J2000)/DAY
 const panel=document.getElementById('panel')
 const body=target.star||target
 const list=target.i!=null?solar.slice(1,9):body.planets||[]
 const comparison=[target,...list.filter(o=>o!==target)]
 const other=app.lookup('u1:'+gal.id+':'+(body.index===9?3:9)+':0')
 const pick=(key,name,subtitle)=>'<button class="skyRow" data-night="'+key+'"><span>'+e(name)+'<small>'+e(subtitle)+'</small></span>'+icon('right',16)+'</button>'
 const match=here.hole?optics(here,s.h):null
 let page='<div class="skyQuote"><b>'+e(target.name)+'</b><span>'+e(gal.name)+'</span></div>'
 page+='<div class="skyPairs">'+pick('centre','Galactic centre','Look toward the core')+pick('plane','Planet line','Follow the orbital plane')+'</div>'
 page+='<h3>Same direction, different worlds</h3><p>Choose a viewing site. The camera keeps the same direction in space. Compare the nearby planets and dust, then visit a different star field.</p>'
 page+='<div class="skyChoir">'+comparison.map((o,i)=>'<button class="small" data-night="p'+i+'">'+app.orb(o)+e(o.name)+'</button>').join('')+'</div>'
 page+=pick('change',other.star.name+' system','A different vantage point in '+gal.name)
 page+='<h3>Black holes</h3>'
 if(match)page+='<div class="skyMetrics"><div>Centre distance<b>'+match.R.toFixed(1)+' Rₛ</b></div><div>Shadow width<b>'+match.diameter.toFixed(2)+'°</b></div><div>Clock rate<b>'+match.lapse.toFixed(4)+' ×</b></div></div><p>For a stationary observer outside a nonrotating black hole, relative to a clock far away.</p>'
 page+=pick('bh:1','Sagittarius A*','Milky Way · 4 million solar masses')+pick('bh:2','M87*','Messier 87 · 6.5 billion solar masses')
 page+='<h3>Simulated sources · '+e(gal.name)+'</h3>'
 page+=pick('3','Silent lens','A dark stellar remnant bending starlight')+pick('4','Accretion disk','A hot inner edge and orbiting bright spots')+pick('5','Polar jets','Outflows above and below the disk')
 page+='<p>Drag to look around. Use 4 to return here, R to recenter or I for a 4K photograph. Other stars and galaxies are also available in Search.</p>'
 panel.innerHTML=page
 panel.onclick=ev=>{
  const key=ev.target.closest('[data-night]')?.dataset.night
  if(!key)return
  app.close()
  if(s.map)app.leaveMap()
  if(s.flying)app.flight.leave()
  app.events?.stop()
  if(/^([345]|bh:[12])$/.test(key)){
   const o=app.lookup(key.includes(':')?key:'lens:'+gal.id+':'+key)
   app.nav.select(o,{a:.6,b:o.hole===3?.04:o.hole===4?.17:.284,h:o.r*(o.hole===3?1.05:o.hole===4?2.12:o.hole===5?3.13:o.hole===1?2:2.92)})
   return
  }
  let o=key==='change'?other:key.startsWith('p')&&key!=='plane'?comparison[Number(key.slice(1))]:target
  updateSolar(day)
  if(o.generated)updateGenerated(o.star||o,day)
  let d=gal.pos.clone().sub(o.pos).normalize(),up=new V(0,1,0)
  if(key==='plane'){
   const motion=o.i!=null?o.pos:o.localPos||((o.star&&exoOrbit(o,day))||new V())
   up=o.i!=null?new V(0,.917482,.397777):(o.star||o).pole||up
   d=motion.clone().normalize().negate()
   if(d.lengthSq()<.5)d.set(1,0,0).projectOnPlane(up).normalize()
   d.applyAxisAngle(up,.43)
  }else if(key!=='centre'){
   d=s.watchDir?.clone()||new V(1,0,0).applyMatrix3(galactic)
  }
  if(key==='centre'||key==='plane')s.watchDir=d.clone()
  s.spin=false
  app.nav.select(o,aimSky(o,d,day,up),true)
  s.offset=0
  app.notify(o.name+' · Drag to look around · 4 for sky views')
 }
}
