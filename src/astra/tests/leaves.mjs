import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createFallingLeaves,fallDistance} from '../leaves.js'

const obj={k:1,id:'trees',r:6371,g:9.81,pressure:1.01,atmosphericDensity:1.24,seed:75}
const emitters=Array.from({length:91},(_,i)=>({
 id:'tree'+i,x:i%11*1.8-8,y:0,z:Math.floor(i/11)*1.8-7,height:9+(i%6),radius:2.4,
 family:['deciduous','jungle','deciduous','bamboo','conifer'][i%5]
}))
const frame=(wind=4)=>({obj,climate:{wind},windVector:new T.Vector3(wind,0,0),time:24,dayNumber:349,
 forest:.72,clearance:.0016/obj.r,eye:new T.Vector3(.8,.6,0)})
function forest(){
 const scene=new T.Scene(),pass=createFallingLeaves(scene)
 const data={trees:emitters,axes:new T.Matrix3(),patch:{height:()=>0},sun:new T.DirectionalLight(),
   shadowMat:new T.Matrix4(),shadowTarget:{depthTexture:new T.DepthTexture(1,1)}}
 const root=scene.children[0]
 function inspect(v){
  pass.update(v,data)
  const leaves=[]
  if(root.visible)for(const m of root.children)if(m.visible){
   assert.ok(m.isInstancedMesh&&m.count<=m.instanceMatrix.count)
   assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
   for(let i=0;i<m.count;i++){
    const mat=new T.Matrix4()
    m.getMatrixAt(i,mat)
    const pos=new T.Vector3().setFromMatrixPosition(mat),scale=new T.Vector3().setFromMatrixScale(mat)
    const alpha=m.geometry.attributes.dropWeight.getX(i)
    assert.ok(mat.elements.every(Number.isFinite)&&alpha>0&&alpha<=1)
    leaves.push({name:m.name,pos,mat,scale,alpha})
   }
  }
  return leaves
 }
 return {root,pass,data,inspect}
}
test('Quadratic drag starts at rest, approaches terminal speed and stays finite on long time jumps',()=>{
 const g=9.81,s=1.29,d=t=>fallDistance(t,g,s)
 assert.equal(d(0),0)
 assert.ok(Math.abs(d(.0001)-.5*g*.0001**2)<1e-12)
 assert.ok(Math.abs(d(9)-d(8)-s)<1e-10)
 assert.ok(Number.isFinite(fallDistance(1e8,99,.38)))
})
test('Seeded leaf poses update with time, freeze on pause and respect canopy and reduced motion',()=>{
 const {root,pass,data,inspect}=forest(),v=frame()
 const first=inspect(v)
 assert.ok(first.length>32)
 assert.ok(first.some(q=>q.name==='samara'))
 assert.ok(first.some(q=>q.name==='lobed'))
 assert.deepEqual(inspect(v),first)
 assert.notDeepEqual(inspect({...v,time:v.time+.14}),first)
 pass.hide()
 assert.equal(root.visible,false)
 assert.equal(inspect({...v,reduced:true}).length,0)
 assert.equal(inspect({...v,clearance:.08/obj.r}).length,0)
 data.trees=[]
 assert.equal(inspect(v).length,0)
})
test('Leaves stay registered to crown emitters across camera rebases, and opposite winds produce opposite drift',()=>{
 const v=frame(4),a=forest(),b=forest(),left=a.inspect(v),right=b.inspect(frame(-4))
 assert.equal(left.length,right.length)
 const travel=left.map((leaf,i)=>leaf.pos.x-right[i].pos.x)
 assert.ok(travel.reduce((a,b)=>a+b,0)/left.length>1)
 a.data.trees=emitters.map(t=>({...t,x:t.x+.36,z:t.z-.14}))
 const moved=a.inspect(v)
 assert.equal(left.length,moved.length)
 for(let i=0;i<left.length;i++){
  const d=moved[i].pos.clone().sub(left[i].pos)
  assert.ok(d.distanceTo(new T.Vector3(.36,0,-.14))<2e-5)
 }
})
test('Settling matches the body-fixed terrain height and tangent on a tilted slope',()=>{
 const a=forest()
 a.data.patch.height=(x,y,z)=>.125*x-.21*z+.41
 a.data.axes.set(0,0,-1,0,1,0,1,0,0)
 const normal=new T.Vector3(-.21,1,-.125).normalize()
 let settled=0
 for(const {pos,mat,scale} of a.inspect(frame())){
  const ground=.125*pos.z+.21*pos.x+.41
  assert.ok(pos.y>=ground-.00001)
  if(scale.y/scale.x>.12001)continue
  assert.ok(Math.abs(pos.y-ground-.005)<1e-5)
  const localY=new T.Vector3().setFromMatrixColumn(mat,1).normalize()
  assert.ok(localY.dot(normal)>.9999)
  settled++
 }
 assert.ok(settled>2)
})
