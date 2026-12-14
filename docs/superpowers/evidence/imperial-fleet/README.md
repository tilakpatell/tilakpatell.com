# The Imperial fleet: before and after

Pictures for [the fleet’s cuts and its flight light](../../../decisions/2026-12-14-imperial-cuts-by-level.md), committed at the owner’s request (2026-12-14) so each change can be shown as a pair. All are from headless Chromium on software WebGL at High, 1280 × 760, so frame times mean nothing here and edges are rougher than on a graphics chip.

| Pair | Made by | What to look at |
| --- | --- | --- |
| `tatooine-under-hull-before.jpg`, `tatooine-under-hull-after.jpg` | `OUT=<dir> node scripts/galaxy-setpieces-check.mjs hangar high` with the dev server up, before and after `lightImperial` gained its fill | The Star Destroyer from under its hull in a battle at Tatooine. Before, the unlit underside is a near-black slab under the scene’s one key light. After, it reads as hull. Both are the new model, not the retired one: this pair shows the light, not the model swap. The after was shot with the fill at 0.18; it was eased to 0.12 before the push, so the shipped hull is a little darker than this picture. The fill lifts the dark side without shading it, so it looks flatter than the lit side. |

Still to shoot: the same views against the model `main` had before the fleet landed, a TIE close up, and Low.
