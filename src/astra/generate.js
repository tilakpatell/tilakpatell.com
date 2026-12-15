// Procedural addresses are independent of discovery order. Only the caller retains systems.
import {Vector3 as V} from 'three'
import {all,AU,LY,earth,sun,milky,galactic,frame,clamp,rad,stellarMass} from './catalog.js'
import {characterizeWorld} from './worlds.js'

const {sin,cos,sqrt,cbrt,max,min,floor,imul}=Math
const TAU=Math.PI*2, SOLAR=332946.05, MU=398600.4418, VERSION='u1'
function address(g,i) {
  if (!Number.isSafeInteger(i)||i<0) throw new RangeError('Invalid system number')
  return VERSION+':'+g.id+':'+i
}
// Two hashes keep the high digits of the system number significant even beyond 2^32.
function stream(key) {
  let a=2166136261,b=0x9747b28c
  for (let i=0;i<key.length;i++) {
    const n=key.charCodeAt(i)
    a=imul(a^n,16777619)
    b=imul(b+n,0x5bd1e995)^(b>>>14)
  }
  const delta=(b<<1)|1
  return ()=>{
    a=(a+delta)|0
    let x=imul(a^(a>>>16),0x7feb352d)
    x=imul(x^(x>>>15),0x846ca68b)
    return ((x^(x>>>16))>>>0)/4294967296
  }
}
function pick(r,list) {return list[floor(r()*list.length)]}
const first='Al Am An Ar As Aer Ca Ce Da Del Ed El Es Fen Ha Il In Is Ka Kel La Ly Ma Mi Na Ne Or Os Pa Ra Ri Sa Se Sol Sy Ta Thal Ul Va Ve Xa Ze'.split(' ')
const middle='a de el en eri i ia io ira is li ly ne ni o on ora ri sa ta te u va y'.split(' ')
const last='a an ar as aya da e en es eth ia in ion ir is la n nor on or os r ra ris s th um us x yn'.split(' ')
function nameFor(id) {
  const r=stream(id+'/name')
  const combine=(a,b)=>/[aeiouy]$/.test(a)&&/^[aeiouy]/.test(b)?a+pick(r,['l','n','r','v'])+b:
    /[^aeiouy]$/.test(a)&&/^[^aeiouy]/.test(b)?a+pick(r,['a','e','i','o'])+b:a+b
  const a=pick(r,first),b=pick(r,middle),c=pick(r,last)
  return combine(combine(a,b),c)
}

// Match the disk, warp and logarithmic arms in galaxy.js, including Hubble-type pitch.
export function generatedCenter(g,index) {
  const r=stream(address(g,index)+'/'+g.seed+'/position')
  const type=String(g.hub||'Sbc'),key=g.seed+'/'+type
  let a=2166136261
  for(const c of key)a=imul(a^c.charCodeAt(0),16777619)
  const next=()=>((a=(imul(a,1664525)+1013904223)>>>0)/4294967296)
  next(); next()
  const phase=TAU*next(), t=type.trim().replace(/^\([^(]+?\)/,'').replace(/\([^)]*\)/g,'')
  const irregular=/^I|^Sm|^SBm|irr/i.test(t), barred=/^SA?B/.test(t)||/barred/i.test(t)
  const pitch=((/^S[AB]*a/.test(t)?2.84:/^S[AB]*[cd]/.test(t)?1.7:irregular?.42:2.07)+.73*next())*(next()>.5?1:-1)
  const arms=next()>.77&&!barred?3:2
  const elliptical=/^E|ellipt/i.test(t), lens=/^S[AB]*0|lenticular/i.test(t)
  const v=new V(), noise=()=>r()+r()+r()+r()-2
  if(elliptical||lens||r()<.14) {
    const u=TAU*r(),ct=r()*2-1,st=sqrt(1-ct*ct)
    const z=elliptical?1-.1*Number(t.match(/^E([0-7])/i)?.[1]||2):lens?.26:.53
    const d=.008+((r()+r())*.5)**2*(elliptical||lens?.98:.52)
    v.set(st*cos(u),st*sin(u),z*ct).multiplyScalar(d)
  } else {
    const d=.06+.86*(r()+r())*.5
    const diffuse=r()<.21
    const branch=(TAU*floor(r()*arms)-.32*sin(6*d+phase)-.21*sin(13*d-phase))/arms
    const u=diffuse?TAU*r():phase+pitch*Math.log(1+9*d)+branch+noise()*(irregular?1.2:.32)
    v.set(d*cos(u),d*sin(u),noise()*(diffuse?.061:.019)+.054*d*d*sin(2*u+phase))
  }
  if(g.id==='mw')v.applyMatrix3(galactic)
  return v.multiplyScalar(g.r).add(g.pos)
}

