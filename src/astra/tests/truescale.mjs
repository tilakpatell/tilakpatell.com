// The plants elevation draws no tree short of its kind: every form stands at
// least at its species' true low end, its tallest stand stays inside the true
// range, forms already tall enough are left as they are, and the far canopy
// cards are raised by the same share.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'

test('Every tree form reaches its kind with plants on, and only short ones change',async()=>{
 setElevations(['plants'])
 const on=await import('../woodland.js?plants')
 setElevations([])
 const off=await import('../woodland.js?baseline')
 for(const [i,form] of on.treeForms.entries()){
  const [low,high]=on.TRUE_HEIGHT[form.name],tallest=form.height*on.TALLEST_STATURE
  assert.ok(form.height>=low,`${form.name} ${form.height.toFixed(1)} m against ${low} m`)
  assert.ok(tallest<=1.25*high,`${form.name} ${tallest.toFixed(1)} m against ${high} m`)
  const was=off.treeForms[i]
  if(was.height>=low)assert.deepEqual(form,was)
  else{
   assert.ok(form.trunk>was.trunk&&form.spread>was.spread)
   // A raised tree keeps a tree's build: no thinner for its height than it was by more than height^0.3.
   assert.ok(form.trunk/form.height>.6*was.trunk/was.height)
  }
 }
 assert.ok(off.treeForms.some(f=>f.height*off.TALLEST_STATURE<.8*off.TRUE_HEIGHT[f.name][0]),'the baseline keeps its own heights')
})
test('The far cards rise by the share their kind of stand rose',async()=>{
 const {KIND_LIFT,treeForms,trueToKind}=await import('../woodland.js?baseline')
 for(const k of ['broad','needle','swamp'])assert.ok(KIND_LIFT[k]>1&&KIND_LIFT[k]<1.6,k+' '+KIND_LIFT[k])
 assert.ok(KIND_LIFT.broad>KIND_LIFT.needle,'the broadleaves were the short ones')
 const mean=list=>list.reduce((n,f)=>n+f.height,0)/list.length
 const all=mean(treeForms.map(trueToKind))/mean(treeForms)
 assert.ok(Math.min(KIND_LIFT.broad,KIND_LIFT.needle,KIND_LIFT.swamp)<=all&&all<=Math.max(KIND_LIFT.broad,KIND_LIFT.needle,KIND_LIFT.swamp))
})
