# Hand-off: the black holes

The Maw and the generated universe’s black holes as places you can be pulled into and get out of: their light ray-traced close in, their pull on you and on the ships after you, the fall, and breaking free. The map’s part is the architecture entry for `src/components/universe/maw.js` and its kin in [`architecture/universe-space.md`](../architecture/universe-space.md); the Star Wars galaxy’s two, the Maw at Kessel and the Endor Gate at Endor, are the same rules at their sizes (`galaxy/holes.js`, in [`architecture/galaxy.md`](../architecture/galaxy.md)). Today the Maw is supermassive (a shadow 180 across its radius, its disk out to 2160), traced from 60 shadows in, roaming slowly round the home sun (`deep.js`’s `mawAt`) and tearing up the generated worlds it passes over (`mawEats.js`).

## The designs

- [`decisions/2026-12-03-every-black-hole-pulls.md`](../decisions/2026-12-03-every-black-hole-pulls.md): every black hole pulls and swallows by the Maw’s rules at its own size.
- [`decisions/2026-12-08-the-maw-is-traced.md`](../decisions/2026-12-08-the-maw-is-traced.md): the trace, the supermassive Maw, the drive’s mark, the hunters pulled, breaking free.
- [`decisions/2026-12-09-the-galaxys-black-holes-are-the-maps.md`](../decisions/2026-12-09-the-galaxys-black-holes-are-the-maps.md): the galaxy’s black holes by the map’s rules, through `universe/shared/holes.js`.

## Landed

What has landed here is recorded in [`landed/black-holes.md`](landed/black-holes.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **What the Maw eats, what’s left** (the owner’s ask, 2026-12-08; it roams and eats generated worlds since 2026-12-13, “The Maw eats worlds” in [the record](landed/black-holes.md)). It tears up the stars, planets and moons, the things, rogues, wonders and gargantuans its path crosses (`mawEats.js`, through the expanse’s `disturb`), but not a station or a nebula’s cloud. On the nav map what it tears up is one part of space since 2026-12-14, its wake, and a torn place is found by name (“The Maw’s wake on the nav map” in [the record](landed/black-holes.md), [the decision](../decisions/2026-12-14-the-maws-wake-is-one-name.md), the owner’s Q9). By the aim too since then: with the nose on where a torn star was, the sky names it torn up and when it re-forms, and J and the Jump button have nothing to go to (“The aim names what the Maw has torn up” in the record). Left: a torn star far enough off to be the sky’s own light (`sky/stars.js`, `mapSky.targets()`) is still aimed at and named as any star, since the sky book has no gone filter; that is the sky’s part. A thing goes whole or not at all, by where its middle is: a field of rocks or a gargantuan only grazed by the tear stays whole. A planet or moon near you breaks apart as the tear reaches it, as a world the planet powers shatter does, and swells back as the wake leaves it (`mawEats.js`’s `tears`, `cataclysm/play.js`’s `tear`, `near.js`’s `FORM`); since 2026-12-14 a star near you goes in a star’s gold flash, named, and swells back over the same `FORM`, and a thing, a rogue, a wonder or a gargantuan breaks up as a world does, unnamed, and is just there again as the wake leaves it (“A star or a thing the Maw tears up is seen to go” in the record). What’s first seen already torn shows nothing. A core world only grazed, its tide and a shake, never eaten: its path keeps clear of every hand-made place today, so none is grazed. The traffic lanes laid round it do not follow it (a lane lives a minute).
- **Seen only in the container’s software renderer**: the trace’s cost on a real GPU at each tier (`TRACE.steps`, `TRACE_PACE`), and how the photon ring and the disk’s lanes read at full resolution. Measure a frame close in at high and low before the roaming work adds to it.
- **A cusp at either side of the shadow**, seen from near the disk’s plane: the disk’s inner edge, bent, comes to a thin point there. Softened (`holeLens.js`’s `edges` runs in past the last stable orbit), not gone.
- **The galaxy’s Maw is one hole**, not the cluster the atlas calls it. (A jump fired in a galaxy hole’s grip strains against it as the map’s does since 2026-12-13, “The galaxy plays the strain” in [the record](landed/black-holes.md).)

## Checks

- `npx vitest run src/components/universe/holeTrace.test.js src/components/universe/maw.test.js src/components/universe/wellFall.test.js src/components/universe/escape.test.js src/components/universe/hunterWells.test.js src/components/universe/post.test.js src/components/universe/blackHole.test.js`: the trace’s light paths, the wells, the fall, breaking free, the hunters taken, the pass in the chain, the meshes’ fade.
- `npx vitest run src/components/universe/ship.test.js src/components/universe/landmarks.test.js src/components/universe/waypoints.test.js src/components/expanse/shared/links.test.js`: the autopilot to the Maw and back in time, its landmark inside the far plane, the far fights’ nodes and the links held.
- `npx vitest run src/components/galaxy/holes.test.js src/components/galaxy/holeFlight.test.js src/components/galaxy/holeDraw.test.js src/components/galaxy/space.test.js src/components/galaxy/lines.test.js`: the galaxy’s two placed and clear, pulling and falling by the map’s rules, drawn and traced, the drive’s edge, the crews’ words.
- `cd proofs && lake build` (`proofs/Proofs/Fall.lean`): the fall’s watch, `maw.js`’s `fallWatch`, starts at the witness, only ever closes and never jumps.
- Moving the worlds’ clock on for a check (`window.__universe().worldsBy(seconds)`): step it, don’t leap. `mawEats.js` forgets what it hasn’t seen for a minute of that clock, so one leap of half an hour makes every star and world a first sight, which tells of no tear; 30 s at a time, a frame or so apart, does (the tear’s evidence, `evidence/maw-wake/README.md`).
- In a browser: `window.__universe().pose('maw')`, then `window.__universeDebug.teleport(x, y, z, heading, pitch)` round it (its shadow’s radius 180): the shadow ringed, no edge, no orange wall; `window.__universeDebug.post.composer.passes[1]` is the trace’s pass.

## The owner’s rules

- 2026-12-08: “Fix the black hole maw … it needs to be bigger and more improved. Like supermassive black hole.” “There’s a clear edge where the horizon is, it’s like a bug.” Close in, it must not look “messed up … with the light”.
- 2026-12-08: escaping it, “depending on where you are the animation is different and how you jump”, “amazing and smooth”.
- 2026-12-08: “Make it so the maw and stuff also affects the enemy ai ships if we take them there and they can get sucked in.”
- 2026-12-09: “make sure that the physics of blakc holes etc are the same in star wars universe they should share the underlying things star wars should just be more star wars and same with rick and morty.”
- 2026-12-08, on black holes moving and eating worlds: core worlds “if only you can figure out how to do it cool and make it make sense like if it’s a orbit or moves very slowly”, generated ones otherwise; “the Maw roams too”; in its own pull request, after this one.
