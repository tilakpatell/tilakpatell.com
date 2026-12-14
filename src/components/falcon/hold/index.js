// Main hold. The parts are built in this order and no other: the seeded
// random numbers and the baked vertex lighting follow it (./kit.js).
import {createKit} from './kit.js'
import {loadMaterials} from './materials.js'
import {buildDeck} from './deck.js'
import {buildPassages} from './passages.js'
import {buildTable} from './table.js'
import {fittings} from './fittings.js'
import {buildStation} from './station.js'
import {buildWalls} from './walls.js'
import {buildOverhead} from './overhead.js'
import {buildCargo} from './cargo.js'
import {finishHold,lightHold} from './finish.js'

export const cameras=[
  {name:'Main hold',position:[-.74,1.285,2.725],target:[.04,1.12,-1.561],fov:63},
  {name:'Dejarik table',position:[-1.148,1.33,-.196],target:[-1.506,.799,-1.14],fov:69},
  {name:'Corridor',position:[.27,1.243,-4.658],target:[-.62,1.017,-7.744],fov:77}
]

export async function buildHold(options){
  const k=createKit(options)
  const m=await loadMaterials(k)
  const floors=buildDeck(k,m)
  buildPassages(k,m,floors.floorGloss)
  buildTable(k,m)
  const fit=fittings(k,m)
  buildStation(k,m,fit)
  buildWalls(k,m,fit)
  buildOverhead(k,m,fit)
  buildCargo(k,m)
  lightHold(k)
  await finishHold(k,m,floors)
  const {scene,lights,emissives}=k
  return {scene,cameras,lights,emissives,setPower(value){floors.lampPower.value=value}}
}
