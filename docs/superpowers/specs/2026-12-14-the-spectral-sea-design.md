# The spectral sea: a generated planet’s water, to Astra’s and past it

2026-12-14. One lane of the photoreal push ([the decision](../../decisions/2026-12-14-the-universe-is-photoreal.md)).

## What was asked

The owner, of the gaps between the site and his other repository, Astra (`tilakpatell/astra-universe`): “fix all of those gaps so it matches astra and goes beyond. Astra is baseline we want it tobe even better ventually”. Of the lighter levels: “Give low everything too just make it work … just increase performance or lower draw distance etc”. His list for realism includes “Weather and wet-surface reflections”.

## What is there today, read from the code

- `src/components/expanse/flight/waveMap.js` is one 256 × 256 tile of 24 baked sines, made once a page. It never changes with the wind.
- `water.js` gives Low and a touch screen no waves at all, and Mid a normal map only. `liquidSurface.js` (High and Ultra) displaces three sine swells within 295 m of the hull, reads `seadetail.webp`, and reflects a flat blend of two sky colours, added as emissive light.
- No tide, no current, no caustics, no wake, no rain on the water.
- Astra (`src/ocean.js`, read at a9405ee) draws two wave tiles each frame, a 240 m sea and a 24 m chop, each the sum of 64 waves on a whole-cycle lattice, each with a second target so foam persists; the waves are re-weighted to the local wind without moving a phase; two long trains carry past the tiles; `currents.js` gives gyres, `tides.js` a degree-two tide, `seas.js` the sea state from wind, fetch and depth.

## The design, by part

1. **The rules** (`src/components/expanse/flight/ocean/`, pure and tested, proved in `proofs/Proofs/Ocean.lean`). `spectrum.js`: Astra’s lattice and weighting, with a third, 960 m cascade for the swell. `seaState.js`: Astra’s sea state, and a planet’s own from its spec and its weather. `tides.js`: the level from the planet’s star and moons. `currents.js`: the gyres, asked for one place. `levels.js`: what each level draws.
2. **The sea drawn.** The three tiles drawn each frame into float targets (height, slope, foam that persists), a grid that doubles outward displaced near the eye, slopes alone beyond it, the two long trains to the horizon. The renderer is taken in the sheet’s `onBeforeRender`, so the flight’s module is not changed.
3. **Light.** A physical material under the scene’s own sun and sky: roughness from the slope variance the pixel cannot resolve (the sun’s glitter), the sky reflected from the sky lane’s own, all scene-linear, no tone map here.
4. **Shallows and shore.** Colour by the depth of water looked through, the bed refracted, caustics on it, waves that shoal and break along the bed’s own contours at H/d = 0.78, the tide moving the waterline.
5. **Lakes and rivers.** The same spectrum at a lake’s fetch; a river’s flow from the drainage.
6. **Past Astra.** A wake behind the ship and the walker, rain rings, spray.

Every level draws all of it. `levels.js` is the only place a level differs: Low 128-texel tiles and 150 m of displaced water, Mid 256 and 400 m, High 512 and 1.2 km, Ultra 1024 and 2.5 km.

## Tested, and checked

Each rule file has its test beside it; the bounds that are maths are in `proofs/Proofs/Ocean.lean`. What is drawn is shot before and after on High and on Low (open sea at noon and at sunset, a shore, a lake; from the ground and from low flight) into `docs/superpowers/evidence/ocean/`, with `renderer.info`’s counts. The session’s machine has no graphics chip: its frame times are software-drawn and say only which of two pictures costs more.

## Not in scope

Lava and swamp keep their looks. Icebergs are the ice lane’s; the sky, the air and the weather are the sky lane’s, read here and not changed. The hand-made worlds’ water is not touched.
