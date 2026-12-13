# No two generated planets alike: an ocean’s own sea

Lane P1’s seventh round, 2026-12-06. It is the first item of the lane’s “Next” after [the fourth round](2026-12-06-planets-unique-round-4-design.md).

## What was wrong

An ocean world’s water was its dominant colour, from four blue hues (178° to 244°) at two lightnesses. From space its deep and shallows were fixed functions of that colour. On the ground (`expanse/flight/water.js`) its sea was one plane of that colour, with the same roughness (0.12) and clarity (0.86) everywhere. So two oceans read alike from orbit and alike where you flew.

## The design

- **The trait.** `lib/space/variety.js` gains `sea`, on ocean and forest worlds only. It is drawn from a stream of its own (salt `0xc6e8f42b`), after everything else, so no other trait moves. It holds:
  - **kind:** tropical, open, cold, glassy or murky (`SEA_KINDS`). An archipelago leans tropical, and an exotic world murky.
  - **shallow and deep:** turned from its water by the kind. Tropical is turquoise over a deep of its own hue; open is navy; cold is slate; glassy is clear and light; murky is olive, amber or violet. Each sea is spread a little in hue, light, strength and the gap between its shallows and deep.
  - **chop:** from a seeded spread, higher in rain, and a third as much on a glassy sea.
  - **rough:** from the chop, 0.04 to 0.3.
  - **clear:** by kind, from 0.78 (glassy) to 0.95 (murky).
  - **caps:** the least polar cap on a cold sea.
- **From space.** `lib/space/planetLook.js`’s `lushLook` takes its `deep` and `shallow` palette slots from `sea`, and its caps at least the sea’s, with no draw from the look’s own stream, so its other params stand as they were. No shader, param or flag changes, so the canon looks, the shader pins and twin parity are untouched.
- **On the ground.** `lib/land/flight/generated.js` puts `shallow`, `deep`, `rough` and `clear` on a generated world’s `water`; these are additive fields, and none of the fifty or the sites has them. `expanse/flight/water.js` (the flying lane’s, with its yes) wears them: the shallows’ colour, the roughness (and so the glint) and the opacity. It does so for a sea or lake only, never lava or a swamp.

## Not in scope

Waves, foam and whitecaps on the ground: they need a normal map. The costed version for a later round is one small tiling map shared by every sea, about 256 square, with the chop scaling its strength. The spray’s colour (`flightFxRules.js`) stays white.
