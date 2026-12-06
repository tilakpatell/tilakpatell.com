# The universe map at 60 frames a second: the evidence

`claude/focused-edison-064ekw`, 2026-12-06, the owner’s “regardless of bots or spawning from one place to another or jumping it never goes below 60fps scaled with the quality and the system”. The before is `main` at `77a7e282`.

## How it was measured

`node scripts/perf-probe.mjs universeStress` flies the map at its busiest, a phase each: `settle` and `cruise`; `bots`, three packs of six hunters on the ship with the director’s battle, meteors and escort called, the guns held; `jump`, a hyperspace jump to Ember, and `arrive:ember`; `teleport`, the ship put 61,000 east into the Expanse; `respawn`, a death and the ship back, and `after`. Each row gives the frame times’ spread, the hitches (frames over 50 and 100 ms) and what the worst frames waited on: shaders linked, pictures uploaded, buffers sent. `PROFILE=keep` writes each phase’s CPU profile beside the report.

In the cloud container the browser draws in software (SwiftShader), a few frames a second at 1280 × 800, so its frame times say how fast the CPU rasterises, not what a real chip does. What it does tell is the page’s own main-thread work, by function, from the profiles: the runs here are at 480 × 300 (`CAP=on VIEW=480x300@1 QUALITY=high PROFILE=keep`), where the rasteriser’s share is small. On the owner’s M3 Pro, `node scripts/perf-probe.mjs universeStress` with no settings drives Chrome on Metal, uncapped, at 1470 × 956 on a retina screen: the real frame times.

## The main thread, before

Busy main-thread time a frame, from the profiles (software GL, the container’s CPU; a fast laptop is roughly two to three times quicker):

| phase | frames | busy ms a frame | the places round the ship (`scenePlaces.update`) | of it, `placesAround` | of that, the companions’ hash |
| --- | --- | --- | --- | --- | --- |
| bots | 247 | 10.5 | 2.6 | 1.6 | 1.0 |
| respawn | 139 | 13.8 | 6.5 | 4.5 | 2.8 |

The hunters themselves were small (0.13 ms a frame for eighteen of them). `placesAround` runs every quarter second, so its cost lands as a spike every fifteenth frame at 60, not spread.

## What changed, and what it measured

| the change | measured |
| --- | --- |
| whether a system’s seed draws a companion is kept on the system (`expanse/gen/companions.js`), not hashed again on every list: 27 sectors hold about 6,900 systems, past any count a seed-keyed memo could hold | `placesAround` in Node, 27 sectors loaded: 11.5 → 5.3 ms a call; `aimStars` 3.5 → 1.6 ms |
| distances in the per-frame loops (`places/`, `aim.js`) by square roots, not `Math.hypot`; the stations far off told by their squares before any root | in the same runs |
