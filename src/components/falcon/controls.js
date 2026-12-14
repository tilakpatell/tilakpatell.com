import * as T from 'three'
const v=(...a)=>new T.Vector3(...a)
const clamp=T.MathUtils.clamp
// `view` is what the canvas fills: the window, whose size the drags are measured against.
export function controller(canvas,camera,redraw,view=window){
 let inside=false,pose,focus=v(),angle=new T.Spherical(),pointers=new Map(),zoom=1
 const up=v(0,1,0)
 function reset(view=pose,interior=inside){
   inside=interior;pose=view;zoom=1
   focus.fromArray(inside?view.position:view.target)
   angle.setFromVector3(v().fromArray(inside?view.target:view.position).sub(focus))
   redraw()
 }
 function apply(w,h,clean=false,out=camera){
   if(!pose)return
   const d=v().setFromSpherical(angle)
   out.position.copy(focus)
   if(inside) out.lookAt(focus.clone().add(d))
   else {out.position.add(d);out.lookAt(focus)}
   const ratio=w/h
   const framing=inside?Math.min(1.33,Math.max(1,1.1/ratio)):Math.max(1,(['Top','Underside'].includes(pose.name)?.72:pose.name==='Overview'?1.33:1.47)/ratio)
   out.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(pose.fov/2))*framing*zoom))
   out.setViewOffset(w,h,0,inside||clean?0:h*(ratio<.9?.049:.065),w,h)
   out.updateMatrixWorld()
 }
 function pan(dx,dy){
   if(inside)return
   const factor=2*angle.radius*Math.tan(T.MathUtils.degToRad(camera.fov/2))/view.innerHeight
   focus.addScaledVector(v(1,0,0).applyQuaternion(camera.quaternion),-dx*factor)
   focus.addScaledVector(up.clone().applyQuaternion(camera.quaternion),dy*factor)
   focus.clampLength(0,9)
 }
 function orbit(dx,dy){
   const factor=inside?camera.fov*.019/view.innerHeight:4/Math.min(view.innerWidth,view.innerHeight)
   angle.theta-=dx*factor
   angle.phi=clamp(angle.phi-dy*factor,.0001,Math.PI-.0001)
   redraw()
 }
 function magnify(factor,x=0,y=0){
   if(!pose)return
   if(inside)zoom=clamp(zoom*factor,.25,1.26)
   else {
     const prev=zoom
     zoom=clamp(zoom*factor,.072,2.65)
     if(x&&y&&zoom<prev){
       const k=1-zoom/prev
       pan(-(x-view.innerWidth*.5)*k,-(y-view.innerHeight*.435)*k)
     }
   }
   redraw()
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onwheel=e=>{
   e.preventDefault()
   magnify(Math.exp(clamp(e.deltaY*(e.deltaMode===1?.04:.00125),-.42,.42)),e.clientX,e.clientY)
 }
 canvas.onpointerdown=e=>{
   canvas.setPointerCapture(e.pointerId)
   pointers.set(e.pointerId,e)
 }
 canvas.onpointermove=e=>{
   const prev=pointers.get(e.pointerId)
   if(!prev||!pose)return
   const dx=e.clientX-prev.clientX, dy=e.clientY-prev.clientY
   pointers.set(e.pointerId,e)
   if(pointers.size>1){
     const other=[...pointers.values()].find(p=>p.pointerId!==e.pointerId)
     const distance=p=>Math.max(Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY),1)
     pan(dx/2,dy/2)
     magnify(distance(prev)/distance(e))
   }else if(!inside&&(e.shiftKey||e.buttons===2)){pan(dx,dy); redraw()}
   else orbit(dx,dy)
 }
 canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
 canvas.ondblclick=()=>{if(pose)reset()}
 return {reset,apply,orbit,magnify}
}
