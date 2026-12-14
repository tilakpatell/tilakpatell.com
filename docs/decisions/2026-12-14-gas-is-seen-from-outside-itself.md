# A region’s gas is seen from outside itself: from inside a body the sky is the stars’

## Context

The owner, 2026-12-14: “The sky still does not look like astra”, “Astras background looks so much better in the pictures”. Measured on the map with its film in (`docs/superpowers/evidence/universe-beside-astra/README.md`): a 300 px square of sky with no body in it averaged 39/39/42 of 255 in Astra’s viewer, neutral; on the map 71/52/63 beside Middle-earth and 111/73/91 half way to the galaxy’s heart, magenta. With the regions’ gas given no light the same squares fell to 28/25/30 and 42/36/38, and the Milky Way’s band and its dark lanes stood where the wash had been. So the gas was the whole of it: `sky/gasPass.js` marches every body of gas the view crosses, and a body the ship is inside is crossed along every ray, a lift over the whole frame and no longer a cloud.

## Decision

A body of a region’s gas gives the sky its whole glow only from outside itself. From `dist` off its middle it gives `withinOf(dist, r)` of it (`src/components/universe/sky/gas.js`): `WITHIN.least`, 0.08, inside 0.7 of its radius, all of it past 1.3, eased between (`proofs/Proofs/SkyGas.lean`). The one number goes into the glow `gasFor` hands the pass, so every level takes it: the marched cube and Low’s alike. The gas’s own light on the sky (`LIGHT`) and the hand-made nebulae, which are places, are as they were.

## Consequences

- From inside a region the sky is the stars’ and the band’s, near Astra’s level; the region’s colour is a trace. Flying out of a body, it gathers into a cloud behind the ship over the body’s last third.
- A cloud seen from outside is as bright as it was, so regions still read as places on the sky.
- The light of space on hulls (`sky/place.js`’s `spaceLightAt`) is not this rule’s and still leans a hull’s shade toward a region’s colour.
- Set in software GL, by the squares’ means; the owner’s eye on a real screen is owed for `WITHIN.least`.

## Revisit when

A region from inside is wanted as a place again (a fog round the ship, as the hand-made nebulae have), or the stars’ lane changes the sky’s own level, and the squares are measured again.
