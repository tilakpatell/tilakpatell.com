// One world per seed (docs/decisions/2026-12-16-one-world-per-seed.md): the ground at a point is a
// function of the point, the world and the generator alone. Never of the order the ground was asked
// for in: a walker's chunks, a worker's tiles and another player's path ask for it in any order,
// and each node a lazy level makes on the way calls terrainHeight again, inside the outer call.
// Two copies of terrain.js (their own caches) are asked for the same points, one forwards and one
// backwards, with every switch on; the heights must be the same doubles.
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.__ASTRA_ELEVATE__='all'
const {lookup}=await import('../expedition.js')
const A=await import('../terrain.js?order=forwards')
const B=await import('../terrain.js?order=backwards')
const pelara=lookup('u1:mw:0:2')
const C=await import('../terrain.js?order=cold')
const D=await import('../terrain.js?order=warm')

// Points clustered as a walker's chunks are: 40 spots, 10 points within about 1 km of each (17 of these
// 400 moved on main, 8 with streams.js's half of the fix alone; 120 points missed that).
let st=99;const rnd=()=>((st=(Math.imul(st,1664525)+1013904223)>>>0)/4294967296)
const points=[]
for(let i=0;i<40;i++){
 const z=2*rnd()-1,a=6.283185307179586*rnd(),r=Math.sqrt(1-z*z)
 for(let j=0;j<10;j++)points.push({x:r*Math.cos(a)+3e-4*(rnd()-.5),y:z+3e-4*(rnd()-.5),z:r*Math.sin(a)+3e-4*(rnd()-.5)})
}
const height=(T,p)=>T.terrainHeight(p,pelara.k,pelara.seed,pelara.r,false,pelara.eq||pelara.temp||0)

test('The ground is the same whichever order it is asked for in (every switch on, a wet world)',()=>{
 const forwards=points.map(p=>height(A,p))
 const backwards=new Array(points.length)
 for(let i=points.length-1;i>=0;i--)backwards[i]=height(B,points[i])
 const moved=forwards.map((h,i)=>({i,metres:Math.abs(h-backwards[i])*pelara.r*1000})).filter(d=>d.metres!==0)
 assert.deepEqual(moved,[],`${moved.length} of ${points.length} points stand on other ground by the order they were asked`)
})

test('The first point asked on a world stands on the ground the later ones do (its river network is built inside its call)',()=>{
 // A point by one of the world's lakes, whose bank the relief fades by: asked first by one copy
 // (the drainage table is built inside that call), after another point by the other.
 const lake=A.drainage({k:1,seed:pelara.seed,r:pelara.r}).uBasins
 const p={x:lake[0],y:lake[1],z:lake[2]}
 height(D,points[0])
 const cold=height(C,p),warm=height(D,p)
 assert.equal((cold-warm)*pelara.r*1000,0)
})

// The ground of six worlds at 120 directions, computed in a fresh node process whose Math is patched
// before any of Astra's modules loads (drainage.js and streams.js take their functions from Math as
// they load), in metres, as JSON. ulp: put each result of the patched functions 1 ulp off on a third
// of their inputs, as another engine's library can.
const {execFileSync}=await import('node:child_process')
const {execPath}=await import('node:process')
function groundIn(switches,ulp){
 const code=`
const names=['sin','cos','tan','exp','expm1','log','log2','log10','log1p','pow','atan','atan2','asin','acos','hypot','cbrt','sinh','cosh','tanh']
let s=7;const r=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
const dirs=[];for(let i=0;i<120;i++){const z=2*r()-1,a=6.283185307179586*r(),q=Math.sqrt(1-z*z);dirs.push({x:q*Math.cos(a),y:z,z:q*Math.sin(a)})}
if(${ulp}){const f64=new Float64Array(1),u64=new BigUint64Array(f64.buffer)
 for(const n of names){const kept=Math[n];Math[n]=function(...a){const v=kept.apply(Math,a);f64[0]=a[0];if(u64[0]%3n||!Number.isFinite(v)||v===0)return v;f64[0]=v;u64[0]+=(v>0)===(a.length%2===1)?1n:-1n;return f64[0]}}}
globalThis.__ASTRA_ELEVATE__=${JSON.stringify(switches)}
const {terrainHeight}=await import(${JSON.stringify(new URL('../terrain.js',import.meta.url).href)})
const {generatedById}=await import(${JSON.stringify(new URL('../generate.js',import.meta.url).href)})
const worlds=['u1:mw:0:2','u1:mw:0:1','u1:mw:0:6','u1:mw:0:2:0','u1:mw:8:0','u1:mw:0:3:0'].map(id=>generatedById(id))
process.stdout.write(JSON.stringify(worlds.map(o=>dirs.map(d=>terrainHeight(d,o.k,o.seed,o.r,false,o.eq||o.temp||0)*o.r*1000))))`
 return JSON.parse(execFileSync(execPath,['--input-type=module','-e',code],{encoding:'utf8',maxBuffer:1<<24}))
}
const moved=(a,b)=>{let worst=0;a.forEach((row,i)=>row.forEach((h,j)=>{worst=Math.max(worst,Math.abs(h-b[i][j]))}));return worst}

test('Another engine’s maths, 1 ulp off on a third of its inputs, moves the visitors’ ground by under a micrometre',async()=>{
 // Safari's engine takes sin, exp, atan and the rest from the system's library, Chrome's and Node's
 // from their own port of fdlibm: they can differ in the last bit. Until the ground reaches them only
 // through one exact module of its own (the decision's rule 4), this holds the visitors' ground to
 // a micrometre at 720 points under such a difference: no discrete choice flips where it samples.
 // (`drainage` does not hold: 9,802 of its 1.57 M nodes move, compared table to table on 16 Dec. Those
 // flips are local, and 720 points can miss them, so this is no check of `drainage`: it stays off
 // for visitors until the exact module reaches it.)
 const {ELEVATE}=await import('../../lib/space/astraSwitches.js')
 const worst=moved(groundIn([...ELEVATE],false),groundIn([...ELEVATE],true))
 assert.ok(worst<1e-6,`the ground moved ${worst} m under a 1-ulp difference`)
})
