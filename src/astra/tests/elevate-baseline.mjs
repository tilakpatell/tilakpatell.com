// The baseline gate for elevations. With every elevation off, Astra is the
// baseline commit a9405ee: the assembled shader text and the CPU ground are
// unchanged. tests/elevate-baseline.json was recorded from that commit with
//   node tests/elevate-baseline.mjs --record
// and must not be recorded again from any later one.
//
// Three records:
//  1. strings: every string a source module exports (mainFrag, skyFrag and
//     each *GLSL block), hashed as assembled with all elevations off.
//  2. inline: shaders written inside functions cannot be assembled without a
//     browser, so each shader-like literal in src/ is hashed from the source
//     text, taking the off side of any elevated() switch. To pass, write an
//     inline switch inside the literal with both sides as literals:
//       `...${elevated('stars')?`new text`:`old text`}...`
//  3. heights: the CPU twins (terrainHeight, the near patch, ranges, plates,
//     rivers) sampled over worlds of every solid kind.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {parseAst} from 'rolldown/parseAst'
import {Vector3 as V} from 'three'
import {ELEVATIONS,TERRAIN_ELEVATIONS,elevated,elevations,setElevations,terrainVersion} from '../elevate.js'

const record=process.argv.includes('--record')
const root=new URL('../',import.meta.url)
const store=new URL('./elevate-baseline.json',import.meta.url)
const sha=text=>createHash('sha256').update(text).digest('hex').slice(0,24)
const files=fs.readdirSync(root).filter(f=>f.endsWith('.js')).sort()
// These need a page to load; their shaders are covered by record 2.
const pageOnly=new Set(['main.js','render.js','ui.js'])

setElevations([])

async function strings(){
 const out={}
 for(const f of files){
  if(pageOnly.has(f))continue
  const m=await import(new URL(f,root))
  for(const [name,value] of Object.entries(m))if(typeof value==='string')out[f+':'+name]=sha(value)
 }
 return out
}