function stellar(galaxy,index,id,intro) {
  const r=stream(id+'/star')
  const q=r(),ms=intro?1:q<.56?.09+.51*r()**1.45:q<.82?.60+.30*r():q<.94?.90+.18*r():
    q<.985?1.08+.36*r():q<.998?1.44+.82*r():q<.9999?2.3+12*r()**3:17+21*r()
  const rs=ms**(ms<=1?.84:.66)
  const lum=ms<.43?.23*ms**2.3:ms<2?ms**4:1.414*ms**3.5
  const temp=5772*(lum/(rs*rs))**.25
  const luminosity=rs*rs*(temp/5772)**4
  const lifespan=10*ms/lum, age=intro?4.65:min(12.8,lifespan)*(.04+.9*r())
  const spectral=temp<3700?'M':temp<5200?'K':temp<6000?'G':temp<7500?'F':temp<10000?'A':temp<30000?'B':'O'
  const kind=({M:'Red dwarf',K:'Orange dwarf',G:'Yellow dwarf',F:'Yellow-white dwarf',A:'White star',B:'Blue-white star',O:'Blue star'})[spectral]
  const pos=generatedCenter(galaxy,index),dist=pos.length()/LY
  const m=ms*SOLAR,radius=rs*sun.r,abs=4.74-2.5*Math.log10(luminosity)
  const activity=clamp(ms**-.6/(1+age*.55),.03,1)
  return {id,name:intro?'Asterin':nameFor(id),generated:true,galaxy,index,k:7,kind,category:'Generated stars',
    seed:floor(r()*524288)/512,pos,localPos:new V(),dist,abs,mag:abs+5*Math.log10(dist/32.6156),
    r:radius,ms,m,temp,g:MU*m*1000/radius**2,period:0,axis:0,spin:ms>1.4?.6+2*r():3+sqrt(age)*(6+9*r()),
    tilt:30*r(),rings:false,spec:intro?'G2 V':spectral+' V',luminosity,lifespan,age,activity,
    wind:activity*sqrt(luminosity)*3.5,density:5.513*m/(radius/earth.r)**3,
    metallicity:clamp(.66*(r()+r()-1)+.15-.035*age,-1,.55),frostLine:2.7*sqrt(luminosity),
    habitableZone:[.95*sqrt(luminosity),1.67*sqrt(luminosity)],planets:[],bodies:[]}
}

// Preserve the gap even at opposing apsides. Solve the mutual Hill spacing
// inequality for a2 instead of iteratively resampling the outer body.
function separated(inner,m,e,central,k) {
  const b=.5*k*cbrt((inner.m+m)/(3*central))
  return inner.axis*(1+inner.e+b)/(1-e-b)
}
// Fluid Roche distance in AU, inflated to allow for pericentre passage.
function roche(center,m,er,e) {
  return 2.5*earth.r*er*cbrt(center.m/m)/((1-e)*AU)
}
function elements(o,center,plane,r,profile,sketch) {
  o.period=TAU*sqrt((o.axis*AU)**3/(MU*(center.m+o.m)))/86400
  o.inclination=r()**2*(o.primary?2.3:6)
  o.node=360*r()
  o.peri=360*r()
  o.anomaly=360*r()
  if(profile==='Neris')o.anomaly=280
  if(profile==='Irid') {
    o.inclination=19
    o.anomaly=127
  }
  o.epoch=0
  // (a sketch reads the draws and no direction: ./generate.js's systemSketch)
  if(sketch)return
  const w=o.peri*rad, n=o.node*rad, i=o.inclination*rad
  // frame() uses the left-handed (prime meridian, north, east) convention.
  const ascending=new V(cos(n),0,sin(n)).applyMatrix3(plane)
  const tangent=new V(-sin(n)*cos(i),sin(i),cos(n)*cos(i)).applyMatrix3(plane)
  o.periDir=ascending.clone().multiplyScalar(cos(w)).addScaledVector(tangent,sin(w))
  o.quadDir=tangent.multiplyScalar(cos(w)).addScaledVector(ascending,-sin(w))
}
export function generatedOrbit(o,days=0,phase,out=new V()) {
  if(!o.star)return out.set(0,0,0)
  const M=phase??(o.anomaly*rad+TAU*((days-o.epoch)%o.period)/o.period)
  let E=M
  for(let i=0;i<5;i++)E-=(E-o.e*sin(E)-M)/(1-o.e*cos(E))
  return out.copy(o.periDir).multiplyScalar(cos(E)-o.e)
    .addScaledVector(o.quadDir,sqrt(1-o.e*o.e)*sin(E)).multiplyScalar(o.axis*AU)
}
export function updateGenerated(host,days=0) {
  host=host.star||host
  for(const o of host.bodies) {
    if(o===host)continue
    generatedOrbit(o,days,undefined,o.localPos)
    if(o.primary)o.localPos.add(o.primary.localPos)
    o.pos.copy(host.pos).add(o.localPos)
  }
  return host
}

