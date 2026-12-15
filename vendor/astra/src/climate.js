import {terrainHeight,inlandWater} from './terrain.js'
import {radiativeTemperature} from './worlds.js'

const {sin,cos,abs,min,max,PI}=Math
const sat=x=>min(1,max(0,x))
const ease=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
// Overlapping pressure waves in body coordinates. Sampling in 3D avoids
// a date-line jump or pole singularity when flying across a weather front.
function field(x,y,z) {
  return .41*sin(x+.47*z+sin(y))+.29*cos(1.31*y-.68*x+cos(z))
    +.19*sin(1.59*z-.66*y+.4*x)+.11*cos(1.77*x+.93*y-.81*z)
}
const solarK=[5772,440,737,288,210,165,134,76,72,250]
export const biomeNames=Object.freeze({
  rainforest:'Tropical rainforest',temperate:'Temperate forest',grassland:'Grassland',
  savanna:'Savanna',tundra:'Tundra',taiga:'Taiga',alpine:'Alpine',coast:'Coast',
  wetland:'Wetland',desert:'Desert',volcanic:'Volcanic region',glacier:'Glacier',
  salt:'Salt flat',fungal:'Alien fungal forest',luminous:'Bioluminescent forest',
  mineral:'Mineral formations',alien:'Sail colony',freshwater:'Freshwater',ocean:'Ocean',
  airless:'Airless',ice:'Ice crust',gas:'Cloud deck'
})

// Landscape-scale grades in two orthogonal tangent directions. A short
// shoreline stencil keeps the coastal ribbon independent of map resolution.
function relief(n,r,sample,h){
  const {x,y,z}=n,length=Math.hypot(x,z),c=length?x/length:1,s=length?z/length:0
  const d=min(3,r*.006),q=d/r
  const e=sample({x:x-s*q,y,z:z+c*q}),w=sample({x:x+s*q,y,z:z-c*q})
  const a=sample({x:x-y*c*q,y:y+length*q,z:z-y*s*q})
  const b=sample({x:x+y*c*q,y:y-length*q,z:z+y*s*q})
  const slope=Math.hypot(e-w,a-b)/(2*d)
  const basin=(e+w+a+b)*.25-h
  const coast=min(h,e,w,a,b)<=0&&max(h,e,w,a,b)>.001
  return {slope,coast,basin}
}

