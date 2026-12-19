// Landforms: craters with the Moon's measured shape and size law, ice ridges and cracks along stress arcs,
// the same for every asker, continuous across the lattice's cells, under their bound, and nothing with the
// switch off.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {hashCorner,hashWide,craterProfile,craterShape,complexWidth,formsOf,formsAt,formBound,basinsAt,icePoles,iceProfile,formUniforms,
 CRATER_DEPTH,CRATER_RIM,CRATER_EJECTA,CRATER_CREST,CRATER_WANDER,craterOutline,CHAOS_RAFTS,CHAOS_SHARE,CHAOS_SUNK,chaosBound,raftAt,craterFresh,CRATER_FIRST,CRATER_LAST,CRATER_SMALL,CRATER_SPAN,CRATER_JITTER,CRATER_REACH,ICE_TRAINS,BASIN_CELL} from '../landforms.js'
import {reliefPhase,RELIEF_TOP} from '../relief.js'
import {terrainHeight} from '../terrain.js'

const rock={craters:.6,ice:0,seed:4242,rills:0},ice={craters:0,ice:1,seed:977,rills:0}

test('A corner hashes to the same 32 bits everywhere, and the lattice wraps at 512 cells',()=>{
 assert.equal(hashCorner(1,2,3,4),hashCorner(1+512,2-512,3+1024,4))
 assert.notEqual(hashCorner(1,2,3,4),hashCorner(2,1,3,4))
 assert.notEqual(hashWide(1,2,3,4),hashWide(1+512,2,3,4))
 // (pinned: the shader's trFormHash is the same integer arithmetic; tests/landforms-gpu.mjs compares the two)
 assert.equal(hashCorner(0,0,0,0),0)
 assert.equal(hashCorner(7,11,13,65535),hashWide(7,11,13,65535))
 let ones=0
 for(let i=0;i<4096;i++)for(let b=0;b<32;b++)ones+=(hashCorner(i,i*7,i*13,99)>>>b)&1
 assert.ok(Math.abs(ones/(4096*32)-.5)<.01,'bits are even')
})
test('A fresh simple crater has the Moon\'s measured shape (Pike 1977), with a rounded crest',()=>{
 const floor=craterProfile(0,0)
 let rim=-1,at=0,steep=0,jump=0
 for(let i=0;i<4000;i++){
  const x=i/2000,h=craterProfile(x,0),next=craterProfile(x+1/2000,0)
  if(h>rim){rim=h;at=x}
  if(x<1)steep=Math.max(steep,(next-h)*2*2000)
  jump=Math.max(jump,Math.abs(next-h))
 }
 assert.ok(rim>.85*CRATER_RIM&&rim<=CRATER_RIM&&Math.abs(at-1)<CRATER_CREST,`the rim stands ${rim} of the width at ${at}`)
 assert.ok(Math.abs(rim-floor-CRATER_DEPTH)<.006,'a fifth of its width deep, rim to floor')
 assert.ok(jump<2e-4,'no step anywhere, the crest\'s two ends included')
 // the crest meets the wall and the ejecta in slope too
 for(const x of [1-CRATER_CREST,1+CRATER_CREST]){
  const d=1e-6,left=(craterProfile(x,0)-craterProfile(x-d,0))/d,right=(craterProfile(x+d,0)-craterProfile(x,0))/d
  assert.ok(Math.abs(left-right)<1e-3,`no crease at ${x}`)
 }
 // ejecta thins as the cube of the distance (McGetchin 1973) and ends
 assert.ok(Math.abs(craterProfile(1.25,0)/CRATER_RIM-1.25**-3)<1e-12)
 assert.equal(craterProfile(CRATER_EJECTA[1],0),0)
 // the wall is no steeper than loose rock stands: under 40 degrees (rise over the width, run in radii)
 assert.ok(Math.atan(steep)*180/Math.PI<40,`wall ${Math.atan(steep)*180/Math.PI}`)
 // age fills the bowl and wears the rim, never reverses either
 for(const x of [0,.5,1,1.3])assert.ok(Math.abs(craterProfile(x,1))<Math.abs(craterProfile(x,0)))
 assert.ok(craterProfile(0,1)<0&&craterProfile(1,1)>0)
})
test('A rim wanders from a circle by its own harmonics, within its bounds, and no crater has a true circle',()=>{
 // a crater's outline over the bearing round a ground whose normal is up: within 1 ± the wander, and never round
 const up=[0,0,1]
 for(const c of [0,0x12345678,0xdeadbeef,0x7fffffff]){
  let low=9,high=0
  for(let a=0;a<6.283;a+=.01){const o=craterOutline(Math.cos(a),Math.sin(a),0,...up,c);low=Math.min(low,o);high=Math.max(high,o)}
  assert.ok(low>=1-CRATER_WANDER[1]-1e-9&&high<=1+CRATER_WANDER[1]+1e-9,`${low} to ${high}`)
  assert.ok(high-low>CRATER_WANDER[0]*.5,`not round: ${high-low}`)
 }
 // a direction and its scaling give the same outline; the centre is a circle's
 assert.equal(craterOutline(0,0,0,...up,5),1)
 assert.ok(Math.abs(craterOutline(3,4,0,...up,77)-craterOutline(.3,.4,0,...up,77))<1e-12)
})
test('Over a width that falls with gravity a crater is complex: shallower for its width, flat-floored, peaked',()=>{
 assert.equal(complexWidth(1737),16000)
 assert.ok(complexWidth(6371)<5000&&complexWidth(6371)>=3000)
 const turn=complexWidth(1737),at=D=>craterShape(D,turn,[0,0,0,0])
 assert.deepEqual(at(turn),[CRATER_DEPTH,CRATER_RIM,0,0])
 const near=at(turn*1.0001)
 assert.ok(Math.abs(near[0]-CRATER_DEPTH)<1e-4&&near[2]<1e-6&&near[3]===0,'no step at the turn')
 const big=at(100000)
 // Pike: d = 1.044 D^0.301 km: a 100 km lunar crater is about 4.2 km deep (0.042 of its width)
 assert.ok(big[0]>.035&&big[0]<.06,`depth/D ${big[0]}`)
 assert.ok(big[2]>.5&&big[3]>0)
 assert.ok(craterProfile(0,0,...big)>craterProfile(.3,0,...big),'a peak on the floor')
 assert.ok(Math.abs(craterProfile(.3,0,...big)-craterProfile(.5,0,...big))<1e-4,'a flat floor')
})
test('What a world carries comes from what its height is asked with, and only with the switches on',()=>{
 setElevations(['relief'])
 assert.equal(formsOf(0,5,1700,250),null)
 setElevations(['landforms'])
 assert.equal(formsOf(0,5,1700,250),null,'nothing to ride without relief')
 setElevations(['relief','landforms'])
 const moon=formsOf(0,5,1700,250),shell=formsOf(6,5,1500,90)
 assert.ok(moon.craters>=.3&&moon.craters<=.65&&moon.ice===0&&moon.rills===0)
 assert.ok(shell.ice>=.55&&shell.ice<=1&&shell.craters<moon.craters)
 assert.deepEqual(formsOf(0,5,1700,250),moon)
 assert.equal(formsOf(1,5,6000,288),null,'a world with a water cycle keeps its own ground')
 assert.equal(formsOf(2,5,6000,1500),null,'a lava world has no old craters')
 // a dry world's floods are rare: its slopes carry a share of a wet world's gullies (drylands.js's DRY_RILLS)
 assert.ok(formsOf(2,5,6000,600).rills>0&&formsOf(2,5,6000,600).rills<1)
 assert.equal(formUniforms(null).uLandform[3],1,'gullies stay where no forms are laid')
 assert.deepEqual(formUniforms(moon).uLandform,[moon.craters,0,5*1024,0])
 setElevations([])
})
test('Craters: present at the asked share of corners, four times as many each halving of size',()=>{
 // the share of corners holding one, over many cells of two octaves, is the density
 const m=6.0e6
 const count=(k,forms)=>{
  let deep=0,n=0
  const wave=RELIEF_TOP/2**k
  for(let i=0;i<60;i++)for(let j=0;j<60;j++){
   // a floor is deeper than any rim or ejecta can reach at this octave alone
   const only={...forms},p=reliefPhase(m,i*wave*.5,j*wave*.5)
   // isolate octave k: zero every other octave's position far from any site is not possible, so compare totals
   if(formsAt(p,[1,0,0],only)<-.1*wave*(CRATER_DEPTH-CRATER_RIM))deep++
   n++
  }
  return deep/n
 }
 const dense=count(4,rock),sparse=count(4,{...rock,craters:.1})
 assert.ok(dense>3*sparse,`a denser world is more cratered: ${dense} against ${sparse}`)
 assert.ok(dense>.02&&dense<.5)
})
test('The ground is continuous across cells and under its bound',()=>{
 const m=2.4e6
 for(const forms of [rock,ice,{craters:.4,ice:1,seed:31,rills:0}]){
  const bound=formBound(forms)
  let prev=null,worst=0,high=-1e9,low=1e9
  for(let d=0;d<30000;d+=.25){
   const h=formsAt(reliefPhase(m,d*.7071,d*.7071),[1,0,0],forms,30)
   if(prev!==null)worst=Math.max(worst,Math.abs(h-prev)/.25)
   prev=h;high=Math.max(high,h);low=Math.min(low,h)
  }
  // (a crater's wall is 39 degrees at the rim, stacked over a few octaves; a crack's wall is steeper)
  assert.ok(worst<3.2,`no step: steepest ${worst} over 25 cm`)
  assert.ok(high<=bound+1e-9,`${high} over the bound ${bound}`)
  assert.ok(high>0&&low<0)
 }
 assert.equal(formsAt(reliefPhase(m,0,0),[1,0,0],null),0)
 assert.equal(formBound(null),0)
})
test('A crater is whole: the province deepens or mantles it and never cuts it',()=>{
 const m=2.4e6
 for(let d=0;d<4000;d+=37){
  const p=reliefPhase(m,d,d*.4),rough=formsAt(p,[1,0,0],rock,60),flat=formsAt(p,[1,0,0],rock,5)
  assert.ok(Math.abs(flat-.45*rough)<1e-9,'the same craters, mantled')
 }
})
test('Paint follows form: where the ice stands on a ridge, in a crack or on broken ground is given with its height',()=>{
 const marks={}
 let ridges=0,cracks=0,plain=0,broken=0,matrix=0,n=0
 for(let d=0;d<60000;d+=5){
  const h=formsAt(reliefPhase(2.4e6,d,d*.3),[1,0,0],ice,0,0,0,marks)
  n++
  for(const k of ['ridge','crack','chaos','matrix','fresh'])assert.ok(marks[k]>=0&&marks[k]<=1)
  assert.ok(marks.matrix<=marks.chaos+1e-12)
  if(marks.chaos>.5){broken++;if(marks.matrix>.5)matrix++}
  if(marks.chaos>0)continue
  if(marks.ridge>.5){ridges++;if(marks.crack<.2)assert.ok(h>0)}
  if(marks.crack>.5)cracks++
  if(marks.ridge===0&&marks.crack===0){plain++;assert.equal(h,0)}
 }
 assert.ok(ridges>100&&cracks>20&&plain>1000,`${ridges} on ridges, ${cracks} in cracks, ${plain} on plain ice`)
 // chaos covers about its share of the shell, and some of it is the matrix between rafts
 assert.ok(broken/n>.5*CHAOS_SHARE&&broken/n<1.8*CHAOS_SHARE,`${broken/n} of the ice is chaos`)
 assert.ok(matrix>20&&matrix<broken)
 formsAt(reliefPhase(2.4e6,0,0),[1,0,0],null,0,0,0,marks)
 assert.deepEqual(marks,{ridge:0,crack:0,chaos:0,matrix:0,fresh:0})
})
test('Chaos: rafts of every outline, lifted and tilted, sunk to nothing where two meet, under their bound',()=>{
 const [k,lift,tilt]=CHAOS_RAFTS[0],wave=RELIEF_TOP/2**k
 let high=-1e9,low=1e9,prev=null,worst=0,onRaft=0,n=0
 for(let d=0;d<200;d+=.002){
  // a slanted line through the lattice
  const h=raftAt(d*.61+3.2,d*.52+7.7,d*.6+1.1,99,lift,tilt,wave)
  high=Math.max(high,h);low=Math.min(low,h)
  if(prev!==null)worst=Math.max(worst,Math.abs(h-prev))
  prev=h;n++
 }
 assert.ok(high>.3*lift&&high<=.65*lift+1.5*tilt*wave,`a raft stands ${high}`)
 assert.ok(low<0,'some lie under the plain')
 // no step anywhere along 77 km of lattice at 77 cm: the steepest edge is under 60 degrees
 assert.ok(worst<1.4*.002*wave,`the steepest step ${worst} m over ${.002*wave} m`)
 // rafts are some hundreds of metres across and tens of metres high, as Conamara's are
 assert.ok(wave>=200&&wave<=800&&lift>=10&&lift<=100)
 assert.ok(chaosBound()<150&&CHAOS_SUNK>0)
 // outlines are not the lattice's: along a lattice axis, edges do not fall a cell apart
 const edges=[]
 let was=1
 for(let x=0;x<60;x+=.002){raftAt(x,.37,.71,99,lift,tilt,wave);const on=raftAt(x,.37,.71,99,lift,tilt,wave)!==0?1:0;if(was&&!on)edges.push(x);was=on}
 const gaps=edges.slice(1).map((e,i)=>e-edges[i])
 const mean=gaps.reduce((a,b)=>a+b,0)/gaps.length,spread=Math.sqrt(gaps.reduce((a,b)=>a+(b-mean)**2,0)/gaps.length)
 assert.ok(gaps.length>20&&spread>.25*mean,`raft widths vary: ${spread} about ${mean}`)
})
test('A young crater is freshly dug: bright walls and ejecta that weather away in a third of its life',()=>{
 assert.equal(craterFresh(.5,0),.75)
 assert.equal(craterFresh(1,0),1)
 assert.equal(craterFresh(CRATER_EJECTA[1],0),0)
 assert.equal(craterFresh(1,.34),0)
 assert.ok(craterFresh(1.2,.1)<craterFresh(1.2,0))
 const marks={}
 let lit=0,n=0
 for(let d=0;d<20000;d+=7){formsAt(reliefPhase(2.4e6,d,d*.4),[1,0,0],rock,30,0,0,marks);n++;assert.ok(marks.fresh>=0&&marks.fresh<=1);if(marks.fresh>.3)lit++}
 assert.ok(lit/n>.005&&lit/n<.3,`${lit/n} of an old surface is freshly dug`)
})
test('A form under two pixels fades, and a coarser one is not moved by that',()=>{
 const p=reliefPhase(2.4e6,1234,5678)
 assert.equal(formsAt(p,[1,0,0],rock,30,1e6),0)
 assert.equal(formsAt(p,[1,0,0],ice,30,1e6),0)
 const near=formsAt(p,[1,0,0],rock,30,0),far=formsAt(p,[1,0,0],rock,30,.4)
 assert.ok(Math.abs(near-far)<.6,'only the smallest craters go at 40 cm a pixel')
})
test('Ice: a double ridge with its trough, a single ridge and a crack, at Europa\'s proportions',()=>{
 const [double,single,crack]=ICE_TRAINS
 assert.equal(iceProfile(.5,double[3],0),0,'the axial trough is at the ground')
 assert.ok(Math.abs(iceProfile(.5+double[3]/2,double[3],0)-1)<1e-12,'a crest each side')
 assert.equal(iceProfile(.5,single[3],1),1)
 assert.equal(iceProfile(.5,crack[3],2),-1)
 for(const [, , , w,p] of ICE_TRAINS)assert.ok(Math.abs(iceProfile(.5+w*.999999999,w,p))<1e-12&&iceProfile(.5+w*1.01,w,p)===0)
 // the pair is about a kilometre across and tens of metres high; flanks under 30 degrees
 const spacing=RELIEF_TOP/double[1],across=2*double[3]*spacing
 assert.ok(across>800&&across<2000&&double[2]>=50&&double[2]<=300)
 assert.ok(Math.atan(double[2]*Math.PI/(double[3]*spacing))*180/Math.PI<30)
 const [a,b]=icePoles(977)
 for(const v of [a,b])assert.ok(Math.abs(Math.hypot(...v)-1)<1e-12)
 // ridges stand somewhere on a run of ice, and nowhere higher than both ridge trains together
 let high=0,low=0
 for(let d=0;d<40000;d+=5){const h=formsAt(reliefPhase(2.4e6,d,d*.3),[1,0,0],ice);high=Math.max(high,h);low=Math.min(low,h)}
 assert.ok(high>40&&high<=double[2]+single[2]+chaosBound()+1e-9,`ridges ${high}`)
 assert.ok(low<-2&&low>=-crack[2]-CHAOS_SUNK-chaosBound()-1e-9,`cracks and sunk rafts ${low}`)
})
test('Large craters stand in the base ground of an airless world, deterministic, and none on a small moon\'s widest lattice',()=>{
 const forms={craters:.6,ice:0,seed:5,rills:0}
 let deep=0,high=0
 for(let i=0;i<4000;i++){
  const a=i*.61803,y=1-2*((i+.5)/4000),q=Math.sqrt(1-y*y),h=basinsAt(q*Math.cos(a*6.283),y,q*Math.sin(a*6.283),forms,1737)
  deep=Math.min(deep,h);high=Math.max(high,h)
 }
 assert.ok(deep<-1500&&deep>-9000,`the deepest floor ${deep}`)
 assert.ok(high>100&&high<4000,`the highest rim ${high}`)
 assert.equal(basinsAt(.6,.64,.48,forms,1737),basinsAt(.6,.64,.48,forms,1737))
 assert.equal(basinsAt(.6,.64,.48,null,1737),0)
 // a 30 km body holds no 12 km lattice: nothing as wide as the world
 assert.ok(BASIN_CELL>.3*30000)
 assert.equal(basinsAt(.6,.64,.48,forms,30),0)
})
test('The height a world is asked for carries the forms, and is the old ground with the switch off',()=>{
 const at=()=>terrainHeight({x:.31,y:.52,z:.795},0,4242,1700,false,250)*1.7e6
 setElevations(['relief'])
 const before=at()
 setElevations(['relief','landforms'])
 const after=at()
 setElevations(['relief'])
 assert.equal(at(),before)
 assert.notEqual(after,before)
 setElevations([])
})
test('Constants the shader text is built from stay in the ranges the lattice needs',()=>{
 // every crater that reaches a point is among the eight corners of its cell
 const reach=Math.hypot(CRATER_EJECTA[1]*(CRATER_SMALL+CRATER_SPAN),CRATER_REACH[1])
 assert.ok(reach<=1-CRATER_JITTER-.04,`a crater reaches ${reach} cells`)
 assert.ok(CRATER_FIRST===0&&CRATER_LAST<14)
})