const palettes=[
  [0xb3aca5,0x8d8080,0xc39f88,0x837775,0x9f9998],
  [0x60ade0,0x67a6ac,0x659fdb],
  [0xc5774c,0xc68c62,0xc99778,0xa36646,0xc79c72],
  [0xe0af76,0xc39c85,0xc79374,0xb9a799,0xe4c3a7],
  [0x4078d4,0x6ab9d5,0x68c9c6,0x7976bf,0x3889ca],
  [0xf2ba6f,0xe4a563,0xfad6a8],
  [0xd6edff,0xbacde3,0xded6ca,0xcce6e4,0xd7e1eb]
]
function finish(o,profile,sketch) {
  const {star,primary,m,r,axis}=o, rng=stream(o.id+'/climate')
  const giant=!primary&&m>=7, home=profile==='Pelara', icy=profile==='Irid'
  const distance=primary?primary.axis:axis
  const flux=star.luminosity/distance**2, te=278.33*flux**.25
  const g=MU*m*1000/(r*r),escape=sqrt(2*MU*m/r),er=r/earth.r
  const locked=!!primary||axis<.105*star.ms**.55
  const spin=locked?o.period:home?1.068:giant?.38+.44*rng():.54+2.8*rng()**2
  const tilt=locked?1.8*rng():home?21.4:profile==='Orven'?36:rng()<.035?65+25*rng():44*rng()
  const wet=home||icy||rng()<.64
  const retains=escape>3.8*sqrt(te/245)&&er>.31&&profile!=='Neris'
  const temperate=retains&&wet&&te>249&&te<317
  const volatilePressure=te>215?25:Math.max(.000001,.069*(te/95)**7)
  const pressure=giant?1:home?1.03:!retains?0:temperate?.63+1.23*rng():min(volatilePressure,10**(-2.6+4*rng()))
  let k=giant?(m>60?3:4):te>1100?2:temperate?1:icy||te<228&&wet?6:pressure>5&&te>300?5:pressure||te>565?2:0
  let albedo=home?.30:k===6?.46+.3*rng():k===1?.23+.12*rng():giant?.24+.29*rng():k===5?.61:.08+.19*rng()
  let eq=te*(1-albedo)**.25
  let greenhouse=giant?0:min(k===6?37:390,(k===5?62:32)*pressure**.45)
  // Approximate eccentricity tides for synchronized bodies, dissipated
  // power per unit surface area in W/m². k2/Q is illustrative.
  const mu=MU*1e9*(primary||star).m,meanMotion=TAU/(o.period*86400)
  const k2Q=k===6?.001:.003
  const tidalHeating=locked?min(5000,10.5*k2Q*mu**2*(r*1000)**3*meanMotion*o.e**2/
    (4*Math.PI*6.6743e-11*(axis*AU*1000)**6)):0
  const radiogenic=giant?45*m**.18/(1+star.age*.05):max(10,32*er**.34/(1+star.age*.036))
  const internalHeat=(radiogenic**4+tidalHeating/5.67e-8)**.25
  let temp=(eq**4+internalHeat**4)**.25+greenhouse
  // A sufficiently heated satellite loses its bright ice mantle. Recompute
  // the energy budget for a lower-albedo, exposed volcanic crust.
  if(k===6&&temp>272||k===1&&temp>346||k===0&&tidalHeating>1.8) {
    k=2
    albedo=.12+.10*rng()
    greenhouse=min(140,32*pressure**.45)
    eq=te*(1-albedo)**.25
    temp=(eq**4+internalHeat**4)**.25+greenhouse
  }
  // A sketch stops here, with the class, the heat and the sea's share: the first of the draws the whole body
  // goes on to take, so a sketch and the world it sketches never differ in what a sketch holds. Its colour is
  // the whole world's alone (worlds.js sets it from the air and the deck).
  if(sketch) {
    Object.assign(o,{er,locked,eq,temp,pressure,k,ocean:k===1?.56+.24*rng():0})
    return
  }
  const kind=profile==='Neris'?'Rocky moon':k===0?(primary?'Rocky moon':er>.88?'Iron-rich world':'Airless world'):
    k===1?(locked?'Tidally locked ocean world':er>1.25?'Ocean super-Earth':'Temperate ocean world'):
    k===2?(eq>1100?'Lava world':primary?(tidalHeating>.15?'Volcanic moon':'Desert moon'):pressure?'Desert planet':'Scorched world'):
    k===3?(eq>1750?'Ultra-hot Jupiter':eq>850?'Hot Jupiter':o.rings?'Ringed gas giant':'Gas giant'):
    k===4?(m<13?'Mini-Neptune':'Ice giant'):k===5?'Greenhouse world':
    primary?'Ice moon':te<68?'Nitrogen ice world':er<.52?'Frozen dwarf planet':'Frozen ocean world'
  const composition=giant?(k===3?'Hydrogen, helium':'Hydrogen, helium, methane'):!pressure?'Airless':
    k===1?'Nitrogen, oxygen, water vapor':k===6?'Nitrogen, methane':k===5?'Carbon dioxide, sulfur dioxide':'Carbon dioxide, nitrogen'
  const molarMass=giant?2.3:k===1||k===6?29:42
  const scaleHeight=pressure?8.314*temp/(molarMass*g):0
  const air=home?.015:pressure<.001?0:clamp(10*scaleHeight/r,.006,giant?.022:.045)
  const scattering=k===1?[.052,.122,.296]:k===2?[.107,.052,.029]:k===5?[.27,.15,.065]:[.042,.092,.186]
  const ray=home?scattering:scattering.map(x=>x*clamp((pressure*9.81/g)**.34,.14,1.45))
  const magneticField=clamp(29*er**1.1*min(1.4,2*er**2)/(sqrt(spin)*(1+.06*star.age)),0,2000)
  const radiation=flux*(1+star.activity)/(1+pressure*1.6+magneticField*.03)
  const geology=giant?'Cloud deck':tidalHeating>.4?(k===6?'Cryovolcanism':'Tidal volcanism'):
    radiogenic>30?'Active mantle':radiogenic>22?'Cooling crust':'Ancient crust'
  const chemistry=['Basalt, silicates','Silicates, liquid water','Iron oxides, silicates',
    'Ammonia, hydrogen','Methane, ammonia','Sulfates, silicates','Water ice, silicates'][k]
  const habitability=k===1?Math.exp(-(((temp-288)/40)**2)-((g-9.81)/18)**2-radiation*.25):0
  Object.assign(o,{er,g,escape,density:5.513*m/er**3,spin,tilt,locked,eq,temp,pressure,composition,scaleHeight,
    atmosphericDensity:pressure*100*molarMass/(8.314*temp),greenhouse,internalHeat,albedo,flux,k,kind,
    tidalHeating,magneticField,radiation,geology,chemistry,habitability,
    ocean:k===1?.56+.24*rng():0,ice:k===6?.8+.19*rng():k===1?clamp((315-temp)*.004,.02,.29):0,
    air,ray,cloud:home?.56:k===1?.39+.27*rng():k===5?.32:0,tint:pick(rng,palettes[k])})
  // Composition has its own stream. New classes never consume the orbital,
  // satellite, terrain or thermal streams of an existing saved address.
  characterizeWorld(o,stream(o.id+'/atmosphere'),home)
}

