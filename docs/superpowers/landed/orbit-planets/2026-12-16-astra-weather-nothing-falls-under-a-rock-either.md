# Astra weather: nothing falls under a rock either

**Astra weather: nothing falls under a rock either** (2026-12-16, `claude/astra-weather-cover-rocks`). #3078 held rain and snow back under the grove's trees; the rocks waited on their scene, which the biomes lane's #3122 now hands out (`createRocks` returns `{ draw, scene, cam }`, in the same patch frame as the grove's).

- `src/astra/weathercover.js`: `update(gl, v, scenes)` takes a list, draws each into the one depth map without clearing between, and leaves out transparent meshes (the rocks' contact-shadow batch) for the pass, putting them back after.
- `src/astra/render.js`, under `weather`: the rocks' scene goes in on the frames the rocks are drawn (below 130 m, where the patch has ground); last frame's pools never stand in for them.
- Tested in `src/astra/tests/weathercover.mjs` (both scenes cast, the contact shadow does not, everything is put back). The ship is still to come, by the coordinator's hosted hook (`v.shipCover`).
