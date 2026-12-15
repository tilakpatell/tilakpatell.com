import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Matrix3,Vector3 as V} from 'three'
import {all,stars,galaxies,systems,exos,archiveLink,catalogs,LY,PC,sun} from '../catalog.js'
import {lookup,ensureSystem,visitedList} from '../expedition.js'
import {catalogDisk,customDisk,updateGenerated} from '../generate.js'
import {createPicker} from '../picker.js'
import {skyField} from '../skyfield.js'
import {resident,fieldSystem} from '../fieldstars.js'

const data=k=>readFileSync(new URL('../../../public/astra/explorer/assets/'+k+'.bin',import.meta.url))
await catalogs(Object.fromEntries(['hyg','exoplanets','galaxies','quasars'].map(k=>
 [k,'data:application/gzip;base64,'+data(k).toString('base64')])))
const snapshot=h=>h.bodies.map(b=>[b.id,b.name,b.period,b.axis,b.seed,b.m,b.r,b.temp,...b.localPos])

test('Every archived orbit remains accessible with measured elements preserved and estimates flagged',()=>{
 const raw=JSON.parse(gunzipSync(data('exoplanets')))
 assert.equal(raw.length,exos.length)
 for(const [name,host,,,,,,,,period,axis] of raw){
  const planet=lookup('e'+name)
  assert.equal(planet.star,systems.get(host))
  assert.ok(planet.star.planets.includes(planet))
  assert.ok(planet.axis>0&&planet.period>0&&Number.isFinite(planet.axis+planet.period))
  if(axis)assert.equal(planet.axis,axis)
  if(period)assert.equal(planet.period,period)
  assert.equal(!!planet.estimatedAxis,!axis)
  assert.equal(!!planet.estimatedPeriod,!period)
  assert.equal(!!planet.modeledOrbit,!axis&&!period)
 }
 for(const [id,other] of [['h70666','Proxima Cen'],['h87665',"Barnard's star"],['h112997','51 Peg'],['h43464','55 Cnc']]){
  const host=lookup(id)
  assert.equal(host.id,id)
  assert.equal(host.planets,lookup('t'+other).planets)
  assert.ok(!host.generated&&host.archiveHost===archiveLink(all.get(id)).host)
  assert.equal(lookup('c1:'+id+':0'),undefined)
 }
})

test('HYG systems reconstruct after cache eviction, leave the catalogue unchanged and respect archive IDs',()=>{
 const size=all.size,raw=all.get('h32263'),star=ensureSystem(raw)
 assert.equal(star,lookup(raw.id))
 assert.equal(star,ensureSystem(star))
 assert.equal(star.name,raw.name)
 assert.ok(!raw.generated&&!raw.planets)
 const original=snapshot(star)
 for(const p of star.bodies)assert.equal(lookup(p.id),p)
 for(let i=0;i<20;i++)lookup('u1:mw:'+i)
 const saved=star.bodies.find(o=>o.primary)
 const again=lookup(saved.id)
 assert.notEqual(again.star,star)
 assert.deepEqual(snapshot(again.star),original)
 const results=visitedList({saved:[saved.id],log:[],o:sun})
 assert.ok(results.some(p=>p.id===saved.id))
 assert.deepEqual(snapshot(catalogDisk(raw)),original)
 assert.equal(all.size,size)
 for(const id of ['c1:s0:0','c1:h32263:02','c1:h32263:0.2','c1:h32263:0::1','c1:h32263:1:-1','c1:h32263:0:0:2','c1:h32263:9'])
  assert.equal(lookup(id),undefined)
})

test('Stars and galaxies have usable systems across the catalogues',()=>{
 const full=process.env.ASTRA_ALL_SYSTEMS==='1'
 const size=all.size
 for(let i=0;i<stars.length;i+=full?1:113){
  const star=ensureSystem(stars[i])
  assert.ok(star.planets.length>0)
  if(!star.generated)continue
  assert.ok(star.catalogModel&&star.planets.length>=3)
  assert.equal(new Set(star.bodies.map(o=>o.name)).size,star.bodies.length)
  updateGenerated(star,19438.74)
  for(const b of star.bodies){
   assert.ok([b.g,b.m,b.temp,b.r,b.spin,b.period,...b.localPos,...b.pos].every(Number.isFinite),b.id)
   assert.equal(lookup(b.id),b)
   if(b!==star)assert.ok(b.axis>0&&b.period>0&&b.star===star&&b.generated&&b.catalogModel)
  }
 }
 for(let i=0;i<galaxies.length;i+=full?1:79){
  const galaxy=galaxies[i],host=lookup('u1:'+galaxy.id+':0')
  assert.ok(host.planets.length&&host.galaxy===galaxy)
 }
 assert.equal(all.size,size)
})

test('Spatial stars inherit their actual location and a stable set of worlds',()=>{
 const star=resident('s1:mw:0:0:0:123'),twin=customDisk(star)
 assert.ok(twin.pos.equals(star.pos))
 assert.deepEqual(snapshot(twin),snapshot(fieldSystem(star.id)))
 assert.equal(twin.planets[0].id,star.id+':0')
 assert.ok(twin.planets[0].star===twin)
})

test('Selection respects occultation, field stars, survey fade and nearby moving planets',()=>{
 const canvas={style:{},addEventListener(){}}, el=()=>({style:{},append(){}})
 globalThis.document={createElement:el,elementFromPoint:()=>canvas,body:el()}
 globalThis.window={addEventListener(){}}
 const host=lookup('u1:mw:0'),planet=host.planets[0]
 const v={obj:host,w:1600,h:900,view:new Matrix3(),local:new Matrix3(),eye:new V(0,0,3),
  scale:{x:.8,y:.45},pos:host.pos,shift:0,starPower:1,skyField:{surveyGain:0}}
 let target
 const picker=createPicker({canvas,state:{last:v,o:host,labels:true},lookup:id=>id.startsWith('s1:')?fieldSystem(id):lookup(id),nav:{select:o=>target=o}})
 v.companionPoints=[{body:planet,direction:new V(0,0,1),range:900000,strength:.11,size:1e-5}]
 assert.ok(picker.pick(800,450))
 assert.equal(target,planet)
 v.eye.negate()
 assert.ok(!picker.pick(800,450))
 v.eye.negate()
 v.companionPoints=[]
 assert.ok(!picker.pick(800,450))
 const field=v.skyField=skyField(v),c=field.uSector
 let found=false
 for(let i=0;i<80&&!found;i++){
   const star=resident('s1:mw:'+c.x+':'+c.y+':'+c.z+':'+i)
   if(!star)continue
   const forward=star.pos.clone().sub(v.pos).normalize(),side=forward.clone().cross(new V(0,1,0)).normalize(),up=side.clone().cross(forward)
   v.view.fromArray([...side,...up,...forward])
   if(picker.pick(800,450)){
     assert.equal(target.id,star.id)
     assert.ok(target.planets.length)
     found=true
   }
 }
 assert.ok(found)
})
