import assert from 'node:assert/strict'
import {Matrix3,Vector3 as V} from 'three'
import {galactic,milky,J2000,DAY,AU,LY,all,sun,updateSolar} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'
import {createChart} from '../chart.js'
global.window={devicePixelRatio:1}
let labels=[],lineCount=0,dotCount=0,picked
const noop=()=>{}
const ctx={getContext:()=>ctx,style:{},clearRect:noop,fillRect:noop,save:noop,restore:noop,clip:noop,rect:noop,setTransform:noop,measureText:t=>({width:6*t.length}),fillText:(name,x,y)=>labels.push({name,x,y}),strokeText:noop,beginPath:noop,moveTo:noop,lineTo(x,y){assert.ok(isFinite(x+y));lineCount++},fill:noop,arc(){dotCount++},createRadialGradient:()=>({addColorStop:noop}),stroke:noop}
global.document={createElement:()=>ctx}
const state={date:J2000+DAY*5311,worlds:true,map:true,labels:true}
const chart=createChart({state,nav:{select:o=>picked=o}},ctx)
const width=1440,height=900
const far={...milky,id:'gNGC 1099',pos:new V(5e8*LY,4e7*LY,3e8*LY),hub:'SBc',seed:62}
all.set(far.id,far)
const draw=(obj,km,tilt=.63)=>{
 labels=[];lineCount=dotCount=0
 state.h=km
 let target=obj.localPos?obj.localPos:obj.pos
 let z=new V(0,Math.sin(tilt),Math.cos(tilt)),x=new V(1,0,0),y=z.clone().cross(x)
 if(obj===milky)for(let v of [x,y,z])v.applyMatrix3(galactic)
 const pos=target.clone().addScaledVector(z,-km)
 const frame={w:width,h:height,obj,pos:obj.localPos?(obj.star||obj).pos.clone().add(pos):pos,view:new Matrix3().fromArray([...x.toArray(),...y.toArray(),...z.toArray()]),scale:{y:.39},shift:0,cameraSystem:obj.localPos?pos:null}
 chart.draw(frame)
}
const click=item=>{
  picked=undefined
  assert.ok(chart.hover(item.x+1,item.y))
  assert.ok(chart.pick(item.x+1,item.y))
  assert.strictEqual(item.name,picked.name)
  return picked
}
for(let g of [milky,far]){
 state.map=false
 draw(g,2.83*g.r)
 assert.ok(labels.length>=9,labels)
 let first=labels.length
 console.log(g.id,labels.length,labels.map(p=>p.name).join(' '))
 for(let item of labels){
   const o=click(item)
   assert.ok(o.generated&&o.planets.length&&o.galaxy===g)
 }
 draw(g,.68*g.r)
 console.log('Closer',labels.length)
 assert.ok(labels.length>first)
 state.worlds=false
 draw(g,2.83*g.r)
 assert.strictEqual(labels.length,0)
 state.worlds=true; state.map=true
 const host=systemFor(g,0)
 updateGenerated(host,5311)
 draw(host,host.planets[2].axis*3.6*AU)
 console.log('Planets',labels.map(p=>p.name),lineCount)
 assert.ok(lineCount>200)
 assert.ok(labels.length>=2)
 for (let p of labels)click(p)
 const planet=host.planets.find(p=>p.moons.length)
 if(planet){
   draw(planet,planet.moons[0].axis*4*AU)
   console.log('Moons',labels.map(p=>p.name),lineCount)
   assert.ok(lineCount>=200)
   assert.ok(labels.some(l=>l.name===planet.moons[0].name))
   for(let p of labels)click(p)
   state.orbits=false
   draw(planet,planet.moons[0].axis*4*AU)
   assert.equal(lineCount,0)
   state.orbits=true
 }
}
updateSolar(5311)
draw(sun,4*AU)
assert.ok(lineCount>200)
console.log('Solar system',labels.map(p=>p.name),lineCount)

for(const o of [milky,far]){
 const host=systemFor(o,0)
 state.map=true
 state.worlds=true
 draw(host,2.7*o.r)
 console.log('Galaxy seen from',host.name,'has',labels.length,'labels')
 assert.ok(labels.length>=8)
 const candidate=labels.find(l=>l.name!==host.name&&l.name!=='Solar System'&&l.name!==o.name)
 assert.equal(click(candidate).galaxy,o)
}
const nebula={...milky,id:'cloud:mw:1',galaxy:milky,r:16*LY,nebula:true,generated:true,name:'Nebula'}
draw(nebula,23*nebula.r)
assert.equal(labels.length,1)
assert.equal(click(labels[0]),nebula)


