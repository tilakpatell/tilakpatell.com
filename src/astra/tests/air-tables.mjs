// Elevation 'air': the planet's two scattering tables (src/airtables.js).
// The reference is tests/air-reference.json, a path-traced sky of the same
// air written by tests/air-reference.mjs (all orders, real phase functions,
// its own sun column, no tables).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {setElevations,elevated} from '../elevate.js'
import {airModel,airModelKey,surfaceAlbedo,buildAirTables,packAirTables,toHalf,airTableGLSL,AIR_GRADE,AIR_ROWS,AIR_T_W,AIR_T_H,AIR_PSI_SCALE} from '../airtables.js'
import {CASES} from './air-reference.mjs'
import {aerosolGLSL,aerosolColumn,aerosolHere} from '../aerosol.js'

const reference=JSON.parse(fs.readFileSync(new URL('./air-reference.json',import.meta.url),'utf8'))
const earth={r:6371,air:.015,ray:[.052,.122,.296],albedo:.3}
const model=airModel(earth,true),tables=buildAirTables(model)
const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2]
const dirOf=(el,az)=>{const e=el*Math.PI/180,a=az*Math.PI/180;return [Math.cos(e)*Math.cos(a),Math.sin(e),Math.cos(e)*Math.sin(a)]}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// Astra's baseline clear-air march (air.js at a9405ee: airLight and
// applyAir with no cloud), line for line, for the same air.
function baseline(ro,rd,sun,quality=1){
  const H=model.H,TOP=model.top,uRay=model.ray,mie=model.mie,tint=model.mieTint,A=6.25
  const airLight=(h,mu)=>{
    const r=1+H*h,horizon=Math.sqrt(Math.max(0,H*h*(r+1)))/r
    if(mu+horizon<-.006)return [0,0,0]
    const q=[1,A],curv=q.map(x=>.63662*H/(r*x))
    let tau=q.map((x,i)=>Math.exp(-h*x)/(.53*Math.abs(mu)+Math.sqrt(.2209*mu*mu+curv[i])))
    if(mu<0){
      const low=Math.max(0,h-r*mu*mu/(H*(1+Math.sqrt(Math.max(0,1-mu*mu)))))
      tau=q.map((x,i)=>2*Math.exp(-low*x)/Math.sqrt(curv[i])-tau[i])
    }
    const s=smooth(-.006,.006,mu+horizon)
    return uRay.map((k,c)=>s*Math.exp(-k*tau[0]-mie*tint[c]*tau[1]))
  }
  const hg=(c,g)=>{const d=1+g*g-2*g*c;return .25*(1-g*g)/(d*Math.sqrt(d))}
  const center=-dot(ro,rd),tangent=ro.map((x,i)=>x+rd[i]*center),impact2=dot(tangent,tangent)
  const delta=TOP*TOP-impact2
  if(delta<=0)return [0,0,0]
  const half=Math.sqrt(delta),start=Math.max(-center,-half),end=half
  const layer=1+H*1.46,low=Math.sqrt(Math.max(0,layer*layer-impact2)),cl=x=>Math.min(end,Math.max(start,x))
  const enter=cl(-low),leave=cl(low),thickness=(leave-enter)/H
  const muV=Math.min(1,Math.max(-1,dot(sun,rd))),phaseR=.28*(1+muV*muV),phaseM=1.02*hg(muV,.84)
  const spectral=[.64,.87,1.25],nHigh=3+Math.floor(3*quality)
  const nFront=enter>start?nHigh:0,nBack=end>leave?nHigh:0
  const samples=3+2*quality+Math.min(9+10*quality,.46*thickness),nBody=leave>enter?Math.ceil(samples):0
  const trans=[1,1,1],result=[0,0,0]
  let prev=start
  for(let i=0;i<nFront+nBody+nBack;i++){
    let next
    if(i<nFront){const a=1-(i+1)/nFront;next=enter+(start-enter)*a*a}
    else if(i<nFront+nBody)next=enter+(leave-enter)*Math.min(1,(i+1-nFront)/samples)
    else{const a=(i+1-nFront-nBody)/nBack;next=leave+(end-leave)*a*a}
    const t=(prev+next)/2,dt=(next-prev)/H;prev=next
    const p=tangent.map((x,k)=>x+rd[k]*t),r=Math.hypot(...p),h=Math.max(0,(r-1)/H),mu=dot(p,sun)/r
    const direct=airLight(h,mu),daylight=smooth(-.19,.14,mu),dM=mie*A*Math.exp(-A*h)
    for(let k=0;k<3;k++){
      const dR=uRay[k]*Math.exp(-h),ext=dR+dM
      const src=direct[k]*(phaseR*dR*spectral[k]+phaseM*dM)+daylight*(dR*.10*spectral[k]+dM*.13)
      const att=Math.exp(-ext*dt)
      result[k]+=trans[k]*(1-att)*src/Math.max(ext,1e-7);trans[k]*=att
    }
  }
  return result
}

