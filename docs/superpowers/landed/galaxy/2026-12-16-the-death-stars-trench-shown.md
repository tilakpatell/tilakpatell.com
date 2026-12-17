# The Death Star's trench shown

**The Death Star's trench shown** (2026-12-16, `claude/deathstar-trench-near`). At Yavin, `galaxy/world.js` woke the trench (`universe/trench.js`, the owner's `trench.glb`) as the camera came within 700 units, but never called its `near(cam)`, so every section stayed hidden and a pilot flew through the hull where the trench should be. The Death Star's tick now hands the trench the camera every frame; `world.test.js` holds it (the trench stood in, asked for `near` with the camera on each update; it fails without the call).
