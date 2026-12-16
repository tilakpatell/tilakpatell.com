// Drylands: what a dry world carries (its share of layered rock for strata.js, its dry lakes), a named
// world's own say in it, and the dry lakes themselves: flat floors that only fill, the same for every
// asker, and nothing anywhere else.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {setWorldDrylands,drylandsOf,drylandAt,drylandUniform,hashField,PLAYA_LEVEL,STRATA_FINE,DRY_RILLS,yardangAt,yardangProfile,YARDANG} from '../drylands.js'
import {formsOf,formUniforms,formBound} from '../landforms.js'
import {strataBound} from '../strata.js'
import {reliefPhase,reliefAt,reliefCharacter} from '../relief.js'
import {terrainHeight} from '../terrain.js'

const lakes={craters:.08,ice:0,seed:9001,rills:1,strata:0,playa:1}

test('Only a dry rocky world with air carries layered rock and dry lakes, from what its height is asked with',()=>{
 const zero={strata:0,playa:0}
 assert.deepEqual(drylandsOf(0,5,1700,250),zero,'airless rock')
 assert.deepEqual(drylandsOf(6,5,1500,90),zero,'ice')
 assert.deepEqual(drylandsOf(1,5,6000,288),zero,'a water world')
 assert.deepEqual(drylandsOf(2,5,6000,1500),zero,'a lava world')
 assert.equal(drylandsOf(2,5,1500,500).strata,0,'a small dry world keeps its beds unworn')
 const d=drylandsOf(2,5,6000,500)
 assert.ok(d.strata>=0&&d.strata<=1&&d.playa>=.25&&d.playa<=.75)
 assert.deepEqual(drylandsOf(2,5,6000,500),d)
 // over many worlds some are mesa country and some are not
 let layered=0
 for(let s=0;s<200;s++)if(drylandsOf(2,s,6000,500).strata>.5)layered++
 assert.ok(layered>20&&layered<180,`${layered} of 200 worlds are mostly layered rock`)
 setElevations(['relief','landforms'])
 const forms=formsOf(2,5,6000,500)
 assert.equal(forms.strata,d.strata);assert.equal(forms.playa,d.playa)
 assert.equal(formUniforms(forms).uStrata,d.strata)
 assert.deepEqual(formUniforms(forms).uDryland,[d.playa,d.yardang,0,0])
 assert.deepEqual(formUniforms(null).uDryland,drylandUniform(null))
 assert.equal(formUniforms(null).uStrata,0)
 assert.deepEqual(formUniforms(formsOf(0,5,1700,250)).uDryland,[0,0,0,0])
 if(d.strata>0)assert.ok(formBound(forms)>=strataBound())
 setElevations([])
})
test('A named world says its own, as it says its sand; only on a dry world, and checked',()=>{
 const style={strata:.9,playa:.3}
 setWorldDrylands(77001,style)
 const own=drylandsOf(2,77001,5200,500)
 assert.equal(own.strata,.9);assert.equal(own.playa,.3)
 assert.ok(own.rills>=DRY_RILLS[0]&&own.rills<=DRY_RILLS[0]+DRY_RILLS[1],'the seed\'s gullies where the style says none')
 own.strata=0
 assert.equal(drylandsOf(2,77001,5200,500).strata,.9,'the registered style is not handed out to be changed')
 setWorldDrylands(77004,{...style,rills:0})
 assert.equal(drylandsOf(2,77004,5200,500).rills,0,'a named world may say it has no gullies at all')
 assert.deepEqual(drylandsOf(2,77001,5200,1500),{strata:0,playa:0},'a lava world lays no beds, named or not')
 assert.notDeepEqual(drylandsOf(2,77002,5200,500),style,'other worlds keep their own')
 for(const bad of [{...style,strata:2},{...style,playa:-1},{strata:.5},{...style,rills:1.5}])assert.throws(()=>setWorldDrylands(77003,bad))
 setElevations(['relief','landforms'])
 assert.equal(formsOf(2,77001,5200,500).strata,.9)
 setElevations([])
})
test('A world without dry lakes is not touched, to the bit',()=>{
 const p=reliefPhase(3.1e6,1200,-800)
 for(const h of [-40,0,13.7,250])assert.equal(drylandAt(h,p,{...lakes,playa:0},30),h)
 assert.equal(drylandAt(5,p,null,30),5)
 const rock={craters:.5,ice:0,seed:3,rills:0},c=reliefCharacter(0,.3,0,.2),lattice=(i,j)=>((i*7+j*13)&255)/255
 assert.equal(reliefAt(p,lattice,{...c,forms:rock},[1,0,0]),reliefAt(p,lattice,{...c,forms:{...rock,strata:0,playa:0}},[1,0,0]))
})
test('A dry lake lies flat in a low province\'s hollows, joins its slopes smoothly and only fills',()=>{
 const m=3.0e6
 let floor=null,flatRun=0,prev=null,worst=0
 for(let x=0;x<5000;x+=2){
  const p=reliefPhase(m,x,0),g=-40-20*Math.cos(x/400),h=drylandAt(g,p,lakes,20)
  assert.ok(h>=g-1e-9,'a playa fills, never digs')
  assert.ok(h<=Math.max(g,0)+1e-9,'and never stands over the ground round it')
  if(h-g>1){floor??=h;if(Math.abs(h-floor)<.5)flatRun++}
  if(prev!==null)worst=Math.max(worst,Math.abs(h-prev)/2)
  prev=h
 }
 assert.ok(flatRun>100,`a flat floor: ${flatRun} samples`)
 assert.ok(Math.abs(floor+PLAYA_LEVEL*20)<4,`at the level the relief sets: ${floor}`)
 assert.ok(worst<1,`no step: ${worst.toFixed(2)} a metre`)
 // high ground has none
 for(let i=0;i<200;i++){const q=reliefPhase(m,i*97,i*53);assert.equal(drylandAt(-80,q,lakes,90),-80)}
 assert.ok(hashField(.5,.5,.5,1)>=0&&hashField(.5,.5,.5,1)<=1&&STRATA_FINE===100)
})
test('The same ground for every asker: the height function carries mesas and dry lakes once its switches are on',()=>{
 const dir={x:.31,y:.62,z:.72}
 setElevations(['relief','landforms'])
 const once=terrainHeight(dir,2,1234,5200,false,500)
 assert.equal(terrainHeight(dir,2,1234,5200,false,500),once,'deterministic')
 assert.equal(formsOf(2,1234,5200,1500),null,'a lava world lays none')
 // over many points of a layered dry world some ground moves by tens of metres or more: the mesas and canyons
 setWorldDrylands(4242,{strata:.95,playa:.5})
 let moved=0
 for(let i=0;i<300;i++){
  const a=i*2.39996,y=1-2*(i+.5)/300,q=Math.sqrt(1-y*y),d={x:q*Math.cos(a),y,z:q*Math.sin(a)}
  setElevations(['relief']);const g=terrainHeight(d,2,4242,5200,false,500)
  setElevations(['relief','landforms']);const h=terrainHeight(d,2,4242,5200,false,500)
  if(Math.abs(h-g)*5.2e6>20)moved++
 }
 assert.ok(moved>30,`moved by more than 20 m at ${moved} of 300 points`)
 setElevations([])
})
test('A desert\'s slopes carry a share of a wet world\'s gullies: its floods are rare',()=>{
 setElevations(['relief','landforms'])
 for(let seed=0;seed<50;seed++){
  const r=formsOf(2,seed,5200,500).rills
  assert.ok(r>=DRY_RILLS[0]&&r<=DRY_RILLS[0]+DRY_RILLS[1]&&r<1,`seed ${seed}: ${r}`)
 }
 assert.equal(formsOf(2,5,1500,500).rills,0,'a small dry world: none, as before')
 assert.equal(formsOf(2,5,5200,1500),null,'a lava world: no forms')
 setElevations([])
})
test('Yardangs: ridges along the wind on bare low ground, under their bound, continuous, gone where they should be',()=>{
 const forms={seed:4242,yardang:1},m=5.2e6
 // a ridge's profile: its crest at the middle, nothing past its half-width
 assert.equal(yardangProfile(.5),1)
 assert.equal(yardangProfile(.5+YARDANG[3]*1.01),0)
 // along a meridian at the equator the wind (along the parallels) is across the run: ridges are crossed
 let high=0,steps=0,prev=null,worst=0,count=0
 for(let d=0;d<6000;d+=.5){
  const up=[1,0,0],h=yardangAt(reliefPhase(m,d,0),up,forms,10,0,0)
  high=Math.max(high,h);if(h>1)count++
  if(prev!==null)worst=Math.max(worst,Math.abs(h-prev)/.5)
  prev=h
 }
 assert.ok(high>3&&high<=YARDANG[2]+1e-9,`ridges stand, under the bound: ${high.toFixed(2)} m`)
 assert.ok(count>200,`ridged ground along the run: ${count}`)
 assert.ok(worst<1.5,`no step: ${worst.toFixed(2)} a metre`)
 // none under a sand sea, none on rough ground, none on a world without them, none under two pixels
 const p=reliefPhase(m,1234,0)
 assert.equal(yardangAt(p,[1,0,0],forms,10,.9),0)
 assert.equal(yardangAt(p,[1,0,0],forms,90,0),0)
 assert.equal(yardangAt(p,[1,0,0],{seed:4242,yardang:0},10,0),0)
 assert.equal(yardangAt(p,[1,0,0],forms,10,0,1e4),0)
 // a dry world carries a share; a small one none
 assert.ok(drylandsOf(2,5,5200,500).yardang>0&&drylandsOf(2,5,1500,500).yardang===0)
})
