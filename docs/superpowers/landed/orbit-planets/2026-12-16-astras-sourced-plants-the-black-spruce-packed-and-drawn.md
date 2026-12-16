# Astra's sourced plants: the black spruce, packed and drawn

**Astra's sourced plants: the black spruce, packed and drawn** (2026-12-16, `claude/astra-black-spruce`). The second species of `docs/superpowers/left/orbit-planets/astra-cover-sourced-plants-for-every-biome.md`, and the first conifer: Astra's form 0, the same species, from PlantCatalog's 38 black spruce models (CC BY 4.0).

- **The forms.** The catalogue labels each model by its preset and maturity, so the forms are its closed-stand series (juvenile 4.1 m, adult 7.6 m, mature 11.2 m, old 13.7 m), its old boreal tree (14.9 m) and its old open-grown one (9.6 m), a dead mature tree (9.2 m) and a broken trunk base (0.21 m; its saw-cut stump is 12 cm and was not taken). 44 MB packed, maps 14 MB at 4,096 and 2,048 px from sources up to 8,192 ([the assets page](../../../assets/astra-plants.md)).
- **The pack, two rules added.** A material with no colour map in its source (the spruce's cut face) is packed as its colour factor (`colour` in `index.json`) under its normal map, and `sourced.js` and `grove.js` draw it so. A level keeps at least 600 triangles, or every one a small form has (`kept`), so a stump's far level is still a stump.
- **Drawn** where a stand plants Astra's `Black spruce` form (`SOURCED` in `src/astra/sourced.js`), by the same rules as the red oak; its falling needles are a conifer's.
- **Held by** `scripts/astra-plants.test.mjs` and `src/astra/tests/sourced.mjs`; credited in the site's list (`src/data/modelCredits.json`, `CREDITS.md`).
- **Seen** nowhere yet: not in software GL, not on a graphics chip.
