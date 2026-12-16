# Open space has a floor of light: a shade is held at 0.043 of the key

## Context

The owner, 2026-12-16: space is “very very dark… you cant see the asteriods and ships and stuff properly”. Real-GPU frames of 15 Dec show the Destroyer’s unlit faces at full black and the belt’s rocks as silhouettes. Measured (`#2686`, the environment and reflections lane): since 2026-12-14 (`dde077d4`) single-star space has no fill (`scene.js`: the fill’s strength 0 where no second star is behind it), and the probe, the one diffuse light ([the decision](2026-12-14-the-probe-is-the-one-diffuse-light-in-space.md)), takes its level from the Milky Way’s glow alone (`skyLevel.js`): 0.0031 of the key. A mid-grey hull’s shade came to about 3 of 255 and a rock’s about 3, where the fill had given a hull about 47. Planet-shine lifts it only within about 5 of a world’s radii. That decision’s own “revisit when” is this case, and says to look at the sky’s level, not a fill.

## Decision

`skyLevel.js`’s `readSkyLevel` holds the level at `SHADE_FLOOR`, 0.043 of the key’s full strength (`shadeFloor`). Only the strength is raised: the sky’s colour and the probe’s shape (the galactic band brighter than the poles) are kept, and planet-shine and the traced worlds come on top as before. No fill comes back, and nothing changes indoors, on a world’s ground or in a twin system’s second star.

## Consequences

A mid-grey hull’s shade reads about 30 of 255 and a 0.3 rock’s about 24 (exposure 0.84, before the curve; `skyLevel.test.js` holds both), against 152 for a face square to the key: the terminator stays hard and the shade stays darker than the old fill’s 47, but nothing is a silhouette. Every level has it (the probe is on Low too). Not yet seen on the owner’s GPU.

## Revisit when

The owner’s frames show the shade too flat or still too dark (the floor is the one number); or the ship-light lead gives open space a fill of its own, when the floor is taken down to what that leaves dark.
