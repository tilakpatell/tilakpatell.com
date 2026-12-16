// The relief elevation: one detail function from the ground to the horizon.
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.__ASTRA_ELEVATE__='relief'
const {setElevations,terrainVersion,TERRAIN_ELEVATIONS}=await import('../elevate.js')
const {terrainHeight,terrainGLSL,reliefSlope,reliefUniforms}=await import('../terrain.js')
const R=await import('../relief.js')
const {lookup}=await import('../expedition.js')
const pelara=lookup('u1:mw:0:2')
const rad=Math.PI/180
const at=(lon,lat)=>({x:Math.cos(lat*rad)*Math.cos(lon*rad),y:Math.sin(lat*rad),z:Math.cos(lat*rad)*Math.sin(lon*rad)})
const unit=v=>{const l=Math.hypot(v.x,v.y,v.z);return {x:v.x/l,y:v.y/l,z:v.z/l}}
const ground=(o,n)=>terrainHeight(n,o.k,o.seed,o.r,false,o.eq||o.temp||0,0,true)*o.r*1000
// A lowland (a dry plain) and a mountain belt on Pelara.
const lowland=at(-66,20),mountain=at(-52,30)
function slopes(o,d,spacing,count=400){
 const m=o.r*1000,e=unit({x:-d.z,y:0,z:d.x}),out=[]
 for(let i=0;i<count;i++){
  const t=i*spacing*3.7/m,a=unit({x:d.x+e.x*t,y:d.y,z:d.z+e.z*t}),b=unit({x:a.x+e.x*spacing/m,y:a.y,z:a.z+e.z*spacing/m})
  out.push(Math.atan(Math.abs(ground(o,b)-ground(o,a))/spacing)/rad)
 }
 return out.sort((p,q)=>p-q)
}

test('The shader carries the relief only when the elevation is on, and the ground names it',()=>{
 for(const name of ['trReliefDetail(','trReliefSlope(','trReliefCharacter(','uReliefPhase['])assert.ok(terrainGLSL.includes(name),name)
 assert.ok(TERRAIN_ELEVATIONS.includes('relief'))
 assert.notEqual(terrainVersion(),0)
})

test('The shader and the CPU use the same relief numbers',()=>{
 const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
 for(const v of [R.RELIEF_TOP,R.RELIEF_WARP,R.RELIEF_GAIN,R.RELIEF_FINE_GAIN,1-R.RELIEF_WEIGHT,R.RELIEF_WEIGHT,R.RELIEF_RILL_DEPTH,2*Math.PI*R.RELIEF_RILLS])
  assert.ok(R.reliefGLSL.includes(f(v)),String(v))
 for(const n of ['province*(42.+60.*up)+140.*mountain','.75-1.6*smoothstep(.15,.75,mountain),1.-.25*mountain','province*26.+60.*mountain','province*11.+26.*mountain'])
  assert.ok(R.reliefGLSL.includes(n),n)
 const c=R.reliefCharacter(1,.1,0,0)
 assert.ok(c.amp>0&&c.fine===1&&c.crease===.75)
})

test('Dropping the octaves under a pixel leaves the coarser ones where they were',()=>{
 // A coarser octave never depends on a finer one: drawn at a footprint,
 // the sum differs from the full one by no more than the octaves it drops.
 const o=pelara,m=o.r*1000,up=[lowland.x,lowland.y,lowland.z]
 let s=7
 const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
 const noise=(i,j)=>{let h=Math.imul(i*73856093^j*19349663,0x27d4eb2d);h^=h>>>15;return (h>>>0)/4294967296}
 const character={amp:60,crease:.3,fine:1}
 for(let k=0;k<50;k++){
  const p=[lowland.x*m+5000*rnd(),lowland.y*m+5000*rnd(),lowland.z*m+5000*rnd()]
  const phase=R.reliefPhase(...p)
  const full=R.reliefAt(phase,noise,character,up,0)
  for(const footprint of [1,10,100]){
   let dropped=0,a=character.amp,wave=R.RELIEF_TOP
   for(let j=0;j<R.RELIEF_OCTAVES;j++){if(2*footprint>.5*wave)dropped+=a*1.6;a*=wave>100?R.RELIEF_GAIN:R.RELIEF_FINE_GAIN;wave/=2}
   assert.ok(Math.abs(R.reliefAt(phase,noise,character,up,footprint)-full)<=dropped+1e-9)
  }
 }
})

