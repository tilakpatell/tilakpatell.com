// Gullies: the relief's water-cut gullies are cut where the ground already falls, read in metres a metre,
// so a plain carries none and a hillside keeps them; where a cell's corners disagree the gully fades out.
// Nothing moves with the switch off.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations,elevated,TERRAIN_ELEVATIONS,terrainVersion} from '../elevate.js'
import {reliefAt,reliefPhase,GULLY_SLOPE,GULLY_AGREE} from '../relief.js'

const lattice=(i,j)=>{const x=Math.sin((i&511)*127.1+(j&511)*311.7)*43758.5453;return x-Math.floor(x)}
const deg=t=>Math.atan(t)*180/Math.PI
const at=(x,y,z,character)=>{const p=[x,y,z],l=Math.hypot(...p);return reliefAt(reliefPhase(x,y,z),lattice,character,p.map(v=>v/l))}
const M=3.6e6

test('The switch moves the ground, so it names a ground version of its own',()=>{
 assert.ok(TERRAIN_ELEVATIONS.includes('gullies'))
 setElevations(['relief']);const before=terrainVersion()
 setElevations(['relief','gullies']);assert.notEqual(terrainVersion(),before)
 assert.ok(elevated('gullies'))
 setElevations([])
})
test('Gullies begin at 8 degrees of slope and are whole by 24; they need the corners to agree',()=>{
 assert.ok(deg(GULLY_SLOPE[0])>7&&deg(GULLY_SLOPE[0])<9&&deg(GULLY_SLOPE[1])>23&&deg(GULLY_SLOPE[1])<26)
 assert.ok(GULLY_AGREE[0]>0&&GULLY_AGREE[1]<1&&GULLY_AGREE[0]<GULLY_AGREE[1])
})
test('A plain carries no gully: the ground is the plain octaves alone',()=>{
 // a low province: 6 m at the 6 km octave, nowhere steep enough to start a gully
 const plain={amp:6,crease:.4,fine:1}
 for(let i=0;i<200;i++){
  const x=M,y=i*37.3,z=i*11.9
  setElevations(['relief','gullies']);const gated=at(x,y,z,plain)
  setElevations(['relief']);const none=at(x,y,z,{...plain,forms:{rills:0}})
  assert.ok(Math.abs(gated-none)<1e-9,`${gated} against ${none}`)
 }
 setElevations([])
})
test('A hillside keeps its gullies, and the old ungated ones crossed the plain',()=>{
 const hill={amp:400,crease:-.4,fine:1},plain={amp:6,crease:.4,fine:1}
 let differ=0,plainOld=0
 for(let i=0;i<300;i++){
  const x=M,y=i*53.1,z=i*17.7
  setElevations(['relief','gullies'])
  const gated=at(x,y,z,hill)
  setElevations(['relief'])
  if(Math.abs(gated-at(x,y,z,{...hill,forms:{rills:0}}))>.05)differ++
  if(Math.abs(at(x,y,z,plain)-at(x,y,z,{...plain,forms:{rills:0}}))>.05)plainOld++
 }
 setElevations([])
 assert.ok(differ>100,`${differ} of 300 hillside points carry a gully`)
 assert.ok(plainOld>100,`the old rule cut ${plainOld} of 300 plain points`)
})
test('With the switch off the relief is as it was',()=>{
 const c={amp:120,crease:-.2,fine:1}
 setElevations(['relief']);const a=at(M,1234,5678,c)
 setElevations(['relief','gullies']);const b=at(M,1234,5678,c)
 setElevations(['relief']);assert.equal(at(M,1234,5678,c),a)
 assert.notEqual(a,b)
 setElevations([])
})
