# Terrain from the air: the audit, 100 m to 10 km

The “Terrain from the air” lane's measured audit of a generated planet's ground as a pilot sees it, ordered by the terrain generation lead on 16 December 2026 (ice, dry and temperate worlds, with `relief` and `landforms` on, then a fix on what it names first). Each finding is a section, newest last. The owner, 16 December: “Also add a session for how to make terrain that is generating and generated photorealistic and look really good from flying in atmosphere”.

## A. Rectangles and terraces in the base height of every dry, rock and ice world

A hillshade of `terrainHeight` over 80 km of ground (512 × 512 samples, the sun from the north-west, all switches off) shows **axis-aligned rectangles and stepped terraces with right-angled corners, 5 to 20 km across and tens of metres high**, on both dry worlds tried: Ossa (`u1:mw:0:1`, at 30° E 10° N) and Vey (`u1:mw:0:0`, at 40° W 15° S). Seen from 2 to 40 km they are straight edges no ground has: polygons in the height itself.

- **Their cause is the crater atlas.** The same ground with the term `mult*(1.3*crater(x,y,z,.011/H,s)+.24*crater(x,y,z,.073/H,s))` taken out (a throwaway copy of `src/astra/terrain.js`) is smooth: no rectangle, no terrace. `crater()` reads channel B of the 512 × 512 8-bit terrain texture with bilinear filtering, projected along the three axes and blended by `x⁶, y⁶, z⁶`. At `.011/H` on Ossa (H = 0.00218) one texel is about 1.8 km of ground: blocks of texels with a crease along every texel edge, in rows and columns of the projection's axes, stepped by the 8 bits. The landforms lane saw the same atlas as facets on the CPU hillshade (160 m and 1.06 km texels, its #2900 comment); at 80 km they read as whole rectangles.
- **With `relief` on, as the live site draws since ground version 9, they are still there:** relief adds its octaves on top and changes nothing of them.
- **With `relief` and `landforms` on (#3032's branch), they are gone** on Ossa: analytic craters by the Moon's size law stand in their place. Also clean with both on: Kora (ice, `u1:mw:0:6`) and the mountains of Pelara (temperate, `u1:mw:0:2`, at 37.5° W 12.3° S, where the base's highest land is). Pelara's mountains still read `crater(x,y,z,freq,s,3)` (`carved`), the erosion tile in channel A; no straight edge shows in them at 80 km.

So the straight tonal edge the terrain lead saw over a dry world at 40 km is the crater atlas, and **`landforms` on at every level is the fix that already exists**: until it is on (the Astra coordinator's ground version 10), every dry, rock and ice world a visitor flies over has these rectangles in its ground.

### Remaking it

Paste into a `.mjs` file at the repository's root; `node <file> <address after u1:mw:> <km across> <lon°> <lat°> <switches, comma-separated or ""> <out.png>`:

```js
import sharp from 'sharp'
import {terrainHeight} from './src/astra/terrain.js'
import {setElevations} from './src/astra/elevate.js'
import {lookup} from './src/astra/expedition.js'
const [addr,km,lon,lat,elev,out]=process.argv.slice(2)
setElevations(elev?elev.split(','):[])
const o=lookup('u1:mw:'+addr),R=o.r*1000,N=512,half=+km*500
const L=+lon*Math.PI/180,B=+lat*Math.PI/180
const up=[Math.cos(B)*Math.cos(L),Math.sin(B),Math.cos(B)*Math.sin(L)]
const norm=v=>{const l=Math.hypot(...v);return v.map(a=>a/l)}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const ex=norm(cross([0,1,0],up)),ny=cross(up,ex),H=new Float64Array(N*N)
for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=(i/(N-1)*2-1)*half,y=(j/(N-1)*2-1)*half
  const d=norm([0,1,2].map(k=>up[k]+(ex[k]*x+ny[k]*y)/R))
  H[j*N+i]=terrainHeight({x:d[0],y:d[1],z:d[2]},o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0)*R}
const px=2*half/(N-1),img=Buffer.alloc(N*N),sun=norm([-1,1,.6])
for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){
  const n=norm([-(H[j*N+i+1]-H[j*N+i-1])/(2*px),-(H[(j+1)*N+i]-H[(j-1)*N+i])/(2*px),1])
  img[j*N+i]=Math.max(0,Math.min(255,255*(n[0]*sun[0]+n[1]*sun[1]+n[2]*sun[2])))}
await sharp(img,{raw:{width:N,height:N,channels:1}}).png().toFile(out)
```

For `landforms`, run it in a checkout of #3032's branch (`claude/astra-landforms`) until that lands.
