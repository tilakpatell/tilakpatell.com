# The Falcon walk is drawn as the Star Destroyer’s decks are

2026-12-16, `claude/walk-picture`. The owner: “look at the star destoyer and that art style it should be real like real life”. The rooms lane measured that materials alone barely changed the picture.

- `aboard/falconWalk.js`’s `draw(camera, w, h, ratio)` renders the Falcon’s inside through the decks’ chain (`src/runtime/imperial/picture.js`): a half-float target with its depth, GTAO in the corners, the air under the lamps where the rooms give it (`built.air`, or an `airOf(built)` passed in), the house bloom, and the one picture’s film at `DECK_FILM` (the walk’s `EXPOSE`, 2.0). The chain is fetched the first time you stand up. Until it has loaded, the map’s post draws the walk as before.
- Leaving the walk gives the renderer back its tone mapping, exposure and colour space.
- `scene.js` draws through it while `falconWalk.hides()`.
- Checked: `scripts/falcon-tour-shots.mjs --quality high` in software GL, every check ok. Before and after are in the pull request.
- Not done: light shafts in the Falcon (`airOf` comes with the rooms lane’s `rooms/falcon.js`), the cockpit seats through the same chain, and a picture from the owner’s GPU.
