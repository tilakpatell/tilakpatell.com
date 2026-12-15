import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {all,earth,solar,vec,J2000,DAY,LY,updateSolar,updateExoplanets,exoOrbit,catalogs} from '../catalog.js'
import {system,lookup} from '../expedition.js'
import {updateGenerated,generatedById} from '../generate.js'
import {flightController} from '../flight.js'

Object.assign(globalThis,{innerWidth:1440,innerHeight:900,document:{hidden:false}})
const cold=['x1','x2','x3'].flatMap(galaxy=>[0,4294967297].map(i=>{
 const id='u1:'+galaxy+':'+i+':0'
 const planet=generatedById(id)
 assert.equal(planet?.id,id)
 return [id,planet.name,planet.seed,planet.r,...planet.pos]
}))
const files=['hyg','exoplanets','galaxies','quasars']
const assets=Object.fromEntries(files.map(key=>[key,'data:application/gzip;base64,'+
  readFileSync(new URL('../../../public/astra/explorer/assets/'+key+'.bin',import.meta.url)).toString('base64')]))
await catalogs(assets)
const date=Date.UTC(2026,4,17,15,21)
const day0=(date-J2000)/DAY
function light(o,d){
 if(o.i)return o.pos.clone().negate().normalize()
 if(o.star)return (o.generated?o.localPos.clone():exoOrbit(o,d)).normalize().negate()
 return vec(175,22)
}
function setup(o=earth,h=100){
 const keys=new Set(),s={o,h,a:.35,b:.1,fov:43,date,rate:1,speed:1}
 updateSolar(day0)
 const app={state:s,view:{texture(){}},sound:{chime(){}},nav:{tick(){},select(){assert.fail('Unplanned switch to observer')}}}
 const f=flightController(app,keys,light)
 f.launch()
 const p=s.pilot
 let time=0
 function step(dt=.05){
  time+=dt;s.date=date+time*1000
  const day=day0+time/86400,o=s.o
  updateSolar(day)
  if(o.generated&&!o.gal)updateGenerated(o.star||o,day)
  else updateExoplanets(o,day)
  const v=f.tick(dt,day,time)
  assert.ok(v.flying&&s.flying&&s.pilot===p&&!p.contact)
  assert.ok([s.h,s.a,s.b,p.speed,p.vertical,p.dynamicPressure,p.heat,...p.q,...v.eye,...v.pos,...v.view.elements].every(Number.isFinite))
  assert.ok(s.h>0&&Math.abs(p.q.length()-1)<1e-9)
  return v
 }
 function fly(to){
  assert.ok(to)
  assert.ok(f.course(to))
  let stage=s.o,changes=0,count=0,peak=0
  const route=p.route
  while(p.route){
   const old=p.q.clone()
   step()
   if(s.o!==stage){changes++;stage=s.o}
   peak=Math.max(peak,old.angleTo(p.q))
   assert.ok(++count<410)
  }
  assert.equal(changes,1)
  assert.equal(s.o,to)
  assert.ok(peak<.25,to.name+' camera angular step '+peak)
  assert.equal(p.speed,0)
  assert.ok(p.nose.dot(p.r.clone().normalize())<-.99999,to.name+' camera alignment')
  assert.ok(p.r.length()/to.r>1.9&&p.r.length()/to.r<7)
  assert.equal(route.t,1)
  return route
 }
 return {s,f,p,keys,step,fly}
}
test('From a low atmospheric start through the local system, real exoplanets, stars and deep sky',()=>{
 const {fly}=setup(earth,.002)
 assert.equal(fly(solar[9]).deep,false)
 for(const id of ['eTRAPPIST-1 e','tTRAPPIST-1','h32263','gNGC 224','bh:1','qTON 618','u1:mw:0:2','cloud:mw:1','s3'])fly(lookup(id))
})
test('Resolve local planets and satellites inside a very distant host galaxy',()=>{
 const far={...lookup('mw'),id:'far',name:'Distant test galaxy',seed:456,pos:new Vector3(31e9*LY,1e9*LY,0)}
 const {fly}=setup()
 const host=system(far,63001)
 fly(far)
 fly(host)
 assert.equal(fly(host.planets[0]).deep,false)
 fly(host.planets[1])
 fly(earth)
})
test('Paused pilot, steering, braking and retargeting never retain transit velocity',()=>{
 const {s,f,p,step,fly,keys}=setup()
 for(const [key,t] of [[' ',.47],['f',.52],['t',.36],['steer',.78]]){
  const target=s.o===earth?lookup('qTON 618'):earth
  f.course(target)
  while(p.route.t<t)step()
  const before=p.r.clone(),progress=p.route.t
  s.panel='course';step();s.panel=null
  assert.equal(p.route.t,progress)
  assert.equal(p.r.distanceTo(before),0)
  if(key==='steer'){keys.add('ArrowUp');step();keys.clear()}
  else f.toggle(key)
  assert.ok(!p.route&&p.vel.length()===0)
  f.brake()
 }
 f.course(lookup('mw'))
 for(let i=0;i<55;i++)step()
 fly(solar[6])
})
test('Registered alternate galaxies preserve direct planetary addresses',()=>{
 for(const [id,...values] of cold){
  const live=lookup(id)
  assert.deepEqual([live.name,live.seed,live.r,...live.pos],values)
 }
 const {fly}=setup()
 for(const id of ['x1','x2','x3']){
  const galaxy=all.get(id)
  assert.ok(galaxy?.gal,id+' registered')
  assert.equal(fly(galaxy).realm,true)
  const address='u1:'+id+':0:0'
  assert.equal(lookup(address).id,address)
  assert.equal(fly(lookup(address)).realm,false)
 }
 fly(lookup('u1:mw:0:2'))
})
test('Holding station at a ringed giant keeps the selected reference frame',()=>{
 const {fly,s,step}=setup(lookup('u1:mw:0:2'),16400)
 const o=lookup('u1:mw:0:3')
 fly(o)
 for(let i=0;i<80;i++)step(.025)
 assert.equal(s.o,o)
})
test('Ground departure follows a metre-scale launch ramp even across universes',()=>{
 for(const to of [solar[9],lookup('x1'),lookup('u1:x2:0:0')]){
  const {s,f,p,step}=setup(earth,.001)
  f.course(to)
  step(.067)
  assert.ok(s.h<.002&&s.h>=.001,to.name+' initial altitude '+s.h)
  assert.ok(p.speed<.02)
  const start=s.h
  for(let i=0;i<30;i++)step(.016)
  assert.ok(s.h>start&&!p.contact)
  while(p.route)step(.05)
  assert.equal(s.o,to)
  assert.equal(p.speed,0)
 }
})
