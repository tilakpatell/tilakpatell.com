# Cybertron’s page makes a scene when it is wanted, and keeps it

## Context

`/cybertron` is a world at the top of a page with three more WebGL scenes under it: the city fixed behind everything, the planet, and the transformation’s stage ([the audit](../research/2026-12-06-cybertron-audit.md)). Counted in a browser with `getContext` wrapped (software GL, 1440 × 900, the page scrolled a screen at a time): the planet’s context was made as the page opened, under the world still loading, with 2.2 MB of maps; the stage’s was made a screen before it was seen, with its 4.3 MB model; both were thrown away ten seconds after they left the screen (`lib/three/useScene`’s rule for every page) and made again on the way back; a change of sides threw the stage’s away once more. On a graphics chip the city was a fourth, drawn at 30 frames a second behind the world that covered it.

The ways open: one shared context for the page’s scenes (a rewrite of four renderers, each with its own tone and post); never making them (the page flat); or making each when it is wanted and then leaving it alone.

## Decision

Each scene is made when it is wanted and kept until the page goes.

- **Kept.** `useScene` takes `keep`: once made, a scene is drawn only on screen, as before, but is not let go for being far away. The planet and the stage say it. Other pages keep the rule they had.
- **Wanted.** The planet is made as it comes within sight (a margin of 48 px, not a whole screen: it starts 64 px under the fold the world fills, so the first turn of the wheel makes it and the world’s own load does not). The stage shows its drawn figure first and fetches its scene and model only once it has been well in sight for half a second, or is reached for (the pointer, the keyboard, Transform). The city is not made until some of it shows past the world, and is not drawn while the world covers it.
- **One renderer for both sides.** `transform3d.js`’s `create` makes the renderer once; a change of `side` builds the other figure on it and swaps.
- **Maps by the pixels they cover.** The planet takes the 1K maps (0.7 MB) unless its box is past 700 device pixels across, where the 2K set (2.2 MB) has pixels to fill.

## Consequences

- Counted the same way after: the world’s context as the page opens, then the city’s and the planet’s at the first scroll, the stage’s when a reader stops at it; none thrown away across a scroll to the foot, back to the top, a wait of 15 s and down again; none made by two changes of sides.
- A reader who scrolls past the stage never fetches the 4.3 MB model; a Decepticon never does.
- Four contexts can be alive at once on a graphics chip, for as long as the page is open, where three were let go. Their memory is held; a browser that takes one back is answered as before (`useScene` tries once more when the scene is next near).
- The model itself stays 4.3 MB: it is already meshopt-compressed with 512-pixel WebP textures; making it smaller is a pass on the model, not on the page.

## Revisit when

- The page’s scenes move onto the runtime’s one renderer (the engine floor): then they are views of one context, and `keep` has nothing to keep.
- A device is found losing contexts on this page: then the stage or the planet goes back to being let go when far.