test('The air elevation is off unless asked for, and then swaps the stand-in for the tables',async()=>{
  assert.equal(elevated('air'),false)
  const off=(await import('../air.js')).airGLSL
  assert.ok(!off.includes('uAirTable')&&off.includes('daylight*(dR*.10*spectral+dM*.13)'))
  try{
    setElevations(['air'])
    const on=(await import('../air.js?elevated-air')).airGLSL
    assert.ok(on.includes('uniform sampler2D uAirTable')&&on.includes('airPsi(r,mu)*(dR+dS)'))
    // Desert dust is aerosol in the march, not a blend toward a flat colour.
    assert.ok(on.includes('airDustTint(mie)')&&on.includes('if(uDesert>0.&&false)'))
    assert.ok(!on.includes('daylight*(dR*.10*spectral+dM*.13)'))
    const main=(await import('../shader.js?elevated-air')).mainFrag
    // The tables ride in the ring's unit: no sampler is added.
    const units=text=>[...text.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+([^;]+);/g)].flatMap(m=>m[1].split(',')).length
    assert.ok(units(main)<=16,'the ground program must stay within 16 sampler units')
  }finally{setElevations([])}
})

test('The transmittance table agrees with the column integrated directly',()=>{
  const {H,top,ray,mie,mieTint,ozone,ozoneAt,ozoneWidth}=model
  for(const [km,mu] of [[0,1],[0,.5],[0,.05],[0,0],[3,-.02],[20,.2],[60,-.1]]){
    const r=1+km/6371,d=-r*mu+Math.sqrt(r*r*(mu*mu-1)+top*top),n=4000,od=[0,0,0]
    for(let i=0;i<n;i++){
      const t=d*(i+.5)/n,h=(Math.sqrt(t*t+2*r*mu*t+r*r)-1)/H
      for(let k=0;k<3;k++)od[k]+=(ray[k]*Math.exp(-h)+mie*mieTint[k]*6.25*Math.exp(-6.25*h)+ozone[k]*Math.max(0,1-Math.abs(h-ozoneAt)/ozoneWidth)/ozoneWidth)*d/n/H
    }
    const got=tables.transmittance(r,mu)
    for(let k=0;k<3;k++)assert.ok(Math.abs(got[k]-Math.exp(-od[k]))<.012,`T at ${km} km, mu ${mu}, channel ${k}: ${got[k]} against ${Math.exp(-od[k])}`)
  }
  // Below the planet's edge the sun is gone; above the air nothing dims it.
  assert.deepEqual(tables.sunLight(1,-.05),[0,0,0])
  assert.deepEqual(tables.sunLight(2,.5),[1,1,1])
})

