import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {milky,rad,J2000,DAY,frame} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'
import {climateAt} from '../climate.js'
import {inlandWater} from '../terrain.js'
import {ecoCover} from '../ecology.js'

const dayNumber=(Date.UTC(2026,4,17,15,21)-J2000)/DAY
const obj=updateGenerated(systemFor(milky,0),dayNumber).planets[2]
const local=frame(obj,dayNumber).transpose(),light=obj.localPos.clone().normalize().negate()
function view(a,b){
  a*=rad;b*=rad
  const eye=new Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b))
  return {obj,eye,light,local,dayNumber}
}

test('Vegetation thins before the glacier and salt crust',()=>{
  const ice=[-132.58,-132.56,-132.54,-132.52].map(a=>climateAt(view(a,-46.5)))
  assert.deepEqual(ice.map(c=>c.biomeId),['tundra','tundra','alpine','glacier'])
  assert.ok(ice[0].cover>.4&&ice[0].cover>ice[1].cover&&ice[1].cover>ice[2].cover)
  assert.ok(ice[2].cover>0&&ice[2].cover<.03)
  assert.equal(ice[3].cover,0)
  const [outer,edge,pan]=[-73.6,-73.24,-73.2].map(a=>climateAt(view(a,10.5)))
  assert.equal(edge.biomeId,'desert')
  assert.ok(outer.cover>.15&&edge.cover<.02)
  assert.equal(pan.biomeId,'salt')
  assert.equal(pan.cover,0)
})

test('Forests support persistent stands even where the terrain canopy estimate is empty',()=>{
  const v=view(70.4,-40.5),c=climateAt(v)
  assert.equal(c.biomeId,'temperate')
  assert.ok(ecoCover(c,0)>.4&&c.wood<=1)
  assert.equal(c.wood,climateAt({...v,light:light.clone().negate(),dayNumber:dayNumber+90}).wood)
  for(const [a,b] of [[-151.2,-27.91],[-146.4,-27.18],[-44,-13.5],[-132.52,-46.5]]){
    assert.equal(climateAt(view(a,b)).wood,0)
  }
})

test('Dryland ground cover grades through the desert boundary without a label jump',()=>{
  const line=Array.from({length:81},(_,i)=>climateAt(view(-149.7+.002*i,-27.18)))
  const labels=new Set(line.map(c=>c.biomeId))
  assert.ok(labels.has('grassland')&&labels.has('desert'))
  for(let i=1;i<line.length;i++){
    assert.ok(Math.abs(line[i].cover-line[i-1].cover)<.04)
  }
})

test('A dry catchment has open water, a vegetated bank, grassland and dunes in sequence',()=>{
  const samples=[23.98594,23.99194,23.99594,23.99994,24.00194,24.00594,24.00794]
    .map(b=>view(-147.46167,b))
  const edges=samples.map(v=>inlandWater(v).edge)
  const line=samples.map(v=>climateAt(v))
  assert.ok(edges[0]<0&&edges[1]>0)
  assert.equal(line[0].cover,0)
  assert.equal(line[0].desert,0)
  assert.deepEqual([...new Set(line.map(c=>c.biomeId))],['freshwater','wetland','grassland','desert'])
  assert.ok(line[1].cover>2*line.at(-1).cover)
  for(let i=2;i<line.length;i++){
    assert.ok(edges[i]>edges[i-1])
    assert.ok(line[i].moisture<line[i-1].moisture)
    assert.ok(line[i].cover<line[i-1].cover)
    assert.ok(line[i].desert>=line[i-1].desert)
  }
})

test('Hollows retain more water and ridges less without changing regional weather',()=>{
  // Removing the procedural flag gives the same rainfall and terrain without
  // the local soil adjustment. Neither point lies in a river corridor.
  for(const [a,sign] of [[-149.75,1],[-149.6,-1]]){
    const v=view(a,-27.18)
    assert.equal(inlandWater(v),null)
    const c=climateAt(v),regional=climateAt({...v,obj:{...obj,generated:false}})
    assert.ok(sign*(c.moisture-regional.moisture)>.003)
    assert.ok(sign*(c.desert-regional.desert)<0)
    for(const key of ['temp','annual','humidity','precipitation','cloud','wind','snow']){
      assert.equal(c[key],regional[key],key)
    }
    const later=climateAt({...v,dayNumber:dayNumber+3,eye:v.eye.clone().multiplyScalar(2)})
    assert.notEqual(later.wind,c.wind)
    for(const key of ['moisture','cover','desert','biomeId'])assert.equal(later[key],c[key],key)
  }
})
