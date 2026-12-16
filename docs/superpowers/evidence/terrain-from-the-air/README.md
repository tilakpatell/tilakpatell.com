# Terrain from the air: the near ground moves with the eye

The numbers behind the first finding of the “Terrain from the air” lane (16 December 2026, the owner: “Also add a session for how to make terrain that is generating and generated photorealistic and look really good from flying in atmosphere”). Measured in Node on `main` at `c00dbaa95`, on Astra's CPU twin of the ground (`src/astra/terrain.js`'s `terrainHeight`), with the hosted flight's rule for what the picture draws near the eye copied from the same file's shader (`intersectTerrain`, `trCloseHit`) and from `src/astra/render.js` (which calls `terrainPatch` for `uLocalSlope` every frame under 700 m of clearance).

## What the picture draws under 400 m of clearance

Below `0.065 H` of clearance (H is the relief unit, `min(.024, 6/r)` on ice and rock, with 8.5 and 10 in place of 6 on temperate and dry worlds: 390 m on a 6 km relief), the ground within `tangentRadius = 0.04 H` of the eye (240 m) is not the world's ground: it is **a plane through the ground under the eye, tilted by the slope measured there** (`uLocalSlope`, a central difference over `0.032 H`, 192 m), plus the near patch. From 240 m to `4.4 × 0.04 H` (about 1 km) the far march mixes from that plane to the world's ground (`local`). The plane's weight comes in with the eye's height from `0.065 H` down to `0.025 H` (`tangentMix`: 390 m to 150 m on ice). The plane is fitted again every frame, where the eye is.

So ground within a kilometre is drawn where a plane through the eye's foot puts it, and that plane moves with the eye. A hill does not stay where it is as the ship flies by, and it rises out of the plane as the ship climbs.

## How far the plane is from the world's ground

RMS / 95th percentile of `terrainHeight − (ground under the eye + slope · offset)`, in metres, 120 eyes a world, 8 bearings (relief switches off, as on the live site until #3023 and #3042):

| world | relief unit | 30 m | 60 m | 120 m | 240 m | 500 m | 1 km | 2 km |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ice (k6, r 3,377 km) | 6,000 m | 0.37 / 0.9 | 0.71 / 1.6 | 1.35 / 3.0 | 3.52 / 7.7 | 11.3 / 25.9 | 26.9 / 57 | 62 / 129 |
| dry (k2, r 6,000 km) | 10,000 m | 0.33 / 0.7 | 0.64 / 1.4 | 1.27 / 2.7 | 2.59 / 5.2 | 6.6 / 14.2 | 17.9 / 36 | 43 / 88 |
| temperate (k1, r 6,000 km) | 8,500 m | 1.26 / 2.7 | 2.46 / 5.3 | 4.56 / 9.6 | 9.03 / 20.5 | 24.3 / 59 | 62 / 156 | 146 / 382 |
| rock (k0, r 1,700 km) | 6,000 m | 0.99 / 2.2 | 1.90 / 4.2 | 3.55 / 7.9 | 8.46 / 19.1 | 23.6 / 54 | 58.5 / 132 | 149 / 311 |

At the hand-over ring (240 m on ice and rock) the plane is 3.5 to 9 m off the ground (RMS), up to 20 m; half a kilometre out, where the far march still gives the plane about a third of the weight, 7 to 24 m.

## What that looks like from the cockpit

One fixed world point, drawn by the rule above, 60 eyes a world:

| world | tangent ring, blend to, climb band | swing as the ship passes it 200 m to the side at 50 m, over 3 km (p50 / p90) | swing as the ship climbs from 50 to 500 m, 500 m away (p50 / p90) |
| --- | --- | --- | --- |
| ice | 240 m, 1,056 m, 150–390 m | 12.3 / 32.2 m | 5.6 / 15.1 m |
| dry | 400 m, 1,760 m, 250–650 m | 16.7 / 39.8 m | 2.3 / 8.6 m |
| temperate | 340 m, 1,496 m, 213–553 m | 10.2 / 80.2 m | 2.4 / 16.4 m |
| rock | 240 m, 1,056 m, 150–390 m | 20.8 / 71.2 m | 8.8 / 42.5 m |

- **Low flight swims.** A hillock 200 m off the flight line rises and sinks by 10 to 20 m (typical) and up to 30 to 80 m as it goes by. Ground that moves while it is flown over reads as “generating”, never as ground.
- **Climbing grows the land.** Between 150 and 390 m of clearance on ice and rock (250 to 650 m on dry) the plane hands the near kilometre back to the world: hills there rise or fall by 2 to 9 m typical and up to 40 m as the ship climbs or descends through that band.
- **The ship stands on other ground.** Collision and the depth that hides the site's things read `terrainHeight` (`src/lib/land/flight/hosted.js`), the world's ground; the picture draws the plane. Within a kilometre they are the table above apart.
- **The near patch breathes with height, too.** `terrainPatch`'s `fade` (and the shader's `trLocalFade`) is `1 − smooth(0.013 H, 0.025 H, clearance)`: the swells (up to about 8 m, 20 m on peaks, without `relief`) and the stones of the near patch appear and vanish as the eye moves between 80 and 150 m, wherever they are.

