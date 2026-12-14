# Hand-off: the sea

A lane of the photoreal push: the water on a generated planet, in flight and on foot (`src/components/expanse/flight/ocean/`, with `water.js`, `liquidSurface.js`, `liquidContact.js`, `waveMap.js` and `shore.js` beside it). Its rules are on `main` (the spectrum, the sea state, the tide, the currents, the table of levels); nothing is drawn from them yet, so the sea a visitor sees is still the old tile.

## The designs

- `specs/2026-12-14-the-spectral-sea-design.md`: what was asked, what Astra does, the six parts and their order.
- `../decisions/2026-12-14-the-universe-is-photoreal.md`: the push this is a lane of.
- `../architecture/universe-flight.md`, the entry for `src/components/expanse/flight/ocean/`: which file owns what.

## Landed

What has landed here is recorded in [`landed/ocean.md`](landed/ocean.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **The sea drawn** (the design’s part 2). The three wave tiles drawn each frame, the grid displaced near the eye, foam that persists, on every level. The renderer comes from the sheet’s `onBeforeRender`; `module.js` is not to be changed while #2450, #2455 and #2438 are open.
- **Light** (part 3). The sky lane (`sky.js`, `astraAir.js`, the weather) was asked how the sea should read the sky for its reflection, and the wind as a bearing and a speed; until it answers, the wind’s bearing is the basin’s own.
- **Shallows and shore** (part 4), **lakes and rivers** (part 5), **wakes, rain rings and spray** (part 6). The walker’s wake needs the walker’s place, which `water.place` is not yet given.
- **A real chip.** Nothing here has been timed on one. Low on an M-series laptop and a tablet, and Ultra’s 1024-texel tiles on a desktop card, are the owner’s to run.

## Checks

- `npx vitest run src/components/expanse/flight/ocean`: the rules.
- `cd proofs && lake build`: the proofs, `Proofs/Ocean.lean` among them.

## The owner’s rules

- 2026-12-14: “fix all of those gaps so it matches astra and goes beyond. Astra is baseline we want it tobe even better ventually”.
- 2026-12-14: “Give low everything too just make it work … just increase performance or lower draw distance etc”: every level draws the same sea, smaller and nearer, never a feature missing or faked.
