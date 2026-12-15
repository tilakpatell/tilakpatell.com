import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Matrix3} from 'three'
import {earth,solar,AU,LY,milky,orbit,sun} from '../catalog.js'
import {systemFor,updateGenerated} from '../generate.js'
import {dustUniforms} from '../dustlight.js'

const xyz=q=>new Vector3(q.x,q.y,q.z)
test('Solar dust follows the moving eye and uses the J2000 ecliptic in scene coordinates',()=>{
 const first=dustUniforms({obj:earth,pos:orbit(3,0)})
 const later=dustUniforms({obj:solar[9],pos:orbit(3,183).add(orbit(9,183))})
 assert.ok(Math.abs(xyz(first.uDustSun).dot(xyz(first.uDustPlane)))<.00001)
 assert.ok(xyz(first.uDustSun).dot(xyz(later.uDustSun))<-.99)
 assert.ok(Math.abs(first.uDustSun.w-1)<.018)
 assert.equal(dustUniforms({obj:sun,pos:new Vector3(0,0,120*AU)}).uDustSun.w,0)
 assert.equal(dustUniforms({obj:milky}).uDustSun.w,0)
})
test('Generated dust is shared between planets and moons at galactic distances without subtraction loss',()=>{
 const galaxy={...milky,id:'gNGC 9999',pos:new Vector3(9e8*LY,-2e7*LY,3e8*LY)}
 const host=systemFor(galaxy,32),body=host.planets[0]
 const eye=new Vector3(1.3,-.42,.06),local=new Matrix3()
 const cameraSystem=body.localPos.clone().addScaledVector(eye,body.r)
 const a=dustUniforms({obj:body,eye,local})
 assert.deepEqual(a,dustUniforms({obj:host,cameraSystem}))
 assert.equal(a.uDustSun.w,cameraSystem.length()/(AU*Math.sqrt(host.luminosity)))
 assert.ok(xyz(a.uDustSun).dot(cameraSystem.normalize())<-.9999999)
 assert.deepEqual(xyz(a.uDustPlane),host.pole)
 updateGenerated(host,body.period/2)
 const b=dustUniforms({obj:body,eye,local})
 assert.ok(xyz(a.uDustSun).dot(xyz(b.uDustSun))<-.95)
 assert.deepEqual(a.uDustTint,b.uDustTint)
 assert.notDeepEqual(a.uDustPlane,dustUniforms({obj:systemFor(galaxy,33),cameraSystem}).uDustPlane)
})
