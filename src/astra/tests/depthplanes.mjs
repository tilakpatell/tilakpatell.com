import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {setElevations} from '../elevate.js'
import {planesOf,windowDepth} from '../depthplanes.js'

test('a pass keeps its own planes unless the elevation is on and a host gives its own',()=>{
  setElevations([])
  assert.deepEqual(planesOf({depth:[1,48000]},.045,5500),[.045,5500],'off: its own, whatever the host says')
  setElevations(['host-depth'])
  assert.deepEqual(planesOf({depth:[1,48000]},.045,5500),[1,48000],'on: the host’s')
  assert.deepEqual(planesOf({},.065,125000),[.065,125000],'no host: its own')
  for(const depth of [[0,100],[5,5],[10,2],'1,2',null])assert.deepEqual(planesOf({depth},.045,5500),[.045,5500],`not planes: ${depth}`)
  setElevations([])
})

test('the depth Astra writes for a point is the depth a three camera with the same planes gives it',()=>{
  for(const [near,far] of [[1,48000],[.1,48000],[.045,5500],[.065,125000]]){
    const cam=new T.PerspectiveCamera(60,16/9,near,far)
    cam.updateMatrixWorld();cam.updateProjectionMatrix()
    for(const z of [near*1.5,2,17,240,1800,5200]){
      if(z>=far)continue
      const p=new T.Vector3(.3*z,-.2*z,-z).project(cam)
      // (window depth with three's default range: (ndc + 1) / 2)
      assert.ok(Math.abs(windowDepth([near,far],z)-(p.z+1)/2)<1e-9,`${near}…${far} at ${z} m`)
    }
  }
})

test('the ground, the ice and the splashes write between the host’s planes only with the elevation on',async()=>{
  const fs=await import('node:fs')
  const read=f=>fs.readFileSync(new URL(`../${f}`,import.meta.url),'utf8')
  // (each writes the same rule, near and far from the uniform, behind the switch with its own planes on the off side)
  assert.match(read('shader.js'),/elevated\('host-depth'\)\?`uDepthPlanes\.x>0\.\?uDepthPlanes\.y\/\(uDepthPlanes\.y-uDepthPlanes\.x\)\*\(1\.-uDepthPlanes\.x\/max\(z,uDepthPlanes\.x\)\):`:``\}/)
  assert.match(read('icebergs.js'),/elevated\('host-depth'\)\?`\(\(planes\.y\+planes\.x\)\*q\.z-2\.\*planes\.x\*planes\.y\)\/\(planes\.y-planes\.x\)`:`\(\(5500\.\+\.045\)\*q\.z-495\.\)\/\(5500\.-\.045\)`\}/)
  assert.match(read('splashes.js'),/elevated\('host-depth'\)\?`planes\.y\/\(planes\.y-planes\.x\)\*\(q\.z-planes\.x\)`:`5500\.\/\(5500\.-\.045\)\*\(q\.z-\.045\)`\}/)
  // (and every pass that sets planes of its own asks planesOf for them)
  for(const f of ['grove.js','rocks.js','mudslide.js','eruption.js','storms.js','weather.js','icebergs.js','splashes.js','render.js'])
    assert.match(read(f),/planesOf\(v,/,`${f} asks planesOf`)
})