function body(star,i,m,er,axis,e,primary,profile,sketch) {
  const center=primary||star,id=(!primary&&star.catalogModel?'c1:':'')+center.id+':'+i,rng=stream(id+'/elements')
  const seed=profile==='Pelara'?614:floor(rng()*524288)/512
  const name=profile||nameFor(id)
  const o={id,name,index:i,star,host:star.name,generated:true,galaxy:star.galaxy,category:primary?'Generated moons':'Generated planets',
    method:'Procedural model',dist:star.dist,pos:new V(),localPos:new V(),seed,m,r:er*earth.r,axis,e,
    rings:!primary&&(profile==='Orven'||m>=7&&axis>.25*sqrt(star.luminosity)
      &&axis*AU*(1-e)*cbrt(m/(3*star.m))>7.2*er*earth.r&&rng()<.48)}
  if(star.catalogModel)o.catalogModel=true
  if(primary) o.primary=primary
  else o.moons=[]
  elements(o,center,sketch?null:frame(center,0),rng,profile,sketch)
  finish(o,profile,sketch)
  if(sketch)return o
  o.pole=new V().crossVectors(o.periDir,o.quadDir).normalize().applyAxisAngle(o.periDir,o.tilt*rad)
  // The average substellar longitude is stable in body coordinates. Keep
  // permanent ecosystems there while orbital libration moves the weather.
  if(o.k===1&&o.world.stellarLock){
    const M=o.anomaly*rad
    const n=o.periDir.clone().multiplyScalar(-cos(M)).addScaledVector(o.quadDir,-sin(M))
    n.applyMatrix3(frame(o,0).transpose())
    n.y=0
    o.world.substellar=n.normalize()
  }
  return o
}