test('The tables follow the path-traced sky from noon to six degrees below the horizon, where the baseline does not',()=>{
  assert.equal(reference.cases.length,CASES.length)
  let worstNew=1,worstOld=1,twilightOld=Infinity
  CASES.forEach((c,i)=>{
    const ref=reference.cases[i]
    assert.equal(ref.name,c.name)
    // Cases the reference itself has not resolved are not a yardstick.
    if(ref.relativeError>.12)return
    const now=lum(tables.radiance(c.eye,c.dir,c.sun,{steps:64}).L)/lum(ref.L),old=lum(baseline(c.eye,c.dir,c.sun))/lum(ref.L)
    const ground=c.name.startsWith('sun')
    const below=ground&&/sun -/.test(c.name),low=ground&&/sun [05] /.test(c.name)
    const factor=x=>Math.max(x,1/x)
    // In the measured haze (aerosol.js) the light scattered more than once is most of the low sky: near
    // the horizon 2.5 times the single at noon and 20 times at sunset looking away (makeMC's split). The
    // tables' higher orders (an isotropic second order, scaled) give 55 to 85 % of it there, the measured
    // worst held here so any loss fails; at noon and on the limb they stay close
    // (docs/superpowers/left/orbit-planets/astra-air-tables-higher-orders-in-measured-haze.md).
    assert.ok(factor(now)<(below?2.6:low?1.9:ground?1.3:1.15),`${c.name}: tables ${now.toFixed(2)} of the reference`)
    worstNew=Math.max(worstNew,factor(now));worstOld=Math.max(worstOld,factor(old))
    if(below)twilightOld=Math.min(twilightOld,factor(old))
  })
  // The number this elevation must move: the worst ratio to the reference.
  // (Away from the sun at six degrees below, the table method reads half the
  // reference: its higher orders assume the neighbourhood is lit alike.)
  assert.ok(worstNew<2.6,'worst table error '+worstNew.toFixed(2))
  assert.ok(worstOld>50&&twilightOld>5,'the baseline is far from the reference in twilight: worst '+worstOld.toFixed(0)+', least '+twilightOld.toFixed(1))
})

// The sun at 60 degrees, the study's noon case. Overhead and toward the sun
// are within 5%; away from the sun the tables are up to 5.7% brighter, where
// the path-traced reference sits between the two.
test('Noon overhead stays within 6% of the baseline picture; toward the horizon the measured haze pales it, and it stays blue',()=>{
  // The baseline's air held a South Pole's aerosol (0.016) on every world; the
  // measured column (aerosol.js, 0.12) veils the low sky: the horizon brighter
  // by a fifth to a quarter, the zenith as it was.
  const eye=[0,1+.002/6371,0],sun=dirOf(60,0)
  for(const [el,az] of [[90,0],[2,0],[10,0],[2,180],[8,180],[20,180],[20,90]]){
    const rd=dirOf(el,az),now=tables.radiance(eye,rd,sun,{steps:64}).L.map((c,k)=>c*AIR_GRADE[k]),old=baseline(eye,rd,sun),ratio=lum(now)/lum(old)
    if(el===90)assert.ok(Math.abs(ratio-1)<.06,`overhead: ${ratio.toFixed(3)} of the baseline`)
    else assert.ok(ratio>=1&&ratio<1.35,`view ${el} ${az}: ${ratio.toFixed(3)} of the baseline`)
    assert.ok(now[2]/now[0]>=old[2]/old[0],`view ${el} ${az}: as blue as the baseline or more`)
  }
})

test('Sky light on the ground warms and dims as the sun goes down',()=>{
  const noon=tables.skyLight(Math.sin(60*Math.PI/180)),low=tables.skyLight(Math.sin(5*Math.PI/180)),set=tables.skyLight(0),dusk=tables.skyLight(Math.sin(-6*Math.PI/180))
  // (the noon sky light is more than twice as blue as red: the gas's 3.6 brought down by a haze that
  // scatters blue too, but less than the gas, aerosol.js's spectrum)
  assert.ok(noon[2]/noon[0]>2&&low[2]/low[0]<2.2&&set[2]/set[0]<1.5,`blue over red at noon ${(noon[2]/noon[0]).toFixed(2)}, low ${(low[2]/low[0]).toFixed(2)}, set ${(set[2]/set[0]).toFixed(2)}`)
  assert.ok(lum(noon)>lum(low)&&lum(low)>lum(set)&&lum(set)>50*lum(dusk)&&lum(dusk)>0)
})

test('Thick air stays finite and glows',()=>{
  const thick=buildAirTables(airModel({r:6000,air:.03,ray:[.5,1.1,2.6],albedo:.3}))
  for(const v of thick.psi)assert.ok(Number.isFinite(v)&&v>=0)
  const sky=thick.radiance([0,1+1e-6,0],dirOf(90,0),dirOf(60,0),{steps:96}).L
  assert.ok(lum(sky)>.2&&lum(sky)<1.5,'a pale bright sky: '+lum(sky).toFixed(3))
  assert.ok(thick.sunLight(1,.5)[2]<.01,'the sun is deep orange through it')
})

