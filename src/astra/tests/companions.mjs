import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Matrix3,Vector3,Vector2} from 'three'
import {earth,solar,sun,milky,AU,LY,frame,updateSolar} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'
import {skyBodies,phaseFraction} from '../companions.js'

const day=9200
const camera=(obj,eye=new Vector3(1.32,.2,.43))=>({
 obj,eye,local:frame(obj,day).transpose(),view:new Matrix3(),
 scale:new Vector2(.7,.4),w:1920,h:1080,dpr:2,shift:.1
})
const point=(v,body)=>v.companionPoints.find(p=>p.body===body)
test('Reflected light follows phase and the inverse square of observer range',()=>{
 assert.ok(phaseFraction(-1)<1e-12)
 assert.equal(phaseFraction(1),1)
 assert.ok(Math.abs(phaseFraction(0)-1/Math.PI)<1e-12)
 const fill=skyBodies()
 const star={r:sun.r,temp:sun.temp,localPos:new Vector3(),k:7,generated:true}
 const rock={star,r:earth.r,localPos:new Vector3(2*AU,0,0),k:1}
 star.bodies=[star,rock]
 const v=camera(star)
 v.local.identity()
 v.eye.set(AU/star.r,0,0);fill(v,day)
 const mag1=point(v,rock).mag
 v.eye.set(.5*AU/star.r,0,0);fill(v,day)
 assert.ok(Math.abs(point(v,rock).mag-mag1-5*Math.log10(1.5))<1e-9)
})
test('Unresolved Solar System lights project at the true topocentric angles, including camera shift',()=>{
 updateSolar(day)
 const scene=new Scene(),fill=skyBodies(scene)
 const v=camera(earth)
 fill(v,day)
 const observer=earth.pos.clone().addScaledVector(v.eye.clone().applyMatrix3(v.local.clone().transpose()),earth.r)
 const jupiter=point(v,solar[5])
 const d=solar[5].pos.clone().sub(observer).normalize()
 assert.ok(d.distanceTo(jupiter.direction)<1e-11)
 assert.ok(jupiter.pixels<.5&&jupiter.strength>0)
 assert.ok(jupiter.strength>point(v,solar[6]).strength)
 const x=d.clone().cross(new Vector3(0,1,0)).normalize(),y=x.clone().cross(d)
 v.view.set(x.x,y.x,d.x,x.y,y.y,d.y,x.z,y.z,d.z)
 fill(v,day)
 const geometry=scene.children[0].geometry
 const attr=geometry.attributes.position
 assert.ok(Array.from({length:geometry.drawRange.count},(_,i)=>Math.hypot(attr.getX(i)-v.shift,attr.getY(i))).some(err=>err<1e-6))
 assert.ok(v.siblings.some(p=>p.body===solar[9]))
 v.eye.multiplyScalar(7000)
 fill(v,day)
 assert.ok(point(v,solar[5]).direction.distanceTo(d)>.001)
 updateSolar(day+75)
 fill(v,day+75)
 assert.ok(point(v,solar[5]).direction.distanceTo(d)>.1)
})
test('Generated companions use host coordinates and retain their own phase at distant galaxy addresses',()=>{
 const far={...milky,id:'gDistance',pos:new Vector3(5e8*LY,1e8*LY,2e8*LY)}
 const host=systemFor(far,42)
 updateGenerated(host,day)
 const fill=skyBodies(),v=camera(host.planets[0])
 const u=fill(v,day)
 assert.ok(v.companionPoints.length>0)
 const observer=v.eye.clone().applyMatrix3(v.local.clone().transpose()).multiplyScalar(v.obj.r).add(v.obj.localPos)
 for(const p of v.companionPoints){
   const expected=p.body.localPos.clone().sub(observer).normalize()
   assert.ok(p.direction.distanceTo(expected)<1e-11)
   assert.ok(p.phase>=0&&p.phase<=1)
 }
 for(let i=0;i<v.siblings.length;i++){
   const light=v.siblings[i].body.localPos.clone().negate().normalize().applyMatrix3(v.local)
   assert.ok(u.uOtherLight[i].distanceTo(light)<1e-11)
 }
 const sunView=camera(host)
 fill(sunView,day)
 assert.ok(sunView.companionPoints.length)
})
