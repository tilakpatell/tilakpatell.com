# The Imperial fleet

The Star Destroyer and the six TIEs drawn outside Battlefront live in `public/models/imperial/`. Its `README.md` records the artists, the bytes, triangles and maps of each file and the cut each level draws. Tilak Patel’s Destroyer and striker are credited in `public/games/credits.json`, the five CC BY 4.0 fighters in `src/data/modelCredits.json`. The walkable ship’s bridge, passage and hangar metal are CC0 scans from Poly Haven and ambientCG, credited in `public/cc0/README.md`.

[The cut each level takes](../decisions/2026-12-14-imperial-cuts-by-level.md) follows the [shared texture policy](../decisions/2026-12-14-native-texture-detail.md). Only High and Ultra fetch a master. Low and Mid take the lighter cut of every fighter close up. The Destroyer takes its lighter cut on Mid and its distant mesh on Low. In galaxy flight that Low mesh uses the [shared 512 px plates](fleet-panels.md) for close passes. Every GLB fits 25 MiB. `src/lib/three/imperial.js` selects the files.

## Visual references

The [Star Destroyer](https://www.starwars.com/databank/imperial-star-destroyer) shows pale armour, recessed dark service galleries, a stepped superstructure and the bridge tower with its two domes. The [TIE striker](https://www.starwars.com/databank/tie-striker), [TIE fighter](https://www.starwars.com/databank/tie-fighter) and [Advanced](https://www.starwars.com/databank/darth-vader-s-tie-fighter) show the contrast of the narrow charcoal collector ribs with the blue-grey frame. The photographs served as references only.

## Baking the exterior maps

`scripts/imperial-finish.mjs` bakes new 4,096 px relief and packed occlusion, roughness and metalness from the seams, vents and fasteners of the Destroyer’s 8,192 px paint. The drive casings share the same maps at lower relief. The recessed galleries take their own set at the machinery’s native 1,024 px.

The striker’s hull and solar sheets replace its two 512 px textures. Its plates come from `scripts/lib/platesBake.mjs`. The ribbed collector cells follow the wing’s long axis. The fighter and Advanced retain their artists’ 2,048 px markings as the underlying paint scheme. The bake traces their meshes’ UV edges at 4,096 px and paints worn enamel, fine scratches and collector lines at that resolution. Their original data maps and luminous parts stay in place.

To repeat the bake, put the four original masters from commit `ec7cfe598c93feca8913859d29df9b52a6a8221e` in a separate folder as `star-destroyer.glb`, `tie-striker.glb`, `tie-fighter.glb` and `tie-advanced.glb`. Use the following commands from the repository root, substituting that folder for `<source>`.

```sh
node scripts/imperial-finish.mjs <source>
node scripts/lighter-cuts.mjs --only models/imperial/star-destroyer.glb --force
node scripts/lighter-cuts.mjs --only models/imperial/tie-striker.glb --force
node scripts/imperial-cuts.mjs tie-fighter --core 0.92
node scripts/imperial-cuts.mjs tie-advanced
```

Restrict `--force` to those two named files. The other fighters have simplified meshes at their lower levels.

## Checking a model

Keep the node names that begin `Imperial` so `lightImperial` attaches exhaust. Keep the Destroyer’s bow along −Z and a fighter’s nose along +Z. If a mesh changes, remake its hit shape with `scripts/bf2017-hulls.mjs` and check the engine centres in `src/lib/three/imperial.js` against its bell mouths.

Run `npx vitest run src/lib/three/imperial.test.js src/components/galaxy/models.test.js scripts/ship-audit.test.mjs` and `npx vitest run --config vitest.ai.config.js scripts/ai-e2e/assets`. Open `?quality=ultra#/deathstar/inside?ship=destroyer&view=exterior` and repeat with `high`, `mid` and `low` on fresh visits. Read the requests in the Network tab. Inspect the sunlit plating, tower shadows, machinery beneath the docking bay and engine casings.