test('The atlas packs to half floats one texture can filter',()=>{
  for(const x of [0,1,.5,1e-5,3.25e-3,123.456,65504])assert.ok(Math.abs(new Float16ArrayLike(toHalf(x)).value-x)<=Math.max(6e-8,x*.0005),'half of '+x)
  const data=packAirTables(tables,AIR_T_W,11)
  assert.equal(data.length,AIR_T_W*(AIR_ROWS+11)*4)
  const half=(x,y,k)=>new Float16ArrayLike(data[4*(y*AIR_T_W+x)+k]).value
  assert.ok(Math.abs(half(0,0,1)-tables.T[1])<1e-3)
  assert.ok(Math.abs(half(5,AIR_T_H+9,2)/AIR_PSI_SCALE-tables.psi[3*(9*32+5)+2])<1e-3*tables.psi[3*(9*32+5)+2]+1e-7)
  assert.ok(airTableGLSL.includes('uAirTable'))
  assert.notEqual(airModelKey(model),airModelKey({...model,mie:model.mie*2}))
})

test('The column cap is lifted only with the elevation',async()=>{
  const {characterizeWorld}=await import('../worlds.js')
  const world=()=>({pressure:30,temp:420,eq:400,k:2,g:9,star:{age:4},albedo:.3,density:5,tidalHeating:0,air:.01,r:6000,spin:1,internalHeat:0,greenhouse:0})
  const rng=()=>.5
  const off=world();characterizeWorld(off,rng)
  let on
  try{setElevations(['air']);on=world();characterizeWorld(on,rng)}finally{setElevations([])}
  assert.equal(off.absorb,undefined)
  assert.ok(on.ray[2]>2.5*off.ray[2],'thirty columns scatter more than the capped 1.65')
  assert.equal(on.absorb.length,3)
})

// Decode an IEEE half float.
function Float16ArrayLike(bits){
  const e=(bits>>10)&31,m=bits&1023,s=bits&0x8000?-1:1
  this.value=e===0?s*m*2**-24:e===31?(m?NaN:s*Infinity):s*(1+m/1024)*2**(e-15)
}

test('Under the air elevation the ground is never erased: visibility follows the aerosol, by weather',async()=>{
  // Meteorological visibility, 3.912 over the extinction per km at the ground
  // (2% contrast), from the march's own coefficients: Rayleigh uRay per scale
  // height, aerosol airMie() x 6.25 per scale height, on Pelara (Earth-like,
  // 9.94 km scale height, uRay.g .122, haze .15).
  try{
    setElevations(['air'])
    const {airGLSL}=await import('../air.js?visibility')
    // The mirror below must stay the shader's.
    assert.ok(airGLSL.includes(`(${aerosolGLSL}+.05*uRegion.z+(.10+.10*uWeather.y)*uDesert+.20*uRegion.z+.03*uRegion.y)`))
    assert.ok(airGLSL.includes('if(uRegion.z+.3*uRegion.y>0.&&false)')&&airGLSL.includes('if(uDesert>0.&&false)'))
  }finally{setElevations([])}
  // the measured background (aerosol.js: MACv2's 0.12 on an Earth), then the weather's own
  const mie=({haze=.15,humid=0,snow=0,rain=0,wind=0,desert=0,jungle=0})=>aerosolHere(aerosolColumn(haze),{snow,humid})+.05*rain+(.10+.10*wind)*desert+.20*rain+.03*jungle
  const km=w=>3.912/((.122+6.25*mie(w))/9.94)
  assert.ok(km({})>30&&km({})<60,'a clear day sees 30 to 60 km, as a real one: '+km({}))
  assert.ok(km({snow:1})>70,'polar air sees further: '+km({snow:1}))
  assert.ok(km({humid:1,jungle:1})>15&&km({humid:1,jungle:1})<35,'humid forest air: '+km({humid:1,jungle:1}))
  const calm=km({desert:1}),windy=km({desert:1,wind:2}),rain=km({rain:1})
  // a desert's background column is 0.2 to 0.4 (visibility 14 to 28 km); blowing dust closes it further
  assert.ok(calm>14&&calm<30,'calm desert dust: '+calm)
  assert.ok(windy>8&&windy<20,'blowing dust: '+windy)
  assert.ok(rain>8&&rain<30,'the heaviest local rain: '+rain)
})

