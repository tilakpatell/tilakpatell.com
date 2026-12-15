import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {lookup} from '../expedition.js'
import {volcanoSites,vcRift} from '../volcano.js'
import {lavaGLSL,ventSurface} from '../lava.js'
import {createQuake,geologyAt,sampleQuake} from '../geology.js'

const world=lookup('u1:mw:0:0')
const sites=volcanoSites(world)
const rad=Math.PI/180
const at=(a,b)=>({x:Math.cos(a)*Math.cos(b),y:Math.sin(b),z:Math.sin(a)*Math.cos(b)})

// Evaluate the shader's scalar arithmetic directly without a WebGL context.
function scalar(name){
 const [,args,body]=lavaGLSL.match(new RegExp('float '+name+'\\(([^)]*)\\)\\{([^}]*)\\}'))
 const smoothstep=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
 }
 return runInNewContext('('+args.replaceAll('float ','')+')=>{'+body.replaceAll('float ','let ')+'}',
   {smoothstep,abs:Math.abs,sqrt:Math.sqrt,min:Math.min,max:Math.max})
}
test('Rift front reaches both tips after the feed and leaves the downstream channel unchanged',()=>{
 const delay=scalar('lavaRiftDelay')
 for(const sign of [-1,1]){
  assert.deepEqual([0,.22,.44,.5].map(x=>delay(sign*x,0)),[0,2,4,4])
  assert.equal(delay(sign*.44,.04),0)
 }
})
test('Only swept, exposed rock glows and the residual heat fades before the next crest',()=>{
 const cool=scalar('lavaCooling'),toe=scalar('lavaTongue')
 assert.ok(toe(.8,.2)>toe(.8,-.4))
 assert.equal(toe(0,.7),0)
 const peak=.2-.59*toe(1,.3)
 assert.ok(peak<0)
 assert.equal(cool(-.01,peak,1,.02),0)
 assert.equal(cool(.2,.01,1,.02),0)
 const glow=t=>cool(.2,peak,t,.02)
 assert.equal(glow(0),1)
 assert.ok(glow(.25)>glow(1)&&glow(1)>glow(2))
 assert.equal(glow(3.6),0)
 assert.ok(cool(.2,peak,1,1)<glow(1))
})
test('Shallow volcanic sources stay within the actual feed zones, with reproducible travel times',()=>{
 for(const v of sites)for(let seed=0;seed<12;seed++){
  const e=createQuake(world,v.normal,seed)
  assert.deepEqual(e,createQuake(world,v.normal,seed))
  assert.equal(e.type,'Volcano-tectonic')
  assert.ok(e.depth>=2&&e.depth<=4&&e.magnitude<4)
  const a=e.lon*rad,b=e.lat*rad
  const q=ventSurface(world,at(a,b))
  assert.equal(q.site.id,v.id)
  assert.ok(q.edge(0,0,0)<0)
  if(v.family===2)assert.ok(Math.abs(q.chart.y-vcRift(q.chart.x))<1e-10)
  const hav=Math.sin((b-v.b)/2)**2+Math.cos(b)*Math.cos(v.b)*Math.sin((a-v.a)/2)**2
  assert.ok(Math.abs(2*world.r*Math.asin(Math.sqrt(hav))-e.range)<1e-8)
  assert.equal(e.p,Math.hypot(e.range,e.depth)/6.1)
  assert.equal(sampleQuake(e,e.s).phase,'S wave')
  assert.equal(sampleQuake(e,e.duration).strength,0)
 }
})
test('Cold terrain and plate boundaries keep their original source mechanisms',()=>{
 const n=sites[2].normal,cold={...world,eq:300,temp:300}
 assert.equal(createQuake(cold,n).type,'Intraplate')
 const edge=geologyAt(world,n)
 const e=createQuake(world,at(edge.lon*rad,edge.lat*rad))
 assert.equal(e.type,edge.type)
 assert.ok(e.range<1e-8)
})
