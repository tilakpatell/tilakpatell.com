import {lookup} from './expedition.js'
import {all,solar,sun,earth,stars,exos,quasars,galaxies,LY,AU} from './catalog.js'
import {startDate} from './nav.js'
export function panels(app,id,props,restored){
 const {state:s,format,escape:esc,nav}=app,o=s.o,$=id=>document.getElementById(id),p=$('panel')
 const field=(a,b)=>'<div class="field"><span>'+esc(a)+'</span><b>'+esc(b)+'</b></div>'
 const check=(k,label)=>'<label class="field">'+label+'<input type="checkbox" name="'+k+'" '+(s[k]?'checked':'')+'></label>'
 const range=(k,label,min,max,step)=>'<label class="field">'+label+'<output>'+s[k]+'</output><input type="range" name="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+s[k]+'"></label>'
 const go=a=>{app.close();nav.select(a)}
 p.oninput=p.onchange=p.onclick=null
 if(id==='help'){
  p.innerHTML='<h3>Flight</h3>'+[['Launch / return to observer','V'],['Steer','Drag or arrows'],['Thrust / reverse','W / S'],['Strafe','A / D'],['Climb / descend','E / Q'],['Roll','Z / X'],['Boost','Shift'],['Speed range','Wheel or + / −'],['Brake and hover','Space'],['Cruise','T'],['Assist / inertial flight','F'],['Circular orbit','O'],['Level out','R'],['Camera','C'],['Land / ascend','U'],['Set course','J']].map(r=>field(...r)).join('')+'<p>Flight assist adapts thrust to altitude. Inertial flight adds gravity from the current body. Space stops the ship and restores assist. Use the clock for simulation time.</p><h3>Observer</h3>'+[['Orbit','Drag or arrow keys'],['Look around','Right drag or Shift + drag'],['Zoom','Scroll, pinch or + / −'],['Approach a point','Double-click the surface'],['Reset camera','R'],['Free look','F'],['Enter or exit flight','V'],['Fly forward / backward','W / S'],['Move sideways','A / D'],['Move down / up','Q / E'],['Boost','Hold Shift'],['Cancel travel','Escape']].map(r=>field(...r)).join('')+'<h3>Explorer</h3>'+[['Surface map & tectonics','K'],['Simulate local earthquake','Y'],['Find a destination','/'],['Planets and star systems','G'],['Toggle atlas','M'],['Scenic viewpoints','P'],['Explore biomes','N'],['Planetary events','1'],['Volcanoes','2'],['Giant storms','3'],['Night sky and black holes','4'],['Save 4K photo','I'],['Save object','B'],['Toggle labels','L'],['Show or hide controls','H'],['Pause or resume time','Space'],['This guide','?']].map(r=>field(...r)).join('')+'<p>In orbit, W and S change altitude. Near the ground they follow the horizon. Flight speed adapts to distance. Drag the map to rotate it and choose a marker to visit.</p>'
 }
 if(id==='time'){
  p.innerHTML='<p>Set a UTC date in the planetary model’s 1800–2050 range. Use the arrows below the clock to change simulation speed.</p><input id="utc" type="datetime-local" aria-label="Date and time in UTC" min="1800-01-01T00:00" max="2050-12-31T23:59" value="'+new Date(s.date).toISOString().slice(0,16)+'"><div class="tabs"><button id="now">Now</button><button id="epoch">Opening view</button></div><button class="cta" id="apply">Set time</button>'
  const current=s.last?.current,water=s.last?.water
  if(water?.peak&&!s.map){
   const {moon,altitude,level,illumination}=water
   p.insertAdjacentHTML('beforeend','<h3>Ocean at this location</h3>'+(current?field('Surface current',current.speed.toFixed(2)+' m/s · '+Math.round(current.bearing)+'°'):'')+field('Equilibrium tide',(level>=0?'+':'')+level.toFixed(2)+' m')+(moon?field(moon.name+' illumination',Math.round(illumination*100)+'%')+field('Above horizon',altitude.toFixed(1)+'°')+'<button id="visitMoon" class="small">Visit '+esc(moon.name)+' ↗</button>':'')+'<p>Estimated from gravity at the selected time. The tide model omits depth, lag and weather. Simulated currents transport the wave and foam fields.</p>')
   if(moon)$('visitMoon').onclick=()=>go(moon)
  }
  $('now').onclick=()=>$('utc').value=new Date().toISOString().slice(0,16)
  $('epoch').onclick=()=>$('utc').value=new Date(startDate).toISOString().slice(0,16)
  $('apply').onclick=()=>{if(!$('utc').value||!$('utc').reportValidity())return;s.date=Date.parse($('utc').value+'Z');app.setRate(1);app.close()}
 }
 if(id==='info'){
  let list=props.slice(),text='',links=[]
  const parent=o.i!=null?sun:o.star||o
  const host=parent.k===7?(lookup(parent.id)||parent):null
  if(o.hole>=3){
   const state=o.hole===5?'Accretion disk and jet':o.hole===4?'Accretion disk':'Quiescent'
   if(o.hostGalaxy&&!list.some(([k])=>k==='Galaxy'))list.push(['Galaxy',o.hostGalaxy.name])
   list.push(['Activity',state])
   text='A fictional black hole with a modeled mass. The horizon radius assumes zero spin. Light bending distorts the sky behind it. '+(o.hole===3?'There is little luminous material near the horizon.':o.hole===4?'Gas in the disk glows more brightly where it moves toward the camera.':'The jet extends along the axis of the luminous disk.')
   links=[o.hostGalaxy,lookup('bh:1'),lookup('bh:2')].filter(Boolean)
  }else if(o.k===7&&host?.catalogModel){
   if(o.hip)list.push(['Hipparcos','HIP '+o.hip])
   if(o.hd)list.push(['Henry Draper','HD '+o.hd])
   if(o.mag!=null)list.push(['Apparent magnitude',o.mag])
   if(o.con)list.push(['Constellation',o.con])
   if(!list.some(([k])=>k==='Distance'))list.push(['Distance',format(o.dist*LY)])
   text='HYG supplies the star’s position and photometry. Astra has no planetary detections listed for this star. Its planets, moons, names and orbits are fictional and remain the same on return visits.'
   links=host.planets
  }else if(o.generated){
   if(o.nebula){text='A simulated cloud of gas and dust. The colored emission, extinction, and embedded young stars are a volumetric interpretation.';links=[o.galaxy]}
   else if(o.star){
    list.push(['Primary',o.primary?.name||o.host],['Orbital period',o.period.toLocaleString('en-US',{maximumFractionDigits:3})+' days'],['Semimajor axis',format(o.axis*AU)],['Eccentricity',o.e.toFixed(4)],['Mass',Number(o.m.toPrecision(3))+' M⊕'],['Escape velocity',o.escape.toFixed(2)+' km/s'],['Mean density',o.density.toFixed(2)+' g/cm³'],['Atmosphere',o.composition],['Pressure',Number(o.pressure.toPrecision(3))+' bar'])
    if(o.world){
     list.push(['Climate regime',o.world.regime])
     if(o.air)list.push(['Cloud chemistry',o.world.condensate],['Scale height',o.scaleHeight.toFixed(1)+' km'],['Circulation',o.world.stellarLock?'Permanent day and night':'Rotating'])
    }
    text='A fictional world generated from its parent system. Surface temperature, gravity and atmosphere are estimates. The terrain and climate are procedural.'
    links=[...o.moons||[],o.primary||o.star,...o.star.planets.filter(x=>x!==o&&x!==o.primary)]
   }else{
    list.push(['Age',o.age.toFixed(2)+' Gyr'],['Luminosity',Number(o.luminosity.toPrecision(3))+' L☉'],['Galaxy',o.galaxy.name])
    text=o.fieldStar?'A fictional star in a generated stellar neighborhood. This star and its planets share an address that stays fixed when you leave the region.':'A generated star and planetary system with modeled eccentric orbits. The system number identifies a stable address in this galaxy.'
    links=o.planets
   }
  }else if(o.hole){
   text='A model of '+o.name+' based on the mass estimate from the Event Horizon Telescope. The radius assumes zero spin. The accretion flow and jets are a cinematic interpretation, not an optical photograph. The model traces light near the shadow and approximates relativistic beaming.'
   links=[o.hostGalaxy,lookup('bh:'+(o.hole===1?2:1)),lookup('qTON 618')].filter(Boolean)
  }else if(o.qso){
   list.push(['Right ascension',o.ra.toFixed(5)+'°'],['Declination',o.dec.toFixed(5)+'°'])
   text='Milliquas v8 supplies the coordinates and redshift. Comoving distance and lookback time use a flat ΛCDM model with H₀ = 67.4 km/s/Mpc and Ωm = 0.315. The lensed disk and central shadow are an illustration in arbitrary units. No measured black hole size or spin is implied.'
  }else if(o.realm){
   text='This alternate universe is a fictional star field with its own galaxy and seeded planetary systems. Choose Explore generated star systems to select a world. Travel between universes uses a cinematic transition.'
  }else if(o.gal){
   if(o.label)list.push(['Catalog',o.label+(o.m?' · M'+o.m:'')])
   if(o.red!=null)list.push(['Redshift',o.red])
   if(o.id==='mw'||o.m==87)links.push(lookup(o.id==='mw'?'bh:1':'bh:2'))
   text='A procedural reconstruction of the galaxy type. Dust, star clusters and spiral arms are illustrative.'+(o.red==null?' We see this model of our galaxy from outside its disk.':o.local?' Distance is an approximate literature value.':' Distance uses a linear Hubble relation of 70 km/s/Mpc. Local motion and cosmological corrections can affect this estimate.')
  }else if(o.star){
   list.push(['Host',o.host],['Detection',o.method])
   if(o.m)list.push(['Mass estimate',o.m+' M⊕'])
   if(o.axis)list.push([o.modeledOrbit?'Modeled orbit size':o.estimatedAxis?'Estimated orbit size':'Semimajor axis',(o.estimatedAxis?Number(o.axis.toPrecision(3)):o.axis)+' AU'])
   if(o.estimatedPeriod)list=list.map(([k,val])=>k==='Orbital period'?[o.modeledOrbit?'Modeled period':'Estimated period',val]:[k,val])
   if(o.eq)list.push(['Equilibrium temperature',Math.round(o.eq)+' K'])
   text='The NASA Exoplanet Archive supplies system data. Surface, weather, phase and material are illustrative. The system uses the host star’s coordinates.'+(!o.er?' The rendering assumes one Earth radius.':'')
   if(o.modeledOrbit)text+=' The catalog gives neither orbit size nor period here. Both values are fictional.'
   links=[o.star,...o.star.planets.filter(x=>x!==o)]
  }else if(o.i!==undefined){
   if(o!==sun)list.push(['Distance to Sun',format(o.pos.length())])
   if(o.spin)list.push(['Sidereal rotation',Math.abs(o.spin).toFixed(3)+' days'+(o.spin<0?' · retrograde':'')])
   if(o.parent)list.push(['Primary',solar[o.parent].name])
   text=o.i<=8?'The eight planetary orbits use JPL’s approximate elements. Globe textures are adapted from Solar System Scope.':(o.i===9?'Astronomy Engine supplies the Moon’s geocentric position and rotation. ':'Satellite positions use approximate orbits. ')+(o.map?'The Moon uses a mapped surface.':'Surface and relief are illustrative.')
   if(o===earth)text+=' Earth’s day and night maps and elevation grid are static. Clouds, fine relief and water are simulated. The land model is approximate below the grid spacing of about 10 km at the equator.'
   if(o!==earth&&o.k!==7)text+=' Close relief is generated. Gas and ice giants end at the cloud deck.'
   links=solar.filter(a=>a.parent===o.i&&a!==o)
   if(o.parent)links.unshift(solar[o.parent])
  }else{
   if(o.hip)list.push(['Hipparcos','HIP '+o.hip])
   if(o.hd)list.push(['Henry Draper','HD '+o.hd])
   if(o.mag!=null)list.push(['Apparent magnitude',o.mag])
   if(o.con)list.push(['Constellation',o.con])
   text=host?.archiveHost?'HYG supplies the stellar photometry. Planetary destinations come from '+(host.matchByPosition?'an approximate positional match':'an archive match')+' to '+host.archiveHost.name+'.':host?.planets?'Archive stellar parameters are used when available. Missing parameters default to solar values.':'HYG v4.1 supplies J2000 coordinates and photometry. Color temperature and radius are estimates from color index and visual luminosity. Surface structure is illustrative.'
   links=host?.planets||[]
  }
  const related=o.k===7?(host?.generated?'Generated planets':host===sun?'Solar System planets':'Archive planets'):'Related destinations'
  p.innerHTML='<h3>'+esc(o.kind)+'</h3>'+list.map(r=>field(...r)).join('')+'<p>'+esc(text)+'</p>'+(links.length?'<h3>'+related+'</h3>':'')+links.map((a,i)=>'<button class="result" data-dest="'+i+'">'+app.orb(a)+'<div>'+esc(a.name)+'<small>'+esc(a.kind)+'</small></div></button>').join('')
  if(o.gal&&!o.nebula||o.hole&&o.hostGalaxy){p.insertAdjacentHTML('afterbegin','<button class="small" id="populate">Explore generated star systems ↗</button>');$('populate').onclick=()=>app.open('worlds')}
  if(o.hole||o.qso||o.k===7){
   p.insertAdjacentHTML('beforeend','<button id="skySites" class="small">Night sky and black holes ↗</button>')
   $('skySites').onclick=()=>app.open('sky')
  }
  if(host===sun||host?.planets?.some(a=>a.axis>0)){
   const note=host===sun?'':host.generated?'The orbit map traces this system’s modeled Keplerian paths.':'Orbit sizes and periods use archive measurements where available. Inclinations and phases are illustrative.'
   p.insertAdjacentHTML('afterbegin','<div class="tabs"><button id="browseSystem">Planets and moons ↗</button><button id="hostMap">Orbit map ↗</button></div>'+(note?'<p>'+note+'</p>':''))
   $('browseSystem').onclick=()=>app.open('worlds')
   $('hostMap').onclick=()=>{app.close();app.system(host.archiveHost||host)}
  }
  p.onclick=e=>{let b=e.target.closest('[data-dest]');if(b)go(links[b.dataset.dest])}
 }
 if(id==='settings'){
  p.innerHTML='<div class="tabs"><button id="guide">Controls & shortcuts</button>'+(restored?'<button id="resume">Resume '+esc(lookup(restored.rest.o).name)+'</button>':'')+'</div><h3>Graphics</h3><label class="field">Render quality<select name="graphics">'+['Auto','Ultra','4K','Eco'].map(m=>'<option '+(s.graphics===m?'selected':'')+'>'+m+'</option>').join('')+'</select></label><p id="fps"></p><label class="field">World motion<select name="motion">'+['Cinematic','Time lapse','Real time'].map(m=>'<option '+(s.motion===m?'selected':'')+'>'+m+'</option>').join('')+'</select></label><button class="small" id="capture">Save 4K photo ↓</button>'+range('exposure','Exposure',.3,2.1,.02)+range('stars','Star brightness',0,3,.05)+check('clouds','Volumetric clouds')+check('orbits','Orbit lines')+check('labels','Object labels')+check('worlds','Generated stars on galaxy maps')+check('audio','Ambient audio')+'<h3>Camera</h3>'+range('fov','Field of view',28,86,1)+range('speed','Flight speed',.25,5,.25)+check('spin','Auto orbit')+check('reduced','Reduce motion')+'<div class="tabs"><button id="defaults">Reset view settings</button></div><h3>About Astra</h3><p>Explore '+stars.length.toLocaleString('en-US')+' HYG stars, '+exos.length.toLocaleString('en-US')+' exoplanets and '+galaxies.length.toLocaleString('en-US')+' galaxies including the Milky Way, plus '+quasars.length.toLocaleString('en-US')+' quasars. The deep survey shows a sample of the sky, with gaps in observational coverage. Archive host stars may overlap HYG entries. The catalogs are finite snapshots.</p><p>Body sizes and positions use physical units. Charts enlarge faint markers, and travel between targets is cinematic. The clock starts at a preset date for lighting. Choose Now in the clock panel to change it.</p><details><summary>Data sources and licenses</summary><pre id="sourceText"></pre></details>'
  $('sourceText').textContent=$('licenses')?.textContent||'See CREDITS.md in the source archive.'
  $('capture').onclick=()=>{app.close();app.photo()}
  $('guide').onclick=()=>app.open('help')
  if($('resume'))$('resume').onclick=()=>{app.close();s.date=restored.date;app.setRate(restored.rate||0);nav.select(lookup(restored.rest.o),restored.rest,true);if(restored.pilot){if(s.jump?.queued)s.jump.launchOnArrival=()=>app.flight.resume(restored.pilot);else app.flight.resume(restored.pilot)}}
  p.oninput=e=>{
   let el=e.target
   if(!el.name)return
   if(el.name==='audio'){
    const requested=el.checked
    app.sound.setEnabled(requested).then(enabled=>{
     s.audio=el.checked=enabled
     if(requested&&!enabled)app.notify('Audio unavailable in this browser')
    });return
   }
   s[el.name]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value
   if(el.type==='range')el.previousElementSibling.value=el.value
  }
  p.onchange=app.persist
  $('defaults').onclick=()=>{app.sound.setEnabled(false);Object.assign(s,{audio:false,worlds:true,graphics:'Auto',motion:'Cinematic',fov:43,speed:1,exposure:.84,stars:1.55,clouds:true,orbits:true,labels:true,spin:false,reduced:false});app.close();app.persist();app.notify('View settings restored')}
 }
}
