// Light in shade under the plants elevation: what hides the star from a
// trunk or a leaf leaves it most of the sky, and a leaf passes the sky's
// light to its underside in a leaf's own proportions.
import test from 'node:test'
import assert from 'node:assert/strict'
import {SHADE_SKY,LEAF_THROUGH,shadeShare} from '../grove.js'

test('Full shade keeps most of the sky with plants, and the baseline a third',()=>{
 assert.equal(shadeShare(.31,0,false),.31)
 const shade=shadeShare(.31,0)
 assert.ok(shade>=.7&&shade<1,`${shade}`)
 // never brighter than the open, never darker than the baseline, and no change in the open
 for(const wet of [0,.5,1])for(let f=.31;f<=1.0001;f+=.03){
  const was=shadeShare(f,wet,false),now=shadeShare(f,wet)
  assert.ok(now>=was-1e-12&&now<=1+1e-12)
  assert.ok(shadeShare(Math.min(1,f+.03),wet)>=now-1e-12,'more of the star is never less light')
 }
 assert.equal(shadeShare(1,0),1)
 assert.ok(SHADE_SKY>.5&&SHADE_SKY<.8)
})
test('A leaf passes green most, and less from the sky than the star lights its face',()=>{
 const [r,g,b]=LEAF_THROUGH
 assert.ok(g>b&&b>r)
 // the star on a facing leaf is 3.25/pi of its reflectance; the sky through it is under half of that
 for(const c of LEAF_THROUGH)assert.ok(c>.1&&c<.5*3.25/Math.PI,`${c}`)
})
