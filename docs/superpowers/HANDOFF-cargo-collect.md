# Hand-off: gathering cargo with the ship

Gathering cargo with the ship on the universe map, lane `claude/cargo-collect` (2026-12-05 on): mining, salvage and a kill’s drop break loose as pieces gathered with the ship (`cargo/`); what landed is in [the record](landed/universe.md). It split from [the universe’s hand-off](HANDOFF-universe.md) on 2026-12-14, when that page passed one read; the universe’s rules and checks hold here too.

## The designs

- [The evidence](evidence/cargo-collect/README.md): every round’s pictures and numbers, taken by `scripts/cargo-check.mjs`.
- [Mining is paced by the ship’s tier](../decisions/2026-12-13-mining-paced-by-the-ships-tier.md): J to fields, the rich-only pace at Mk I–III, a lone rock’s presses.
- [The menu in every world](specs/2026-12-06-menu-in-every-world-design.md): the Cargo tab the hold is read from.

## Landed

What has landed here is recorded in [`landed/universe.md`](landed/universe.md), with the universe’s, an entry a change, the newest at its end: search it for `cargo/` or “cargo” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- Not yet seen on a real chip: the glints’ size and the beams’ colour under the bloom, and the stone’s layers. The sounds of gathering are only counted in the check, which runs muted: listen to them on a real machine.
- A meteor, a field rock and a lone rock now meet the ship and its bolts where they’re drawn (`meteors.js`’s `meetsRock`, `cargo/rockShape.js`, since 2026-12-14); E still mines a field rock at its 0.9 ball (`cargo/rocks.js`’s `BODY`), as before. A meteor’s test is radial: the outermost face along the line from its middle, so a pocket along that line counts as rock (none on the stone; 8 lines of 8,192 on Meshy’s asteroid, 0.064 of a size at the deepest).
- The guns’ hit test against the rocks is every bolt against every rock round the ship, a frame (`cargo/rocks.js`’s `rayHit` over `cargo/index.js`’s `look`): in a node bench of 60 bolts a frame among 520 rocks (a field at the ultra tier’s 240, a shard field, 40 lone rocks) it costs 0.31 to 0.39 ms a frame on main, before the narrow test (which adds 0.04 to 0.07). Over the 0.3 a frame the cargo lane holds itself to: a grid of the rocks by cell, or the bolt’s segment against each field’s bounds first, would take it down. A real fight is lighter (the trigger held in a field, about 6 bolts in flight: 0.2 ms a frame, `cargo-check.mjs --only shots`).
- At mid, the Meshy model in, the guns’ hit test took 0.221 ms a frame against main’s 0.158 (71 frames each), but the narrow test’s own time is 0.037 of it: about 0.03 ms a frame is not accounted for. It may be run-to-run noise in software GL, or the rock list’s refresh (`cargo/index.js`’s `look`, every half second while firing, now reading the drawn geometry). To be looked at in the meteors’ work, when both share the frame.
- A lone rock’s and an ice shard’s drawing is inside its solid (`expanse/scene/nearThings.js`’s `withinSolid`), and the ship meets it, and a course parks off it, at the face it’s drawn with (`expanse/shared/loneShape.js`; since 2026-12-14): E’s reach is still from its middle, the ship now nearer it. The face is read off the rock’s turn on the shared clock, as it’s drawn: a change to how a lone rock is turned or shaped goes through `loneShape.js`, or the solid and the drawing part.
- The stone’s layers (`rock.js`’s `ROCK_STONE`) are GLSL only: `rockNodes.js`, the node twin, draws the pits alone, as it already did without the cracks and grit, so FL4’s port takes them with the rest. The low tier’s stone is its facets and the grain on its corners, no shader.
- A mined-out moon’s workings shed at the struck rig or hulk, carrying the moon’s spin (`cargo/rigs.js`); the band’s dust is laid in the moon’s ring of tailings, and reads as dust by parallax (near motes soft blobs that slide past and trail at speed); seen in software GL only, so its size and trail want a look on a real chip.
- The hull wears banded cargo pods from the hold’s Mk III (`ships/looks.js`’s `SHOWS_FROM`, `shipModelsCore.js`’s `outfit`, since 2026-11-19); below that the HUD’s gauge stands for them.
- An asteroid field’s ore grade (`market/yields.js`’s `gradeOf`) is in E’s prompt, the scan’s readout (a rich one with a course of its own, a lean one by its name alone) and, once scanned, a rich field’s tag in flight and its gold mark on the nav map. The scan lists the lattice’s lone rocks and ice shards too, among the nearest 64 to the ship, a rich rock with its course and its mark on the nav map, kept in the record for the 64 sectors last marked (`explore/scan.js`’s `loneOre`, `explore/record.js`’s `markRock` and `LONE_KEEP`, since 2026-12-14); a lean one and an ice shard are not recorded.
- `runtime/saves.js`: a failed write (storage full) is swallowed with no log; the last save that landed stays.
- Mining is paced by tier ([the decision](../decisions/2026-12-13-mining-paced-by-the-ships-tier.md)); J to fields (`state.jumpToFields`) stays off, rich-only past 3× at Mk I–III; an ice field has none (its cometwater is the ice area’s alone), and a lone rock of the lattice is graded as a field by its own id. A lone rock or ice shard gives 2 presses a visit (`things/rules.js`’s `LONE_CAP`), down from 5, found by the scan or by eye: parked in E’s reach, it would pass 3× the rest at Mk I–III at 3; one constant, reversible.
- A planet’s harvest from orbit and a cache opened still go straight into the hold (`market/harvest.js`, `events/playSignals.js`’s `stowCache`): from orbit there is nothing to fly through. A chip on a rock is kept for the visit, not across a reload, and clears when its rock’s rest ends (`cargo/heal.js`). Scavenger’s pickups on foot (“One arsenal on foot” in [the universe’s hand-off](HANDOFF-universe.md)) are not these.

## Checks

- `node scripts/cargo-check.mjs` (headless software GL; `--quality` for the tier, `--only <step>` for one step): a rock mined, the spill drawn in to the hold and the gauge, the draw calls and frame time; its steps in `scripts/cargo-check-steps.mjs` (the nav map’s rich fields, a moon’s workings, the lone rocks, the ring’s dust by `scripts/cargo-check-dust.mjs`), `scripts/cargo-check-park.mjs` (the camera outside what it parks by) and `scripts/cargo-check-heal.mjs` (chips cleared at a rock’s rest’s end).
- `npx vitest run src/components/universe/cargo`: the pieces, their drift, the tractor, the gauge, the rigs, the rich fields, the chips’ heal.

## The owner’s rules

- The universe’s hold here ([its hand-off](HANDOFF-universe.md), “The owner’s rules”): nothing a visitor can do is lost, pure first, a changed picture is on purpose with its before shots, draw calls no higher at any checked route.
