// The ground under a city: plates, terraces, plazas, trenches and rivers kept.
import test from 'node:test'
import assert from 'node:assert/strict'
const {createCityGround,plateOf,terraced,frameAt,TERRACE}=await import('../cityground.js')

const R=6.0e6
const norm=v=>{const l=Math.hypot(...v);return v.map(c=>c/l)}
const centre=norm([.3,.5,.81])
const [e,f]=frameAt(centre)
// A point metres a, b from the centre on its tangent plane.
const at=(a,b)=>norm([centre[0]+(e[0]*a+f[0]*b)/R,centre[1]+(e[1]*a+f[1]*b)/R,centre[2]+(e[2]*a+f[2]*b)/R])
// Land rising toward +e at a slope s: metres above the datum.
const tilted=s=>d=>{const z=d[0]*centre[0]+d[1]*centre[1]+d[2]*centre[2];return 400+s*R*(d[0]*e[0]+d[1]*e[1]+d[2]*e[2])/z}
const district=(over={})=>()=>({id:7,built:1,kind:'mid',centre,plateSlopeMax:.05,on:null,depth:0,...over})

test('Ground not built, and a trench, keep their own ground',()=>{
 const ground=tilted(.2)
 for(const d of [district({built:0,kind:'park'}),district({on:'trench',depth:300})]){
  const g=createCityGround(ground,d,R)
  for(const [a,b] of [[0,0],[130,-40],[-310,220]]){const p=at(a,b),r=g(p);assert.equal(r.height,ground(p));assert.equal(r.graded,false)}
 }
})

test('On land gentler than the district allows, the plate leans with it',()=>{
 const ground=tilted(.03),g=createCityGround(ground,district(),R)
 for(const [a,b] of [[0,0],[200,0],[-450,90],[37,-300]]){
  const p=at(a,b),r=g(p)
  assert.ok(Math.abs(r.height-ground(p))<.05,`${r.height} against ${ground(p)}`)
  assert.equal(r.wall.height,0)
 }
})

test('On steep land the plate is terraces at the district\'s slope, with walls a terrace apart',()=>{
 const s=.2,max=.05,ground=tilted(s),g=createCityGround(ground,district({plateSlopeMax:max}),R)
 // down the fall line (toward -e), metre by metre across three terraces
 // (from half a metre down: the centre itself stands on a terrace's edge)
 let walls=0,prev=g(at(-.5,0)).height
 for(let x=1.5;x<=3*TERRACE;x++){
  const h=g(at(-x,0)).height,step=prev-h
  if(step>1){walls++;assert.ok(Math.abs(step-(s-max)*TERRACE)<.2,`wall ${step}`)}
  else assert.ok(Math.abs(step-max)<.01,`lean ${step} at ${x}`)
  prev=h
 }
 assert.ok(walls>=2&&walls<=4,walls)
 const r=g(at(-TERRACE*1.5,0))
 assert.ok(Math.abs(r.wall.height-(s-max)*TERRACE)<.01)
 assert.ok(Math.abs(r.wall.distance-TERRACE/2)<.5)
 // never further from the land than one terrace's wall
 for(let x=-400;x<=400;x+=7){const p=at(x,x/3);assert.ok(Math.abs(g(p).height-ground(p))<=(s-max)*TERRACE+.5)}
})

test('A hub\'s basin is a level plaza at the plate\'s height',()=>{
 const ground=tilted(.12),g=createCityGround(ground,district({on:'hub'}),R)
 const h0=g(at(0,0)).height
 for(const [a,b] of [[90,0],[-200,40],[10,-160]])assert.ok(Math.abs(g(at(a,b)).height-h0)<1e-6)
})

test('A river\'s floor keeps its ground, and the grade eases back to it',()=>{
 const ground=tilted(.2)
 const floor=createCityGround(ground,district(),R,{bank:()=>0})
 const bank=createCityGround(ground,district(),R,{bank:()=>1.2})
 const dry=createCityGround(ground,district(),R,{bank:()=>4})
 const p=at(-95,30)
 assert.equal(floor(p).height,ground(p))
 const mid=bank(p).height,graded=dry(p).height
 assert.ok(Math.abs(mid-ground(p))<Math.abs(graded-ground(p))||graded===ground(p))
})

test('The plate reads the land\'s fall at the centre',()=>{
 const p=plateOf(centre,tilted(.15),R)
 assert.ok(Math.abs(p.slope-.15)<1e-6)
 assert.ok(Math.abs(p.fall[0]+1)<1e-6&&Math.abs(p.fall[1])<1e-6)
 assert.equal(terraced({...p,height:0},0,.05).height,0)
})

test('With the city\'s grid, every wall stands at a street\'s uphill kerb, never inside a block',()=>{
 const s=.2,max=.05,pitch=128,kerb=6,ground=tilted(s)
 // a grid turned 20 degrees off the fall line, a street crossing 37 m down and 15 m across from the centre
 const turn=20*Math.PI/180,p=norm(e.map((v,i)=>Math.cos(turn)*v+Math.sin(turn)*f[i])),q=norm(f.map((v,i)=>Math.cos(turn)*v-Math.sin(turn)*e[i]))
 const origin=at(-37,15)
 const g=createCityGround(ground,district({plateSlopeMax:max,grid:{origin,p,q,pitch:[pitch,90],kerb}}),R)
 // walk down the grid's p axis (toward -p, the downhill side) through the origin, finding the walls
 const along=k=>{const d=norm(origin.map((v,i)=>v-p[i]*k/R));return g(d)}
 const walls=[]
 let prev=along(-200).height
 for(let k=-199.5;k<=4*pitch;k+=.5){const h=along(k).height;if(prev-h>2)walls.push(k);prev=h}
 assert.ok(walls.length>=4,walls.length)
 for(const k of walls){
  // a wall between k-0.5 and k: at a street line's uphill kerb, kerb metres uphill of the line (k = n pitch)
  const n=Math.round((k+kerb)/pitch)
  assert.ok(Math.abs(k-.25-(n*pitch-kerb))<=.5,`a wall at ${k} m, the kerb at ${n*pitch-kerb} m`)
 }
 const step=along(walls[1]-.75).height-along(walls[1]+.25).height
 assert.ok(Math.abs(step-(s*Math.cos(turn)-max)*pitch)<1.5,`wall ${step}`)
})
