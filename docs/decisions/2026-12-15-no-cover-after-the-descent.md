# No cover after the descent: the surface loads behind the dive, by a readiness contract

## Context

The owner, 2026-12-14: “the point of the animation into the planet is that on the background the world loads if there's a loading screen after that there's no point”. Since [the one-shot way down](2026-12-14-a-generated-planet-is-come-down-onto-in-one-shot.md) the flight's world was made behind the dive, but a cover still showed on a touch screen and with less motion (the route and the flight page's cloud cover, “Coming down over …”), when a handover was refused, and when the hold ran out: the dive gave up after 60 s however fast the ground was still coming (seen at High in software GL with 176 holes left), and the world's own wait handed over on a timer (8 s, at most 24 s) short of its ground.

## Decision

The way down never shows a cover. The flight's world made behind the dive keeps a readiness contract, `src/lib/land/flight/readiness.js`: its prepare resolves only when the ground is whole under the ship and to the horizon, its shaders made, the ship's own model worn and its sky made, never on a timer; it tells its progress at least every 2 s, and only a stall (20 s with nothing coming) ends its wait. The dive holds for as long as that progress comes (`sceneLanding.js`'s `keep`, told by `descent.js` at each word). Less motion and tablets take the same way: the dive's view holds still with less motion, and a tablet makes the flight's world behind the map as a desktop does (the way up too, `ascent.js`). The contract is the one the hosted Astra ground is to keep as well.

## Consequences

- `scripts/fly-entry-check.mjs` samples every 100 ms from the commit (the dive) to the controls handed over and fails on any card or cover, a step with no world drawing, or a ship not drawn.
- Two worlds are in memory on a tablet while the flight builds (as on a desktop): not yet measured on a real tablet. A handover that fails still falls back to the route and its cover.
- A slow machine holds in cloud longer, for as long as its ground keeps coming.

## Revisit when

A tablet is measured short of memory holding both worlds; or the hosted Astra ground lands, which is held to the same contract.
