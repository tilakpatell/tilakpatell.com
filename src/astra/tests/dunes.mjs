// Dunes: a slip face at the angle sand rests at and a gentle back, crests
// about a spacing apart across the wind, on the flat ground of a dry world
// with air, the same for every asker, and nothing with the switch off.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {DUNE_TRAINS,DUNE_LEE,DUNE_REPOSE,DUNE_FRAMES,DUNEFIELD_TRAINS,DUNEFIELD_FRAMES,RELIEF_TOP,duneHeight,duneProfile,duneShare,duneAt,duneWind,duneHash,reliefPhase,reliefAt,reliefGLSL} from '../relief.js'
import {worldSand,setWorldSand} from '../dunes.js'

const lattice=(i,j)=>{const x=Math.sin((i&511)*127.1+(j&511)*311.7)*43758.5453;return x-Math.floor(x)}
const spacing=([k,crests])=>RELIEF_TOP/2**k/crests

test('A dune leans: a long back, a slip face no steeper than sand rests',()=>{
 assert.equal(duneProfile(0),0)
 assert.ok(Math.abs(duneProfile(1-DUNE_LEE)-1)<1e-12)
 assert.ok(duneProfile(.999999)<1e-6,'the wave closes on itself')
 for(const train of DUNE_TRAINS){
  const d=spacing(train),H=duneHeight(d)
  let lee=0,back=0
  for(let i=0;i<4000;i++){
   const t=i/4000,slope=H*(duneProfile(t+1/4000)-duneProfile(t))/(d/4000)
   lee=Math.min(lee,slope);back=Math.max(back,slope)
  }
  assert.ok(Math.abs(-lee-DUNE_REPOSE)<.002,`slip face ${Math.atan(-lee)*180/Math.PI} degrees`)
  assert.ok(back<Math.tan(15*Math.PI/180),`back ${Math.atan(back)*180/Math.PI} degrees`)
  assert.ok(H/d>1/15&&H/d<1/8,'a dune is a tenth or so of its spacing high')
 }
 assert.ok(spacing(DUNE_TRAINS[0])>100&&spacing(DUNE_TRAINS[0])<300&&spacing(DUNE_TRAINS[1])<40)
})
test('Crests lie across the wind about a spacing apart, and nowhere steeper than repose allows',()=>{
 // a point on the equator; the wind blows along the parallel (z here), north is y
 const up=[1,0,0],m=6.0e6,at=(y,z)=>duneAt(reliefPhase(m,y,z),lattice,up,1)
 let high=0,steep=0,crests=0,rising=false,prev=at(0,0)
 const step=.5,run=6000
 for(let z=step;z<run;z+=step){
  const h=at(0,z),slope=(h-prev)/step
  assert.ok(h>=0&&h<=duneHeight(spacing(DUNE_TRAINS[0]))+duneHeight(spacing(DUNE_TRAINS[1]))+1e-9)
  high=Math.max(high,h);steep=Math.max(steep,Math.abs(slope))
  if(rising&&slope<-.2)crests++
  rising=slope>0.02?true:slope<-.2?false:rising
  prev=h
 }
 assert.ok(high>8,`the tallest dune along 6 km is ${high.toFixed(1)} m`)
 // the two trains' faces can fall together, and a fading crest adds a little: under 45 degrees
 assert.ok(steep<1,`steepest ${Math.atan(steep)*180/Math.PI} degrees`)
 // small dunes every 24 m and large every 154 m: far more slip faces along the wind than across it
 let across=0;rising=false;prev=at(0,300)
 for(let y=step;y<run;y+=step){
  const h=at(y,300),slope=(h-prev)/step
  if(rising&&slope<-.2)across++
  rising=slope>0.02?true:slope<-.2?false:rising
  prev=h
 }
 assert.ok(crests>60,`${crests} slip faces along 6 km of wind`)
 assert.ok(across<crests/3,`${across} across it against ${crests} along`)
})
test('Sand fills flat provinces and leaves hills, fades at the poles, and is nothing without a share',()=>{
 assert.equal(duneShare(1,4),1)
 assert.equal(duneShare(1,70),0)
 assert.equal(duneShare(.2,30),0,'a little sand stays on the flattest ground')
 assert.ok(duneShare(.8,30)>.3,'much sand reaches the rolling ground')
 assert.ok(duneShare(.5,24)>0&&duneShare(.5,24)<.5)
 const phase=reliefPhase(6.0e6,100,2000)
 assert.equal(duneAt(phase,lattice,[1,0,0],0),0)
 assert.equal(duneAt(phase,lattice,[0,1,0],1),0)
 // a pixel wider than a dune draws none of it, and the big train outlasts the small
 assert.equal(duneAt(phase,lattice,[1,0,0],1,400),0)
 // the relief's own sum is as it was where a world has no sand
 const flat={amp:5,crease:.05,fine:.85}
 assert.equal(reliefAt(phase,lattice,{...flat,sand:0},[1,0,0]),reliefAt(phase,lattice,flat,[1,0,0]))
 assert.ok(reliefAt(phase,lattice,{...flat,sand:1},[1,0,0])>=reliefAt(phase,lattice,flat,[1,0,0]))
})
test('A world\'s sand is read from what the height is asked with, and a named world says its own',()=>{
 setElevations([])
 assert.equal(worldSand(2,77,5000,300),0,'nothing with the switch off')
 setElevations(['relief','dunes'])
 let some=0,none=0
 for(let seed=1;seed<=400;seed++){
  const s=worldSand(2,seed,5000,300)
  assert.ok(s>=0&&s<=1)
  assert.equal(s,worldSand(2,seed,5000,300))
  if(s>0)some++;else none++
  assert.equal(worldSand(2,seed,1500,300),0,'a small body holds no air')
  assert.equal(worldSand(2,seed,5000,90),0,'frozen')
  assert.equal(worldSand(2,seed,5000,1200),0,'molten')
  assert.equal(worldSand(0,seed,5000,300),0,'airless')
  assert.equal(worldSand(1,seed,5000,300),0)
  assert.equal(worldSand(6,seed,5000,300),0)
 }
 assert.ok(some>200&&none>60,`${some} with sand seas, ${none} without`)
 setWorldSand(4127.5,.7)
 assert.equal(worldSand(0,4127.5,5232,318),.7)
 assert.equal(worldSand(2,4127.5,900,318),.7,'a named world\'s own share is its own, whatever its kind')
 assert.throws(()=>setWorldSand(1,2))
 setElevations([])
})
test('The shader carries the same trains',async()=>{
 assert.doesNotMatch(reliefGLSL,/trDunes/,'no dune text with the switch off')
 setElevations(['relief','dunes'])
 const on=(await import('../relief.js?dunes')).reliefGLSL
 setElevations([])
 assert.match(on,/uniform float uReliefSand/)
 assert.match(on,/h\+=trDunes\(rel0,up0,amp,footprint\)/)
 for(const [i,[k,crests]] of DUNE_TRAINS.entries()){
  assert.ok(on.includes(`uReliefPhase[${k}]`))
  assert.ok(on.includes(String(Math.fround(DUNE_FRAMES[i][4]))),'the octave\'s frame')
  assert.ok(on.includes(String(Math.fround(crests))+'.,')||on.includes(String(crests)+'.,'))
 }
})
// Elevation 'dunefields': sand seas as fields whose crests break, fork and turn.
test('Dune fields: off, the trains as they were; on, crests along the local wind, breaking, in fields',()=>{
 const up=[1,0,0],m=6.0e6,P=(y,z)=>reliefPhase(m,y,z)
 const trains=[0,1,2,3].map(i=>duneAt(P(i*731,i*977),lattice,up,1))
 setElevations(['relief','dunes','dunefields'])
 try{
  const fields=[0,1,2,3].map(i=>duneAt(P(i*731,i*977),lattice,up,1))
  assert.notDeepEqual(fields,trains,'the switch moves the ground')
  // walk along the local wind from a point in a full field, and across it
  let y0=0,z0=0
  for(let i=0;i<400;i++){const w=duneWind(P(i*977,i*613),lattice,up);if(w&&w[3]>=1){y0=i*977;z0=i*613;break}}
  const [wx,wy,wz]=duneWind(P(y0,z0),lattice,up),along=Math.hypot(wy,wz),dy=wy/along,dz=wz/along
  assert.ok(Math.abs(wx)<1e-12,'the wind lies along the ground')
  const at=(s,c)=>duneAt(P(y0+s*dy-c*dz,z0+s*dz+c*dy),lattice,up,1)
  let high=0,steep=0,crests=0,across=0,rising=false,prev=at(0,0)
  for(let s=.5;s<1500;s+=.5){
   const h=at(s,0),slope=(h-prev)/.5
   assert.ok(h>=0&&h<=duneHeight(spacing(DUNEFIELD_TRAINS[0]))+duneHeight(spacing(DUNEFIELD_TRAINS[1]))+1e-9)
   high=Math.max(high,h);steep=Math.max(steep,Math.abs(slope))
   if(rising&&slope<-.2)crests++
   rising=slope>.02?true:slope<-.2?false:rising
   prev=h
  }
  rising=false;prev=at(0,0)
  for(let c=.5;c<1500;c+=.5){const h=at(0,c),slope=(h-prev)/.5;if(rising&&slope<-.2)across++;rising=slope>.02?true:slope<-.2?false:rising;prev=h}
  assert.ok(high>8,`the tallest dune along 1.5 km of wind is ${high.toFixed(1)} m`)
  assert.ok(steep<1,`steepest ${(Math.atan(steep)*180/Math.PI).toFixed(0)} degrees`)
  assert.ok(crests>10&&across<crests/2,`${crests} slip faces along the wind, ${across} across it`)
  // the same spacing as the trains', on twice the corners
  assert.ok(Math.abs(spacing(DUNEFIELD_TRAINS[0])-spacing(DUNE_TRAINS[0]))<1e-9)
  // a sand sea has flats: some ground in a sea carries no dunes
  let flat=0
  for(let i=0;i<400;i++){const w=duneWind(P(i*1531,i*2297),lattice,up);if(w&&w[3]===0)flat++}
  assert.ok(flat>20&&flat<380,`${flat} of 400 points between fields`)
 }finally{setElevations([])}
})
test('A dune field\'s corners each have their own phase, unrelated to their neighbours\'',()=>{
 // (the lattice is a smooth value noise; the trains take a corner's lattice value, so neighbours agree)
 let near=0
 for(let i=0;i<2000;i++)near+=Math.abs(duneHash(i,i*3,i*7,0)-duneHash(i+1,i*3,i*7,0))<.1?1:0
 assert.ok(near/2000<.25,`neighbours within a tenth of a turn: ${(100*near/2000).toFixed(0)}%`)
 assert.equal(duneHash(3,4,5,0),duneHash(3+512,4-512,5,0),'the lattice wraps at 512 cells')
 assert.notEqual(duneHash(3,4,5,0),duneHash(3,4,5,1),'each train its own')
})
test('The shader carries the fields only with the switch on, and the trains as they were without it',async()=>{
 setElevations(['relief','dunes'])
 const off=(await import('../relief.js?dunes-only')).reliefGLSL
 setElevations(['relief','dunes','dunefields'])
 const on=(await import('../relief.js?dunefields')).reliefGLSL
 setElevations([])
 assert.doesNotMatch(off,/trDunefieldTrain|trDuneHash/)
 assert.match(off,/float trDunes\(/)
 assert.match(on,/float trDunes\(/);assert.match(on,/float trDuneTrains\(/);assert.match(on,/trDunefieldTrain/)
 for(const [i,[k]] of DUNEFIELD_TRAINS.entries()){
  assert.ok(on.includes(`uReliefPhase[${k}]`))
  assert.ok(on.includes(String(Math.fround(DUNEFIELD_FRAMES[i][4]))),'the octave\'s frame')
 }
})
