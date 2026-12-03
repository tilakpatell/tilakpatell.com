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

The owner’s second ask: “The trip inside the world has to have the same ship, also the model of the character.” The flight drew a wedge for every ship and stood a built figure in for the cruiser’s Rick. `ship/` is the flight opened as three pilots (the same planet, the same script: fly, L to land, G to get out, a look back at the ship):

| Pilot | Flying | Landed | Out |
| --- | --- | --- | --- |
| The cruiser | `ship/cruiser-flying.jpg` | `ship/cruiser-landed.jpg` (Rick and Morty in their seats) | `ship/cruiser-out.jpg` (Rick, the cast’s own model; the seats empty) |
| The Falcon | | `ship/falcon-landed.jpg` | `ship/falcon-out.jpg` |
| The RV | | | `ship/rv-out.jpg` (Walt, his own model) |

The Falcon’s lead in `falcon-out.jpg` is the built figure: the game’s Chewie is not in a bare checkout, and the walker falls back as it always did. No console error and no shader made in a frame on any of the three.

- Draw calls: the wedge was 7 draws. The Falcon’s model is 4, the RV’s 2, the cruiser 1 with its two crew and its two glows; parts fitted in the hangar add their own.
- `art-mix` 7 of 7, where it was: the cruiser and its crew are drawn in a plain lit paint, not the map’s toon ramp. `glsl-sites` and `boundary-breaks` as below.
- Tests: 23,004 pass (40 new).
