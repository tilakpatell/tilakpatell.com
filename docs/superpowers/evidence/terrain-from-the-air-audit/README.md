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

## B. Crater rims a few pixels across are a 50° crease, drawn at full contrast

The terrain lead saw thin crests dotted at a few pixels across before it faded the ice forms at six pixels, and asked for crater rims to be checked. Read from `src/astra/landforms.js` on #3032's branch (`claude/astra-landforms`), the crater's profile and its fade:

- **The rim is a cusp.** `craterProfile` rises inside the bowl as `(floorDepth + lip) · s²` and falls outside as `lip / x³`; they meet at `x = 1` with no rounding. A fresh simple crater (`CRATER_DEPTH` 0.196, `CRATER_RIM` 0.036): the inner wall reaches the crest at a slope of 0.78 (38°) and the outer flank leaves it at −0.22 (12°): **the surface's normal turns about 50° across a line of no width**, at every size.
- **The fade is by the crater's cell, not by the crater.** `see = 1 − smooth(0.5 · size, 1.1 · size, 2 · footprint)` with `size = 0.5 · wave`: a lattice's craters are whole while the cell spans at least 4.4 footprints. A crater's width is `2 · radius · wave` with `radius` from `CRATER_SMALL` 0.1 to 0.3: **0.2 to 0.6 of its cell, so craters 1.8 to 5.3 pixels across are drawn at full strength**, and the smallest fade only below about one pixel.
- **The shader takes the ground's slope per 2 × 2 quad** (`trBump`'s `dFdx`, `dFdy` of the height): a 50° crease a few pixels round lands inside some quads and between others, so its light flips quad by quad along the ring, and moves as the camera does. That is the dotted crest, and on a flown pass it crawls.

**Proposed** (the fade is the terrain lead's to allow; the craters' form is the ice and rock lane's): fade each crater by its own width in pixels, whole at six pixels and gone at three, as the ice forms are (`see` per crater from `2 · radius · wave / footprint`, the CPU's `formsAt` and the shader's `trCraters` alike, held by the landforms lane's GPU-against-CPU check); and round the crest over a pixel's footprint where it is drawn (a smooth maximum of the inner and outer curves, its width `max(rounding, footprint)`), so a crater wider than six pixels has a lit crest one pixel soft and not a crease. After #3032 lands, as its own pull request with a flown pair over a cratered world at a low sun (`--round 1.15` to 1.38).

**Correction and ruling (the terrain lead, 16 December).** The cusp read above is #3032's; **#3088 already rounds the crest** (`CRATER_CREST`: a cubic over 5% of the radius each side, meeting the wall and the ejecta in height and slope; `craterProfile` and `trCraterProfile`; proved in `proofs/Proofs/CraterProfile.lean`, `crest_leaves_wall`, `crest_meets_ejecta`). It does not widen with the footprint: 5% of a 20 m crater is 1 m, under a pixel from far. So the work stands as:

1. the crest's half-width `max(CRATER_CREST, k · footprint / radius in metres)`, on top of #3088's crest, CPU and shader alike;
2. each crater faded by its own width, whole at six pixels across and gone at three, from `2 · radius · wave`, in `formsAt` and `trCraters`, and in `basinsAt` / `trBasins` once #3042's footprint argument reaches them; a coarser crater never depends on a finer one; **the fresh-ejecta mark (`marks.fresh`) fades by the same factor**, or bright rings outlive their craters.

This lane writes both, one pull request with a low-sun flown pair, cut after #3088 is on `main` (the crater loop is the ice and rock lane's from #3056, and #3088 lands after it), the ice and rock lane told before it starts and asked to review. Cliff edges: the mesas' cliffs will be `strata.js`'s (the desert lane's), a half-width of 0.17 of a bed's height (19 to 26 m): several pixels wide out to a few kilometres, and in need of the same footprint widening beyond.

**The crater loop as #3056 leaves it** (the ice and rock lane, 16 December; its head `7b36b85be` has #3088 merged in), for whoever writes B's fix:

- **Craters overprint.** Within an octave each crater wipes the sum before it (`hk = hk · (1 − erase) + contribution`); the last octave's sum `hp` is held back one octave and wiped by the next octave's craters by radius ratio (`CRATER_OVER`) and how much it ruled (`wp`, a weight); `rp` is a weighted log-mean radius.
- **So the per-crater fade multiplies the crater's contribution and its `erase` alike** (`erase · fade`): a crater faded to nothing must not still wipe what is under it, or it leaves a hole of nothing. `rule` / `lk` take the same factor, so `rp` follows only the craters drawn. The octave fade `see` stays where it is. `marks.fresh` takes the factor too.
- **Rims wander** (`craterOutline` / `trCraterOutline`: the radius times 1 plus 4 to 10% of the second and third harmonics): the pixel width is taken from the mean radius times `1 + CRATER_WANDER[1]`, or from the outline at the point.
- **The shader's twin:** `trCraters(cell, fr, up, seed, density, scale, see, inout hp, rp, wp, out rk, out wk, inout fresh)`. The shader against the CPU: `node src/astra/tests/landforms-gpu.mjs`, held under 5 cm.

The ice and rock lane reviews the pull request and does not reshape the loop under it.

## C. Straight seams at 3 km over Kora: not seen at this pose

The terrain lead saw faint dead-straight seams at 3 km over Kora (`u1:mw:0:6`) on `main`, in the old picture too, and none in the CPU hillshade, so they would be the march's or the shading's. Drawn here: `SIZE=960x540 ONLY=from-2km FRAMES=6 node scripts/astra-cover-proof.mjs true-ground` (on #3077's branch; its old side is the flight's picture with `relief`, `dunes` and `cover`, `main`'s ground), Kora at 40° E 20° N, 2 km up, looking 0.28 rad down, software GL. **No straight seam shows** at 960 × 540. What does show is paint: long winding dark veins on a white sheet and, in the near kilometre, a dark polygonal crack net, the ice shading block's marks that `landforms` takes out once it is on at every level (the site's list on `main` does not name it yet).

Not ruled out: a seam at another place, height or sun, or one that shows only at 4K (the lead's frames). Next try, if it is seen again: its address, camera and level, so the march's step and the shading's triplanar maps (`trWeights`, `x⁶`-weighted projections that change axis along straight lines on the sphere) can be told apart by turning each off.
