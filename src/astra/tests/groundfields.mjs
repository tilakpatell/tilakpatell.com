// Ground fields: what lies on the ground follows from its shape. Loose cover rests under its angle of
// repose, sooner shed by a crest; snow slides off steep faces and drifts into hollows; water gathers where
// the ground is hollow and gentle. Each rule stays in 0..1, and the ground's own numbers agree with its forms.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {REPOSE,CREST_SHED,SNOW_SLIDE,SNOW_DRIFT,WET_RUN,crestOf,rockShare,snowDepth,wetShare,curveOf,groundFieldsGLSL} from '../groundfields.js'
import {reliefFields,reliefSlope} from '../terrain.js'

const deg=t=>Math.atan(t)*180/Math.PI
test('Loose cover rests under the angle of repose and thins above it; a crest sheds it sooner',()=>{
 assert.ok(deg(REPOSE[0])>20&&deg(REPOSE[0])<27&&deg(REPOSE[1])>34&&deg(REPOSE[1])<40)
 assert.equal(rockShare(0,0),0)
 assert.equal(rockShare(.2,1),0,'a gentle crest keeps its cover')
 assert.equal(rockShare(1,0),1)
 assert.ok(rockShare(.55,1)>rockShare(.55,0)&&rockShare(.55,0)>rockShare(.55,-1))
 let prev=0
 for(let s=0;s<=1.2;s+=.01){const r=rockShare(s,.3);assert.ok(r>=prev&&r>=0&&r<=1);prev=r}
 assert.ok(CREST_SHED<REPOSE[0],'a crest alone bares nothing on level ground')
})
test('Snow slides off steep faces, is scoured from crests and drifts into hollows',()=>{
 assert.ok(deg(SNOW_SLIDE[0])>30&&deg(SNOW_SLIDE[1])<50)
 assert.equal(snowDepth(0,0,0),0)
 assert.equal(snowDepth(.5,0,0),.5)
 assert.equal(snowDepth(1,1.2,0),0,'none on a face past 48 degrees')
 assert.ok(Math.abs(snowDepth(.5,0,1)-.5*(1-SNOW_DRIFT))<1e-12&&Math.abs(snowDepth(.5,0,-1)-.5*(1+SNOW_DRIFT))<1e-12)
 for(let s=0;s<=1;s+=.1)for(let t=0;t<=1.5;t+=.1)for(let c=-1;c<=1;c+=.25){const d=snowDepth(s,t,c);assert.ok(d>=0&&d<=1)}
})
test('Water gathers where the ground is hollow and gentle',()=>{
 assert.equal(wetShare(1,1,0),0)
 assert.ok(wetShare(.6,.1,-1)>wetShare(.6,.1,0)&&wetShare(.6,.1,0)>wetShare(.6,.1,1))
 assert.ok(wetShare(.6,WET_RUN[0],0)>wetShare(.6,.5,0))
 for(let m=0;m<=1;m+=.1)for(let c=-1;c<=1;c+=.25){const w=wetShare(m,.2,c);assert.ok(w>=0&&w<=1)}
})
test('The slope and the crest are read from five heights a reach apart',()=>{
 // a bowl h = k (a^2 + b^2) and a ramp: slope along the ramp, a hollow of Laplacian 4k
 const k=.01,g=.3,r=2,h=(a,b)=>k*(a*a+b*b)+g*a
 const c=curveOf(h(0,0),h(r,0),h(-r,0),h(0,r),h(0,-r),r)
 assert.ok(Math.abs(c[0]-g)<1e-12&&Math.abs(c[1])<1e-12&&Math.abs(c[2]-4*k)<1e-12)
 assert.ok(crestOf(c[2],r)<0,'a bowl is a hollow')
 assert.equal(crestOf(-10,1),1)
 assert.equal(crestOf(10,1),-1)
 assert.equal(crestOf(0,5),0)
})
test('A world\'s ground gives its fields: the slope reliefSlope gives, a crest in -1..1, rock on what is steep',()=>{
 setElevations(['relief','landforms'])
 const moon={k:0,seed:571.412109375,r:2972,eq:451}
 let crests=0,hollows=0,bare=0,fresh=0
 for(let i=0;i<300;i++){
  const a=i*2.399963,y=1-2*((i+.5)/300),q=Math.sqrt(1-y*y),d={x:q*Math.cos(a),y,z:q*Math.sin(a)}
  const f=reliefFields(d,moon,0,2),s=reliefSlope(d,moon,0,2)
  assert.ok(f.crest>=-1&&f.crest<=1&&f.rock>=0&&f.rock<=1&&f.steep>=0)
  // the same slope as reliefSlope's, which is one-sided where this is centred: within the curvature's share
  assert.ok(Math.hypot(f.slope.x-s.x,f.slope.y-s.y,f.slope.z-s.z)<=.5*Math.abs((f.crest||0))+.6,'the two slopes agree')
  assert.ok(Math.abs(f.slope.x*d.x+f.slope.y*d.y+f.slope.z*d.z)<1e-9,'the slope lies along the ground')
  if(f.crest>.05)crests++
  if(f.crest<-.05)hollows++
  if(f.rock>.5){bare++;assert.ok(f.steep>REPOSE[0]-CREST_SHED)}
  if(f.marks.fresh>0)fresh++
 }
 assert.ok(crests>10&&hollows>10,`${crests} crests and ${hollows} hollows in 300 points of a cratered world`)
 assert.ok(fresh>0,'some points stand on a young crater')
 setElevations(['relief'])
 const plain=reliefFields({x:.3,y:.5,z:.8},moon,0,2)
 // (strata.js marks a cliff and the bed's field value too: none on a moon)
 assert.deepEqual(plain.marks,{ridge:0,crack:0,chaos:0,matrix:0,fresh:0,cliff:0,bed:0})
 setElevations([])
 assert.equal(reliefFields({x:.3,y:.5,z:.8},moon,0,2),null)
})
test('The shader carries the same rules',()=>{
 for(const name of ['trReliefCurve','trCrest','trRockShare','trSnowDepth','trWetShare'])assert.ok(groundFieldsGLSL.includes(name))
 assert.ok(groundFieldsGLSL.includes(`smoothstep(${REPOSE[0]},${REPOSE[1]},steep+${CREST_SHED}*crest)`))
})
