# No cover after the descent: the surface loads behind the dive, by a readiness contract

## Context

The owner, 2026-12-14: “the point of the animation into the planet is that on the background the world loads if there's a loading screen after that there's no point”. Since [the one-shot way down](2026-12-14-a-generated-planet-is-come-down-onto-in-one-shot.md) the flight's world was made behind the dive, but a cover still showed on a touch screen and with less motion (the route and the flight page's cloud cover, “Coming down over …”), when a handover was refused, and when the hold ran out: the dive gave up after 60 s however fast the ground was still coming (seen at High in software GL with 176 holes left), and the world's own wait handed over on a timer (8 s, at most 24 s) short of its ground.

## Decision

The way down never shows a cover. The flight’s world is made behind the dive and released only on its first successful draw ([the entry on the first Astra frame](2026-12-15-allow-entry-on-the-first-astra-frame.md), `src/components/expanse/flight/hosted/readiness.js`). The dive holds for as long as that world tells its progress: each word keeps the hold `HELD.stall` (20 s) more (`sceneLanding.js`’s `keep`, told by `descent.js` at each of the runtime’s `prepare` events), so a slow machine waits as long as its ground is still coming and only a stall gives the dive up. The hold’s clock spends a second at most on any one frame (`HELD.frame`), so a frame the browser was held in while a driver compiled the ground’s program is not taken for a stall. Less motion takes the same way: the dive’s view holds still, with no shots and no show, and goes to the flight the moment it has drawn.

## Consequences

- `scripts/fly-entry-check.mjs` samples every 100 ms from the commit (the dive) to the controls handed over and fails on any card or cover, a step with no world drawing, or a ship not drawn.
- A touch device that reports under 4 GB still takes the route and its cover (`pages/Universe.jsx`’s `can`): two worlds are in memory while the flight builds, and that is not yet measured on a real tablet. A handover that fails still falls back to the route and its cover.
- A slow machine holds in cloud longer, for as long as its ground keeps coming.

## Revisit when

A low-memory tablet is measured holding both worlds: then it takes the same way, or the reason it cannot is a number.
