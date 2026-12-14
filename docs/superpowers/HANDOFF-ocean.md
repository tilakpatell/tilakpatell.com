# Hand-off: the sea

A lane of the photoreal push: the water on a generated planet, in flight and on foot (`src/components/expanse/flight/ocean/`, with `water.js`, `liquidSurface.js`, `liquidContact.js`, `waveMap.js` and `shore.js` beside it). Its rules are on `main` (#2473). The sea drawn from them (wave tiles, the displaced sheet, foam) is written and runs on Low, Mid and High in a browser, but it is **held on the branch `claude/photoreal-ocean` and not merged**: on 2026-12-14 the owner asked that generated planets be Astra’s exactly first, and a route study proposes that Astra’s own renderer draw them, which would leave this sea for the authored worlds. Read “Held” before building on it.

## The designs

- `specs/2026-12-14-the-spectral-sea-design.md`: what was asked, what Astra does, the six parts and their order.
- `../decisions/2026-12-14-the-universe-is-photoreal.md`: the push this is a lane of.
- `../architecture/universe-flight.md`, the entry for `src/components/expanse/flight/ocean/`: which file owns what.

## Landed

What has landed here is recorded in [`landed/ocean.md`](landed/ocean.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Held

- **The sea drawn** (the design’s part 2) is on the branch, not on `main`. It differs from Astra in ways the owner’s “exactly for baseline” does not allow on a generated planet unless shown better: a third, 960 m cascade (Astra has two, `ocean.js:80`); a breaking threshold set from the wind’s measured whitecap cover (Astra’s is `.443 − .194 × breaking`, `ocean.js:113`); a fit for grazing reflectance; a second, far reading of the sea tile; the weather’s wind read as a gale at most. If the sea goes to the authored worlds instead, cut it back to Astra’s two cascades and numbers first.
- **The route.** `docs/superpowers/evidence/studies-partial/ROUTE-VERDICT.txt` on branch `claude/wizardly-heisenberg-pmemhp`: Astra’s renderer draws a generated planet, and the oceans become a parity check (its pull request 10). Not yet the owner’s decision.

## Left

- **Three seas side by side.** The owner’s answer on the route (2026-12-14) was “Whatever looks visually best”, so the held sea is a candidate on generated planets and is judged by eye against today’s and Astra’s own. Add an Astra leg to `scripts/flight-sea-shot.mjs` once the orbit lane’s method is on a branch (`scripts/orbit-planet-astra-side.mjs`, `claude/orbit-planet-astra-parity`), Each difference from Astra is a switch (`ocean/switches.js`: `?sea=astra` sets them all to Astra’s; the third cascade, the wind-set breaking threshold, the mean Fresnel); a new difference gets its switch with it. `scripts/flight-sea-astra.mjs` shoots Astra’s own sea from the bundled page.
- **The authored worlds’ seas and lakes, first when the owner opens them.** Scarif’s sea, Sorgan’s and Scranton’s lakes and the rest of the fifty still draw a plain flat sheet on every level (`water.js` keeps them “as they were”), and Astra’s renderer will never draw them. The spectral sea needs only `createWater`’s rule widened to take them. Not begun: “Dont do custom planets yet” (the owner, 2026-12-14) covers authored worlds.
- **What the pictures show is still wrong** in the held sea: troughs tinted maroon by the look’s shade colour (the sea is still lit as a Lambert surface; `main`’s is too); a patch of clear water round the hull where the 128 m contact chart ends; no shore foam on Low (`shore.js` still refuses Low and touch); waves that do not lie down in the shallows (the vertices do not read the depth); a storm’s sea reflecting a sky as dark as itself (the sky’s two colours, not the sky lane’s own).
- **The site’s weather wind over water** runs 30 to 36 m/s on an ordinary wet day (`astraClimate.js`’s `wind`, kept as a share of 33 m/s by `weathering.js`). `seaState.js`’s `windAtSea` reads that share as 22 m/s at most. Agree the wind with the sky lane before trusting a sea state.
- **Light** (part 3), **shallows and shore** (part 4), **lakes and rivers** (part 5), **wakes, rain rings and spray** (part 6): not begun. The lakes are on the fifty’s worlds (Sorgan, Scranton), which keep a plain sheet.
- **A real chip.** Nothing here has been timed on one. The tiles’ cost in software GL: about 0.65 s a frame more at Mid’s 256 texels, nothing measurable at Low’s 128 every other frame.

## Checks

- `npx vitest run src/components/expanse/flight/ocean src/components/expanse/flight/water.test.js`: the rules and the wiring.
- `OUT=lab/sea QUALITY=low node scripts/flight-sea-shot.mjs e:2,3:7:0@noon e:2,3:7:0@dusk`, through `npx vite --port 5188`: the open sea from a walker’s eye and from low flight; `VIEWS=shore-eye,shore-low … e:2,3:7:0@noon@beach` finds a beach first. Restart the dev server after an edit: its watcher misses them in a container.
- `cd proofs && lake build`: the proofs, `Proofs/Ocean.lean` among them.

## The owner’s rules

- 2026-12-14: “fix all of those gaps so it matches astra and goes beyond. Astra is baseline we want it tobe even better ventually”.
- 2026-12-14: “Give low everything too just make it work … just increase performance or lower draw distance etc”: every level draws the same sea, smaller and nearer, never a feature missing or faked.
- 2026-12-14, later: “the generated planets 1:1 to astra first then we will differentiate”; “make everything on astra level for the worlds (EXACTLY FOR BASELINE unless its better)”. Astra at a9405ee is the baseline; anything past it waits.
