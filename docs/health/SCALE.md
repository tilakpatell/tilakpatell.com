# Scale: one ruler for everything made

Read this before you generate, import or place anything the universe draws: a terrain, a planet, a nebula, a ring, a ship, a wreck, an effect, a character, a prop or a building, made in Houdini, Blender or Meshy, or taken from a scan. The owner, 2026-12-17: “make sure that whatever gets generated and stuff that things are to scale … that we need to make sure that things all go through proper scaling and so it makes snese”; and 2026-12-16: “sizing needs a fix overall for all thigns in the universe”.

## The rule

**Sizes are true, on one ruler. Only distance is compressed, by one stated law.** ([the audit](../superpowers/evidence/real-galaxy/2026-12-16-size-audit.md), its rows as code in `src/components/universe/sizes.js`.)

- **The ruler:** `MAP_METRE = 0.027` map units in a metre (`src/data/hulls.js`). The people on foot are measured in it (`universe/foot.js`’s `METRE`), and so are the ships (`HULLS`, each with its source). A world on its own ground (Astra, Tatooine, a town) draws 1 unit = 1 metre, which is the same ruler with the map’s factor taken out.
- **Distance between systems** and a nebula’s extent are distances, not sizes: `betweenSystems(lightYears)` in `sizes.js`.
- **A thing’s size is never tuned to look right.** If a true-sized thing looks wrong (a planet too small for a ship to read, a fighter lost beside a Destroyer), the camera, the distance or the light is changed, and the size stays.

## How a file is made

Whatever the tool, a file arrives in this shape. The gate below checks the size; the rest a reviewer checks.

| | the rule |
| --- | --- |
| **Units** | metres. One unit in the file is one metre of the real thing, whatever the scene later does with it. A scene that fits a model to a size of its own still gets a file in metres, because the next scene to load it may not fit it. |
| **Up** | +Y up. Forward (a ship’s nose, a face, a vehicle’s front) is +Z. |
| **Origin** | a thing that stands (a person, a building, a tree, a vaporator, a rock) has its origin at the middle of its footprint, on the ground (y = 0). A thing that flies or floats (a ship, an asteroid, an effect) has its origin at its centre. A terrain tile has its origin at the tile’s corner at sea level. |
| **Transforms** | applied (frozen) before export: the root at scale 1, no rotation. An armature’s 0.01 from a centimetre rig is applied to the bones, not left on the root. |
| **Pivots** | a part that moves (a door, a turret, a landing leg, a wing) has its pivot on its hinge. |

Per tool:

- **Houdini.** Work in metres (Edit › Preferences › Hip File Options: unit length 1 m). Heightfields: say the tile’s metres a side and its vertical range in metres beside the file, never a 0 to 1 height without its range. Export glTF with Y up (Houdini is Y up by default). Volumes, rings and nebulae state their extent in metres, or in light-years for a nebula (which is a distance: above).
- **Blender.** Scene › Units: Metric, unit scale 1.0. Apply all transforms (Ctrl+A) before export. The glTF exporter’s “+Y Up” stays on: Blender is Z up and the exporter turns it.
- **Meshy.** Meshy’s output has no real scale (it comes out about a unit high). Scale it to its real size in metres before it is committed: `scripts/lib/surface-model.mjs`’s `grounded({ metres, along })` does this (upright, facing +Z, standing on y = 0), as `scripts/sketchfab-surface.mjs` does for the galaxy’s surface. Never commit the raw download.
- **Scans and kits** (Poly Haven, Sketchfab, Kenney, Quaternius): check the unit on import. Sketchfab’s FBX conversions often carry a 0.01 root and a 100 armature. Measure the result, don’t trust the metadata.

## How a size is declared, and checked before upload

1. **Declare it.** Add the file’s row to `scripts/scale/declared.mjs` (owed by #3292): what it is (a class of `scripts/scale/rule.mjs` (owed by #3292): a person 1.5 to 2.1 m, a door 1.9 to 3.5 m, a storey 2.4 to 4.5 m, a prop, a vehicle, a building, a tree, a rock, a terrain tile with its own range), or a ship by its row of `src/data/hulls.js` (a ship with no row gets its row first, with its published length and source). A file the gallery’s catalogue already sizes (the galaxy’s surface, `metres` and `along`) is declared by that row.
2. **Say how its scene scales it.** `unit: 1` when the scene draws the file as made; `fit: <metres>` when the scene fits it to a stated size; `fit: true` only while the figure lives in code the gate does not read yet.
3. **Check it,** before it is uploaded or committed:

   ```
   node scripts/scale-check.mjs public/<its path>
   ```

   It reads the file’s bounds (a skinned one through its bones), applies the scene’s scale, and says whether it is in range, how far out, and whether it is lying down (not Y up). The whole of `public/` takes 12 s: `node scripts/scale-check.mjs` (owed by #3292) (worst first) or `--md` for the coordination issue.
4. **Fix the file, not the number.** A model that comes out wrong is re-exported in metres, or its scene’s scale is corrected. Widening a class’s range to let it pass is not a fix.

What fails today is listed in `scripts/scale/known-failures.json` (owed by #3292). `--check` fails anything new, and any listed file that now passes, until it is taken off the list. The list only shrinks. (what is left of the gate: `docs/superpowers/left/real-galaxy/the-scale-gate-reads-the-fitted-sizes.md` (owed by #3292))

## The true-size sheet

Side by side on the one ruler, each at its published size (lengths nose to tail, from the sources `src/data/hulls.js` names; the bodies from `sizes.js`). The bars are on a log scale: each whole block is ten times the last.

| thing | real size | map units at `MAP_METRE` | bar: one block a power of ten (1 m is one block) |
| --- | --- | --- | --- |
| a person | 1.8 m tall | 0.049 | `█▎` |
| a door | about 2.1 m | 0.057 | `█▍` |
| a TIE fighter | 7.24 m | 0.20 | `█▉` |
| an X-wing | 13.4 m | 0.36 | `██▏` |
| the Millennium Falcon | 34.75 m | 0.94 | `██▌` |
| a Venator | 1,137 m | 30.7 | `████` |
| an Imperial Star Destroyer | 1,600 m | 43.2 | `████▎` |
| the Executor | 19,000 m | 513 | `█████▎` |
| the Moon, across | 3,474.8 km | 93,820 | `███████▌` |
| Earth, across | 12,742 km | 344,034 | `████████▏` |

Read across a row: a Star Destroyer is 46 Falcons long and 889 people. The Executor is 12 Destroyers, and the Moon is 183 Executors across. Today the Executor is drawn at 160 units, not 513, and the home system’s bodies are drawn far short. Both are known outliers, held by their lanes ([the Executor](../superpowers/left/galaxy/the-galaxys-worlds-and-the-executor-are-not-at-the-one-metre.md), [one true scale](../superpowers/left/real-galaxy/one-true-scale.md)).

## What enforces it

`scripts/scale-check.mjs` (owed by #3292), with its entry in `docs/architecture/universe.md`,, run by hand today and by CI once the known failures are listed. This page, which every lane that generates reads first ([the standing rule](RULES.md#the-owners-standing-rules)). The ranked table of what fails, posted to the coordination issue (#3001) and addressed lane by lane.
