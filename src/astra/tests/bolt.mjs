// Lightning lights its cloud from inside (bolt.js): how bright with distance,
// where a stroke stands, and the shader's twin, behind the switch 'clouds'.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector2,Vector3 as V,Vector4} from 'three'
import {setElevations} from '../elevate.js'
import {BOLT,boltLight,boltUniform,boltGLSL} from '../bolt.js'

const R=6371,H=8,eye=new V(.3,-.5,.8).normalize().multiplyScalar(1.0002)
const km=(a,b)=>a.clone().normalize().distanceTo(b.clone().normalize())*R

test('A flash lights the cloud as the sun does at a km, and little past a few',()=>{
  assert.ok(Math.abs(boltLight(1)-Math.exp(-1/BOLT.spread)/(1+BOLT.core**2))<1e-12)
  assert.ok(boltLight(1)>.5&&boltLight(1)<1,'about the sun at a km: '+boltLight(1))
  assert.ok(boltLight(0)<1/BOLT.core**2+1e-9,'finite at the channel')
  assert.ok(boltLight(5)<.01&&boltLight(12)<2e-4,'gone within the cloud\'s spread: '+[boltLight(5),boltLight(12)])
  for(let d=0;d<20;d+=.5)assert.ok(boltLight(d+.5)<boltLight(d),'falls with distance')
})

test('A stroke stands where the weather puts it, else in the storm round the place, still while it flashes',()=>{
  const u=new Vector4(),span=new Vector2()
  assert.deepEqual(boltUniform({flash:0},eye,R,H,u,span).toArray(),[0,0,0,0],'no flash, no light')
  assert.deepEqual(boltUniform({flash:1,clouds:false},eye,R,H,u,span).toArray(),[0,0,0,0])
  // the weather's own stroke
  const foot=[.1,.2,.97]
  boltUniform({flash:0,lightning:{at:foot,top:9,power:.8}},eye,R,H,u,span)
  assert.ok(new V(u.x,u.y,u.z).distanceTo(new V(...foot).normalize())<1e-12&&u.w===.8&&Math.abs(span.y-9/H)<1e-12)
  // Astra's own: within its reach of the place, the same spot through a flash's cycle, a new one the next
  const at=t=>{boltUniform({flash:.6,thunder:t,obj:{seed:5}},eye,R,H,u,span);return new V(u.x,u.y,u.z)}
  const a=at(1.2),b=at(3.4),c=at(19.3+1.2)
  assert.ok(km(a,eye)>=BOLT.reach[0]-.01&&km(a,eye)<=BOLT.reach[1]+.01,'within reach: '+km(a,eye))
  assert.ok(a.distanceTo(b)<1e-12,'still while it flashes')
  assert.ok(a.distanceTo(c)>1e-6,'a new spot the next flash')
  assert.ok(Math.abs(span.x-BOLT.base/H)<1e-12&&Math.abs(span.y-BOLT.top/H)<1e-12)
  // on a squall line's band: 30 km ahead of a line run east, its foot on the band
  const s=boltUniform({flash:1,thunder:2,obj:{seed:5},squall:{along:Math.PI/2,across:30,power:1}},eye,R,H,u,span)
  const up=eye.clone().normalize(),east=up.clone().cross(new V(0,1,0)).normalize(),north=east.clone().cross(up)
  const off=new V(s.x,s.y,s.z).sub(up).dot(north.clone().negate())*R
  assert.ok(Math.abs(off-30)<.5,'on the band 30 km south: '+off)
  // a host's flash with no place: Astra's, and on a line where it asks along it
  const g=boltUniform({flash:0,lightning:{power:1,along:0},squall:{along:Math.PI/2,across:30,power:1}},eye,R,H,u,span)
  assert.ok(g.w===1&&km(new V(g.x,g.y,g.z),eye)<30.5&&km(new V(g.x,g.y,g.z),eye)>29.5,'straight across to the band')
})

test('The shader lights cloud and rain from the channel, with the switch on only',async()=>{
  assert.ok(boltGLSL.includes('uniform vec4 uBolt;')&&boltGLSL.includes('vec3 airBolt(vec3 p,float H)'))
  assert.ok(boltGLSL.includes(`exp(-km/${BOLT.spread}.)`))
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?bolt')
    assert.ok(airGLSL.includes('+ambient+.25*airBolt(p,H));'),'the cloud')
    assert.ok(airGLSL.includes('+.25*sky/(1.+cloudBeta*over)+.25*airBolt(p,H));'),'the rain')
  }finally{setElevations([])}
  assert.ok(!(await import('../air.js?bolt-off')).airGLSL.includes('airBolt'),'nothing of it with the switch off')
})
