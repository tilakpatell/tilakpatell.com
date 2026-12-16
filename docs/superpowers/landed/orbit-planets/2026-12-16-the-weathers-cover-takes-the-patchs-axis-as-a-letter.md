# The weather's cover map takes the patch's axis as a letter: hosted planets with woods draw again

**The weather's cover map takes the patch's axis as a letter** (2026-12-16, `claude/astra-weather-cover-axis`). `src/astra/weathercover.js`'s `coverFrame` lays the grove's level axes as `grove.js`'s `prepare` does, `ex[i] = 1` with `i` the axis letter `terrainPatch` gives (`'x'` or `'z'`); a number is still taken as its letter.

- Why. With #3078 on `main` (train 15), every hosted planet with woods and `weather` on failed to start: `coverFrame` called `ex.setComponent(i, 1)`, which takes 0, 1 or 2, with the letter `terrainPatch` returns, threw "THREE.Vector3: index is out of range: x" inside Astra's warm draw, and the flight stopped with "Astra could not draw the planet". The test passed a number, so it never saw the real input.
- Seen in a browser (vite, `/#/fly/e:1,0:0:3`, software GL, `main` at `5a97cb408` with every switch on): before, the error above and no frame; without `weather`, the planet drawn; with this change and `weather` on, stage "Drawn" and no error.
- Tests: `src/astra/tests/weathercover.mjs` gains the letters `terrainPatch` gives, each held to the grove's own two axes.
