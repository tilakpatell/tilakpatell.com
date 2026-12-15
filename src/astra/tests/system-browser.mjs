import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { all,milky,solar,sun,earth,LY,updateSolar } from '../catalog.js'
import { lookup,survey,system } from '../expedition.js'
import { panels } from '../panels.js'
import { fieldSystem } from '../fieldstars.js'

// Exercise the same click delegation as the browser UI with a minimal
// panel surface. Browser tests cover layout, maps and the finished frame.
function mount(o){
 const panel={innerHTML:'',insertAdjacentHTML(where,html){this.innerHTML=where==='afterbegin'?html+this.innerHTML:this.innerHTML+html}}
 const fields={panel,hostMap:{},browseSystem:{},populate:{},skySites:{}}
 globalThis.document={getElementById:id=>fields[id]||null}
 const app={state:{o,log:[]},orb:()=>'',format:n=>String(n),
  escape:str=>String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
  close(){},nav:{select(d){app.destination=d}},system(d){app.map=d},
  open(key){if(key==='worlds')survey(app);app.lastPanel=key}}
 return {app,fields,panel,click:dataset=>panel.onclick({target:{closest:()=>({dataset})}}),
  rows:()=>[...panel.innerHTML.matchAll(/data-path="([^"]+)"/g)].map(m=>m[1])}
}
test('Every Solar System row navigates, from the Sun to a satellite and back',()=>{
 updateSolar(0)
 try{
  for(const anchor of [sun,earth,solar[9],solar[14]]){
   const {app,click,rows}=mount(anchor)
   survey(app)
   assert.deepEqual(new Set(rows()),new Set(solar.map(o=>o.id)))
   for(const path of rows()){click({path});assert.equal(app.destination,lookup(path))}
   click({cmd:'map'});assert.equal(app.map,sun)
   click({cmd:'system'});assert.deepEqual(new Set(rows()),new Set(system(milky,0).bodies.map(o=>o.id)))
   click({cmd:'catalog'});assert.ok(rows().includes('s3'))
  }
 }finally{delete globalThis.document}
})
test('A catalog star with no listed planets gets stable, navigable worlds and an explicit fictional label',()=>{
 const source={id:'h9955001',k:7,r:sun.r,temp:5570,name:'<test>',seed:9955001,pos:new Vector3(7*LY,0,0),dist:7}
 all.set(source.id,source)
 try{
  const host=lookup(source.id)
  const expected=new Set(host.bodies.map(b=>b.id))
  assert.ok(expected.size>=4)
  for(const body of host.bodies){
   const {app,click,rows,panel,fields}=mount(body)
   panels(app,'info',[])
   assert.match(panel.innerHTML,/Planets and moons/)
   fields.browseSystem.onclick()
   assert.match(panel.innerHTML,/fictional/)
   assert.doesNotMatch(panel.innerHTML,/<test>/)
   assert.deepEqual(new Set(rows()),expected)
   for(const path of rows()){click({path});assert.equal(app.destination.id,path)}
  }
 }finally{delete globalThis.document;all.delete(source.id)}
})
test('Archive rows survive missing orbit sizes and identify modeled and inferred quantities',()=>{
 const host={id:'tExample',name:'Archive example',k:7}
 host.planets=[{name:'Example b',id:'eEx1',star:host,k:2,kind:'Exoplanet'},
  {name:'Example c',id:'eEx2',star:host,k:1,kind:'Exoplanet',axis:.31,estimatedAxis:true},
  {name:'Example d',id:'eEx3',star:host,k:3,kind:'Exoplanet',axis:3.7,modeledOrbit:true}]
 const bodies=[host,...host.planets]
 for(const o of bodies)all.set(o.id,o)
 try{
  for(const body of bodies){
   const {app,click,rows,panel}=mount(body)
   survey(app)
   assert.match(panel.innerHTML,/Archive planets/)
   assert.match(panel.innerHTML,/≈ 0.31 AU/)
   assert.match(panel.innerHTML,/Model · 3.7 AU/)
   assert.deepEqual(rows(),bodies.map(x=>x.id))
   for(const path of rows()){click({path});assert.equal(app.destination.id,path)}
  }
 }finally{delete globalThis.document;for(const o of bodies)all.delete(o.id)}
})
test('The generated sky star, its planets and its moons use their field address, not a numbered survey system',()=>{
 const star=fieldSystem('s1:mw:1:2:3:12')
 try{
  const expected=new Set(star.bodies.map(o=>o.id))
  for(const o of star.bodies){
   const {app,panel,click,rows}=mount(o)
   survey(app)
   assert.match(panel.innerHTML,/Generated system/)
   assert.deepEqual(new Set(rows()),expected)
   click({cmd:'map'})
   assert.equal(app.map.id,star.id)
   click({cmd:'system'})
   assert.ok(rows().includes('u1:mw:0'))
   click({cmd:'catalog'})
   assert.deepEqual(new Set(rows()),expected)
  }
 }finally{delete globalThis.document}
})
test('Generated black hole details link to the correct galaxy and sky',()=>{
 const hostGalaxy={...milky,id:'gExample',name:'Example galaxy'}
 try{
  for(const hole of [3,4,5]){
   const {app,panel,fields,rows}=mount({hole,qso:true,k:8,hostGalaxy,kind:'Black hole'})
   panels(app,'info',[])
   assert.match(panel.innerHTML,/fictional black hole/)
   fields.skySites.onclick()
   assert.equal(app.lastPanel,'sky')
   fields.populate.onclick()
   assert.ok(rows().includes('u1:gExample:0'))
   assert.doesNotMatch(panel.innerHTML,/NaN/)
  }
 }finally{delete globalThis.document}
})