test('The ground with relief has no step: a centimetre apart is under a centimetre',()=>{
 const m=pelara.r*1000
 for(const d of [lowland,mountain])for(let i=0;i<200;i++){
  const a=unit({x:d.x+i*7.3/m,y:d.y+i*3.1/m,z:d.z}),b=unit({x:a.x+.01/m,y:a.y,z:a.z})
  assert.ok(Math.abs(ground(pelara,a)-ground(pelara,b))<.01*Math.tan(80*rad))
 }
})

test('Lowland rolls and mountains are steep, at every scale from a metre to a hundred',()=>{
 // Slopes in degrees, median of 400 pairs a spacing apart. Without the
 // relief Astra's lowland is under 1 degree at every spacing.
 const low=[1,16,64].map(s=>slopes(pelara,lowland,s)[200]),high=[16,64].map(s=>slopes(pelara,mountain,s)[200])
 setElevations([])
 const before=[1,16,64].map(s=>slopes(pelara,lowland,s)[200])
 setElevations(['relief'])
 console.log('lowland median slope at 1, 16, 64 m:',before.map(v=>v.toFixed(2)).join(', '),'->',low.map(v=>v.toFixed(2)).join(', '),'degrees; mountain at 16, 64 m:',high.map(v=>v.toFixed(1)).join(', '))
 for(const v of low)assert.ok(v>1&&v<4,v)
 for(const v of before)assert.ok(v<1,v)
 for(const v of high)assert.ok(v>10&&v<28,v)
})

test('The relief slope is tangent to the ground and agrees with the height',()=>{
 const m=pelara.r*1000
 for(const d of [lowland,mountain]){
  const g=reliefSlope(d,pelara,0,0)
  assert.ok(Math.abs(g.x*d.x+g.y*d.y+g.z*d.z)<1e-6*Math.hypot(g.x,g.y,g.z)+1e-9)
  assert.ok(Number.isFinite(g.x)&&Math.hypot(g.x,g.y,g.z)<5)
 }
 setElevations([])
 const off=reliefSlope(lowland,pelara)
 setElevations(['relief'])
 assert.deepEqual(off,{x:0,y:0,z:0})
})

test('The point under the eye carries the relief the shader adds to',()=>{
 const m=pelara.r*1000,eye=unit(lowland),u=reliefUniforms({obj:pelara,eye:{x:eye.x*(1+3/m),y:eye.y*(1+3/m),z:eye.z*(1+3/m)},tide:0})
 assert.ok(u.uReliefCharacter[0]>0&&Number.isFinite(u.uReliefGround))
 assert.equal(u.uReliefPhase.length,R.RELIEF_OCTAVES*3)
})

test('The lattice phase is centred on zero and reads the same a period away',async()=>{
 const M=6625840
 // The terrain noise as the renderer uploads it, read as the shader reads it.
 const {createTerrainTexture}=await import('../terrain.js')
 const px=createTerrainTexture({DataTexture:function(d){this.image={data:d}},RepeatWrapping:0,LinearMipmapLinearFilter:0,LinearFilter:0,RGBAFormat:0}).image.data
 const lattice=(i,j)=>px[((i&511)+(j&511)*512)*4]/255
 let s=7;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
 for(let i=0;i<40;i++){
  const p=[(2*rnd()-1)*M,(2*rnd()-1)*M,(2*rnd()-1)*M]
  const phase=R.reliefPhase(...p,new Float64Array(R.RELIEF_OCTAVES*3))
  // Within half a period of zero, where a float holds the most of a cell.
  for(const v of phase)assert.ok(v>=-256&&v<=256,String(v))
  // The detail is the same function with every phase moved a whole period,
  // so centring moves no ground.
  const far=phase.map((v,k)=>v+512*((k%5)-2))
  const ch={amp:60,crease:.4,fine:1},up=p.map(v=>v/Math.hypot(...p))
  assert.ok(Math.abs(R.reliefAt(phase,lattice,ch,up)-R.reliefAt(far,lattice,ch,up))<1e-9)
 }
})
