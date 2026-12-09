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