const shaderLike=/\bgl_[A-Z]|\buniform\s+\w|\bvoid\s+\w+\s*\(|\bvec[234]\s*\(|\bprecision\s+\w+p\b|\bsmoothstep\s*\(/
const HOLE='\u0001'
// The value of a switch test with every elevation off, or null if it is
// not a plain combination of elevated() calls.
function off(test){
 if(!test)return null
 if(test.type==='CallExpression'&&test.callee.type==='Identifier'&&test.callee.name==='elevated')return false
 if(test.type==='UnaryExpression'&&test.operator==='!'){const v=off(test.argument);return v===null?null:!v}
 if(test.type==='LogicalExpression'){
  const a=off(test.left),b=off(test.right)
  if(test.operator==='&&')return a===false||b===false?false:a===null||b===null?null:a&&b
  if(test.operator==='||')return a===true||b===true?true:a===null||b===null?null:a||b
 }
 if(test.type==='ParenthesizedExpression')return off(test.expression)
 return null
}
function inline(source){
 const found=[]
 // Text of an expression if it is fixed with all elevations off.
 const fixed=node=>{
  if(!node)return null
  if(node.type==='ParenthesizedExpression')return fixed(node.expression)
  if(node.type==='Literal'&&typeof node.value==='string')return node.value
  if(node.type==='TemplateLiteral')return template(node)
  if(node.type==='ConditionalExpression'){
   const v=off(node.test)
   if(v!==null){walk(v?node.alternate:node.consequent,true);return fixed(v?node.consequent:node.alternate)}
  }
  return null
 }
 const template=node=>{
  let text=''
  node.quasis.forEach((q,i)=>{
   text+=q.value.cooked
   if(i<node.expressions.length){
    const e=node.expressions[i],t=fixed(e)
    if(t===null){text+=HOLE;walk(e,false)}else text+=t
   }
  })
  return text
 }
 // skipped: inside the elevated side of a switch, which is not baseline.
 const walk=(node,skipped)=>{
  if(!node||typeof node!=='object')return
  if(Array.isArray(node)){for(const n of node)walk(n,skipped);return}
  if(node.type==='TemplateLiteral'){const t=template(node);if(!skipped)found.push(t);return}
  if(node.type==='Literal'){if(!skipped&&typeof node.value==='string')found.push(node.value);return}
  if(node.type==='ConditionalExpression'||node.type==='IfStatement'){
   const v=off(node.test)
   if(v!==null){
    walk(node.test,skipped)
    walk(v?node.consequent:node.alternate,skipped)
    walk(v?node.alternate:node.consequent,true)
    return
   }
  }
  for(const key in node)if(key!=='type'&&key!=='start'&&key!=='end')walk(node[key],skipped)
 }
 walk(parseAst(source),false)
 return found.filter(t=>t.length>=24&&shaderLike.test(t)).map(sha).sort()
}
function inlines(){
 const out={}
 for(const f of files){
  const list=inline(fs.readFileSync(new URL(f,root),'utf8'))
  if(list.length)out[f]=list
 }
 return out
}

async function heights(){
 const {terrainHeight,terrainPatch,drainage,inlandWater,forestCover}=await import('../terrain.js')
 const {mountainRange}=await import('../ranges.js')
 const {geologyAt,supportsPlates}=await import('../geology.js')
 const {lookup}=await import('../expedition.js')
 const out={}
 // A fixed spiral of directions, the same on every machine.
 const dirs=[]
 for(let i=0;i<96;i++){
  const y=1-(i+.5)/48,r=Math.sqrt(1-y*y),a=i*2.399963229728653
  dirs.push(new V(r*Math.cos(a),y,r*Math.sin(a)))
 }
 const worlds=['0:0','0:1','0:2','0:6','0:2:0','0:5:0','13:2','7:1','21:3','4:0:1'].map(a=>{try{return lookup('u1:mw:'+a)}catch{return null}}).filter(o=>o&&typeof o.k==='number')
 out.worlds=worlds.map(o=>[o.id??'',o.k,o.seed,o.r])
 const ground=(o,n,...rest)=>terrainHeight(n,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0,...rest)
 out.height=worlds.map(o=>dirs.map(n=>ground(o,n)))
 out.dry=worlds.map(o=>dirs.filter((_,i)=>i%4===0).map(n=>ground(o,n,0,true)))
 out.regional=worlds.map(o=>dirs.filter((_,i)=>i%4===1).map(n=>ground(o,n,0,false,true)))
 out.tide=worlds.map(o=>dirs.filter((_,i)=>i%4===2).map(n=>ground(o,n,1.7)))
 // Synthetic worlds: every solid kind at three sizes and seeds.
 out.synthetic=[]
 for(const k of [0,1,2,6])for(const [seed,r] of [[3.25,6371],[117.5,2440],[902.75,11800]])
  out.synthetic.push(dirs.filter((_,i)=>i%2===0).map(n=>terrainHeight(n,k,seed,r,false,k===1?288:0)))
 // Close pairs: the metre-scale ground between samples a stride apart.
 out.fine=worlds.map(o=>dirs.filter((_,i)=>i%8===3).map(n=>{
  const t=new V(-n.z,0,n.x).normalize()
  return [1,30,900].map(m=>ground(o,n.clone().addScaledVector(t,m/(o.r*1000)).normalize()))
 }))
 out.patch=worlds.map(o=>dirs.filter((_,i)=>i%12===5).map(n=>{
  const clearance=2/(o.r*1000)
  const p=terrainPatch({obj:o,clearance,eye:n.clone().multiplyScalar(1+ground(o,n)+clearance)})
  return [p.ground,p.slope.x,p.slope.y,p.slope.z,p.u,p.v,p.peak,p.fade,p.height(0,0,0),p.height(3,-2,1),p.height(-40,11,25),p.height(180,90,-120)]
 }))
 const noise=(x,y,z)=>Math.sin(x*1.7+y*2.3)*Math.cos(z*1.3-x*.7)*.5
 const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 out.ranges=dirs.filter((_,i)=>i%6===0).map(n=>mountainRange(n.x,n.y,n.z,.0013,.3,2.5,.8,noise,smooth))
 out.plates=worlds.filter(supportsPlates).map(o=>dirs.filter((_,i)=>i%6===1).map(n=>{
  const g=geologyAt(o,n)
  return g&&[g.distance,g.rate,g.type,g.plate].map(v=>typeof v==='number'?v:String(v))
 }))
 out.rivers=worlds.map(o=>{const d=drainage(o);return [Array.from(d.uBasins),Array.from(d.uDownstream)]})
 out.water=worlds.map(o=>dirs.filter((_,i)=>i%6===2).map(n=>{
  const w=inlandWater({obj:o,eye:n.clone()})
  return w&&[w.edge,w.water,w.h]
 }))
 // Along each reach: the source lake, the channel and the mouth.
 out.reaches=worlds.map(o=>{
  const d=drainage(o),list=[]
  for(let i=0;i<24;i+=4){
   if(!d.uBasins[i+3])continue
   const a=new V(d.uBasins[i],d.uBasins[i+1],d.uBasins[i+2]),s=new V(d.uDownstream[i],d.uDownstream[i+1],d.uDownstream[i+2])
   const H=Math.min(.024,8.5/o.r)
   for(const u of [0,.4,3,7.5,13.9])for(const w of [0,.05,.6]){
    const n=a.clone().addScaledVector(s,u*H).addScaledVector(a.clone().cross(s),w*H).normalize()
    const r=inlandWater({obj:o,eye:n})
    list.push(r&&[r.edge,r.water,r.h],ground(o,n))
   }
  }
  return list
 })
 out.forest=worlds.map(o=>dirs.filter((_,i)=>i%6===3).map(n=>forestCover({obj:o,eye:n.clone()})))
 return JSON.parse(JSON.stringify(out))
}

function same(a,b,path){
 if(typeof a==='number'&&typeof b==='number'){
  // Node versions differ in the last place of an elementary function, and
  // the patch slope is a difference over a tiny step, which magnifies it.
  // One part in a thousand million of a height is 6 micrometres of ground.
  assert.ok(Math.abs(a-b)<=1e-9*Math.max(Math.abs(a),Math.abs(b))+1e-15,path+': '+b+' is not the baseline '+a)
  return
 }
 if(a===null||typeof a!=='object'){assert.equal(b,a,path);return}
 assert.ok(b!==null&&typeof b==='object',path)
 assert.equal(Object.keys(b).length,Object.keys(a).length,path+' size')
 for(const k of Object.keys(a))same(a[k],b[k],path+'/'+k)
}

if(record){
 fs.writeFileSync(store,JSON.stringify({commit:'a9405ee',strings:await strings(),inline:inlines(),heights:await heights()})+'\n')
 console.log('recorded',fileURLToPath(store))
}else{
 const base=JSON.parse(fs.readFileSync(store,'utf8'))
 test('The switch lists the agreed elevations and starts with all of them off',()=>{
  assert.deepEqual([...ELEVATIONS],['plates','relief','drainage','cache','cover','plants','air','clouds','sea-optics','sea-spectrum','stars','lava','variants','dunes','weather','landforms','streams','lavafields','dunefields'])
  assert.deepEqual([...ELEVATIONS],['plates','relief','drainage','cache','cover','plants','air','clouds','sea-optics','sea-spectrum','stars','lava','variants','dunes','weather','landforms','streams','true-ground'])
  assert.deepEqual(elevations(),[])
  assert.equal(terrainVersion(),0)
  for(const name of ELEVATIONS)assert.equal(elevated(name),false)
  assert.throws(()=>elevated('nothing'))
  for(const name of TERRAIN_ELEVATIONS)assert.ok(ELEVATIONS.includes(name))
 })
 test('Elevations are asked for by list, by array or all together',()=>{
  try{
   assert.deepEqual(setElevations('relief, plates'),['plates','relief'])
   assert.equal(elevated('relief'),true);assert.equal(elevated('cover'),false)
   assert.deepEqual(setElevations(['Stars','unknown-name']),['stars'])
   assert.deepEqual(setElevations('all'),[...ELEVATIONS])
   if(TERRAIN_ELEVATIONS.length)assert.notEqual(terrainVersion(),0)
  }finally{setElevations([])}
  assert.deepEqual(elevations(),[])
 })
 test('With all elevations off every exported shader string is the baseline text',async()=>{
  const now=await strings()
  for(const [name,hash] of Object.entries(base.strings))assert.equal(now[name],hash,name+' differs from the baseline with all elevations off')
 })
 test('With all elevations off every shader written inside a function is the baseline text',()=>{
  const now=inlines()
  for(const [file,list] of Object.entries(base.inline))assert.deepEqual(now[file],list,'A shader literal in src/'+file+' differs from the baseline on its off side')
 })
 test('With all elevations off the CPU ground is the baseline ground',async()=>{
  same(base.heights,await heights(),'heights')
 })
}