// Regional approximation for surface exploration. Temperature is in °C,
// wind in metres per second, snow represents cover on the ground. A storm
// affects precipitation immediately but only persistent cold makes snow stay.
export function climateAt(v,rgb=null) {
  const o=v.obj,water=o.k===1,ice=o.k===6,earth=o.id==='s3'
  const kelvin=o.temp||solarK[o.i]||(ice?105:water?288:250)
  const base=kelvin-273.15
  const rock=ice?'ice':o.k===2&&(o.eq||kelvin)>1100?'volcanic':'airless'
  const dry={temp:base,snow:0,jungle:0,desert:0,precipitation:0,humidity:0,cloud:0,wind:0,
    biomeId:rock,biome:biomeNames[rock],cover:0,moisture:0,slope:0,mineral:0,water:false}
  if(o.gal||o.qso||o.k===7||!v.eye)return dry
  const world=o.world
  if(!world&&(!o.air||o.pressure===0))return dry
  const n=v.eye.clone().normalize(),{x,y,z}=n,lat=abs(y)
  const sun=v.light?.clone().normalize()
  if(sun&&v.local)sun.applyMatrix3(v.local)
  const noon=sun?n.dot(sun):(v.day??.5)*2-1
  const localK=world?radiativeTemperature(o,noon):kelvin
  if(!o.air||o.pressure===0)return {...dry,temp:localK-273.15}
  const declination=sun?.y||0
  const seed=(o.seed||0)*.079,day=v.dayNumber??0
  const N=(k,t=0,j=0)=>field(x*k+seed+t+j,y*k-seed*1.91+.53*j+.23*t,z*k+seed*3.11-.72*t)
  const jet=world?.jet??1
  const drift=1.54*day*jet+.8,system=N(21,drift),front=N(55,2.1*drift,16),squall=N(132,5.8*drift,4)
  const pressure=.62*system+.26*front+.12*squall
  const season=y*declination,solar=noon-.14
  if(!water&&!ice){
    const gas=o.k>2
    const biomeId=gas?'gas':rock==='volcanic'?rock:'desert'
    const temp=world?localK-273.15:base+solar*(gas?3:26)-lat*lat*(gas?2:36)
    return {...dry,temp,
      biomeId,biome:biomeNames[biomeId],
      desert:gas?0:ease(175,230,kelvin)*ease(850,620,kelvin),
      wind:(gas?58:11)*jet*(.84+.82*front),cloud:sat((o.cloud||0)*(1.2+.8*system))}
  }
  // Evaluate prevailing rain shadows and regional climate on the watershed datum.
  const sample=d=>terrainHeight(d,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0,0,true,true)*o.r
  // Height above mean radius, independent of aircraft altitude.
  const h=max(0,sample(n))
  // Low coastal plains can round to sea level. Resolve mapped water
  // separately before evaluating vegetation, even on a humid coast.
  const shore=earth&&rgb?ease(1,17,rgb[2]-max(rgb[0],rgb[1])):1
  const trees=earth&&v.earthCover?v.earthCover(n):null
  let sea=trees!=null?+(trees<0):water?shore*ease(.10,.0001,h):0
  const boreal=ease(.42,.72,lat)
  const windDir=(2*boreal-1)*min(1,5500/o.r)
  const upwind=d=>sample({x:x+d*z*windDir,y,z:z-d*x*windDir})
  const ridge=max(0,upwind(.009),upwind(.026))
  const uplift=(h-ridge)*.16
  const shadow=min(.36,max(-.21,-uplift))
  const trades=.21*ease(.3,.06,lat)-.24*Math.exp(-(((lat-.44)/.156)**2))
  let wet=.52+trades+.43*N(9)+.22*N(27,0,13)-shadow
  // Locked oceans maintain convection toward their star. Synchronized
  // satellites rotate with their planet, not their star, so do not get
  // this fixed pattern. https://arxiv.org/abs/1307.0515
  const fixed=water&&world?.stellarLock
  const meanSun=fixed?n.dot(world.substellar):0
  const convection=fixed?.37*ease(0,.96,noon)-.125:0
  if(fixed)wet+=.37*ease(0,.96,meanSun)-.125
  let wood=0,maritime=0
  if(earth) {
    const lon=Math.atan2(z,x)*180/PI,phi=Math.asin(y)*180/PI
    const area=(a,b,w,t)=>ease(1.18,.73,((lon-a)/w)**2+((phi-b)/t)**2)
    const forest=max(area(-62,-4,17,10),area(22,0,11,8),area(115,2,22,10))
    const arid=max(area(13,23,28,9),area(46,23,11,9),area(134,-25,13,8),area(-69,-24,5,9))
    // Tall temperate conifers in the maritime Northwest and wet coastal
    // valleys respond differently from low, cold continental forests.
    // https://science.nasa.gov/earth/earth-observatory/global-forest-heights-take-two-77637/
    maritime=max(area(-123.7,46.4,2.5,8.6),area(-128,52.6,4.7,6.4),area(-133.7,57.6,4.1,4.1))
    if(rgb) {
      const [r,g,b]=rgb
      const leaf=ease(-.5,18,g-r)*ease(3,19,g-b)
      wet+=.27*leaf-.42*ease(5,27,r-g)
      wood=leaf*(1-ease(119,173,r))
    } else if(trees==null)sea*=1-max(forest,arid)
    if(trees!=null)wood=max(0,trees)
    wood*=ease(3.02,1.5,h)*(1-sea)
    maritime*=ease(.09,.48,wood)
    wet=wet*(1-.67*forest)+.65*forest
    wet=wet*(1-.94*arid)+.025*arid
    wet=max(wet,ease(.05,.39,wood)*(.421+.33*wood+.116*forest+.15*maritime))
  }
  wet=sat(wet*(1-.86*sea)+.84*sea)
  const humidity=sat((.13+.82*wet+.18*pressure-.07*solar)*(ice?.37:1))
  const lift=min(.18,max(-.12,uplift))
  // Cold, thin air above the main condensation layer carries less water.
  // Synoptic fronts can still drive snowfall on high summits.
  const aloft=earth?ease(2.3,6.2,h):0
  const potential=.14+.52*wet+.92*pressure+lift+.05*solar+.11*season+.76*convection-.31*aloft
  const cloud=ease(.2,.72,potential)
  const precipitation=ease(.59,.88,potential)*ease(.12,.55,humidity)
  const lapse=min(9,max(3.8,6.3*(o.g||9.81)/9.81))
  const annualK=fixed?radiativeTemperature(o,meanSun,true):kelvin
  const mean=fixed?base+.68*(annualK-kelvin)+.27*(14.8-44.4*y*y):base+14.8-44.4*y*y
  const annual=mean-lapse*h+2.6*N(13)+4*(.5-wet)
  // Sand supply varies slowly. Suppress dunes at the coast and on high,
  // cold ridges. A hot, dry surface heats rapidly and cools after sunset.
  const sandAt=m=>water?(1-sea)*ease(.34,.13,m)*ease(5,16,annual)*ease(3.2,1.43,h):0
  const desert=sandAt(wet)
  const inertia=1-.64*sea
  const daily=solar*(fixed?2:(7.9-4.3*wet+8.7*desert)*(1-.53*cloud))
  const seasonal=annual+season*(8+21*inertia)+(fixed?.31*(localK-annualK):0)
  const temp=seasonal+inertia*(daily-2*precipitation-1.7*pressure)
  const snow=(1-sea)*ease(4,-4,seasonal-2*precipitation)*(.47+.53*ease(.09,.51,wet))
  let jungle=water?(1-sea)*ease(15,23,annual)*ease(45,33,annual)
    *ease(.53,.79,wet)*ease(.53,.23,lat)*ease(2.4,.8,h):0
  if(earth)jungle=max(jungle,ease(.2,.67,wood)*ease(17,24,annual)*ease(.42,.21,lat)*ease(2.15,.9,h))
  const wind=jet*(1.6+4.1*abs(front)+2.4*abs(system)+9.4*precipitation+min(5,.74*h))*(1+.33*sea)
  const weather={temp,snow,jungle,desert,precipitation,humidity,cloud,wind}
  if(ice&&world){
    // Surface ice does not by itself imply an active hydrologic cycle.
    // A dry ice moon cannot rain just because it has a tenuous atmosphere.
    const available=sat(o.cloud*2.5)*ease(.0003,.025,world.column)
    const celsius=localK-273.15-lapse*h
    return {...dry,temp:max(-273.15,celsius),wind,cloud:available*cloud,
      humidity:available*humidity,precipitation:celsius<0?available*precipitation:0,
      snow:ease(0,-10,celsius)*(.38+.62*available*wet)}
  }
  if(ice)return {...dry,...weather}

  // Use long-term rainfall, rather than this hour's weather, for ecosystem
  // boundaries. Seasonal snow and growth alter cover within each region.
  const {slope,coast,basin}=relief(n,o.r,sample,h)
  const river=inlandWater(v)
  const fresh=!!river&&river.edge<=0&&h>0
  const riparian=river?ease(.29,.02,river.edge):0
  // The same rainfall leaves more water in hollows than on convex ridges.
  // Reuse the relief stencil (basin in km). Redistribution needs rain and
  // headroom in the soil. Keep it separate from the regional weather.
  const generated=o.generated&&!o.map&&!earth
  const retention=generated&&!fresh ? .12*wet*(1-wet)*(1-sea)*basin/(.03+abs(basin)) : 0
  const moisture=sat(wet+retention+.27*riparian)
  // Dunes respond to local soil water. Daily heating above uses regional aridity.
  if(generated)weather.desert=fresh?0:sandAt(moisture)
  const flat=ease(.048,.009,slope)
  const mineral=sat(.47+.53*N(14,0,23)+.24*N(39,0,7)+.12*N(93,0,39))
  const radiation=sat((o.radiation??.35)*.65)
  const oxygen=!o.composition||/oxygen/i.test(o.composition)
  const air=ease(.08,.72,o.pressure??1)*(oxygen?1:.46)
  const fertile=air*(1-.36*radiation)*ease(.38,.085,slope)*ease(48,33,annual)
  const alien=o.generated&&!o.map&&fertile>.33
  const spores=N(17,0,107)+.28*N(61,0,32)
  const reef=N(23,0,74)+.28*N(49,0,17)
  const patch=ease(-.48,.48,N(95,0,12))
  const growth=ease(-19,6,seasonal)*(.81+.19*patch)
  const waterHere=fresh||sea>.5
  // Dry uplands need colder conditions to accumulate permanent ice. Blend
  // the two existing limits so a small moisture change cannot move the
  // ice boundary by seven degrees. Mapped bodies keep their original limits.
  const iceLimit=generated ? -16+7*ease(.12,.32,moisture) : moisture>.22 ? -9 : -16
  // Each term measures distance outside one requirement for a salt pan.
  // All must be negative inside the crust. The divisors set the width of
  // the band where salt stress fades back to normal desert conditions.
  const saltMargin=max((moisture-.18)/.08,(7-annual)/3,(.71-flat)/.32,
    (h-.52)/.16,(-.01-basin)/.024,(.69-mineral)/.09)
  let biomeId
  if(fresh)biomeId='freshwater'
  else if(earth&&waterHere)biomeId='ocean'
  else if(earth&&wood>.18&&annual> -12&&h<2.83&&lat<.936){
    biomeId=jungle>.42?'rainforest':annual<6&&maritime<.34?'taiga':'temperate'
  }
  else if(coast&&annual>-6)biomeId='coast'
  else if(waterHere)biomeId='ocean'
  else if(annual<iceLimit)biomeId='glacier'
  else if(world&&(annual>48||!oxygen))biomeId=moisture<.27?'desert':'mineral'
  else if(h>2.7||h>1.65&&annual<3&&slope>.075)biomeId='alpine'
  else if(annual<-3||lat>.86)biomeId='tundra'
  else if(saltMargin<0)biomeId='salt'
  else if(weather.desert>.5)biomeId='desert'
  else if(o.generated&&mineral>.875&&h>.46&&moisture<.65)biomeId='mineral'
  else if(annual<7&&moisture>.32)biomeId='taiga'
  else if(annual>4&&(riparian>.45||h<.27&&moisture>.67&&flat>.52&&basin>-.004))biomeId='wetland'
  else if(jungle>.88)biomeId='rainforest'
  else if(alien&&annual>6&&moisture>.58&&spores>.64&&mineral>.39)biomeId='fungal'
  else if(alien&&annual>8&&moisture>.53&&reef>.71&&slope<.14)biomeId='luminous'
  else if(alien&&annual>6&&moisture<.56&&spores<-.74+.15*radiation)biomeId='alien'
  else if(jungle>.42)biomeId='rainforest'
  else if(annual>18&&moisture<.57)biomeId='savanna'
  else if(moisture<.41||annual<4)biomeId='grassland'
  else biomeId='temperate'
  let cover=0
  if(biomeId==='mineral')cover=mineral*ease(.46,.14,slope)
  else if(!waterHere&&biomeId!=='glacier'&&biomeId!=='salt'){
    if(generated){
      // Dry scrub grades into grassland and then closed cover. Exposed
      // ground near ice, salt crust and the waterline supports less growth.
      // https://pubs.usgs.gov/publication/70191171
      const plants=.04+.55*ease(.06,.38,moisture)+.41*ease(.28,.64,moisture)
      const bank=river?.edge??1
      const margin=ease(0,4,annual-iceLimit)*ease(0,1,saltMargin)*ease(.5,0,sea)*ease(0,.008,bank)
      cover=fertile*growth*plants*margin
      if(oxygen&&(biomeId==='temperate'||biomeId==='taiga'||biomeId==='rainforest')){
        // Woody stems persist between seasons. Estimate peak warmth from
        // the same seasonal amplitude as above, independent of today's sun.
        const summer=annual+(fixed?0:29*lat*abs(sin((o.tilt||0)*PI/180)))
        const warmth=ease(0,10,summer)*ease(-3,1,annual)
        const demand=.32+.09*ease(3,7,annual)+.16*ease(14,18,annual)*(1-jungle)
        const roots=ease(.008,.037,bank)*ease(.06,.16,h)*ease(2.7,1.8,h)
        wood=fertile*warmth*roots*ease(demand,demand+.29,moisture)*(.72+.28*patch)
      }
    }else cover=fertile*growth*(biomeId==='desert'?.11:.59+.41*ease(.16,.64,moisture))
  }
  return {...weather,annual,biomeId,biome:biomeNames[biomeId],water:waterHere,moisture,slope,mineral,cover,
    ...(earth?{wood,maritime}:generated?{wood}:{})}
}
