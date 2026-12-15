import {Matrix3,Matrix4,Quaternion,Vector3} from 'three'
import {clamp,frame,AU} from './catalog.js'

const smooth=t=>{let x=clamp(t,0,1);return x*x*(3-2*x)}
const worldUp=new Vector3(0,1,0)
const orbitFrame=new Matrix3().set(1,0,0,0,.917482,.397777,0,.397777,-.917482)
const vector=(a,b)=>new Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
function cameraQ(view){
 const m=new Matrix4().setFromMatrix3(view)
 m.elements[8]*=-1;m.elements[9]*=-1;m.elements[10]*=-1
 return new Quaternion().setFromRotationMatrix(m)
}
function alignment(normal,up){
 const q=new Quaternion()
 const m=new Matrix4().lookAt(normal,new Vector3(),up)
 q.setFromRotationMatrix(m)
 return q
}
function basis(q){
 const m=new Matrix4().makeRotationFromQuaternion(q)
 m.elements[8]*=-1;m.elements[9]*=-1;m.elements[10]*=-1
 return new Matrix3().setFromMatrix4(m)
}
function local(o){return o.localPos||o.pos}
export function planTransfer(s,to,preset){
 const from=s.o,f=s.last
 if(!f||f.obj!==from||s.jump||s.map||s.h/from.r<.05||preset||from.id===to.id||s.free||s.craft)return null
 const generated=from.generated&&to.generated&&!to.nebula&&!from.nebula&&(from.star||from).id===(to.star||to).id
 const solar=from.i!=null&&to.i!=null
 if(!generated&&!solar)return null
 const offset=f.eye.clone().applyMatrix3(f.local.clone().transpose()).multiplyScalar(from.r)
 if(offset.length()>120*AU)return null
 const origin=local(from),end=local(to)
 const dist=origin.distanceTo(end)
 const normal=generated?worldUp.clone().applyMatrix3(frame(from.star||from,0)):worldUp.clone().applyMatrix3(orbitFrame)
 const route=end.clone().sub(origin).normalize()
 const pivot=normal.clone().addScaledVector(route,-normal.dot(route)).normalize()
 if(pivot.lengthSq()<.1)return null
 const waist=pivot.multiplyScalar(1.69).addScaledVector(route.clone().cross(pivot).normalize(),.4)
 const orientation=alignment(waist,route.clone().cross(waist).normalize())
 return {from,to,generated,offset,first:cameraQ(f.view),waist,orientation,dist,duration:clamp(1.65+.235*Math.log10(Math.max(1,dist/to.r)),1.7,3.3)}
}
// Lift away in the departure frame and descend in the arrival frame. Move
// both the aim point and the observer along the actual moving orbit vectors.
export function transferView(route,t,v,s){
 const first=t<.5, a=route.from,b=route.to
 const depart=local(a),arrive=local(b)
 const line=arrive.clone().sub(depart)
 const span=line.length()
 const leg=smooth(first?t/.48:(1-t)/.48)
 const middle=smooth((t-.31)/.38)
 const base=first?route.offset.clone():v.eye.clone().applyMatrix3(v.local.clone().transpose()).multiplyScalar(b.r)
 const distance=Math.exp((1-leg)*Math.log(base.length())+leg*Math.log(span*route.waist.length()))
 const towards=route.waist.clone().normalize()
 const spin=new Quaternion().setFromUnitVectors(base.normalize(),towards)
 const out=base.applyQuaternion(new Quaternion().slerp(spin,leg)).multiplyScalar(distance)
 const camera=out.addScaledVector(line,first?middle:middle-1)
 const viewQ=(first?route.first.clone():cameraQ(v.view)).slerp(route.orientation,leg)
 v.view=basis(viewQ)
 v.eye=camera.clone().multiplyScalar(1/v.obj.r).applyMatrix3(v.local)
 v.pos=v.obj.pos.clone().add(camera)
 if(route.generated)v.cameraSystem=local(v.obj).clone().add(camera)
 v.clearance=v.eye.length()-1
 v.shift*=1-leg
 v.transit=true
 s.h=Math.max(.001,v.clearance*v.obj.r)
 return v
}