## Why it is so, and what would end it

The plane was the shader's answer to precision: its comments say the 8-bit crater atlases and filtered height samples are too coarse to difference at metre steps near the eye. `landforms` (#3032) replaces both crater atlases with analytic craters. With it on, the ground near the eye can be the world's own `trHeight` read at the ray point, measured from the ground under the eye (the far march already does this past the ring, and `trReliefOffset` already gives metre-exact offsets), with the near patch's detail laid on it, faded by its size in pixels at that distance, never by the eye's height. Then a hill stays put, a climb changes only what the eye can resolve, and the picture and the collision ground are one ground. Its cost (one `trHeight` a close step, where the close march takes up to 118 steps) must be measured on a graphics chip. The change is in the ray march, which is the Astra planet lead's (`trCloseHit`, `intersectTerrain`).

## Remaking the numbers

Paste into a `.mjs` file at the repository's root and run it with `node`:

```js
// the eye's tangent plane against terrainHeight at distance d
import {terrainHeight} from './src/astra/terrain.js'
const worlds=[['ice k6',6,3377,1311],['dry k2',2,6000,88],['temperate k1',1,6000,4242],['rock k0',0,1700,77]]
let s=12345;const rnd=()=>(s=(s*1103515245+12345)%2147483648)/2147483648
const norm=v=>{const l=Math.hypot(...v);return v.map(a=>a/l)}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const D=[30,60,120,240,500,1000,2000]
for(const [name,k,r,seed] of worlds){
  const R=r*1000,H=Math.min(.024,(k===1?8.5:k===2?10:6)/r),e=H*.032*R
  const h=n=>terrainHeight({x:n[0],y:n[1],z:n[2]},k,seed,r,false,0)*R
  const at=(up,tx,ty,x,y)=>norm([0,1,2].map(i=>up[i]+(tx[i]*x+ty[i]*y)/R))
  const sq=D.map(()=>[]);let n=0
  while(n<120){
    const up=norm([rnd()*2-1,rnd()*2-1,rnd()*2-1]),g=h(up); if(k===1&&g<=.5)continue; n++
    const tx=norm(cross(up,Math.abs(up[1])>.8?[1,0,0]:[0,1,0])),ty=cross(up,tx)
    const gx=(h(at(up,tx,ty,e,0))-h(at(up,tx,ty,-e,0)))/(2*e),gy=(h(at(up,tx,ty,0,e))-h(at(up,tx,ty,0,-e)))/(2*e)
    D.forEach((d,i)=>{for(let a=0;a<8;a++){const c=Math.cos(a*Math.PI/4)*d,sn=Math.sin(a*Math.PI/4)*d
      sq[i].push(h(at(up,tx,ty,c,sn))-g-(gx*c+gy*sn))}})
  }
  console.log(name,sq.map(v=>{const a=v.map(Math.abs).sort((p,q)=>p-q)
    return `${Math.sqrt(v.reduce((p,q)=>p+q*q,0)/v.length).toFixed(2)}/${a[Math.floor(a.length*.95)].toFixed(1)}`}).join('  '))
}
```

The second table is the same set-up (random generator seeded 999, 60 eyes a world) with the shader's weights: for an eye over `(x, y)` at clearance `c`, a world point at distance `t` is drawn at `base + (plane − base) · w`, with `w = 1` inside `0.04 H` when `c < 0.025 H`, else `w = (1 − smooth(0.025 H, 0.065 H, c)) · (1 − smooth(0.04 H, 0.176 H, t))`. It reports the range of that height as the eye passes `x = −1.5 … 1.5 km` at `y = 200 m`, `c = 50 m` (25 m steps), and as `c` goes from 50 to 500 m with the eye 500 m away (10 m steps).
