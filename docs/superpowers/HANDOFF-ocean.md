# Hand-off: the sea

A lane of the photoreal push: the water the site itself draws, in flight and on foot (`src/components/expanse/flight/ocean/`, with `water.js`, `liquidSurface.js`, `liquidContact.js`, `waveMap.js` and `shore.js` beside it). Every sea and lake, an authored world’s and a generated planet’s, is the spectral sea: wave tiles drawn each frame from its own wind, a sheet lifted by them near the eye, foam that lingers, on every level. Generated planets are to be drawn by Astra’s own renderer in time (the orchestrator, 2026-12-14), so this sea’s lasting home is the authored worlds; Astra’s own sea at the same sun and wind is the mark it is held against.

## The designs

- `specs/2026-12-14-the-spectral-sea-design.md`: what was asked, what Astra does, the six parts and their order.
- `../decisions/2026-12-14-the-universe-is-photoreal.md`: the push this is a lane of.
- `../architecture/universe-flight.md`, the entry for `src/components/expanse/flight/ocean/`: which file owns what.

## Landed

What has landed here is recorded in [`landed/ocean.md`](landed/ocean.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Astra’s light.** Beside Astra’s own sea (`evidence/ocean/astra-noon-open-eye.jpg`) this one is flatter and bluer: it lacks the green light through a crest from behind (`ocean.js:389-392, 434`), the foam’s fine lace and threads (`:368-388`) and the body colour’s depth (`:396-409`). Port those terms as they are, with file and line, behind a switch. Each difference from Astra is a switch (`ocean/switches.js`: `?sea=astra` sets them all to Astra’s); a new difference gets its switch with it. `scripts/flight-sea-astra.mjs` shoots Astra’s own sea from the bundled page.
- **The sky in the reflection** is still two colours. Reflect what `src/lib/three/atmosphere.js` gives for the direction (the orchestrator’s ruling), or the scene’s environment cube; the star field lane offers a `skyRadiance` chunk from `sky/astraBandShader.js` if a sharper one is wanted.
- **Not this lane’s any more** (the Astra-side sea lane’s, 2026-12-14): choppy displacement, FFT cascades, tides moving the waterline, river current.
- **Still wrong in the pictures**: a storm’s sea reflecting a sky as dark as itself; past the far bed chart’s 200 m the shallows end (a beach seen from further out is deep blue to the sand).
- **The site’s weather wind over water** runs 30 to 36 m/s on an ordinary wet day (`astraClimate.js`’s `wind`, kept as a share of 33 m/s by `weathering.js`). `seaState.js`’s `windAtSea` reads that share as 22 m/s at most. Agree the wind with the sky lane before trusting a sea state.
- **A real chip.** Nothing here has been timed on one. The tiles’ cost in software GL: about 0.65 s a frame more at Mid’s 256 texels, nothing measurable at Low’s 128 every other frame.

## Checks

- `npx vitest run src/components/expanse/flight/ocean src/components/expanse/flight/water.test.js`: the rules and the wiring.
- `OUT=lab/sea QUALITY=low node scripts/flight-sea-shot.mjs e:2,3:7:0@noon e:2,3:7:0@dusk`, through `npx vite --port 5188`: the open sea from a walker’s eye and from low flight; `VIEWS=shore-eye,shore-low … e:2,3:7:0@noon@beach` finds a beach first. Restart the dev server after an edit: its watcher misses them in a container. `WEATHER_T=<s>` puts the flight’s weather clock there and holds it for each shot, so a pair from two pages meets one sky (both pages need `__FLIGHT__.weather`).
- `cd proofs && lake build`: the proofs, `Proofs/Ocean.lean` among them.

## The owner’s rules

- 2026-12-14: “fix all of those gaps so it matches astra and goes beyond. Astra is baseline we want it tobe even better ventually”.
- 2026-12-14: “Give low everything too just make it work … just increase performance or lower draw distance etc”: every level draws the same sea, smaller and nearer, never a feature missing or faked.
- 2026-12-14, later: “the generated planets 1:1 to astra first then we will differentiate”; “make everything on astra level for the worlds (EXACTLY FOR BASELINE unless its better)”. Astra at a9405ee is the baseline; anything past it waits.
