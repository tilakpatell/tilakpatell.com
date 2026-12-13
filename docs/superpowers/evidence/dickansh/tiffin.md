# Dickansh’s world: the Tiffin House’s cost

What the Tiffin House draws, in its hall and at a station, before and after the pass of 2026-12-09 (walled in, one lamp, a day compiled as it starts). Software GL (SwiftShader) in the container: counts and programs, not frame times.

## How it was measured

```
node scripts/dickansh-cost.mjs --tiers low,mid,high --places tiffin-hall,tiffin-station
```

`tiffin-hall` walks into the hall (`party.walk(true, { x: 28.5, z: 76.5 })`, the camera behind you, toward the pass) and waits for the house’s life to load; `tiffin-station` starts a day as the Owner and opens the tawa’s close-up. `main` at `6e871be4` is `cost-tiffin-before.json` (low, mid and high); the branch, low and mid, is `cost-tiffin-after.json`. High drew the same as mid at both places before (423 and 108 draws), so it was not run again.

## Before and after

| place | draws | triangles | programs |
| --- | --- | --- | --- |
| hall, low | 308 → 260 | 814k → 469k | 184 → 180 |
| hall, mid | 418 → 348 | 1,459k → 608k | 214 → 206 |
| tawa, low | 69 → 69 | 92k → 92k | 217 → 195 |
| tawa, mid | 108 → 108 | 151k → 151k | 252 → 223 |

In the hall half the draws and two thirds of the triangles were the party outside, behind solid walls: the crowd (433k triangles on mid), the elephants (220k), the folk and the hero. With no door or window in view (`tiffin/walled.js`’s exact test, each opening’s rectangle clipped by the frustum’s planes) they are put away; turned toward the front they are back. The pictures before and after are the same.

## The first station

A scratch check (start a day as the Owner, open the tawa, count the shader programs made in the frames after) on `mid`:

| | `main` | branch |
| --- | ---: | ---: |
| programs made opening the tawa | 34 | 2 |
| spot lights, in the hall → at the tawa | 2 → 3 | 3 → 3 |
| programs made as the day starts | 3 | 16 to 17, compiled in the background |

Each station’s bins brought their own shadow-casting lamp into the scene the first time they were lit, and a light come into the scene has every material built again. Now one lamp (`tiffin/lamp.js`) is put in the venue when it is built, before its shaders are compiled, so the lights never change after; and a day’s worktops, bins and food are compiled against the composer’s buffer as it starts.

One fault was found on the way and fixed: a shadow-casting light whose shadow map was never drawn left the whole hall unlit on `mid` (it showed the party’s sky through where the house was). The lamp’s map is drawn once as it is made.

## The pictures

The screenshots are remade by `--shots <dir>` and are not committed.

## The look pass

Round burners, domed lids, contact shadows at the open station, and the kitchen’s dry store with its Meshy rice sacks and crates of onions and tomatoes (pull request #1887). `main` at `7e595fa0` is `cost-tiffin-look-before.json`, the branch `cost-tiffin-look-after.json`, both `--tiers low,mid --places tiffin-hall,tiffin-station`:

| place | draws | triangles |
| --- | --- | --- |
| hall, low | 225 → 225 | 465k → 467k |
| hall, mid | 306 → 310 | 962k → 1,006k |
| tawa, low | 70 → 76 | 92k → 92k |
| tawa, mid | 108 → 113 | 151k → 154k |

The burners merge into the house kit’s draw, so their turned shape costs no draw. The contact shadows are a draw each, shown only at the station you’re at; shown everywhere they were 16 more draws in the hall on `low`. On `mid` the hall’s extra draws and 44k triangles are the store’s props seen through the pass (three sacks of 5,000 triangles, two heaps of 6,000, two crates); `low` keeps the old shapes, merged. The sacks and crates used to stand inside the back worktop and the gas cylinders, where nothing showed; the store is on open floor against the wall between, from the pass to the swing door, and solid to the walk.

## Left

Moved from the hand-off on 2026-12-13, as it was there: Tiffin House: only software GL has been checked. Measure hall and station draws and triangles on a real low-tier chip with `scripts/dickansh-cost.mjs --places tiffin-hall,tiffin-station` (this page). The front openings still draw the whole party: cull the instanced crowd and elephants next. Listen for gaps in the MP3 loops (trimmed by loudness, ~25 ms padding); set `loopStart` and `loopEnd` in `sfx.js` if needed. While guests wait, cooks hold their poses (`stations/kit.js` has `autoplay` for close-ups). Three guests sit eating between shifts. The lawn stall’s board still says Live dosa.
