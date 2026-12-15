// Emit unrounded samples from the real controller. The reference solver
// runs in a different process, language, unit system and integration scheme.
import assert from 'node:assert/strict'
import {earth,J2000,DAY,updateSolar} from '../catalog.js'
import {flightController} from '../flight.js'

Object.assign(globalThis,{document:{hidden:false},innerWidth:1440,innerHeight:900})
const date=Date.UTC(2026,4,17,15,21)
const epoch=(date-J2000)/DAY
updateSolar(epoch)
function trajectory(name,eccentricity,refine){
  const drag=name==='descent'
  const s={o:earth,h:drag?20:700,a:.35,b:.1,fov:43,date,rate:1,speed:1}
  const app={state:s,view:{texture(){}},sound:{chime(){}},nav:{tick(){}}}
  const f=flightController(app,new Set(),o=>o.pos.clone().normalize().negate())
  f.launch()
  const p=s.pilot
  if(drag){
    f.toggle('f')
    p.vel.copy(p.r).normalize().multiplyScalar(-.38)
  }else{
    f.level(true)
    p.vel.multiplyScalar(Math.sqrt(1+eccentricity))
  }
  const a=(earth.r+s.h)/(1-eccentricity)
  const duration=drag?12:2*Math.PI*Math.sqrt(a**3/(earth.g*.001*earth.r**2))
  const intervals=240
  const stride=refine*Math.ceil(duration/intervals/(drag?1/60:.05))
  const dt=duration/(intervals*stride)
  const samples=[]
  for(let i=0;i<=intervals*stride;i++){
    if(i)f.tick(dt,epoch+i*dt/86400,i*dt)
    if(i%stride===0){
      assert.equal(s.o,earth)
      assert.ok(!p.assist&&!p.contact&&!p.route&&!s.last?.climate)
      samples.push([i*dt,...p.r.toArray(),...p.vel.toArray()])
    }
  }
  return {name,refine,dt,samples}
}
const runs=[]
for(const [name,e] of [['circular',0],['elliptic',.14],['descent',0]]){
  for(const refine of [1,2])runs.push(trajectory(name,e,refine))
}
process.stdout.write(JSON.stringify(runs))
