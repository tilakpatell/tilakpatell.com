// A world's own ground materials: its layers take Astra's roles, its rule
// table is walked the same on the CPU as the rows the shader is handed, and
// a block that cannot be drawn is refused with the reason.
import test from 'node:test'
import assert from 'node:assert/strict'
import {COVER_LAYERS,COVER_SIZE,COVER_DEPTH,COVER_ROWS,coverMaterials,coverRows,coverWorldRule,coverRule,coverWeights,coverGLSL} from '../cover.js'

const INF=1e9
const tatooine={relief:4000,
 layers:[{id:'dune',as:'sand',maps:'/astra/named/tatooine/dune',size:4,depth:.06},{id:'reg',as:'soil',maps:'/astra/named/tatooine/reg',size:3,own:.8},
  {as:'rock',maps:'/astra/named/tatooine/rock',size:6,depth:.3},{as:'scree',maps:'/astra/named/tatooine/scree',scale:2.5}],
 rules:[{layer:'rock',slope:[.45,INF]},{layer:'scree',slope:[.25,.45]},{layer:'dune',height:[-50,400],wet:[-INF,.5]},{layer:'reg'}]}
const at=name=>COVER_LAYERS.indexOf(name)

test('No materials is Astra\'s own six by its own table',()=>{
 assert.equal(coverMaterials(null),null)
 assert.equal(coverWorldRule(null),coverRule)
 assert.ok(coverRows(null).every(v=>v===0))
})
test('A world\'s layers take roles, keep their sizes, and leave the rest Astra\'s',()=>{
 const m=coverMaterials(tatooine)
 assert.equal(m.layers[at('sand')].maps,'/astra/named/tatooine/dune')
 assert.equal(m.layers[at('grass')],null)
 assert.equal(m.layers[at('snow')],null)
 assert.deepEqual([m.size[at('sand')],m.size[at('rock')],m.size[at('scree')],m.size[at('grass')]],[4,6,2.5,COVER_SIZE[at('grass')]])
 assert.deepEqual([m.depth[at('sand')],m.depth[at('soil')]],[.06,COVER_DEPTH[at('soil')]])
 assert.deepEqual([m.own[at('sand')],m.own[at('soil')],m.own[at('grass')]],[1,.8,0])
 assert.equal(coverMaterials(structuredClone(tatooine)).key,m.key)
})
test('The rows are walked first match first, by slope, height in metres and wetness',()=>{
 const m=coverMaterials(tatooine),rule=coverWorldRule(m)
 assert.equal(rule(2,.6,.01,50,0,0),at('rock'))
 assert.equal(rule(2,.3,.01,50,0,0),at('scree'))
 assert.equal(rule(2,.1,.05,50,0,0),at('sand'))           // 200 m of 4,000
 assert.equal(rule(2,.1,.2,50,0,0),at('soil'))            // 800 m: over the dunes' band, the reg
 assert.equal(rule(2,.1,.05,50,.9,0),at('soil'))          // wet ground is not dune
 assert.equal(rule(2,.45,.05,50,0,0),at('rock'),'a box holds its low edge and not its high')
})
test('The shader is handed the same rows, three vec4 each',()=>{
 const m=coverMaterials(tatooine),t=coverRows(m)
 assert.equal(t.length,12*COVER_ROWS)
 assert.deepEqual([...t.slice(0,3)],[at('rock'),Math.fround(.45),Math.fround(INF)])
 assert.equal(t[11],-1)
 assert.equal(t[12*3],at('soil'))
 assert.ok(t.slice(12*4).every(v=>v===0))
 assert.match(coverGLSL,new RegExp(`uniform vec4 uCoverRows\\[${3*COVER_ROWS}\\]`))
 assert.match(coverGLSL,/uniform float cvSize\[6\]/)
 // the row walk reads the fields in the order coverRows packs them
 assert.match(coverGLSL,/s>=a\.y&&s<a\.z&&z>=a\.w&&z<b\.x&&shore>=b\.y&&shore<b\.z&&wet>=b\.w&&wet<c\.x&&wood>=c\.y&&wood<c\.z\)return int\(a\.x\)/)
})
test('A rule may hold in one biome, and the weights follow the world\'s table',()=>{
 const m=coverMaterials({layers:[{as:'sand',maps:'/x/sand'}],rules:[{layer:'rock',biome:'arid',slope:[.3,INF]},{layer:'sand'}]})
 const rule=coverWorldRule(m)
 assert.equal(rule(2,.5,0,9,0,0),at('rock'))
 assert.equal(rule(5,.5,0,9,0,0),at('sand'))
 const f={s:.05,z:.1,shore:80,wet:0,wood:0,moisture:.1,warmth:.6}
 const own=coverWeights(0,f,9,.2,-.3,.1,rule),astra=coverWeights(0,f,9,.2,-.3,.1)
 assert.ok(Math.abs(own.reduce((a,b)=>a+b)-1)<1e-6)
 assert.ok(own[at('sand')]>.99)
 assert.ok(Math.abs(astra.reduce((a,b)=>a+b)-1)<1e-6)
})
test('A block that cannot be drawn is refused, and says why',()=>{
 const bad=(change,why)=>{const s=structuredClone(tatooine);change(s);assert.throws(()=>coverMaterials(s),why)}
 bad(s=>{s.layers[0].as='lava'},/one of Astra's roles/)
 bad(s=>{s.layers[1].as='sand'},/two layers take the role/)
 bad(s=>{delete s.layers[0].maps},/names no maps/)
 bad(s=>{s.layers[0].size=0},/size and depth over 0/)
 bad(s=>{s.rules[0].layer='moss'},/neither one of the world's nor a role/)
 bad(s=>{s.rules[0].region='dunesea'},/cannot read "region"/)
 bad(s=>{s.rules[0].slope=[.5,.2]},/\[low, high\]/)
 bad(s=>{delete s.relief},/relief in metres/)
 bad(s=>{s.rules.pop()},/last rule must hold everywhere/)
 bad(s=>{s.rules=[...Array(COVER_ROWS).fill({layer:'rock',slope:[.9,INF]}),{layer:'reg'}]},/a world may have 16/)
})
