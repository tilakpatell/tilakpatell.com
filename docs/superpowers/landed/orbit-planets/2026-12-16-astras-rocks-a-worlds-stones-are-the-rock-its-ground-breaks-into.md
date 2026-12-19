# Astra's rocks: a world's stones are the rock its ground breaks into

**Astra's rocks: a world's stones are the rock its ground breaks into** (2026-12-16, `claude/astra-stone-sets`). The second piece of the scanned stones (`claude/astra-scanned-stones`, [the assets page](../../../assets/astra-rocks.md)).

- **What.** Two more sets by 3DHDscan (CC BY 4.0), each stone scanned whole: black stone (three) and yellow sandstone (four), beside the granite. `src/astra/stones.js`'s `stoneSet` gives a world the rock its ground would break into: basalt on an airless rock world, sandstone on a dry world and wherever the ground under the camera is desert, mineral or savanna, granite elsewhere. `rocks.js` loads a set the first time a world asks for it, so a visit fetches only the sets of the worlds it lands on.
- **The packer** (`scripts/astra-rocks.mjs`) now lays a stone scanned taller than it is wide on its long side, as a loose stone lies. Red Big Stone was tried and left out: like Big Boulder, its ground ring slopes too much to trim.
- **Held by** `src/astra/tests/stones.mjs` (every set's files; each kind of world has a packed set; the set for an airless, a dry, a desert, a mountain and an ice world) and `scripts/astra-rocks.test.mjs`.
- **Not seen** in a frame yet: the lane's picture request on #2900 asks for the dry world (`node scripts/astra-cover-proof.mjs stones-dry`).
