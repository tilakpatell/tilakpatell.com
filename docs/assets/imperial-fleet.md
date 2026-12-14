# The Imperial fleet

The Star Destroyer and the six TIEs drawn everywhere outside Battlefront are the owner’s own models, in `public/models/imperial/`. That folder’s `README.md` is their home: who made them, each file’s bytes, triangles and maps, and which detail level draws which cut. Their credits are the seven `imperial/<name>` rows of `public/games/credits.json`, which `scripts/ai-e2e/assets/credits.test.mjs` holds every file to. The walkable ship’s bridge, passage and hangar metal are CC0 scans from Poly Haven and ambientCG, credited in `public/cc0/README.md`.

[The cut each level takes](../decisions/2026-12-14-imperial-cuts-by-level.md) follows the [shared texture policy](../decisions/2026-12-14-native-texture-detail.md): only High and Ultra fetch a master, and nothing here is over 25 MiB. `src/lib/three/imperial.js` is the one place that names a file. To check a change, run `npx vitest run src/lib/three/imperial.test.js src/components/galaxy/models.test.js scripts/ai-e2e/assets`, then open `#/deathstar/inside?ship=destroyer&view=exterior` with `?quality=ultra`, `high`, `mid` and `low` in fresh visits and read the requests in the Network tab.

## Visual references

The [Star Destroyer](https://www.starwars.com/databank/imperial-star-destroyer) and [TIE fighter](https://www.starwars.com/databank/tie-fighter) databank entries show the wedge, the stepped superstructure, the bridge tower with its two domes, the three large and four small drives, the six-spoked hexagonal wing and the eight-spoked viewport. They served as references only.

## When a model is re-exported

Keep the node names that begin `Imperial` (`lightImperial` looks for them before it attaches exhaust), the Star Destroyer’s bow along −Z and a fighter’s nose along +Z. Then remake the 1,024 px cut (`node scripts/lighter-cuts.mjs --only models/imperial --force`), the seven hit shapes (`node scripts/bf2017-hulls.mjs --only destroyer,tie,interceptor,tiebomber,tieadvanced,tiestriker,tiedefender`) and check the engine centres at the top of `src/lib/three/imperial.js` against the new bell mouths.
