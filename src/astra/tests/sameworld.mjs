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

// Points clustered as a walker's chunks are: 12 spots, 10 points within about 1 km of each.
let st=99;const rnd=()=>((st=(Math.imul(st,1664525)+1013904223)>>>0)/4294967296)
const points=[]
for(let i=0;i<12;i++){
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
