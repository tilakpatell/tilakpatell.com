// The cover elevation: one rule table, compiled to GLSL and to JavaScript.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {COVER_LAYERS,COVER_BIOMES,COVER_RULES,COVER_SIZE,COVER_DEPTH,COVER_KINDS,coverRule,coverBiome,coverWeights,coverGrowth,coverLevel,coverMemory,coverGLSL,coverCall,coverMaterials,coverWorldRule,coverBareOf} from '../cover.js'

const L=Object.fromEntries(COVER_LAYERS.map((n,i)=>[n,i]))
const B=Object.fromEntries(COVER_BIOMES.map((n,i)=>[n,i]))
const flat={s:.05,z:.08,shore:60,wet:.1,wood:.1,moisture:.62,warmth:.4}

test('Six layers, each with a ground size and a relief depth',()=>{
 assert.deepEqual(COVER_LAYERS,['rock','scree','soil','grass','snow','sand'])
 assert.equal(COVER_SIZE.length,6);assert.equal(COVER_DEPTH.length,6)
 for(const d of COVER_DEPTH)assert.ok(d>.01&&d<.3)
})
test('Every biome ends in a row without a box, so every sample gets a layer',()=>{
 for(const name of COVER_BIOMES){
  const rows=COVER_RULES[name],last=rows[rows.length-1]
  assert.ok(Object.entries(last).every(([k,v])=>k==='layer'||v[0]<=0&&v[1]>=1e9),name)
  for(let i=0;i<4000;i++){
   const r=coverRule(B[name],Math.random()*2,Math.random()*1.2-.1,Math.random()*200-5,Math.random()*1.4-.2,Math.random()*1.4-.2)
   assert.ok(Number.isInteger(r)&&r>=0&&r<6)
  }
 }
})
test('Steep faces are rock and the angle of repose is scree in every biome',()=>{
 for(let b=0;b<COVER_BIOMES.length;b++){
  assert.equal(coverRule(b,1.4,.1,80,0,0),L.rock,COVER_BIOMES[b])
  if(COVER_BIOMES[b]!=='ice')assert.equal(coverRule(b,COVER_BIOMES[b]==='barren'?.6:.78,.1,80,0,0),L.scree,COVER_BIOMES[b])
 }
})
test('A wet temperate world: grass on flats, litter under trees, dark soil in wet hollows, sand by water',()=>{
 assert.equal(coverRule(B.forest,.05,.1,80,.1,.1),L.grass)
 assert.equal(coverRule(B.forest,.05,.1,80,.1,.8),L.soil);assert.equal(coverRule(B.forest,.05,.1,80,.1,.5),L.grass)
 assert.equal(coverRule(B.forest,.05,.1,80,.9,.1),L.soil)
 assert.equal(coverRule(B.forest,.05,.01,.6,.9,.1),L.sand)
 assert.equal(coverRule(B.forest,.1,.7,80,.1,0),L.scree)
})
test('Dry and frozen ground: sand on arid flats, snow on polar flats, no grass on worlds without a water cycle',()=>{
 assert.equal(coverRule(B.arid,.05,.1,80,0,0),L.sand)
 assert.equal(coverRule(B.polar,.05,.1,80,0,0),L.snow)
 for(const kind of [0,2,6])for(let i=0;i<500;i++){
  const W=coverWeights(kind,{s:Math.random(),z:Math.random(),shore:Math.random()*90,wet:Math.random(),wood:Math.random(),moisture:Math.random(),warmth:Math.random()},9,Math.random()*2-1,Math.random()*2-1,Math.random()*2-1)
  assert.equal(W[L.grass],0);assert.equal(W[L.soil],0)
 }
 assert.equal(coverBiome(0,.9,.9),B.barren);assert.equal(coverBiome(2,.9,.9),B.barren);assert.equal(coverBiome(6,.9,.9),B.ice)
})
test('Biomes follow moisture and warmth',()=>{
 assert.equal(coverBiome(1,.7,.4),B.forest);assert.equal(coverBiome(1,.4,.4),B.steppe)
 assert.equal(coverBiome(1,.1,.4),B.arid);assert.equal(coverBiome(1,.7,.08),B.tundra);assert.equal(coverBiome(1,.7,-.05),B.polar)
})
test('Snow comes lower on the face turned to the pole',()=>{
 const at=aspect=>coverWeights(1,{...flat,s:.4,warmth:.03,aspect})[L.snow]
 assert.ok(at(1)>at(-1))
 assert.ok(at(1)>.3)
})
test('The jittered samples make a soft, bounded edge and the weights sum to one',()=>{
 let mixed=0
 for(let i=0;i<=40;i++){
  const W=coverWeights(1,{...flat,s:.45+.2*i/40},9,.2,-.3,.4)
  assert.ok(Math.abs(W.reduce((a,b)=>a+b,0)-1)<1e-5)
  if(Math.max(...W)<.99)mixed++
 }
 assert.ok(mixed>3&&mixed<36,'edge band '+mixed)
 // One sample (the Low level) is a hard choice of the same table.
 const one=coverWeights(1,flat,1)
 assert.equal(Math.max(...one),1)
})
test('Plants stand on grass and soil, not on rock, snow or scree',()=>{
 const g=f=>coverGrowth(coverWeights(1,{...flat,...f}))
 assert.ok(g({})>.9);assert.ok(g({s:1.3})<.05);assert.ok(g({warmth:-.2})<.05);assert.ok(g({s:.7})<.2)
})
test('Levels change size, samples and steps only',()=>{
 assert.deepEqual(coverLevel(.22),{size:1024,taps:1,steps:1})
 assert.deepEqual(coverLevel(.6),{size:2048,taps:4,steps:1})
 assert.deepEqual(coverLevel(.7),{size:2048,taps:9,steps:2})
 assert.deepEqual(coverLevel(1),{size:2048,taps:9,steps:3})
 assert.equal(coverMemory(1024),64);assert.equal(coverMemory(2048),256)
})
test('The shader holds the same table as the JavaScript twin and uses one sampler',()=>{
 const body=coverRule.toString()
 for(const line of body.split('\n').filter(l=>/return \d;/.test(l)))assert.ok(coverGLSL.includes(line.trim()),line)
 assert.equal((coverGLSL.match(/uniform[^;]*sampler/g)||[]).length,1)
 assert.ok(/^coverShade\(.*\);castLight\*=cvSun;$/.test(coverCall))
})
test('Snow lies only where the far ground has frost, whatever the height band says',()=>{
 // A high, cold-looking slope on a world whose regional ground shows no ice.
 const W=coverWeights(1,{...flat,z:.7,warmth:-.1,ice:0},9,.4,-.2,.3)
 assert.equal(W[L.snow],0)
 const frozen=coverWeights(1,{...flat,warmth:-.1,ice:1},9,.4,-.2,.3)
 assert.ok(frozen[L.snow]>.9)
 assert.ok(coverGLSL.includes('ice+(8.*cold+.25*e2)*smoothstep(0.,.15,ice)>.5?4'))
})
test('A kind without water has a ground of its own: its scans shipped, its rules whole',()=>{
 assert.deepEqual(Object.keys(COVER_KINDS).sort(),['0','2','6'])
 for(const [kind,spec] of Object.entries(COVER_KINDS)){
  const m=coverMaterials(spec)
  assert.ok(m.rows.length>=3,kind)
  for(const layer of spec.layers)for(const end of ['.webp','_n.webp'])assert.ok(existsSync(new URL('../../../public'+layer.maps+end,import.meta.url)),layer.maps+end)
  // every sample gets a layer, steep ground is rock and the angle of repose scree or broken ice
  const rule=coverWorldRule(m)
  for(let i=0;i<2000;i++){
   const r=rule(+kind===6?6:5,Math.random()*2,Math.random(),50,Math.random(),Math.random())
   assert.ok(Number.isInteger(r)&&r>=0&&r<6)
  }
  assert.equal(rule(5,1.4,.1,50,0,0),L.rock,kind)
  assert.equal(rule(5,.7,.1,50,0,0),L.scree,kind)
 }
})
test('An ice world is bare ice where its far ground is blue or the wind scours it, firn round that, snow in the lee, broken ice at its cracks',()=>{
 const rule=coverWorldRule(coverMaterials(COVER_KINDS[6]))
 const at=f=>{const [wet,wood]=coverBareOf(6,f);return rule(6,f.s||.05,.1,50,wet,wood)}
 // white frost, by the drift: deep snow, then firn, then scoured ice
 assert.equal(at({blue:.08,ice:.97,drift:-.9}),L.snow)
 assert.equal(at({blue:.08,ice:.97,drift:.1}),L.grass)
 assert.equal(at({blue:.08,ice:.97,drift:1.1}),L.soil)
 // a blue core of the far ground is bare ice whatever the drift, unless snow fills a hollow
 assert.equal(at({blue:.6,ice:.97,drift:-.4}),L.soil)
 assert.notEqual(at({blue:.6,ice:.97,drift:-.9,hollow:1}),L.soil)
 // a crack of the far ground is broken ice
 assert.equal(at({blue:.3,ice:.4,drift:0}),L.scree)
 // the two fields stay in 0..1 for the rule's boxes
 for(let i=0;i<2000;i++){
  const f=coverBareOf(Math.random()<.5?6:2,{blue:Math.random()*2-.5,ice:Math.random(),drift:Math.random()*3-1.5,hollow:Math.random(),z:Math.random()})
  assert.ok(f[0]>=0&&f[0]<=1&&f[1]>=0&&f[1]<=1)
 }
 // the shader reads the same body
 assert.ok(coverGLSL.includes('bare=clamp(.34+.5*smoothstep(.12,.4,blue)+.36*drift-.5*hollow,0.,1.);'))
 assert.ok(coverGLSL.includes('wet=bare.x;wood=bare.y;'))
})
test('A dry world is cracked mud on its basin floors, pavement on open ground and sand between',()=>{
 const rule=coverWorldRule(coverMaterials(COVER_KINDS[2]))
 const at=f=>{const [wet,wood]=coverBareOf(2,f);return rule(5,f.s||.05,f.z??.3,50,wet,wood)}
 assert.equal(at({z:0,drift:-1,hollow:.6}),L.soil)
 assert.equal(at({z:.5,drift:1}),L.grass)
 assert.equal(at({z:.1,drift:-.5}),L.sand)
 // mud does not lie on a slope
 assert.notEqual(at({z:0,drift:-1,hollow:.6,s:.3}),L.soil)
})
test('Every level finds the displaced surface: fewer steps on a lower level, never none',()=>{
 for(const q of [.4,.5,.7,1])assert.ok(coverLevel(q).steps>=1,String(q))
 assert.ok(coverLevel(1).steps>coverLevel(.5).steps)
})
test('The displaced surface shades itself at every level, by the sun handed to the cover',()=>{
 assert.ok(coverGLSL.includes('vec3 rd,vec3 sunDir,float z'))
 assert.ok(coverCall.includes(',rd,sunDir,h/H,'))
 // reach is the level's steps and one more: four, three and two taps toward the sun
 assert.ok(coverGLSL.includes('int reach=int(uCoverInfo.y)+1;'))
 assert.deepEqual([1,.7,.5].map(q=>coverLevel(q).steps+1),[4,3,2])
 // the shade is a share of the sun in 0..1, whole where nothing is displaced
 assert.ok(coverGLSL.includes('cvSun=1.-near*clamp(shade,0.,1.);'))
 assert.ok(/float px=pixel\*uRadius\*1000\.;\n  cvSun=1\.;/.test(coverGLSL))
})
