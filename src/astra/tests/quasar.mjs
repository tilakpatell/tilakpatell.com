import test from 'node:test'
import assert from 'node:assert/strict'
import {schwarzschildScale as rs,criticalImpact as bc,iscoRadius as isco,quasarGLSL} from '../quasar.js'
import {mainFrag} from '../shader.js'

const close=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t,a+' ≠ '+b)
test('The shader uses the Schwarzschild photon orbit, critical impact and disk edge in one length scale',()=>{
 const photon=1.5*rs
 const grazing=r=>r/Math.sqrt(1-rs/r)
 close(grazing(photon),bc)
 close(bc,.2)
 assert.ok(grazing(photon-.002)>bc&&grazing(photon+.002)>bc)
 close(isco,3*rs)
 close(Math.sqrt(.5*rs/(isco-rs)),.5)
 assert.ok(quasarGLSL.includes('const float qsCritical='+bc+';'))
 assert.ok(mainFrag.includes(quasarGLSL))
})

// Reference port of the angular equations. In x = b/r, the conserved
// quantity is x'² + x² - (rs/b)x³. Test entire rays at the most detailed
// production step and check the weak-field limit against 2rs/b.
function trace(b,dist,h=.133){
 const k=1.5*rs/b
 let x=b/dist,dx=Math.sqrt(1-x*x*(1-rs/dist)),drift=0
 const force=x=>x*(k*x-1)
 for(let i=0;i<65;i++){
  const a1=force(x),d2=dx+a1*h/2
  const a2=force(x+dx*h/2),d3=dx+a2*h/2
  const a3=force(x+d2*h/2),d4=dx+a3*h
  const a4=force(x+d3*h)
  const next=x+h*(dx+2*d2+2*d3+d4)/6
  dx+=h*(a1+2*a2+2*a3+a4)/6
  if(next<=0)return {exit:true,angle:h*(i+x/(x-next)),drift}
  if(next>=b/rs)return {exit:false,drift}
  x=next
  drift=Math.max(drift,Math.abs(x*x*(1-rs*x/b)+dx*dx-1))
 }
 throw Error('No escape or capture within the render budget')
}
test('Finite-distance rays distinguish capture from escape, including the secondary image',()=>{
 for(const d of [.34,2,3.23,9]){
  assert.equal(trace(bc*.985,d).exit,false)
  const near=trace(bc*1.015,d)
  assert.ok(near.exit&&near.drift<.0002)
  assert.ok(near.angle>Math.PI*1.7)
 }
 const weak=trace(2,1e5)
 assert.ok(weak.exit&&weak.drift<.0002)
 close((weak.angle-Math.PI)/(2*rs/2),1,.075)
})