test('The ground the tables bounce light off is the world without its clouds',()=>{
  // open water 0.06, land 0.18, ice 0.6, by the world's own shares
  assert.ok(Math.abs(surfaceAlbedo({k:1,ocean:1,ice:0})-.06)<1e-12)
  assert.ok(Math.abs(surfaceAlbedo({k:1,ocean:0,ice:0})-.18)<1e-12)
  assert.ok(Math.abs(surfaceAlbedo({k:1,ocean:.5,ice:1})-.6)<1e-12)
  const pelara={k:1,r:6625.84,air:.015,ray:[.052,.122,.296],ocean:.79,ice:.117}
  assert.ok(Math.abs(surfaceAlbedo(pelara)-.145)<.005,'Pelara: '+surfaceAlbedo(pelara))
  assert.equal(airModel(pelara).albedo,surfaceAlbedo(pelara))
  // a world that says its own, or says nothing of its seas, keeps what it had
  assert.equal(surfaceAlbedo({k:1,ocean:.7,albedo:.22}),.22)
  assert.equal(surfaceAlbedo({k:2}),.3)
  assert.equal(surfaceAlbedo({k:3,ocean:0}),.3,'a giant has no ground under its deck')
  assert.equal(model.albedo,.3,'the reference sky was traced over 0.3')
  for(let sea=0;sea<1;sea+=.1)assert.ok(surfaceAlbedo({k:1,ocean:sea+.1})<surfaceAlbedo({k:1,ocean:sea}),'more sea, a darker ground')
})

test('Looking down through clear air the tables stand by the path tracer over a real ground, and the veil thins with it',()=>{
  // tests/air-reference.mjs's makeMC, 60,000 paths a channel, on Pelara's air
  // (H .0015, molecular column .052 .122 .296, the measured aerosol .12 with
  // its spectrum: aerosol.js; seed 20261216), the sun at .9: the air's own
  // light from 60 km, looking 26 degrees below level and straight down, over a
  // ground that returns 0.1 and one that returns 0.3.
  const traced={
    .1:[[26,[.060,.101,.181]],[90,[.038,.070,.133]]],
    .3:[[26,[.117,.172,.264]],[90,[.080,.127,.207]]],
  }
  const air={r:6625.84,air:.015,ray:[.052,.122,.296]}
  const look=(t,down)=>{const a=down*Math.PI/180;return t.radiance([0,1+60/air.r,0],[Math.cos(a)+1e-9,-Math.sin(a),0],[Math.sqrt(1-.81),.9,0],{steps:96}).L}
  const dark=buildAirTables(airModel({...air,albedo:.1})),bright=buildAirTables(airModel({...air,albedo:.3}))
  for(const [down,ref] of traced[.1]){
    const L=look(dark,down)
    // (the measured haze's higher orders, as in the sky above: red straight down reads 0.79)
    for(let k=0;k<3;k++)assert.ok(L[k]/ref[k]>.75&&L[k]/ref[k]<1.05,`over 0.1, ${down} down, channel ${k}: ${(L[k]/ref[k]).toFixed(2)} of the reference`)
  }
  // over 0.3 the tables are further under (their higher orders spread the ground's light every way;
  // in the measured haze red straight down reads 0.51)
  for(const [down,ref] of traced[.3]){
    const L=look(bright,down)
    for(let k=0;k<3;k++)assert.ok(L[k]/ref[k]>.45&&L[k]/ref[k]<.9,`over 0.3, ${down} down, channel ${k}: ${(L[k]/ref[k]).toFixed(2)}`)
  }
  // the veil's blue over a clear-sky ground is at least an eighth thinner than over a cloud deck's brightness
  const thin=look(dark,26)[2]/look(bright,26)[2]
  assert.ok(thin<.875&&thin>.7,'blue veil over 0.1 against 0.3: '+thin.toFixed(3))
})
