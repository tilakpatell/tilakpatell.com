# Low’s row has every feature

## Context

The owner, 2026-12-14: “Give low everything too just make it work. for low and weak systems u need to make it work just increase performance or lower draw distance etc” (`docs/health/RULES.md`, “Photoreal”). [The survey](../research/2026-12-14-what-low-and-mid-leave-out.md) found the shared tables leaving things out before any world is asked: `src/lib/device.js`’s Low row had no multisampling, no shadows and no bloom, on the 2026-10-13 reading that Low is “the most compressed web settings”; `src/lib/budgets.js` gave Low no falling leaves. Every renderer starts from that row, so a world could not draw a shadow on Low if it wanted to.

And the same day, sharper: “I think just make it so every iteration has the same as the best but mid and low is just more performant or something but visually try’s to mimic ultra”.

## Decision

No row leaves a feature out. Low’s row has its edges smoothed (two samples), its shadows (its 512 map) and its bloom (a quarter of the glow), and 64 leaves fall there. `src/lib/video.js`’s multisampling preset on Low follows the row. Low is made to run by what the row scales: its pixel ratio of 1, its small maps, its counts, and under load `src/lib/shed.js`’s weak order.

## Consequences

- Every world that reads the row draws shadows and bloom on Low without a change of its own: the classic stages, the shared renderer, the Shipyard’s hull.
- The worlds that gate on the tier’s name rather than the row are unchanged, the universe map and the planet flight among them ([the pictures](../superpowers/evidence/one-picture/README.md): the map on Low is the same picture before and after). Each is its lane’s to open, from the survey.
- `src/lib/video.js`’s other Low and Mid rows (shadows, bounce, reflections, volumetric light, fog, flare, rays, motion blur) wait on the values the light code is gaining for them, and follow.
- A weak chip now pays for a shadow pass and a bloom it did not. What that costs on one is not measured: these containers have no graphics chip. Where a real weak chip cannot carry it, the rule says to measure and ask the owner, not to switch it off.

## Revisit when

A measured weak chip cannot hold Low with its shadows at any map size.
