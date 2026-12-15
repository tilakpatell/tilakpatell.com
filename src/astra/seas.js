// Fetch, duration and wind speed govern the locally generated wind sea.
// Units throughout are metres, seconds and m/s at the surface.
// https://cdn.oceanservice.noaa.gov/oceanserviceprod/education/tutorial_currents/lessons/currents_tutorial.pdf#page=10
// USACE estimates for fetch, duration and fully developed wave height:
// https://www.sac.usace.army.mil/Portals/43/docs/civilworks/post45/mainreport/Appendix%20A-%20Engineering.pdf#page=63
// Finite-depth period estimate:
// https://www.nae.usace.army.mil/portals/74/docs/DAMOS/TechReports/7.pdf#page=19
const {sin,cos,min,max,sqrt,tanh,hypot}=Math
const sat=x=>min(1,max(0,x))
const smooth=(a,b,x)=>{const f=sat((x-a)/(b-a));return f*f*(3-2*f)}

export function windWaveHeight(speed,reach,seconds,g=9.80665){
 if(!(speed>0&&reach>0&&seconds>0&&g>0))return 0
 const length=speed*speed/g
 return length*min(.2433,.0016*sqrt(reach/length),.0000851*(g*seconds/speed)**(5/7))
}

// Trace a small fan of great circles into the wind. Fractional land
// occlusion damps the influence of individual samples along low shores.
// On mapped Earth the DEM contains no seafloor data, so depth is unknown.
export function coastalFetch(o,n,direction,height,tide=0,fresh=false){
 const R=o.r*1000,limit=min(fresh?24000:480000,.51*R)
 if(!height)return {reach:fresh?1200:limit,depth:Infinity}
 const sample=q=>height(q,1,o.seed,o.r,!!o.map,o.eq||o.temp||0,fresh?tide:-20000,!fresh)*R
 const datum=fresh?sample(n):tide
 const depth=o.map||fresh?Infinity:datum-sample(n)
 const side=n.clone().cross(direction),p=n.clone()
 let reach=0
 for(let j=-1;j<=1;j++){
  const d=direction.clone().multiplyScalar(-cos(.42*j)).addScaledVector(side,sin(.42*j))
  let last=0,open=1
  for(let dist=fresh?9:52;last<limit&&open>.003;dist*=1.76){
   const r=min(dist,limit),a=r/R
   p.copy(n).multiplyScalar(cos(a)).addScaledVector(d,sin(a))
   const rise=sample(p)-datum
   const blocked=fresh?smooth(.26,1.9,Math.abs(rise)):smooth(.0,1.1+r*.00011,rise)
   reach+=(r-last)*open*(1-.5*blocked)*(j===0?.5:.25)
   open*=1-blocked
   last=r
  }
 }
 return {reach,depth}
}

// Swell phase and the lattice of available frequencies are permanent
// properties of the basin. Only their energies react to changing weather.
export function seaState(o,wind,rain=0,cyclone=0,local={}){
 const seed=o.seed??0,g=max(.08,o.g||9.80665)
 const heading=.37+Math.PI*1.75*sin(seed*.836+2.54)
 const fetch=1+.14*sin(seed*11.27)
 const air=min(1.45,max(.16,sqrt(max(0,o.atmosphericDensity??(o.pressure??1)*1.225)/1.225)))
 const speed=max(.01,wind*air),fresh=!!local.fresh
 const reach=max(1,local.reach??(fresh?1200:320000))
 const duration=max(0,local.duration??24000)
 const windHeight=windWaveHeight(speed,reach,duration,g)
 const depth=max(.01,local.depth??Infinity)
 const factor=max(.001,tanh(.833*(g*depth/(speed*speed))**.375))
 const period=7.54*speed/g*factor*tanh(.077*(g*reach/(speed*speed))**.25/factor)
 const waveLength=g*period*period/(2*Math.PI)
 // Distant, freely travelling waves outlast the wind, including in
 // the eye of a cyclone. Sheltered inlets admit much less remote energy.
 const exposure=sqrt(reach/(reach+19500))
 const background=(local.background??.84)*fetch*min(1.5,(9.80665/g)**.23)
 const residual=local.residual??cyclone*3.9
 const swell=fresh?0:hypot(background,residual)*(.2+.8*exposure)
 const offshore=hypot(windHeight,swell)
 const significant=min(.78*depth,offshore)
 // RMS height of the normalized long and short textures. Limit vertical
 // relief to what the metre-scale water intersection pass can resolve.
 const rms4=fresh?.139:2.11
 const strength=min(2.74,max(.065,significant/rms4))
 const steepness=windHeight/max(1,waveLength)
 const opposed=max(0,-(local.following??0))
 const breaking=sat((speed-3)*.049+max(0,steepness-.028)*3.1+.12*rain+
   .21*cyclone+.13*opposed+.08*min(1,residual/3))
 const windShare=windHeight**2/max(.0001,offshore**2)
 const roughness=sat((speed+.24*max(0,(local.gust??wind)-wind))/16+.16*rain+.11*opposed)
 return {seed,g,heading,fetch,strength,breaking,windShare,windHeight,offshore,significant,
   depth,reach,period,waveLength,roughness,fresh,windHeading:local.windHeading??heading}
}

// The real-time renderer and accelerated event playback share this
// deterministic envelope. The sea retains energy in a calm storm eye
// even when forecast winds reverse and local whitecaps disappear.
export function marineConditions(v,n,i,j,current,height){
 const o=v.obj,c=v.climate||{},fresh=c.biomeId==='freshwater'
 const forecast=v.forecast,cell=v.storm?.kind==='cyclone'?v.storm:null
 const weather=forecast?.storm?forecast:cell
 const peak=forecast?.storm?.peakWind??cell?.peakWind??45
 const power=forecast?.storm?forecast.strength:cell?.intensity||0
 const storm=power||0,eye=weather?.eye??0,wall=weather?.eyewall??0
 const wind=v.windVector||cell?.windVector
 const heading=wind?.clone().projectOnPlane(n)||n.clone().set(-n.z,0,n.x)
 if(heading.lengthSq()<1e-8)heading.set(1,0,0).projectOnPlane(n)
 if(heading.lengthSq()<1e-8)heading.set(0,0,1).projectOnPlane(n)
 heading.normalize()
 // Survey only within the visible wave patch. The distant ocean uses
 // planetary circulation and shelf shading, without local displacement.
 const alt=max(0,v.clearance*o.r)
 const {reach,depth}=coastalFetch(o,n,heading,alt<160?height:null,v.tide||0,fresh)
 const seed=o.seed||0,season=(v.dayNumber||0)/(o.period||365.25)*Math.PI*2
 const belt=sin(8*n.y+2*n.z+.14*season+seed)
 const basin=cos(11*n.x+7*n.z+2.4*belt+.27*seed)
 const duration=3600*(6.8+3.1*belt+1.27*basin)
 const residual=storm*peak*(.064+.032*eye+.022*wall)
 // A headland directly under the camera cannot block the entire ocean
 // viewed from it. Broaden the survey footprint with height over land.
 const broad=fresh?0:smooth(0,110,max(0,-depth)+alt*2.8)
 const horizon=min(280000,.43*o.r*1000)
 const options={reach:reach+broad*(horizon-reach),depth:Math.abs(depth),fresh,duration,residual,
   background:.94+.33*belt+.25*basin,following:heading.dot(current),
   windHeading:Math.atan2(heading[j],heading[i]),gust:c.gust}
 return seaState(o,c.wind??6,v.clouds?c.precipitation||0:0,storm*(1-eye),options)
}