function satellites(p,intro,sketch) {
  const r=stream(p.id+'/moons'),giant=p.k===3||p.k===4
  const count=intro?[0,0,1,5,3,2,1][p.index]:giant?2+floor(r()*5):floor(r()**2*3.4)
  p.hill=p.axis*(1-p.e)*cbrt(p.m/(3*p.star.m))
  let axis=p.r*(4.1+5*r())/AU
  for(let j=0;j<count;j++) {
    const neris=intro&&p.index===2,irid=intro&&p.index===3&&!j
    const er=neris?.305:irid?.262:min(.48,p.er*(giant?.06:.24))*(.09+.91*r()**1.4)
    const m=er**3*(neris?.62:irid?.47:p.eq<210?.26+.27*r():.49+.31*r())
    const e=.001+.028*r()**2
    if(j)axis=max(axis*(1.52+.74*r()),separated(p.moons[j-1],m,e,p.m,7))
    if(neris)axis=165000/AU
    if(irid)axis=5.6*p.r/AU
    axis=max(axis,roche(p,m,er,e))
    if(axis*(1+e)>.39*p.hill)break
    p.moons.push(body(p.star,j,m,er,axis,e,p,neris?'Neris':irid?'Irid':null,sketch))
  }
}

// The opening neighborhood follows the same thermal, orbital and satellite
// model with chosen masses, radii and distances to give a varied first route.
const opening=[
  ['Vey',.68,.88,.041],['Ossa',.32,.72,.57],['Pelara',1.11,1.04,1.01],
  ['Orven',138,10.5,3.7],['Cyrene',23,4.1,8.5],['Elan',14,3.65,17.8],['Kora',.093,.53,35.7]
]
// Cheap map previews have exactly the same identity, position and spectrum
// as a system, without allocating its planets and orbital elements.
export function generatedStar(galaxy,index=0) {
  const id=address(galaxy,index)
  const star=stellar(galaxy,index,id,galaxy.id==='mw'&&index===0)
  const r=stream(id+'/pole'),ct=2*r()-1,st=sqrt(1-ct*ct),a=TAU*r()
  star.pole=new V(st*cos(a),ct,st*sin(a))
  return star
}
export function systemFor(galaxy,index=0) {
  const id=address(galaxy,index),intro=galaxy.id==='mw'&&index===0
  return formDisk(generatedStar(galaxy,index),id,intro)
}
// A system as a chart needs it: its star, and each planet and moon with its id, name, size, orbit (axis, e,
// inclination, anomaly), rings, class (k), heat (eq, temp) and ocean, the very values systemFor gives. It
// leaves out each body's air, climate, composition, colour, pole and place in space, which is most of the cost: a map
// lays out hundreds of systems a sector and visits few.
export function systemSketch(galaxy,index=0) {
  const id=address(galaxy,index),intro=galaxy.id==='mw'&&index===0
  return formDisk(generatedStar(galaxy,index),id,intro,true)
}

