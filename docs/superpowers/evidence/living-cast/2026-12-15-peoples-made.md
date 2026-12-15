# The five peoples made with Meshy, 2026-12-15

Lane D's models, made by `scripts/meshy-peoples.mjs` in its steps' order, now through the floor every Meshy job keeps (`scripts/lib/meshy-spec.mjs`: meshy-7.5, the mesh as made, PBR maps at 4K). Each turnaround was looked at before `fetch` (`lab/meshy/peoples/`, not shipped). The three Quaternius stand-ins and four pack ships are replaced, and their pack credits go with them.

| file | triangles | KB | rig and clips |
| --- | --- | --- | --- |
| `biped.glb` | 19,300 | 917 | Meshy's 24-bone skeleton (28 joints), four armour pieces hidden on its bones (`kit:helm`, `kit:pauldron.left`, `kit:pauldron.right`, `kit:plate`); `biped-walk`, `biped-run` |
| `quadruped.glb` | 12,000 | 541 | Meshy's quadruped rig (50 joints); the library's wolf clips `idle`, `walk`, `run`, `alert`, `die`, `pounce` |
| `floater.glb` | 7,494 | 309 | none: a shader moves it |
| `swarm.glb` | 4,316 | 142 | none: instanced |
| `serpent.glb` | 8,000 | 300 | a chain of 14 joints made here |
| five ships | 4,998 to 5,996 | 143 to 322 | none |

Every file is under 1.5 MB (`MAX_BYTES`), and every map is at its plan's size or less.

What the run taught:

- **A rigged body is remeshed first.** At the 4K geometry pass the biped came out at 2,702,574 triangles. Meshy rigs at most 380,000, and its rig check says to remesh to 300,000 or fewer. A `remesh` step does that for the two rigged plans (`remeshBody`, `RIG_TRIS`, 5 credits each), and `check` and `rig` read the remesh.
- **The rig check is a task of its own.** Its first reply is a task id (202), and the step now waits for it.
- **The library's clips come in one GLB,** in the order they were asked. `fetch` keeps one clip a file under the plan's name for it (`clipFile`'s `pick`). A quadruped's basic walk and run from the rig are empty, so the library's come first.
- **The swarm is 4,316 triangles,** where its plan asks 700. Its thin wings hold the simplifier. It is not drawn anywhere yet (lane C wires the peoples); cut it further before it is instanced in a crowd.

Spent: 556 credits of the lane's 600 by its own count. That count is the account's fall since `_start` (3,902), so it includes 75 spent in the same hour on other models (the gunboat and the galaxy's pickups).

`2026-12-15-peoples-rows.webp`: `scripts/peoples-check.mjs` for each plan, twelve looks a row with four ships behind: biped, quadruped, floater, swarm, serpent. Software GL. The quadruped and the serpent face the camera, so they read narrow.
