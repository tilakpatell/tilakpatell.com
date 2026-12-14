# No two generated planets alike, round 12: the tufts cleared by a crash’s way

Lane P1, 2026-12-14, after the planet-flying lane’s #2391 (`ground.clear`) and #2400 (`ground.onClear`, `groundCore.js`’s `inClearing`), with its yes on the lines in `ground.js` and `module.js`. Headless software GL, the page’s clock pinned.

## What changed

- **The tufts go where the clutter goes.** `tuftField.js` gains `clear(shapes)`: it holds the set (capsules and circles, `{ a, b, r }` in world metres), and each write leaves out a tuft that `inClearing` puts in one. That is the same test the clutter’s `cutRows` uses, so a tree and a tuft are cleared by one shape. A chunk that comes in after the clearing is cleared as it is drawn; a new set, or none, takes effect the frame it is given.
- **Told with every other layer.** `ground.js` adds the field’s `clear` to the layers `clear()` tells (`onClear`’s set), as soon as the field is made, so no set can come before it.
- **For the checks.** `module.js`’s world gains `clear(shapes)`, as the arrival calls `ground.clear`, and `flight-shore-shot.mjs` gains `CLEAR=1`: a furrow 56 m long and 4 m either side, straight ahead of the seat, and a rest circle of 8 m at its near end, cleared before the shot.
- **Tested.** `tuftField.test.js`: a tuft in the furrow goes and one just past its side stays; one in the rest circle goes and one just past it stays; the chunk came in after the clearing; an empty set brings them back and a new one clears again, the eye not moving. `ground.test.js`: `ground.clear` reaches the tufts, and an empty set lets them go.

## The picture

[clear-high.jpg](clear-high.jpg): Noufou (`e:-12,0:2:0`, Fern_1) on High, the same seat, before the clearing (left) and after it (right). Top, the cockpit’s eye at 3 m, looking down the furrow: the fern floor parts along it. Below, the hover seat behind the ship: from there the furrow ahead is mostly behind the ship and reads less. The rock stands: the clearing takes clutter, not solids.
