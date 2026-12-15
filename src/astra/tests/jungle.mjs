import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createJungle,jungleForm,jungleRegion} from '../jungle.js'
import {woodland} from '../canopy.js'

test('Tropical silhouettes keep their species, trunk height and crown height at both mesh levels',()=>{
 const near=createJungle(T,true),far=createJungle(T,false)
 assert.equal(near.trees.length,10)
 assert.equal(new Set(near.trees.map(([t])=>t.name)).size,10)
 for(const [i,[wood,leaf,detail]] of near.trees.entries()){
  const [low,crown]=far.trees[i]
  assert.equal(wood.name,low.name)
  assert.equal(leaf.name,crown.name)
  assert.ok(Math.abs(wood.boundingBox.max.y-low.boundingBox.max.y)<.3)
  assert.ok(Math.abs(leaf.boundingBox.max.y-crown.boundingBox.max.y)<1.5)
  assert.ok(wood.boundingBox.min.y<0)
  assert.ok(wood.index.count>low.index.count&&leaf.index.count>crown.index.count)
  assert.ok((low.index.count+crown.index.count)/3<700)
  for(const geometry of [wood,leaf,low,crown,detail].filter(Boolean)){
   const count=geometry.attributes.position.count
   for(const attr of Object.values(geometry.attributes)){
    assert.equal(attr.count,count)
    assert.ok(attr.array.every(Number.isFinite))
   }
   assert.ok(geometry.index.array.every(n=>n<count))
  }
 }
 assert.ok(near.trees[4][0].boundingBox.max.y>28)
 assert.ok(near.trees[8][0].boundingBox.max.y<7)
 assert.ok(near.trees[5][0].index.count>near.trees[1][0].index.count)
 assert.ok(near.trees.filter(p=>!!p[2]).length>=5)
})
test('Warm lowlands, sheltered gaps and montane stands grow different cohorts independent of transient rain',()=>{
 const o={seed:614},normal=new T.Vector3(.52,.25,-.61).normalize()
 const climate={moisture:.86,slope:.028}
 const low=jungleRegion(o,climate,normal,.3),high=jungleRegion(o,climate,normal,2.1)
 assert.deepEqual(low,jungleRegion(o,{...climate,precipitation:1,wind:21},normal,.3))
 const census=region=>{
  const counts=Array(10).fill(0)
  for(let j=0;j<3500;j++){
   const args=[region,j%64,Math.floor(j/64),o.seed,j*389%3571/3571,j*97%3571/3571,j*719%3571/3571]
   const form=jungleForm(...args)
   counts[form.species]++
   assert.ok(form.size>0&&form.stretch>.5)
  }
  return counts
 }
 const a=census(low),b=census(high)
 assert.ok(a.every(n=>n>0))
 assert.ok(a[2]>b[2]&&a[0]+a[4]>b[0]+b[4])
 assert.ok(b[6]>a[6]&&b[8]>a[8])
})
test('The stand atlas covers eight forms with separate side and crown views',()=>{
 const ctx=new Proxy({},{get:()=>()=>{}})
 globalThis.document={createElement(){return {getContext:()=>ctx}}}
 try{
  const mat=woodland(()=>()=>.51,()=>.3).material
  const {width,height}=mat.map.image
  assert.equal(width,4096)
  assert.equal(height,2048)
  assert.equal(mat.map.colorSpace,T.SRGBColorSpace)
  const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader}
  mat.onBeforeCompile(shader)
  // Mirroring changes the silhouette without crossing the family's atlas cell.
  assert.ok(shader.vertexShader.includes('vMapUv.x=.125*(family+mix(vMapUv.x,1.-vMapUv.x,step(.5,crownTint)))'))
  for(let family=0;family<8;family++)for(let i=1;i<64;i++)for(const flip of [false,true]){
   const u=i/64
   assert.equal(Math.floor(8*((family+(flip?1-u:u))/8)),family)
  }
  assert.equal(shader.uniforms.groveRegion,mat.userData.rainforest)
 }finally{delete globalThis.document}
})
