import {biomeSites} from './biomes.js'
import {lookup} from './expedition.js'
import {earth,rad} from './catalog.js'
import {startDate} from './nav.js'
import {icon} from './icon.js'
function wetlandCards(){
 return '<div class="wetlandCards">'+[46,47].map((i,k)=>'<button data-scene="'+i+'"><i data-map="'+(k?'slough':'bayou')+'"></i><b>'+scenes[i][0]+'</b><small>'+(k?'Sawgrass marsh':'Cypress swamp')+'</small></button>').join('')+'</div>'
}
function travelToScene(app,i){
 const s=app.state
 const [,,id,a,lat,h,look,heading,date,hour]=scenes[i]
 const o=lookup(id)
 app.close();s.spin=false;s.date=date?Date.UTC(2026,4,date,hour,21):startDate;s.craft=false;app.setRate(1)
 if(o.planets)app.system(o)
 else app.nav.select(o,h?{a:a*rad,b:lat*rad,h,look,heading}:null)
}
export function biomePanel(app){
 const s=app.state,p=document.getElementById('panel')
 const groups=[['Forests & plains',[0,1,2,3,4,5]],['Mountains & deserts',[6,9,10,11,12]],['Water & wetlands',[7,8,17,18]],['Alien ecosystems',[13,14,15,16]]]
 const colors=['64885b','8cab68','b9bd67','c9a863','91988e','43755f','969eaf','e2c68b','3f8686','d38244','f25837','c1e5f5','fae1bd','cd858d','67e2cd','c58dee','8b96cf','38a7bd','2181e3']
 p.innerHTML=wetlandCards()+'<p>Visit a surveyed site on Pelara or its volcanic neighbor. Choose a scene, then press V to fly.</p>'+groups.map(([title,ids])=>'<h3>'+title+'</h3><div class="bioGrid">'+ids.map(i=>{
   const b=biomeSites[i]
   return '<button data-biome="'+b.biomeId+'" style="--tone:#'+colors[i]+'"><span>'+b.biome+'</span><small>'+Math.abs(b.b).toFixed(1)+'° '+(b.b<0?'S':'N')+' · '+(b.h<1?Math.round(b.h*1000)+' m':b.h+' km')+'</small></button>'
 }).join('')+'</div>').join('')
 p.onclick=e=>{
  const wet=e.target.closest('[data-scene]')
  if(wet)return travelToScene(app,+wet.dataset.scene)
  let b=e.target.closest('[data-biome]');if(!b)return
  const site=biomeSites.find(t=>t.biomeId===b.dataset.biome),o=lookup(site.id)
  app.close();s.spin=false;s.craft=false;s.date=startDate+(site.biomeId==='luminous'?6600000:0);app.setRate(1)
  app.nav.select(o,{a:site.a*rad,b:site.b*rad,h:site.h,look:site.look,heading:site.heading})
 }
}
const scenes=[
 ['Blue horizon','Earth · 230 km above the Mediterranean','s3',4,36,230,.55,-1],
 ['Atlantic swell','Earth · 1 m above the ocean','s3',-38,13,.001,0,-1,26,15],
 ['Sahara','Earth · 1 m above the desert','s3',17,20,.001,0,0],
 ['City lights','Earth · East Asia after dusk','s3',106,22,14000,0,0],
 ['Above the clouds','Earth · Evening over East Africa','s3',37,7,4,.02,-1.25,22,15],
 ['The rings','Saturn · Main rings and planetary shadow','s6'],
 ['Seven worlds','TRAPPIST-1 · Illustrated planetary system','tTRAPPIST-1'],
 ['The great spiral','Andromeda · Illustrated galaxy','gNGC 224'],
 ['Across the disk','Milky Way · Illustrated edge view','mw',90,-3,135000*9460730472580.8],
 ['The photon ring','TON 618 · Illustrated accretion disk','qTON 618'],
 ['Pelara','Asterin · Generated ocean world','u1:mw:0:2'],
 ['Under the rings','Irid · Generated ice moon of Orven','u1:mw:0:3:0'],
 ['Molten crust','Vey · Generated lava world','u1:mw:0:0'],
 ['Aurelia','Generated emission nebula','cloud:mw:1'],
 ['Sagittarius A*','Milky Way · Central black hole','bh:1'],
 ['M87*','Virgo A · Black hole and polar jets','bh:2'],
 ['The high peaks','Pelara · Mountain pass','u1:mw:0:2',-36.6,-11.4,.63,-.06,1.5],
 ['Evergreen basin','Pelara · Forest floor','u1:mw:0:2',-160.2,-28.2,.002,.085,0],
 ['Glacial lake','Pelara · North shore','u1:mw:0:2',-43.96697,-13.41386,2.6,-.16,-2.75],
 ['River valley','Pelara · Alpine watershed','u1:mw:0:2',-44.229697,-14.02812,1.4,-.31,-2.75],
 ['The caldera','Vey · Incandescent lava','u1:mw:0:0',150,-.168,16,-.47,0],
 ['Moonlit Atlantic','Earth · Moon over the swell','s3',-38,13,.002,.155,-1.815,27,4],
 ['Southern stars','Earth · Milky Way above Atacama','s3',-70,-24,.021,.407,2.18,17,1],
 ['Emerald canopy','Pelara · Equatorial rainforest','u1:mw:0:2',-56.045,6.18,.002,.22,1.5],
 ['Monsoon','Pelara · Rain beneath the canopy','u1:mw:0:2',-63.955,3.33,.003,.11,-1.8],
 ['Snow squall','Pelara · Snowfall at 6,750 m','u1:mw:0:2',-61.13,10.17,.039,-.028,-.75],
 ['The cloudlands','Pelara · Dry uplands','u1:mw:0:2',-100.115,27.27,.18,.02,1.9],
 ['Dune sea','Pelara · Hot sand and wind ripples','u1:mw:0:2',-146.4,-27.18,.004,.02,1.73],
 ['The dry range','Pelara · Desert foothills','u1:mw:0:2',-105.6,29.08,.018,.025,.48],
 ['Evening dunes','Pelara · Golden hour','u1:mw:0:2',-32.44,23.28,.003,.025,.19],
 ['Snowbound peaks','Pelara highlands','u1:mw:0:2',-36.6,-11.4,.63,-.06,1.5],
 ['Upper atmosphere','Pelara at 117 km','u1:mw:0:2',-36.6,-11.4,117,-.24,1.5],
 ['Offshore swell','Pelara in the low sun','u1:mw:0:2',-178,-14,.004,-.116,1.76],
 ['Glacier flight','Pelara ice stream','u1:mw:0:2',-147.84,-61.84,.105,-.36,-2.09],
 ['Alpine lake','Pelara highland shore','u1:mw:0:2',-44.0569127,-13.4770689,.004,-.075,1.964],
 ['Rapids','Pelara river bend','u1:mw:0:2',-44.2438481,-14.0423482,.015,-.19,-2.23],
 ['Rainforest floor','Pelara · Heliconias at the rainforest floor','u1:mw:0:2',-56.045,6.18,.0016,0,2.66],
 ['Wildflower meadow','Pelara · Low among the lupines','u1:mw:0:2',-151.2,-27.91,.00153,-.14,1.46],
 ['Between the crowns','Pelara · Rainforest at 29 m','u1:mw:0:2',-56.045,6.18,.029,-.125,.94],
 ['The high divide','Pelara · Snow line and exposed rock','u1:mw:0:2',-167.652031956,-22.868997216,.146,.505,6.086835766],
 ['Glacial cirque','Pelara · Under a polar ridge','u1:mw:0:2',-69.855767833,53.832218565,.146,.342,5.105088062],
 ['Willows and irises','Pelara · Wetland margin','u1:mw:0:2',-146.47621,23.98206,.0016,-.16,2.03],
 ['Fallen fig','Pelara · Monsoon forest','u1:mw:0:2',-63.9550415,3.330039,.00154,-.285,-.62],
 ['Old growth','Pelara · Deadwood and vines','u1:mw:0:2',-56.045047,6.180094,.00154,-.135,.1],
 ['Fallen timber','Pelara · Taiga','u1:mw:0:2',-140.639816,-47.80003,.00154,-.35,1.9],
 ['High branches','Pelara · Temperate woodland','u1:mw:0:2',-160.199935,-28.200109,.00154,.24,2.67],
 ['Cypress channel','Pelara · Swamp forest','u1:mw:0:2',-148.01621,17.71206,.0021,.018,1.58],
 ['River of grass','Pelara · Sawgrass and sloughs','u1:mw:0:2',-146.14621,17.49206,.0027,-.057,1.74],
 ['Hanging moss','Pelara · Cypress knees at the waterline','u1:mw:0:2',-148.01621,17.71206,.00125,.04,-2.41],
 ['Iceberg passage','Pelara · Southern ice drift','u1:mw:0:2',-48,-58,.013,.081,1.12],
 ['Arctic coast','Earth · North Slope, Alaska','s3',-153.25,70.32,.042,-.32,-.24,17,21],
 ['Mount Everest','Earth · Khumbu valley','s3',86.839,27.987,1.33,.15,1.55,23,2],
 ['Khumbu Icefall','Earth · Glacier and moraine','s3',86.846,27.988,.72,.125,1.44,23,9],
 ['Hoh Valley','Earth · Olympic Peninsula','s3',-123.933,47.86,.0039,.065,-.55,23,19],
 ['Amazon forest','Earth · Brazil','s3',-63,-4,.002,.05,1.84,17,15],
 ['Ice-wedge polygons','Pelara · Permafrost','u1:mw:0:2',-152.64,-49.75,.025,-.31,-.084],
 ['Lower Khumbu','Earth · Debris-covered ice','s3',86.827,27.959,.582,.202,.41,23,11],
 ['Above the conifers','Earth · Hoh Valley','s3',-123.933,47.86,.105,-.112,.64,27,20],
 ['Everest panorama','Earth · High above the icefall','s3',86.856,27.986,3.5,-.142,1.635,23,10],
 ['West ridge','Earth · The summit in sunlight','s3',86.839,27.987,1.564,.143,1.55,23,9],
 ['Upper canopy','Earth · Brazilian rainforest','s3',-63,-4,.035,.0,.46,23,14]
]
export function viewpoints(app){
 const s=app.state,p=document.getElementById('panel')
 const onEarth=s.o===earth,lat=onEarth?s.b/rad:20,lon=onEarth?((s.a/rad+180)%360+360)%360-180:17
 p.innerHTML='<button class="small" id="viewSky">'+icon('star',16)+' Night sky &amp; black holes</button> <button class="small" id="viewEvents">Planetary events '+icon('right',14)+'</button> <button class="small" id="viewVents">Volcanoes '+icon('right',14)+'</button> <button class="small" id="viewBiomes">'+icon('orbit',16)+' Explore 19 biomes '+icon('right',14)+'</button>'+wetlandCards()+'<h3>Earth coordinates</h3><form class="sceneForm"><label>Latitude °<input type="number" name="latitude" step="any" required min="-90" max="90" value="'+lat.toFixed(4)+'"></label><label>Longitude °<input type="number" name="longitude" min="-180" max="180" step="any" required value="'+lon.toFixed(4)+'"></label><label>Height (km)<input type="number" name="height" step="any" min=".001" max="1000000" required value="'+(onEarth?Math.min(1e6,s.h):250).toFixed(3)+'"></label><button class="small">Go to coordinates '+icon('arrow',14)+'</button></form><h3>Scenic views</h3><p>Each viewpoint includes a lighting time. Fine terrain, water and weather are simulated.</p>'+[51,52,56,58,59,53,57,54,60,49,50,55,48,36,37,38,39,40,41,42,43,44,45,32,33,34,35,30,31,23,25,29,20,21,14,24,17,18,22,16,19,15,11,13,1,27,28,26,0,2,3,4,5,6,7,8,9,10,12].map(i=>{let [name,note,id]=scenes[i];return '<button class="result" data-scene="'+i+'">'+app.orb(lookup(id))+'<div>'+name+'<small>'+note+'</small></div>'+icon('right',16)+'</button>'}).join('')
 p.querySelector('#viewVents').onclick=()=>app.open('vents')
 p.querySelector('#viewSky').onclick=()=>app.open('sky')
 p.querySelector('#viewEvents').onclick=()=>app.open('events')
 p.querySelector('#viewBiomes').onclick=()=>app.open('biomes')
 p.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const data=new FormData(e.target)
  app.close();s.spin=false
  app.nav.select(earth,{a:+data.get('longitude')*rad,b:+data.get('latitude')*rad,h:+data.get('height')})
 }
 p.onclick=e=>{
  let b=e.target.closest('[data-scene]');if(!b)return
  travelToScene(app,+b.dataset.scene)
 }
}
