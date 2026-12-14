# The universe map is shot on film: a filmic curve, a metered exposure, a glare where the film runs out

## Context

The owner, 2026-12-14: “make it like astra universe in the sense that it’s realistic”, “we want it photorealistic”. Astra’s viewer writes every pixel through one curve: its light times a fixed exposure of 0.84, Narkowicz’s fit to the ACES filmic transform, then a power of 0.46 (`public/astra/explorer/explorer.mjs`, its `film`). The map’s last pass (`src/components/universe/post.js`) used the shoulder of Khronos’ Neutral with no toe: everything under 0.8 came through as drawn and only the top rounded off, so a lit hull, a day side and a sun’s corona kept the flat, even contrast of paint. Its exposure went by how much of the frame a sun filled and nothing else (0.7 to 1.25), and its glare started at a fixed 1.8 of scene light, a number chosen against what lit paint reaches.

Astra’s fit could not be taken as it is. Its toe’s slope is 0.21, and Astra lifts the dark again with its power of 0.46. The map’s canvas is sRGB, whose dark end is a straight line, so the same fit there leaves the faint sky a fifth of its light: at a scene light of 0.01, 2 % of the screen where Astra shows 5 %.

## Decision

The map’s last pass maps light through `src/lib/three/filmTone.js`’s `film`: Astra’s fit with its toe’s slope raised to a half, which lands on Astra’s own picture at a light of 0.01 under sRGB. The exposure is Astra’s 0.84 on the scene’s own unit, a white face square on to the key (`exposureOf`, `unitOf`), and it is held: it does not move with where the ship is or what is on the frame, as Astra’s does not. `ASTRA` holds Astra’s reference levels (its sun’s core at 8, a star’s point at 2.1 at most, its sky’s plate) for everything that writes light before the curve to balance against; nothing else maps tone, grades or clamps. The rule can open by a share of the stops the key has fallen and stop down for a sun on the frame (`METER.follow`, `METER.sun`); both are nought. The lens’s glare starts where the film is 92 % white at that exposure (`glareLine`), not at a number on a material. The galaxy and the rest that draw through `createPost` keep their picture: `film` is the map’s to ask for.

## Consequences

- A white face in the key’s full light lands at 0.78 of white, a grey card at 0.24, and both roll off; a sun and an engine go to white through a shoulder and lose their hue as film does, where Neutral kept it.
- The picture no longer brightens and dims as a sun crosses the frame (the old exposure ran from 0.7 to 1.25): dusk is dark and a sun is bright, at one exposure.
- The dark is never under half its light as far as a scene light of 1.5 (`proofs/Proofs/FilmTone.lean`’s `toe_kept`), and the curve never falls (`curve_mono`).
- The numbers were set in software GL, where a picture is the same as on a chip but no frame is timed: the pass costs what the old one did (one curve for another), and the owner’s eye on a real screen is owed for `METER` and the toe.
- Grain and the edge’s aberration stay as the visitor’s settings have them, none at rest.

## Revisit when

A dark system is seen to be lost at one exposure, on a real chip: then `METER.follow` is raised, or a meter read from the frame replaces the card’s. Or the canvas is given a wider encoding than sRGB, and the toe goes back to Astra’s.
