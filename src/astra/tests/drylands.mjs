// Drylands: a dry world's beds stand as benches and cliffs, its canyons cut through them with stepped walls,
// its dry lakes lie flat; the same for every asker, continuous, under their bound, and nothing anywhere else.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {setWorldDrylands,bedProfile,bedOf,stratify,drylandsOf,drylandAt,drylandBound,hashField,drylandUniform,BENCH,CLIFF,STRATA_FINE} from '../drylands.js'
import {formsOf,formUniforms,formBound} from '../landforms.js'
import {reliefPhase,reliefAt,reliefCharacter} from '../relief.js'
import {terrainHeight} from '../terrain.js'

const desert={craters:.08,ice:0,seed:9001,rills:1,strata:1,bed:30,canyon:1,playa:.6}

test('A bed is a bench, then a cliff: continuous, rising, and the beds join',()=>{
 for(const [b,c] of [[.06,.05],[.26,.45],[.15,.2]]){
  assert.equal(bedProfile(0,b,c),0)
  assert.ok(Math.abs(bedProfile(1,b,c)-1)<1e-12)
  let prev=0
  for(let i=1;i<=1000;i++){const v=bedProfile(i/1000,b,c);assert.ok(v>=prev-1e-12,'never falls');prev=v}
  // the bench keeps b of the rise over 1-c of the run: near flat
  assert.ok(Math.abs(bedProfile(1-c,b,c)-b)<1e-12)
 }
 // across a bed's top the ground does not jump
 for(const h of [-90,-30,0,30,60,90])assert.ok(Math.abs(stratify(h-1e-7,30,7,1)-stratify(h+1e-7,30,7,1))<1e-5,`no step at ${h}`)
 // a bed's hardness and bench come from its index: the same every time, varied between beds
 const seen=new Set()
 for(let i=-20;i<20;i++){
  const [b,c]=bedOf(i,7)
  assert.deepEqual(bedOf(i,7),[b,c])
  assert.ok(b>=BENCH[0]&&b<=BENCH[0]+BENCH[1]&&c>=CLIFF[0]&&c<=CLIFF[0]+CLIFF[1])
  seen.add(Math.round(c*100))
 }
 assert.ok(seen.size>8,'beds differ')
 assert.equal(stratify(17,30,7,0),17,'no strength, no beds')
})
test('Laid as beds, a slope becomes cliffs and benches: most of the ground near flat, a share far steeper',()=>{
 // a 4 degree slope, 3 km long
 const run=[],tan=Math.tan(4*Math.PI/180)
 for(let x=0;x<3000;x+=.5)run.push(stratify(x*tan-60,30,42,1))
 let flat=0,steep=0,n=0
 for(let i=1;i<run.length;i++){const s=Math.atan(Math.abs(run[i]-run[i-1])/.5)*180/Math.PI;n++;if(s<2)flat++;if(s>30)steep++}
 assert.ok(flat/n>.45,`benches: ${(100*flat/n).toFixed(0)}% of the run under 2 degrees`)
 assert.ok(steep/n>.02&&steep/n<.3,`cliffs: ${(100*steep/n).toFixed(1)}% over 30 degrees`)
 // the beds move the ground by at most a bed's rise
 for(let x=-200;x<200;x+=.37)assert.ok(Math.abs(stratify(x,30,42,1)-x)<=30+1e-9)
})
test('Only a dry rocky world with air carries beds, from what its height is asked with',()=>{
 const zero={strata:0,bed:0,canyon:0,playa:0}
 assert.deepEqual(drylandsOf(0,5,1700,250),zero,'airless rock')
 assert.deepEqual(drylandsOf(6,5,1500,90),zero,'ice')
 assert.deepEqual(drylandsOf(1,5,6000,288),zero,'a water world')
 assert.deepEqual(drylandsOf(2,5,6000,1500),zero,'a lava world')
 const d=drylandsOf(2,5,6000,500)
 assert.ok(d.strata>=.3&&d.strata<=.8&&d.bed>=22&&d.bed<=50&&d.canyon>=.4&&d.playa>=.25)
 assert.deepEqual(drylandsOf(2,5,6000,500),d)
 setElevations(['relief','landforms'])
 const forms=formsOf(2,5,6000,500)
 assert.equal(forms.strata,d.strata);assert.equal(forms.bed,d.bed)
 assert.deepEqual(formUniforms(forms).uDryland,[d.strata,d.bed,d.canyon,d.playa])
 assert.deepEqual(formUniforms(null).uDryland,drylandUniform(null))
 assert.deepEqual(formUniforms(formsOf(0,5,1700,250)).uDryland,[0,1,0,0])
 assert.ok(formBound(forms)>=drylandBound(forms)&&drylandBound(forms)>d.bed)
 setElevations([])
})
test('A world without beds is not touched, to the bit',()=>{
 const p=reliefPhase(3.1e6,1200,-800)
 for(const h of [-40,0,13.7,250])assert.equal(drylandAt(h,p,{...desert,strata:0},30),h)
 assert.equal(drylandAt(5,p,null,30),5)
 const rock={craters:.5,ice:0,seed:3,rills:0},c=reliefCharacter(0,.3,0,.2)
 // a rocky world's relief is what it was before: no beds laid
 const a=reliefAt(p,(i,j)=>((i*7+j*13)&255)/255,{...c,forms:rock},[1,0,0])
 const b=reliefAt(p,(i,j)=>((i*7+j*13)&255)/255,{...c,forms:{...rock,strata:0}},[1,0,0])
 assert.equal(a,b)
})
test('On a bedded plateau the coarse ground stands in benches, cut by canyons with stepped walls',()=>{
 // a run across a world of 3,000 km, the coarse relief a gentle swell; find bedded ground and a canyon floor
 const m=3.0e6,rolling=x=>40*Math.sin(x/1900)+25*Math.sin(x/700+1)
 let bedded=0,cutDeep=0,flat=0,steep=0,n=0,prev=null
 for(let x=0;x<60000;x+=1){
  const p=reliefPhase(m,x*.8,x*.6),g=rolling(x),h=drylandAt(g,p,desert,30,0,0)
  if(h!==g)bedded++
  if(g-h>60)cutDeep++
  if(prev!==null&&h!==g){const s=Math.atan(Math.abs(h-prev))*180/Math.PI;n++;if(s<3)flat++;if(s>35)steep++}
  prev=h
 }
 assert.ok(bedded>6000,`bedded ground on the run: ${bedded} m`)
 assert.ok(cutDeep>50,`canyon floors over 60 m below the plateau: ${cutDeep} m`)
 assert.ok(flat/n>.4,`benches ${(100*flat/n).toFixed(0)}%`)
 assert.ok(steep>20,`cliffs: ${steep} m of the run over 35 degrees`)
})
test('Continuous across cells, under the bound, and it fades with the pixel',()=>{
 const m=3.0e6,bound=drylandBound(desert)
 const at=d=>drylandAt(30*Math.sin(d/900),reliefPhase(m,d*.7071,d*.7071),desert,30)
 let prev=null,worst=0,where=0
 for(let d=0;d<20000;d+=.25){
  const h=at(d)
  assert.ok(Math.abs(h-30*Math.sin(d/900))<=bound+1e-9,`${h} over ${bound}`)
  if(prev!==null&&Math.abs(h-prev)/.25>worst){worst=Math.abs(h-prev)/.25;where=d}
  prev=h
 }
 // a hard bed's cliff stands near vertical, but it is a wall, never a step: at the steepest place a
 // hundredth of the reach moves the ground a hundredth as far
 assert.ok(worst>1,`cliffs: steepest ${worst.toFixed(1)}`)
 const fine=Math.abs(at(where-.0025)-at(where-.005))/.0025
 assert.ok(fine<3*worst,`no step: ${fine.toFixed(1)} over 2.5 mm against ${worst.toFixed(1)} over 25 cm`)
 const p=reliefPhase(m,1234,5678)
 assert.equal(drylandAt(17,p,desert,30,0,1e6),17,'under two pixels the beds are not drawn')
 // an erg buries them; a mountain is worn out of them
 let sandMoved=0,peakMoved=0,open=0
 for(let i=0;i<400;i++){const q=reliefPhase(m,i*97,i*53);if(drylandAt(20,q,{...desert,playa:0},30)!==20)open++;if(drylandAt(20,q,{...desert,playa:0},30,.9)!==20)sandMoved++;if(drylandAt(20,q,{...desert,playa:0},200)!==20)peakMoved++}
 assert.ok(open>100,`bedded in the open: ${open} of 400`)
 assert.equal(sandMoved,0,'no beds under a sand sea')
 assert.equal(peakMoved,0,'no beds on high mountains')
})
test('A dry lake lies flat in a low province\'s hollows and joins its slopes smoothly',()=>{
 const m=3.0e6,lake={...desert,strata:.0001,playa:1}
 let floor=null,flatRun=0
 for(let x=0;x<5000;x+=2){
  const p=reliefPhase(m,x,0),g=-40-20*Math.cos(x/400),h=drylandAt(g,p,lake,20)
  assert.ok(h>=g-1e-9,'a playa fills, never digs')
  if(h-g>1){floor??=h;if(Math.abs(h-floor)<.5)flatRun++}
 }
 assert.ok(flatRun>100,`a flat floor: ${flatRun} samples`)
 assert.ok(Math.abs(floor+.55*20)<4,`at the level the relief sets: ${floor}`)
})
test('The same ground for every asker: the height function carries the beds once its switches are on',()=>{
 const dir={x:.31,y:.62,z:.72}
 setElevations(['relief'])
 const before=terrainHeight(dir,2,1234,5200,false,500)
 setElevations(['relief','landforms'])
 const after=terrainHeight(dir,2,1234,5200,false,500)
 assert.equal(terrainHeight(dir,2,1234,5200,false,500),after,'deterministic')
 // a lava world lays no beds (its relief is not drawn; landforms.js's formsOf gives it nothing)
 assert.equal(formsOf(2,1234,5200,1500),null)
 // over many points of a dry world some ground moves, by at most the bound (plus the craters, which landforms also lays)
 let moved=0
 const forms=formsOf(2,1234,5200,500)
 for(let i=0;i<300;i++){
  const a=i*2.39996,y=1-2*(i+.5)/300,q=Math.sqrt(1-y*y),d={x:q*Math.cos(a),y,z:q*Math.sin(a)}
  setElevations(['relief']);const g=terrainHeight(d,2,1234,5200,false,500)
  setElevations(['relief','landforms']);const h=terrainHeight(d,2,1234,5200,false,500)
  if(Math.abs(h-g)*5.2e6>.5)moved++
  assert.ok(Math.abs(h-g)*5.2e6<formBound(forms)+2000,'within the forms and the large craters')
 }
 assert.ok(moved>30,`moved at ${moved} of 300 points`)
 assert.ok(Number.isFinite(before))
 setElevations([])
 assert.ok(hashField(.5,.5,.5,1)>=0&&hashField(.5,.5,.5,1)<=1&&STRATA_FINE===100)
})
test('A named world says its own beds, as it says its sand; only on a dry world, and checked',()=>{
 const style={strata:.9,bed:35,canyon:.2,playa:.3}
 setWorldDrylands(77001,style)
 assert.deepEqual(drylandsOf(2,77001,5200,500),style)
 const got=drylandsOf(2,77001,5200,500);got.bed=1
 assert.deepEqual(drylandsOf(2,77001,5200,500),style,'the registered style is not shared out to be changed')
 assert.deepEqual(drylandsOf(2,77001,5200,1500),{strata:0,bed:0,canyon:0,playa:0},'a lava world lays no beds, named or not')
 assert.notDeepEqual(drylandsOf(2,77002,5200,500),style,'other worlds keep their own')
 for(const bad of [{...style,strata:2},{...style,bed:0},{...style,canyon:-1},{strata:.5}])assert.throws(()=>setWorldDrylands(77003,bad))
 setElevations(['relief','landforms'])
 assert.equal(formsOf(2,77001,5200,500).bed,35)
 setElevations([])
})
