// With the plants elevation the near and far meshes of a raised tree still
// agree on where its crown ends: the metre the baseline allows across the
// mesh swap, grown by no more than the tree was, inside the same triangle
// counts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'

test('A raised form keeps its crown height across the mesh swap',async()=>{
 setElevations([])
 const was=(await import('../woodland.js?baseline')).treeForms
 setElevations(['plants'])
 const {treeForms}=await import('../woodland.js')
 const {buildTree}=await import('../grove.js')
 let raised=0
 for(const [i,form] of treeForms.entries()){
  const grown=form.height/was[i].height
  if(grown>1)raised++
  const near=buildTree(i,true),far=buildTree(i,false)
  const top=near[1].boundingBox.max.y,swap=Math.abs(top-far[1].boundingBox.max.y)
  assert.ok(swap<grown,`${form.name}: ${swap.toFixed(2)} m across the swap, grown ${grown.toFixed(2)}`)
  assert.ok(top>=form.height*.95,`${form.name}: crown ${top.toFixed(1)} m under its leader ${form.height} m`)
  assert.ok(near.reduce((n,g)=>n+g.index.count/3,0)<9000)
  assert.ok(far.reduce((n,g)=>n+g.index.count/3,0)<1200)
 }
 assert.ok(raised>=10,'the short forms were raised')
})
