# One shedding order

## Context

Once High and Ultra stopped scaling under load ([the decision](2026-12-14-high-and-ultra-draw-every-pixel.md)), the runtime’s level did not move on them at all: the pace was frozen, so a world’s `lowerQuality` was never called and a capable machine that ran late shed nothing and lost frames at once. The ladders that did shed each had an order of their own: the lit post chain’s (`src/lib/three/light/post.js`: bounce, reflections, rays, occlusion), the classic stage’s (`src/lib/three/stageLadder.js`: occlusion, bloom, sharpness, shadows), and a rung or two in each world.

The owner, 2026-12-14, of the capable machines: “scale it properly but it should be photorealisitc regardless”. And of the weak ones, the same day: “Give low everything too just make it work. for low and weak systems u need to make it work just increase performance or lower draw distance etc”. Low and Mid today leave out or fake a great deal ([the survey](../research/2026-12-14-what-low-and-mid-leave-out.md)).

## Decision

One order, written once as a pure table, `src/lib/shed.js` (tested). A row makes a thing lighter and never takes it away: every share it keeps is above nothing, and there is no row for a feature itself, the materials’ maps, the tone map or the light model.

- A weak device (Low and Mid) gives up, in the owner’s order: the render resolution, the draw distance, counts, the sizes of maps, steps and samples, update rates.
- A device that holds sharp (High and Ultra) never gives up its resolution, and gives up what is seen least first: steps and samples, the sizes of maps, update rates, then counts and the draw distance.

On a device that holds sharp the pace now walks its levels at a scale of 1 (`src/lib/three/pace.js`’s `steady`), so the runtime tells a world each level and the world sheds by it. `post.js`’s groups and the stage ladder’s rungs on such a device take their order from the table. The worlds whose level was also a softer picture keep their pixels there: Cybertron’s post, C-137’s stage, Middle-earth’s stage, the pages’ world.

The weak machines’ rule is written under “Photoreal” in `docs/health/RULES.md`.

## Consequences

- A capable machine that runs late sheds a level at a time, climbs back when frames come on time, and only with everything shed loses frames. It is never drawn softer.
- Still late at the last level, a card at Ultra is held at High from then on (`src/lib/detail.js`’s `strained`), as before the photoreal change.
- A calibrated step is a level to shed by, no longer a softer start.
- The ladders that exist turn a thing off at its row (a pass out of the chain, the stage’s bloom, occlusion and shadows) where the table halves it. Each is owed its lighter step; until then they break the weak machines’ rule under load, as the levels’ own rows break it at rest.
- The table’s shares are read by no ladder yet, and no weak device’s ladder reads its order: the volumes’ steps, the shadow map’s side, the counts and the reach are owed, world by world, with the survey’s list.
- Not measured on a graphics chip. Whether Low can carry every feature at any setting is not known; the rule says to measure and ask where it cannot.

## Revisit when

A frame time on a real chip shows a row costs little and reads as a loss (it moves down), a weak chip is measured unable to run a feature at any share, or a world needs a row the table lacks.
