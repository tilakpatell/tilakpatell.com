// The plants elevation draws no tree short of its kind: every form at its
// tallest stature reaches 80 % of its species' true low end, and forms
// already tall enough are left as they are.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'

test('Every tree form reaches its kind with plants on, and only short ones change',async()=>{
 setElevations(['plants'])
 const on=await import('../woodland.js?plants')
 setElevations([])
 const off=await import('../woodland.js?baseline')
 for(const [i,form] of on.treeForms.entries()){
  const tallest=form.height*on.TALLEST_STATURE,low=on.TRUE_LOW[form.name]
  assert.ok(tallest>=.8*low,`${form.name} ${tallest.toFixed(1)} m against ${low} m`)
  const was=off.treeForms[i]
  if(was.height*on.TALLEST_STATURE>=.95*low)assert.deepEqual(form,was)
  else assert.ok(form.trunk>was.trunk&&form.spread>was.spread)
 }
 assert.ok(off.treeForms.some(f=>f.height*off.TALLEST_STATURE<.8*off.TRUE_LOW[f.name]),'the baseline keeps its own heights')
})
