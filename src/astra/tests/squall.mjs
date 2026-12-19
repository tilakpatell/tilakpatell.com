// A squall line a host places (squall.js): where its band lies, how wide, and
// that the weather the clouds stand on rises in it, behind the switch 'clouds'.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V,Vector4} from 'three'
import {setElevations} from '../elevate.js'
import {SQUALL,squallUniform,squallAt,squallGLSL} from '../squall.js'
import {frame} from '../catalog.js'

const R=6371,eye=new V(.3,-.5,.8).normalize().multiplyScalar(1.0002)
// the camera's compass in Astra's mirrored body frame (nav.js, catalog.js's frame): north is east x up
const up=eye.clone().normalize(),east=up.clone().cross(new V(0,1,0)).normalize(),north=east.clone().cross(up)
const at=(line,dir,km,along=null,runKm=0)=>squallAt(up.clone().addScaledVector(dir,km/R).addScaledVector(along??dir,along?runKm/R:0).normalize(),line,R)

test('The line lies where the host asks: across km to the right of the heading it runs',()=>{
  // a line running east, 40 km to its right: 40 km south of the place
  const east40=squallUniform({squall:{along:Math.PI/2,across:40,power:1}},eye,R,new Vector4())
  const south=north.clone().negate()
  assert.ok(at(east40,south,40)>.999,'on the line')
  assert.ok(at(east40,south,40,east,300)>.999&&at(east40,south,40,east,-500)>.999,'all along it')
  assert.ok(at(east40,north,40)<1e-4,'not on the other side, 80 km off')
  // a line running north, 25 km to its left: 25 km west
  const north25=squallUniform({squall:{along:0,across:-25,power:.5}},eye,R,new Vector4())
  assert.ok(Math.abs(at(north25,east,-25)-.5)<1e-3,'half power on a line to the west')
  // the body frame is mirrored: north by east is up
  assert.ok(north.clone().cross(east).distanceTo(up)<1e-12)
})

test('A line put ahead of the camera is ahead of it, as nav.js turns a heading in the mirrored frame',()=>{
  // nav.js: up, east and north in the world through the body's frame, the camera's forward by its heading
  const basis=frame({seed:123,spin:20},5),back=basis.clone().transpose()
  const upW=up.clone().applyMatrix3(basis),eastW=new V(-Math.sin(Math.atan2(up.z,up.x)),0,Math.cos(Math.atan2(up.z,up.x))).applyMatrix3(basis).normalize()
  const northW=eastW.clone().cross(upW).negate().normalize()
  for(const heading of [0,1,2.5,-2]){
    const fwd=northW.clone().multiplyScalar(Math.cos(heading)).addScaledVector(eastW,Math.sin(heading)).applyMatrix3(back).normalize()
    const rightW=eastW.clone().multiplyScalar(Math.cos(heading)).addScaledVector(northW,-Math.sin(heading)).applyMatrix3(back).normalize()
    // a line across the view (running to the camera's right), 50 km ahead: 50 km to the left of its own heading
    const line=squallUniform({squall:{along:heading+Math.PI/2,across:-50,power:1}},eye,R,new Vector4())
    const there=km=>squallAt(up.clone().addScaledVector(fwd,km/R).normalize(),line,R)
    assert.ok(there(50)>.999&&there(-50)<1e-6,'ahead, not behind, at heading '+heading)
    // and a line along the view, 30 km to its right
    const side=squallUniform({squall:{along:heading,across:30,power:1}},eye,R,new Vector4())
    assert.ok(squallAt(up.clone().addScaledVector(rightW,30/R).normalize(),side,R)>.999,'to the right at heading '+heading)
  }
})

test('Its band is about 50 km across, and nothing without a line',()=>{
  const line=squallUniform({squall:{along:Math.PI/2,across:0,power:1}},eye,R,new Vector4())
  const off=km=>at(line,north,km)
  assert.ok(Math.abs(off(SQUALL.width)-Math.exp(-1))<.01,'e-folds at its half-width: '+off(SQUALL.width))
  assert.ok(off(10)>.8&&off(60)<.01,[off(10),off(60)].join(' '))
  for(const v of [{},{squall:{power:0}},{squall:{power:1},clouds:false}])
    assert.deepEqual(squallUniform(v,eye,R,new Vector4()).toArray(),[0,0,0,0])
  assert.equal(squallUniform({squall:{power:3}},eye,R,new Vector4()).w,1,'power is held to 1')
})

test('The clouds\' weather rises in the band, with the switch on only',async()=>{
  assert.ok(squallGLSL.includes('uniform vec4 uSquall;')&&squallGLSL.includes('float airSquall(vec3 n)'))
  assert.ok(squallGLSL.includes(`uRadius/${SQUALL.width}.`))
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?squall')
    assert.ok(airGLSL.includes(`w+=vec2(${SQUALL.lift.join(',')})*airSquall(n);`))
    assert.ok(airGLSL.indexOf('float airSquall(vec3 n)')<airGLSL.indexOf('vec2 airWeather(vec3 n,float lod)'))
  }finally{setElevations([])}
  assert.ok(!(await import('../air.js?squall-off')).airGLSL.includes('Squall'),'nothing of it with the switch off')
})

test('A strong storm spreads into an anvil under the tropopause, with the switch on only',async()=>{
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?anvil')
    assert.ok(airGLSL.includes('float roof=1.4+.06*smoothstep(.9,1.,storm)+.08*cells*sheet;'))
    assert.ok(airGLSL.includes('float sheet=smoothstep(.85,1.25,broad+.6*large.y+.35*filament.x);'))
    // a wedge: deep over its storm, thin at its edge
    assert.ok(airGLSL.includes('float base=roof-.04-.24*sheet+.03*filament.y;'))
    assert.ok(airGLSL.includes('anvil=.36*smoothstep(0.,.3,sheet)*smoothstep(base,base+.06,h)*(1.-smoothstep(roof-.02,roof,h));'))
    // the strongest towers rise into it rather than rounding off a third below their top
    assert.ok(airGLSL.includes('(1.-smoothstep(mix(.67,.92,smoothstep(.85,1.,storm)),1.,rounding))'))
    assert.ok(airGLSL.includes('return (max(body,max(deck,anvil))+cirrus)'))
  }finally{setElevations([])}
  assert.ok(!(await import('../air.js?anvil-off')).airGLSL.includes('anvil'),'nothing of it with the switch off')
})