// A separate namespace keeps the synthetic planets of HYG stars distinct
// from both survey addresses and measured exoplanets. Preserve the actual
// host position, spectrum, designation and the sky picker's buffer slot.
export function catalogDisk(source){
  return customDisk({...source,galaxy:milky,index:source.seed,catalogModel:true})
}
export function customDisk(source){
  const id=(source.catalogModel?'c1:':'')+source.id,r=stream(id+'/host')
  const ct=2*r()-1,st=sqrt(1-ct*ct),a=TAU*r()
  const pole=new V(st*cos(a),ct,st*sin(a))
  const luminosity=(source.r/sun.r)**2*(source.temp/5772)**4
  const ms=stellarMass(source),m=ms*SOLAR
  const lifespan=10*ms/luminosity,age=min(12.8,lifespan)*(.04+.9*r())
  const activity=clamp(ms**-.6/(1+age*.55),.03,1)
  const star={...source,generated:true,dist:source.dist??source.pos.length()/LY,
    localPos:new V(),planets:[],bodies:[],spec:source.spec||'Unknown',pole,
    ms,m,period:0,axis:0,spin:ms>1.4?.6+2*r():3+sqrt(age)*(6+9*r()),
    stellarMass:ms,g:MU*m*1000/source.r**2,luminosity,lifespan,age,activity,
    wind:activity*sqrt(luminosity)*3.5,density:5.513*m/(source.r/earth.r)**3,
    metallicity:clamp(.66*(r()+r()-1)+.15-.035*age,-1,.55),frostLine:2.7*sqrt(luminosity),
    habitableZone:[.95*sqrt(luminosity),1.67*sqrt(luminosity)]}
  return formDisk(star,id,false)
}
function formDisk(star,id,intro,sketch){
  const disk=stream(id+'/disk')
  const count=intro?opening.length:3+floor(disk()*7)
  const scale=sqrt(star.luminosity)
  let axis=max(4.2*star.r/AU,min(85,scale)*(.016+.45*disk()**2))
  const compact=1.44+disk()*.66
  for(let i=0;i<count;i++) {
    const r=stream(id+':'+i+'/formation')
    if(i)axis*=compact+.51*r()
    const e=.004+.103*r()**2
    const giant=r()<(axis>star.frostLine?.57:axis>.56*scale?.18:.065)*10**(.48*star.metallicity)
    let m=giant?min(.0016*star.m,7*95**r()):.065*103**r()
    let er=m<7?m**.275*(.92+r()*.14):m<60?2.32*(m/7)**.49:8.7+3.16*r()
    let profile
    if(intro)[profile,m,er,axis]=opening[i]
    axis=max(axis,roche(star,m,er,e))
    if(i)axis=max(axis,separated(star.planets[i-1],m,e,star.m,8))
    if(axis>1500&&i>=3)break
    const p=body(star,i,m,er,axis,e,null,profile,sketch)
    satellites(p,intro,sketch)
    star.planets.push(p)
  }
  star.bodies.push(star,...star.planets,...star.planets.flatMap(p=>p.moons))
  const names=new Set()
  for(const o of star.bodies) {
    const base=o.name
    for(let i=2;names.has(o.name);i++)o.name=base+' '+i
    names.add(o.name)
  }
  return sketch?star:updateGenerated(star,0)
}
export function generatedById(id) {
  if(typeof id!=='string'||id.length>120)return
  const parts=id.split(':')
  if(parts[0]!==VERSION||parts.length<3||parts.length>5)return
  const galaxy=all.get(parts[1])
  if(!galaxy?.gal||parts.slice(2).some(n=>!Number.isSafeInteger(+n)||+n<0||String(+n)!==n))return
  const host=systemFor(galaxy,+parts[2])
  if(parts.length===3)return host
  const p=host.planets[+parts[3]]
  return parts.length===4?p:p?.moons[+parts[4]]
}
