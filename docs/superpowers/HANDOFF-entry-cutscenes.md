# Hand-off: the entry cutscenes

The way into a world from the universe map, played as a short film with the visitor’s own ship flying in it while the world builds behind it. Each world gets its own, with a choice part-way that changes what you see. The page’s side is `src/components/cutscene/` and the worker’s side is `src/runtime/cutscene/`; how they work is [the map’s part](../architecture/cutscenes.md). Since 2026-12-11 Hogwarts’ dive plays: flown into its air, or entered from the map, the ship dives through the cloud over the moor, takes the towers or the water, holds over the lake while the world builds, and ends on the arrival’s first shot (a first visit) or the lawn (a later one). Every other world, and every crash, still comes in under the way cover.

## The designs

- [`superpowers/specs/2026-12-10-entry-cutscenes-design.md`](specs/2026-12-10-entry-cutscenes-design.md): the scene’s shape, the thread, the shots, the downloading ahead, the choices, the clock, the films and Hogwarts’ dive; phase 0’s findings and what was built otherwise are at its end.
- [`decisions/2026-12-11-a-world-is-entered-on-film-with-your-own-ship.md`](../decisions/2026-12-11-a-world-is-entered-on-film-with-your-own-ship.md): the film from the world’s own engine, the ship drawn live over it in a worker, and the way cover wherever a scene can’t play.
- [`decisions/2026-12-10-the-way-down-goes-on-into-the-world.md`](../decisions/2026-12-10-the-way-down-goes-on-into-the-world.md): the way cover the scenes take over from, and fall back to.

## Landed

What has landed here is recorded in [`landed/entry-cutscenes.md`](landed/entry-cutscenes.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Hogwarts’ crash** (phase 1b, the design’s §8 and §10). Flown into Hogwarts at the boost, `crashInto()` still takes the way cover. The crash is a second way in the script (`ways.crash`): its own first clip, the ship hitting hard and tumbling, the same hold and outros, and `crashInto()` calling `cutsceneWay` as `go()` does. Its films come from `scripts/cutscene-film.mjs`, as the dive’s did. The way cover’s card stays the fallback.
- **Middle-earth** (phase 2). Its own shots and films. The Red Book’s page has its own veil, so its scene ends on the book’s opening frame. It needs a film hook like Hogwarts’ (`hogwarts/devFilm.js`: settle, light, puffs, bare) and a cue if its opening moves.
- **The rest, one at a time**, the longest wait first: Cybertron, Albuquerque, C-137, Dead Man’s Tide, the Avengers’ compound, then the small ones (the music planet, Scranton, Earth, Invincible, Dot Matrix). Each is a script under `cutscene/worlds/<world>/` (its row in `worlds/scripts.js`, its first-visit rule in `worlds/index.js`), its shots in its own frame, a film hook and its films. A world whose page draws in under a second (Invincible, Dot Matrix) may be better left to the way cover; ask the owner.
- **A reading on a real chip and a supported tablet.** Everything here was measured in software GL (`evidence/entry-cutscenes/README.md`). Run `node scripts/cutscene-check.mjs` on a machine with a graphics chip, and by touch on a tablet, and write the worker’s frame times beside these. Watch for the film stalling while Hogwarts sends its pictures: the graphics process is shared.
- **The films to the bucket**, once the R2 keys are here (`docs/stack/assets-pipeline.md`). Until then they are committed under `public/films/cutscenes/`, and `WORLD_MB` counts them.
- **The X-wing’s own model in the film.** `xwing.glb` is not in this checkout, so the scene was seen with the Falcon and the cruiser only.
- **The colour a press from afar opens on.** Flown into the air, the scene opens on the cloud’s colour and the film’s first frame is that cloud. Entered from the panel or the nav map, the map washes out in the planet’s palette (Hogwarts’ dark green), and the film fades in over it in 300 ms. Look at it on a real chip; if it jars, open those on the script’s `colour`.

## Checks

- `npx vitest run src/components/cutscene src/runtime/cutscene src/lib/cutscene src/lib/pageAhead.test.js src/lib/canvas.test.js src/components/universe/shipDress.test.js`: the store, the overlay’s controller, what is fetched ahead, the way in, can.js, the worker and its film, stage and loop, the clock, the shots, the Annex B reader and Hogwarts’ script.
- `npx vitest run src/components/hogwarts/world/arrival.test.js src/components/hogwarts/arrivalLater.test.js src/components/hogwarts/rules/cue.test.js src/components/jumps/wayCover.test.js`: the arrival held and released, the cue’s pacing, the way cover over a world already there.
- `cd proofs && lake build` (`proofs/Proofs/Cutscene.lean`): the clock’s three theorems.
- `OUT=lab/cutscene-check node scripts/cutscene-check.mjs [--tablet] [--later] [--ship cruiser]`, on the dev server: flown into Hogwarts’ air, the overlay, the card, the choice taken, the page under it, the hold, the dissolve onto the arrival or the lawn, no console error; the worker’s frame times and the main thread’s longest task.
- `node scripts/cutscene-film.mjs hogwarts [--clip <id>] [--frames a-b]`: the films, drawn from the world itself (about an hour in software GL).

## The owner’s rules

- 2026-12-10: “Make themed loading screens instead of basic ones or more natural cutscenes of the ships going in … It would load in the background like if we crash then the animation would show the ship crashing really hard into the planet and smooth from the universe and fly would show fly and in the background it would load the world while the animation is going. It would be flawless and flow without lag etc and would be unique to each world”.
- 2026-12-10, asked: choices at key moments; Hogwarts first, then Middle-earth, then the rest; the full scene every visit, Skip only once the world is ready; the middle way between a film and drawing everything live.
- 2026-12-11: “This is the work and needs it for every world show me how the hogwarts looks like first”.
