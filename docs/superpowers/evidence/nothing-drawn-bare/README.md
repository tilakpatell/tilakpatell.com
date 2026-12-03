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
