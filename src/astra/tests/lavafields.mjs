// Lava fields: a molten world's ground carries the relief's detail between its seas and its volcanoes, held
// to nothing at and under the seas' level and over a volcano's apron, only with the switches on; and it
// passes the world generation checklist's roughness bars where the old ground had none.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations,elevated,TERRAIN_ELEVATIONS} from '../elevate.js'
import {lavaHold,lavaCharacter,lavaHeat,lavaSeaNoise,LAVA_SEA_HEAT,LAVA_SHORE,LAVA_APRON,LAVA_FINE} from '../lavafields.js'
import {volcanoReach} from '../volcano.js'
import {reliefCharacter} from '../relief.js'
import {terrainHeight,terrainNoise} from '../terrain.js'

const R=5200,M=R*1000,HOT=1500,SEED=4242
// The shading's sea noise at a direction, as terrain.js's reliefGround takes it.
const seaAt=d=>{const N=terrainNoise(d,SEED);return lavaSeaNoise(N(5.43),.53*N(27)+.26*N(83)+.17*N(201))}
const fib=n=>Array.from({length:n},(_,i)=>{const a=i*2.39996,y=1-2*(i+.5)/n,q=Math.sqrt(1-y*y);return {x:q*Math.cos(a),y,z:q*Math.sin(a)}})

test('The hold follows the shading\'s shore: none where it draws a sea, none on an apron, all of it on open crust',()=>{
 for(const climate of [1101,1500,2490]){
  const heat=LAVA_SEA_HEAT*lavaHeat(climate)
  for(const sea of [-.15,0,.15]){
   // s = -z + sea + .22*heat: the sea's first touch is s = .09, the detail term adds up to .031
   const zAt=s=>-s+sea+heat
   assert.equal(lavaHold(zAt(.09-.031),climate,Infinity,sea),0,'nothing where the sea can first touch')
   assert.equal(lavaHold(zAt(.3),climate,Infinity,sea),0,'nothing in the sea')
   assert.equal(lavaHold(zAt(LAVA_SHORE[0]),climate,Infinity,sea),1,'all of it on open crust')
   assert.equal(lavaHold(zAt(-.2),climate,LAVA_APRON,sea),0,'nothing on an apron')
   assert.equal(lavaHold(zAt(-.2),climate,1,sea),1,'all of it at the apron\'s edge')
   let prev=1
   for(let t=LAVA_SHORE[0];t<=LAVA_SHORE[1];t+=.001){const h=lavaHold(zAt(t),climate,Infinity,sea);assert.ok(h<=prev+1e-12);prev=h}
  }
 }
 // a hotter world's seas stand higher; a noise that raises the sea raises the shore
 assert.ok(lavaHold(.05,1200)>lavaHold(.05,2400))
 assert.ok(lavaHold(0,1500,Infinity,-.1)>lavaHold(0,1500,Infinity,.1))
 assert.equal(lavaSeaNoise(0,0),0)
 const c=lavaCharacter(.5,.4,.3,HOT),plain=reliefCharacter(2,.5,.4,.3)
 assert.ok(c.amp>0&&c.fine===LAVA_FINE&&c.fine>plain.fine,'rubble keeps its roughness under 100 m')
 assert.ok(c.crease<0,'ridges sharper than hollows')
 assert.equal(lavaCharacter(-.4,0,.3,HOT).amp,0)
})
test('A volcano\'s reach is 0 at its vent, 1 at its apron\'s edge, Infinity where none is near',()=>{
 let near=0,none=0
 for(const d of fib(4000)){const r=volcanoReach(d.x,d.y,d.z,SEED,R);if(r<1)near++;if(r===Infinity)none++}
 assert.ok(near>0,`${near} of 4000 points on an apron`)
 assert.ok(none>near,'most of a world is away from its volcanoes')
})
test('With the switch off a molten world\'s ground is as it was, and the switch moves the ground',()=>{
 assert.equal(elevated('lavafields'),false)
 assert.ok(TERRAIN_ELEVATIONS.includes('lavafields'))
 const pts=fib(300)
 setElevations(['relief'])
 const before=pts.map(d=>terrainHeight(d,2,SEED,R,false,HOT))
 setElevations([])
 const base=pts.map(d=>terrainHeight(d,2,SEED,R,false,HOT))
 assert.deepEqual(before,base,'relief alone draws nothing on a molten world, as before')
 setElevations(['lavafields'])
 assert.deepEqual(pts.map(d=>terrainHeight(d,2,SEED,R,false,HOT)),base,'and lavafields does nothing without relief')
 setElevations(['relief','lavafields'])
 const after=pts.map(d=>terrainHeight(d,2,SEED,R,false,HOT))
 assert.deepEqual(pts.map(d=>terrainHeight(d,2,SEED,R,false,HOT)),after,'the same for every asker')
 let moved=0,seaMoved=0,ventMoved=0
 pts.forEach((d,i)=>{
  const dh=Math.abs(after[i]-base[i])*M,z=base[i]/Math.min(.024,10/R)
  if(dh>.01)moved++
  if(lavaHold(z,HOT,Infinity,seaAt(d))===0&&dh>0)seaMoved++
  if(volcanoReach(d.x,d.y,d.z,SEED,R)<LAVA_APRON&&dh>0)ventMoved++
 })
 assert.ok(moved>50,`moved at ${moved} of 300 points`)
 assert.equal(seaMoved,0,'nothing moves at or under the lava seas')
 assert.equal(ventMoved,0,'nothing moves on a volcano\'s apron')
 // other kinds are not touched by the switch
 setElevations(['relief']);const dry=terrainHeight(pts[7],2,SEED,R,false,500),ice=terrainHeight(pts[7],6,SEED,R,false,90)
 setElevations(['relief','lavafields'])
 assert.equal(terrainHeight(pts[7],2,SEED,R,false,500),dry);assert.equal(terrainHeight(pts[7],6,SEED,R,false,90),ice)
 setElevations([])
})
test('On open lava ground the height\'s second difference passes the checklist\'s bars: 2 cm at 1 m, 20 cm at 8 m',()=>{
 const H=Math.min(.024,10/R)
 const rms=(els,L)=>{
  setElevations(els)
  let s=0,n=0
  for(const p of fib(3000)){
   setElevations([]);const z=terrainHeight(p,2,SEED,R,false,HOT)/H;setElevations(els)
   if(lavaHold(z,HOT,volcanoReach(p.x,p.y,p.z,SEED,R),seaAt(p))<.999)continue
   let ex=p.y*.48-p.z*.82,ey=p.z*.31-p.x*.48,ez=p.x*.82-p.y*.31;const el=Math.hypot(ex,ey,ez);ex/=el;ey/=el;ez/=el
   const h=k=>terrainHeight({x:p.x+ex*k*L/M,y:p.y+ey*k*L/M,z:p.z+ez*k*L/M},2,SEED,R,false,HOT)*M
   const d=h(-1)-2*h(0)+h(1);s+=d*d;n++
  }
  setElevations([])
  return {rms:Math.sqrt(s/Math.max(n,1)),n}
 }
 const old1=rms(['relief'],1),new1=rms(['relief','lavafields'],1),new8=rms(['relief','lavafields'],8)
 assert.ok(new1.n>=60,`${new1.n} open points`)
 assert.ok(old1.rms<.02,`the old ground fails at 1 m: ${(100*old1.rms).toFixed(2)} cm`)
 assert.ok(new1.rms>=.02,`1 m: ${(100*new1.rms).toFixed(1)} cm`)
 assert.ok(new8.rms>=.2,`8 m: ${(100*new8.rms).toFixed(1)} cm`)
})
