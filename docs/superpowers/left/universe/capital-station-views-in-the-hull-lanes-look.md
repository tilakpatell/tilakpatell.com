# The capital ship’s station views at the owner’s bar

2026-12-15, `src/runtime/imperial/capital/outside.js`. The owner, that day: “Make sure its ultra high def and textures and accurate also it needs to have the colors and look and reflections be correct.” The helm’s and the fighter’s views build and light the hull exactly as the hull lane does for the tour’s exterior (`loadDestroyer`, `lightDestroyer`, the one picture, the sky’s glow as the environment, both shadows), so its material and reflections are that lane’s, here as there.

- The sheet at Ultra, 3,840 px, on the owner’s desktop (`docs/superpowers/evidence/capital-ship/README.md` has the command and what each frame must show), judged against the bar; software frames at Low only steered the work.
- A sky of the galaxy’s own (the stars where the ship is, the hull lane’s backdrop) in place of `skyStars`’ even field of points.
- The console (`console.js`) is plain metal and a canvas display: the in-world displays’ look is the deck lane’s, to take over when its `readout` is on `main`.
- The decks’ `shipState.js` (`setShip(ship)` each step, asked for by the deck lane on #2684) once it is on `main`: one line in `watch.js`’s `step`.
