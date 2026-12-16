// Strata: a dry world's flat-lying beds stand as cliffs over aprons of their own waste, in steps at the
// contours of a slow field; mesas above the plain, canyons below, the same for every asker, with no step
// in the ground and nothing over the bound.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {STRATA_BEDS,STRATA_CANYONS,STRATA_CLIFF,STRATA_STEEP,STRATA_APRON,STRATA_OCTAVES,STRATA_FLAT,bedStep,hashNoise,strataAt,strataBound,strataDepth,strataGLSL} from '../strata.js'
import {formsOf,formUniforms} from '../landforms.js'
import {reliefPhase,RELIEF_TOP} from '../relief.js'
import {terrainHeight} from '../terrain.js'

const deg=t=>Math.atan(t)*180/Math.PI
test('A bed is a cliff over an apron of its own waste',()=>{
 for(const [,height] of STRATA_BEDS){
  const w=STRATA_STEEP*STRATA_CLIFF*height,apron=STRATA_APRON*(1-STRATA_CLIFF)*height
  assert.equal(bedStep(-w-apron-1,height),0)
  assert.equal(bedStep(w+1,height),height)
  assert.ok(Math.abs(bedStep(-w,height)-(1-STRATA_CLIFF)*height)<1e-9,'the apron ends where the cliff begins')
  let cliff=0,talus=0,prev=bedStep(-w-apron,height)
  for(let d=-w-apron;d<=w;d+=.01){const h=bedStep(d+.01,height),s=(h-prev)/.01;assert.ok(s>=-1e-9);if(d>-w)cliff=Math.max(cliff,s);else talus=Math.max(talus,s);prev=h}
  assert.ok(deg(cliff)>60&&deg(cliff)<80,`the cliff stands at ${deg(cliff)} degrees`)
  assert.ok(deg(talus)>28&&deg(talus)<42,`the apron lies at ${deg(talus)} degrees at its steepest`)
  assert.ok(height>=30&&height<=160)
 }
 // canyons and mesas some hundreds of metres from floor to top: Monument Valley's buttes stand 300 m
 assert.ok(strataDepth()>=100&&strataDepth()<=400&&strataBound()>=100&&strataBound()<=400)
 assert.equal(strataBound(),330)
 assert.ok(STRATA_CANYONS>0&&STRATA_CANYONS<STRATA_BEDS.length)
 for(let i=1;i<STRATA_BEDS.length;i++)assert.ok(STRATA_BEDS[i][0]>STRATA_BEDS[i-1][0])
})
test('The slow field is value noise from hashed corners with its own gradient',()=>{
 const a=[0,0,0,0],b=[0,0,0,0],e=1e-5
 for(const p of [[3.3,7.7,1.2],[100.5,-20.25,8.9],[0.01,0.99,0.5]]){
  hashNoise(...p,77,a)
  assert.ok(a[0]>=-1&&a[0]<=1)
  for(let j=0;j<3;j++){
   const q=p.slice();q[j]+=e;hashNoise(...q,77,b)
   assert.ok(Math.abs((b[0]-a[0])/e-a[1+j])<1e-3,'the gradient is the field\'s own')
  }
 }
 // continuous across a cell's face
 hashNoise(4-1e-9,2.5,6.5,77,a);hashNoise(4+1e-9,2.5,6.5,77,b)
 assert.ok(Math.abs(a[0]-b[0])<1e-6)
})
test('Mesas above the plain and canyons below, no step in the ground, nothing over the bound',()=>{
 const m=4.0e6,marks={}
 let high=-1e9,low=1e9,prev=null,worst=0,plain=0,cliffs=0,n=0
 for(let d=0;d<60000;d+=.5){
  const h=strataAt(reliefPhase(m,d*.8,d*.6),[1,0,0],1,4321,marks)
  if(prev!==null)worst=Math.max(worst,Math.abs(h-prev)/.5)
  prev=h;high=Math.max(high,h);low=Math.min(low,h);n++
  assert.ok(marks.cliff>=0&&marks.cliff<=1&&marks.bed>=-1&&marks.bed<=1)
  if(marks.cliff>.5)cliffs++
  if(Math.abs(h)<.5)plain++
 }
 assert.ok(high>80&&high<=strataBound()+1e-9,`a mesa stands ${high}`)
 assert.ok(low<-80&&low>=-strataDepth()-1e-9,`a canyon lies ${low}`)
 // a cliff is a cliff, never a wall with a break in it: under 82 degrees over half a metre
 assert.ok(worst<7,`the steepest half metre rises ${worst}`)
 assert.ok(cliffs/n>.005&&cliffs/n<.2,`${cliffs/n} of the ground is cliff`)
 assert.ok(plain/n>.05,'the old surface is left between them')
 assert.equal(strataAt(reliefPhase(m,0,0),[1,0,0],0,4321,marks),0)
 assert.deepEqual(marks,{cliff:0,bed:0})
 assert.equal(strataAt(reliefPhase(m,123,456),[1,0,0],1,4321),strataAt(reliefPhase(m,123,456),[1,0,0],1,4321))
})
test('A cliff is as wide where the field is gentle as where it is steep',()=>{
 // walk a line and measure each cliff's width: the run over which the ground climbs the middle half of a step
 const m=4.0e6
 const widths=[]
 let start=null,last=strataAt(reliefPhase(m,0,0),[1,0,0],1,99)
 for(let d=.25;d<80000;d+=.25){
  const h=strataAt(reliefPhase(m,d,d*.2),[1,0,0],1,99),s=Math.abs(h-last)/.25
  if(s>1.2){if(start===null)start=d}else if(start!==null){widths.push(d-start);start=null}
  last=h
 }
 // (a run of a few metres is the line grazing a cliff's edge, not a crossing)
 const sorted=widths.filter(w=>w>=8).sort((a,b)=>a-b),mid=sorted[sorted.length>>1]
 assert.ok(sorted.length>10,`${sorted.length} cliffs crossed`)
 // crossed at every angle, three in four are within 3.5 times the middle one's width, and none is over a kilometre
 assert.ok(sorted[Math.floor(sorted.length*.75)]<3.5*mid&&sorted[sorted.length-1]<1200,`widths ${sorted[0]} to ${sorted[sorted.length-1]}, middle ${mid}`)
 assert.ok(STRATA_FLAT>0)
})
test('Which worlds are layered: dry ones with air, by their seed, and none without the switches',()=>{
 setElevations(['relief','landforms'])
 let some=0,none=0
 for(let s=1;s<200;s++){
  const f=formsOf(2,s*7.31,4000,400)
  assert.ok(f.strata>=0&&f.strata<=1)
  if(f.strata>0)some++;else none++
 }
 assert.ok(some>100&&none>10,`${some} layered, ${none} not`)
 assert.equal(formsOf(2,103,1500,400).strata,0,'a small airless moon has no wind or water to cut beds')
 assert.equal(formsOf(0,103,1700,250).strata,undefined)
 assert.equal(formUniforms(formsOf(2,103,4000,400)).uStrata,formsOf(2,103,4000,400).strata)
 assert.equal(formUniforms(null).uStrata,0)
 // the world's height carries them
 const at=()=>terrainHeight({x:.31,y:.52,z:.795},2,103,4077,false,500)*4.077e6
 const on=at()
 setElevations(['relief'])
 assert.notEqual(at(),on)
 setElevations([])
})
test('The shader carries the same beds',()=>{
 for(const name of ['uStrata','trHashNoise','trBedStep','trStrata','trStrataBound'])assert.ok(strataGLSL.includes(name))
 assert.ok(strataGLSL.includes(`k<${STRATA_OCTAVES}`))
 assert.equal(RELIEF_TOP,6144)
})
