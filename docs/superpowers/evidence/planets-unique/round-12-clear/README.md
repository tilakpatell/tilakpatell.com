# No two generated planets alike, round 12: the tufts cleared by a crash’s way

Lane P1, 2026-12-14, after the planet-flying lane’s #2391 (`ground.clear`) and #2400 (`ground.onClear`, `groundCore.js`’s `inClearing`), with its yes on the lines in `ground.js` and `module.js`. Headless software GL, the page’s clock pinned.

## What changed

- **The tufts go where the clutter goes.** `tuftField.js` gains `clear(shapes)`: it holds the set (capsules and circles, `{ a, b, r }` in world metres), and each write leaves out a tuft that `inClearing` puts in one. That is the same test the clutter’s `cutRows` uses, so a tree and a tuft are cleared by one shape. A chunk that comes in after the clearing is cleared as it is drawn; a new set, or none, takes effect the frame it is given.
- **Told with every other layer.** `ground.js` adds the field’s `clear` to the layers `clear()` tells (`onClear`’s set), as soon as the field is made, so no set can come before it.
- **For the checks.** `module.js`’s world gains `clear(shapes)`, as the arrival calls `ground.clear`, and `flight-shore-shot.mjs` gains `CLEAR=1`: a furrow 56 m long and 4 m either side, straight ahead of the seat, and a rest circle of 8 m at its near end, cleared before the shot.
- **Tested.** `tuftField.test.js`: a tuft in the furrow goes and one just past its side stays; one in the rest circle goes and one just past it stays; the chunk came in after the clearing; an empty set brings them back and a new one clears again, the eye not moving. `ground.test.js`: `ground.clear` reaches the tufts, and an empty set lets them go.

## The pictures

[crash-high.jpg](crash-high.jpg): a real crash, E2’s (#2405: `ground.clear(clearingOf(a))` as the crash is planned and after the remake), into Noufou on High (`#/fly/e:-12,0:2:0?at=-15.5619,-127.6395,0&arrival=crash`, the development-only way a check asks for one). Right, the wreck at rest: 1,342 tufts drawn, none at the full model, the ferns gone round it and back along its furrow; the field was told 5 shapes. Left, the same view a moment later with the clearing let go (`clear([])`): 1,681 drawn, 142 at the full model, the ferns standing under the wreck, and the tree the clearing took back at the right edge. The arrival was over 14 s after the flight came up.


[clear-high.jpg](clear-high.jpg): Noufou (`e:-12,0:2:0`, Fern_1) on High, the same seat, before the clearing (left) and after it (right). Top, the cockpit’s eye at 3 m, looking down the furrow: the fern floor parts along it. Below, the hover seat behind the ship: from there the furrow ahead is mostly behind the ship and reads less. The rock stands: the clearing takes clutter, not solids.
