# The five peoples made with Meshy, 2026-12-15

Lane D's models, made by `scripts/meshy-peoples.mjs` in its steps' order, now through the floor every Meshy job keeps (`scripts/lib/meshy-spec.mjs`: meshy-7.5, the mesh as made, PBR maps at 4K). Each turnaround was looked at before `fetch` (`lab/meshy/peoples/`, not shipped). The three Quaternius stand-ins and four pack ships are replaced, and their pack credits go with them.

| file | triangles | KB | rig and clips |
| --- | --- | --- | --- |
| `biped.glb` | 14,000 body, 12,264 armour | 995 | Meshy's 24-bone skeleton (28 joints), four armour pieces hidden on its bones (`kit:helm`, `kit:pauldron.left`, `kit:pauldron.right`, `kit:plate`); `biped-walk`, `biped-run` |
| `quadruped.glb` | 12,000 | 541 | Meshy's quadruped rig (50 joints); the library's wolf clips `idle`, `walk`, `run`, `alert`, `die`, `pounce` |
| `floater.glb` | 7,494 | 309 | none: a shader moves it |
| `swarm.glb`, `swarm.far.glb` | 4,316; 631 | 142; 6 | none: instanced |
| `serpent.glb` | 8,000 | 300 | a chain of 14 joints made here |
| five ships | 4,998 to 5,996 | 143 to 322 | none |

Every file is under 1.5 MB (`MAX_BYTES`), and every map is at its plan's size or less. Each body has a far cut beside it (`<plan>.far.glb`, 371 to 631 triangles, 4 to 15 KB, colours in its vertices, no armour) for a crowd past arm's length.

- **The body is cut before its armour is hung.** Cut together, the simplifier took the biped's body to 3,988 triangles and left the four hidden armour pieces 20,000. `cut` now takes the body to its plan's triangles and each piece to its own (`PIECE_TRIS`, 2,500) first.

What the run taught:

- **A rigged body is remeshed first.** At the 4K geometry pass the biped came out at 2,702,574 triangles. Meshy rigs at most 380,000, and its rig check says to remesh to 300,000 or fewer. A `remesh` step does that for the two rigged plans (`remeshBody`, `RIG_TRIS`, 5 credits each), and `check` and `rig` read the remesh.
- **The rig check is a task of its own.** Its first reply is a task id (202), and the step now waits for it.
- **The library's clips come in one GLB,** in the order they were asked. `fetch` keeps one clip a file under the plan's name for it (`clipFile`'s `pick`). A quadruped's basic walk and run from the rig are empty, so the library's come first.
- **The swarm has two cuts.** Its thin wings hold the careful simplifier at 4,316 triangles, so that is the close cut (`swarm.glb`). `swarm.far.glb` is the plan’s 700, made by `farCut` with meshoptimizer’s sloppy simplifier: 631 triangles, 6 KB, each vertex coloured from its own place on the map, as the galaxy’s far copies are. A cloud of them draws the far cut past arm’s length.

Spent: 556 credits of the lane's 600 by its own count. That count is the account's fall since `_start` (3,902), so it includes 75 spent in the same hour on other models (the gunboat and the galaxy's pickups).

`2026-12-15-peoples-rows.webp`: `scripts/peoples-check.mjs` for each plan, twelve looks a row with four ships behind: biped, quadruped, floater, swarm, serpent. Software GL. The quadruped and the serpent face the camera, so they read narrow.
