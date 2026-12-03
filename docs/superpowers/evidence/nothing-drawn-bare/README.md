# Nothing drawn bare (2026-12-03)

The owner’s ask: “Some of the planets don’t have textures and need fixing in the endless universe.” Flown round generated systems in a headless browser (software GL, 960 × 540, tier `high` unless said), four things drew as a flat ball. The pictures are small on purpose: the look is what they show, not the sharpness.

| What | Before | After |
| --- | --- | --- |
| A generated star | `before/star.jpg` (one flat colour, filling the screen) | `after/star.jpg`, `after/star-close.jpg` |
| A rogue world | `before/rogue.jpg` (one brown ball, every rogue the same) | `after/rogue.jpg` |
| A landable planet from a parking orbit | `before/planet-desert.jpg`, `before/planet-rock.jpg` (tier `mid`, 256 texels round) | `after/planet-desert.jpg`, `after/planet-rock.jpg` |
| A brown dwarf | a flat ember ball (no shot kept) | `after/dwarf.jpg` |

`trip/` is the whole way down, flown by script: into a rocky rogue world’s air with the throttle held, the flight’s page, L to land, G to get out, a walk, G to board, T to take off (`rogue-2-flying.jpg`, `rogue-3-landed.jpg`, `rogue-5-walked.jpg`), and the same on an ordinary rocky planet (`planet-5-walked.jpg`). Both ran with no console error.

## The numbers

- Draw calls: a star, a companion and a brown dwarf cost the draw they did. A rogue world near is one draw for its ground and one for its air where it has air; before, every rogue near shared one instanced draw. Its sphere is a planet’s.
- `glsl-sites` 610 to 611 of 613 (the star’s one material). Every other measure where it was.
- Tests: 22,964 pass.

## Your ship and your crew in the flight (2026-12-03)

The owner’s second ask: “The trip inside the world has to have the same ship, also the model of the character.” The flight drew a wedge for every ship and stood a built figure in for the cruiser’s Rick. `ship/` is the flight opened as four pilots (the same planet, the same script: fly, L to land, G to get out, a look back at the ship):

| Pilot | Flying | Landed | Out |
| --- | --- | --- | --- |
| The cruiser | `ship/cruiser-flying.jpg` | `ship/cruiser-landed.jpg` (Rick and Morty in their seats) | `ship/cruiser-out.jpg` (Rick, the cast’s own model; the seats empty) |
| The Falcon | | `ship/falcon-landed.jpg` | `ship/falcon-out.jpg` (Chewie, the game’s own model) |
| The RV | | | `ship/rv-out.jpg` (Walt, his own model) |
| The X-wing | | | `ship/xwing-out.jpg` (Luke, and the X-wing’s own model) |

The game’s models (Chewie, Han, Luke, the X-wing) are published to the asset bucket and are not in a bare checkout. The first pictures here were taken without them, so the Falcon’s lead walked as the figure built in code, which the owner called out (“Han model is so bad fix it”). Three things came of that:

- The pictures above were taken again with the published files served to the page (a local copy of the bucket, by hash): the real figures load, and look right. `ship/falcon-crew.jpg` is the game’s Han and Luke stood beside Chewie.
- Where the lead’s model can’t be had, the walker now tries whoever else of the crew has one (the Falcon’s Han for its Chewie) before it builds one.
- The built stand-in itself was a toy: a head a fifth of its height on a barrel. It is now a person’s shape (`universe/builtFigures.js`, out of `footFigures.js`): a body turned on a lathe with shoulders and a waist, a vest that hangs open, a neck, a belt, a head a person’s size, hair down the back, boots to the knee and Han’s holster; and it is dressed as the lead (a Wookiee for Chewie, Luke in his flight suit), where it was Han for everyone. `ship/stand-in-before.jpg`, `ship/stand-in-after.jpg` (Luke, Chewie and Han). It is still the last resort, and still plain.

No console error and no shader made in a frame on any of the four.

- Draw calls: the wedge was 7 draws. The Falcon’s model is 4, the X-wing’s 6, the RV’s 2, the cruiser 1 with its two crew and its two glows; parts fitted in the hangar add their own. A built Han was 16 draws and is 22 (the stand-in only).
- `art-mix` 7 of 7, where it was: the cruiser and its crew are drawn in a plain lit paint, not the map’s toon ramp. `glsl-sites` and `boundary-breaks` as below.
