# A glow is a glare the size of what shines, and the light is a real light

**Date:** 2026-12-12 · **Status:** accepted · **Where:** `src/components/middleearth/redbook/{spread,mats,module}.js`, `src/lib/three/glowMaps.js` (used, not changed), `src/lib/three/light/lightPool.js` (used, not changed), and the worlds’ lamps, lanterns, fires and windows named in [the record](../superpowers/landed/worlds.md) (“Glows as glare, lights as lights”)

## Context

The owner’s ask (2026-12-12): “The worlds need lighting fixes, sometimes it’s just like yellow circles and weird bloom … in LOTR the book, when you click the tree the lighting is just a circle, and the door for Bilbo. Use PBR and proper lighting”, then “fix it in all the worlds, especially the 3D walkable ones”.

Read on `main` and in software GL:

- **The Red Book’s lights were discs.** Each pop-up light (`kind: 'glow'`) was one additive sprite at its foot, as wide as what it stood for: the party tree’s lanterns a 0.16 m disc over two thirds of a page’s width, cut across by the card it stood behind; Bilbo’s door a 0.07 m disc sliced by the hill. Nothing they stood for was lit.
- **Its glow texture had a rim.** A canvas gradient with stops at 0, 0.25 and 1, linear between, 8 bits: a kink at a quarter and an edge where it meets nothing, both read as a circle the more bloom lifts them. The site already had a falloff that ends with no slope, in half floats (`glowMaps.js`’s `glowMap`, `(1 − r)² / (1 + 14 r²)`), used by two of the universe’s set pieces and one cruiser.
- **The worlds did the same, larger.** Three audits of every walkable world found additive discs standing in for lamplight on the ground (Albuquerque’s 18 m under each street lamp, Dickansh’s 9 to 15 m, Bree’s 6.8 m, Doom’s 9 × 8 m spill), halos metres wide round a staff, an orb or a lantern, sprites with no map at all (Albuquerque’s train and siren drew as squares), lights hidden or shown with `.visible` (each time, every lit material is made again), and one lamp pool that never lit (the Citadel’s, `slice(0, POOL)` on an object).

## Decision

- **A glow is a glare, drawn the size of what shines:** a bulb, a flame, a lens, a pane. Its falloff is `glowMap()`’s, never a canvas gradient of linear stops.
- **The light is a light:** a point light from a fixed set, never shown, hidden, added or taken away once the world is up (a world hands its few lights to the emitters that matter each frame: `lightPool.js`’s `choose`), with a decay of 2 where one is touched.
- **The Red Book’s pop-up lights hang where they are painted** (`of`, `bulbs` on a piece) and light one by one; three point lights, made with the study, go to the brightest lit on the open spread.
- **Left as it is:** the house look’s shade step (`lib/three/houseNodes.js`, `edge`), which bends a point light’s falloff into a rim where it crosses the step; it is [the house style](2026-12-06-the-house-style.md) and the owner’s to change.

## Consequences

- Lamps read as lamps: a small bright source, a tight bloom round it, and the things near it lit and shaded by it, rather than a flat coloured circle over them.
- A world without a real light where a pool used to be is darker on the ground round its lamps; that is the point light’s to fill, and where none is given the pool stays, smaller and fainter.
- A world’s lights cost what its fixed set costs, every frame, lit or not.

## Revisit when

- The house look’s step is reconsidered: a point light’s falloff could pass under it (lights after the look, or the step on the key light alone).
- A world wants a painted light pool on purpose (a toon world’s look): its `look.js` says why.
