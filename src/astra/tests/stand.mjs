import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, BoxGeometry, MeshBasicMaterial, InstancedMesh, Matrix4, Color } from 'three'
import {standVisibility} from '../stand.js'

test('Culling keeps the full shadow set and the colors of every plant through a turn and reflection',()=>{
 const camera=new PerspectiveCamera(60,1.6,.045,2000),m=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),80)
 const apply=standVisibility(),q=new Matrix4(),color=new Color()
 for(let i=0;i<80;i++){
   const angle=2*Math.PI*i/80
   m.setMatrixAt(i,q.makeTranslation(Math.cos(angle)*30,0,Math.sin(angle)*30))
   m.setColorAt(i,color.setRGB(i/80,.28,.34))
 }
 function check(){
  const ids=new Set()
  for(let i=0;i<80;i++){
   m.getMatrixAt(i,q);m.getColorAt(i,color)
   const id=Math.round(color.r*80)
   ids.add(id)
   const angle=2*Math.PI*id/80
   assert.ok(Math.abs(q.elements[12]-30*Math.cos(angle))<.001)
   assert.ok(Math.abs(q.elements[14]-30*Math.sin(angle))<.001)
   if(Math.cos(angle)*Math.sin(camera.rotation.y)+Math.sin(angle)*Math.cos(camera.rotation.y)<-.74)assert.ok(i<m.viewCount)
  }
  assert.equal(ids.size,80)
  assert.equal(m.count,80)
 }
 for(let j=0;j<50;j++){
   camera.rotation.y=j*.13
   apply(camera,[m],j===0,false)
   check()
   assert.ok(m.viewCount<36&&m.viewCount>12)
 }
 apply(camera,[m],false,true)
 check()
 assert.equal(m.viewCount,80)
})
