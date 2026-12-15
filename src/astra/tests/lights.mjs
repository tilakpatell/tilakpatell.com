import {surfaceLight} from "../photometry.js"
import {strict as assert} from 'node:assert'
const sol=surfaceLight({pos:{length:()=>149597870.7}})
assert(sol.every(x=>Math.abs(x-1)<1e-8))
for(let K of [0,1200,2566,3000,4300,5772,7800,13000,50000,99999]) {
 let prev=-1
 for(let d of [9000,35,3,1,.34,.06,.001]) {
  const rgb=surfaceLight({star:{r:695700,temp:K},axis:d})
  assert(rgb.every(x=>isFinite(x)&&x>0))
  const y=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722
  assert(y>=prev && y<1.708 && y>.586)
  prev=y
  if(d===1) console.log(K,rgb.map(x=>x.toFixed(3)))
 }
}
