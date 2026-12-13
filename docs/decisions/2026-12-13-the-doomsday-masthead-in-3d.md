# The Doomsday page’s masthead is two Earths colliding in 3D

## Context

The Marvel world’s design ([§4.3](../superpowers/specs/2026-12-13-marvel-citadel-design.md)) made `/avengers` a page with no 3D: its masthead a night sky on a 2D canvas with two discs as far apart as the clock says. It landed as lane M1 (pull request #2090). The owner saw it the next day: “the doomsday site looks fucking ass the palnets suck and needs to be high detail and comic/MCU accuracy. Also it should be like 3d with the planets crashing into each other and we see it thats what i thought it was”. Their bar for the remake stands: “high quality models and stuff no 2d and polygon stuff in 3d stuff”, measured against the site’s Middle-earth.

The renderer budget (`renderers` in the measure) is full at 9 of 9, so the page could not make one of its own. The Earth world already draws the site’s best globe on the node renderer, from NASA’s maps at 8,192 × 4,096.

## Decision

The masthead, and only the masthead, is a 3D scene: two Earths in high detail crashing into each other, a world module on the runtime’s one node renderer hosted in the masthead’s box (`src/components/avengers/incursion/`). The clock’s separation sets how far apart they stand; on arrival they come together to the reading; **Watch midnight** plays the full collision to a white-out and back, changing nothing. The look is the comics’ and the film’s as [the research](../research/2026-12-13-the-incursion-seen.md) found them: the near Earth daylit, the far one night-side in its shadow, cold and black far apart and the comics’ magenta-crimson as they close, a fireball with black smoke and rock on the face that will touch, shots crossing the gap at middle distances, and midnight ending in white, then black; no seam of light, which nothing sourced has. The rest of the page stays HTML and SVG as §4.3 has it. The Earth world’s maps are named once in `src/lib/three/earthMaps.js` for both worlds; the incursion’s shaders are its own, since every effect of the collision is in them.

## Consequences

- The page downloads 4.5 MB on High (1.7 MB on Mid, 1.5 MB on Low) where it took under one: `WORLD_MB['/avengers']` is 5.
- The page’s test holds the new truth: no canvas or three.js of the page’s own, the sky through `useWorld`.
- Where 3D can’t run, the graphics are pinned to Low, or less motion is asked for at midnight, the masthead is a still rendered from the same scene, never the old gradient discs; `Sky.jsx` and `skyPlan.js` are gone.
- No new figure, suit or mark enters the scene: two Earths, a sky and rock (the owner’s Marvel rule).

## Revisit when

The owner sees it on a real chip and wants more (or less) of the collision, or a wing of the Citadel needs the same globes and the shaders should move down to `src/lib/three` with the maps.
