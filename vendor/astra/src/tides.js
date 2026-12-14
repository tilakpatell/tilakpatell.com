import {earth,solar,AU,clamp} from './catalog.js'
import {Vector3} from 'three'
// Degree-two equilibrium potential. Kilometer dynamical units are
// converted to metres at the surface. No local basin or tidal lag fit.
export function tides(o,n,local,light) {
 const axis=new Vector3()
 let level=0,peak=0,illumination=0,moon=null,altitude=0,max=0
 if(o.k!==1)return {level,axis}
 const force=(direction,range,gm,body)=>{
   const scale=1e6*gm*o.r**2/((o.g||9.81)*Math.max(range,1)**3)
   const cos=clamp(direction.dot(n),-1,1)
   level+=scale*.5*(3*cos*cos-1);peak+=scale
   if(body&&scale>max){
    max=scale;moon=body;axis.copy(direction);altitude=Math.asin(cos)*180/Math.PI
    illumination=clamp(.5-.5*direction.dot(sun),0,1)
   }
 }
 const sun=light.clone().applyMatrix3(local).normalize()
 const r=o===earth?o.pos.length():o.localPos?.length()||(o.axis||1)*AU
 force(sun,r,132712440018*(o.star?.ms||1))
 for(const body of o===earth?[solar[9]]:o.moons||[]){
  const relative=(body.localPos||body.pos).clone().sub(o.localPos||o.pos)
  const dist=relative.length()
  force(relative.normalize().applyMatrix3(local),dist,body.i===9?4902.8001:398600.44*body.m,body)
 }
 return {level:clamp(level,-25,25),axis,peak,moon,altitude,illumination}
}
