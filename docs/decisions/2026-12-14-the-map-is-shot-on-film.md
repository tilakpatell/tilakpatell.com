# The universe map is shot on film: a filmic curve, a metered exposure, a glare where the film runs out

## Context

The owner, 2026-12-14: “make it like astra universe in the sense that it’s realistic”, “we want it photorealistic”. Astra’s viewer writes every pixel through one curve: its light times a fixed exposure of 0.84, Narkowicz’s fit to the ACES filmic transform, then a power of 0.46 (`public/astra/explorer/explorer.mjs`, its `film`). The map’s last pass (`src/components/universe/post.js`) used the shoulder of Khronos’ Neutral with no toe: everything under 0.8 came through as drawn and only the top rounded off, so a lit hull, a day side and a sun’s corona kept the flat, even contrast of paint. Its exposure went by how much of the frame a sun filled and nothing else (0.7 to 1.25), and its glare started at a fixed 1.8 of scene light, a number chosen against what lit paint reaches.

Astra’s fit could not be taken as it is. Its toe’s slope is 0.21, and Astra lifts the dark again with its power of 0.46. The map’s canvas is sRGB, whose dark end is a straight line, so the same fit there leaves the faint sky a fifth of its light: at a scene light of 0.01, 2 % of the screen where Astra shows 5 %.

## Decision

The map’s last pass maps light through `src/lib/three/filmTone.js`’s `film`: Astra’s fit with its toe’s slope raised to a half, which lands on Astra’s own picture at a light of 0.01 under sRGB. The exposure is metered (`meteredExposure`): a grey card in the key’s full light sits on middle grey, the lens opens by half the stops the key has fallen where the ship is (two at most), and stops down 0.85 of a stop for a sun that fills the frame. The lens’s glare starts where the film is 92 % white at that exposure (`glareLine`), not at a number on a material. The galaxy and the rest that draw through `createPost` keep their picture: `film` is the map’s to ask for.

## Consequences

- A lit white hull lands near 0.7 of white and rolls off; a sun and an engine go to white through a shoulder and lose their hue as film does, where Neutral kept it.
- In the dusk of a system the picture opens by up to two stops, and the sky’s stars and band rise with it; what glares follows, so a far bolt glares in the dark and a lit limb does not at home.
- The dark is never under half its light as far as a scene light of 1.5 (`proofs/Proofs/FilmTone.lean`’s `toe_kept`), and the curve never falls (`curve_mono`).
- The numbers were set in software GL, where a picture is the same as on a chip but no frame is timed: the pass costs what the old one did (one curve for another), and the owner’s eye on a real screen is owed for `METER` and the toe.
- Grain and the edge’s aberration stay as the visitor’s settings have them, none at rest.

## Revisit when

The exposure is seen to hunt or to hide a dark side, on a real chip: then a meter read from the frame (a histogram of the bloom’s smallest level) replaces the one worked out from the key. Or the canvas is given a wider encoding than sRGB, and the toe goes back to Astra’s.
