# The map’s sky and the Star Wars galaxy’s look as the Curve’s does

## Context

The owner, 2026-12-15, of the map’s sky: “too many stars and too much going on, it’s not empty enough in the background”; shown the choices (`docs/superpowers/evidence/sky-choices/`), “B and C and S1 look better than A for sure”; shown B, the Curve’s sky, beside an emptier map, “Left for sure” and “Left looks more high def as well”; then “both should be similar, and the same with the Star Wars galaxy”, and “I like just white stars like curve I like it white on black background but also want like nebulas and space wonders”. Measured with `scripts/sky-measure.mjs` in 400 × 300 squares of empty sky (about 268 square degrees at the map’s lens): the Curve 34 to 39 points standing 32 of 255 over their floor, their full width at half height 1.7 to 1.8 pixels, a floor of 1; `main` 58 to 65, 2.2 to 2.3 pixels wide, so softer as well as fuller; the Star Wars galaxy over Endor 40 to 53, 1.9 to 2.0 wide, on a navy floor of 12 to 13.

## Decision

The Curve’s sky is the look, and stays as it is. Every layer of the map’s sky reads one set of numbers, `src/components/universe/sky/seen.js`’s `SEEN`. Its points (the catalogue’s stars, the neighbours, the live systems’ stars, the far specks) are kept only if they would still pass their own draw’s cut `dim`, 5.5, magnitudes fainter, and are drawn at their own light: the faint go, the bright stay as bright and as white as they are (dimming every star instead, the first try, left the map grey and with no bright stars). The band, the regions’ gas and the galaxies are at `band`, 1, Astra’s own; the band’s own procedural stars, thousands to a frame, take the same cut, so the band is light and not a grain. The data are kept; `lit`, the exposure a sunlit thing in the frame sets, is in place at 0. The galaxy’s sky takes the dark between its star clouds toward black (`src/components/galaxy/scene.js`’s `GALAXY_DEEP`, 1.25, through its sky’s `setDeep`), its band, nebulae and stars its own.

## Consequences

- The map’s empty sky shows about the Curve’s count of bright points, as sharp (1.6 to 1.9 pixels), on a black floor; every level alike: one set of uniforms, no level’s own number.
- The colour is the nebulae’s, the galaxies’ and the wonders’ (the deep-space lane’s), not a tint over the sky.
- A far place is drawn at its true size and light, and found by its marker, not by a glow.
- Rule 3 of the owner’s word on space (a lit hull or planet in the frame hides most stars) waits on something to set `lit` from what is lit in the frame.
- Set in software GL by counts and the owner’s eye on those pictures; a real screen is owed a look.

## Revisit when

The owner asks for more or fewer, a screen on a real graphics chip measures differently, or a meter sets `lit`.
