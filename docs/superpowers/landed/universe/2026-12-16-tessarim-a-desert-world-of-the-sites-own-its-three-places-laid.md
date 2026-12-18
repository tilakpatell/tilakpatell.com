# Tessarim, a desert world of the site's own, its three places laid out by hand

**Tessarim, a desert world of the site's own, its three places laid out by hand, off** (2026-12-16, `claude/atlas-tessarim`, the lane "Atlas worlds, originals"; [the decision](../../../decisions/2026-12-16-a-world-new-to-the-site-carries-its-own-half-in-its-row.md)). The third world new to the site, of the atlas's desert kind: hot, desolate, long ridges over a dry valley, the monuments of a people long gone.

- **Base, by hand:** `u1:mw:10064:1`, a desert planet of a K star with two moons: 4,797 km in radius at 343 K and 0.93 bar, no cloud, its air scattering red most. Tessarim's own: 4,790 km, an iron-red tint (`0xb8643c`).
- **Spot, measured:** a valley floor 915 m up at 36° S 51° E, a ridge climbing 470 m within 3 km to its north-west (`node scripts/named-astra-spot.mjs --base u1:mw:10064:1 --r 4790`): the steepest fall across 300 m is 0.036, across each place's own width 0.018 to 0.022.
- **Three places laid out by hand:** the Gnomon Court, a 110 m sundial ringed by four roofless colonnades; the Fallen Ring, the stepped observatory with its bronze ring fallen, between three more; the Cairns, five boulder heaps. Eighteen things, each whole inside its place and none in another; each heap sunk by its apron of sand.
- **Models:** the sundial and the observatory made for it with Meshy (70 credits, before this pull request). The colonnade and the boulder heap are credited Sketchfab models, CC BY 4.0: [the assets page](../../../assets/own-worlds.md). The rock formation the draft stood on the Anvil is gone: its author's description licenses it CC BY-NC-SA. Credits spent here: Meshy 0.
- **Held by** `named/tessarim.test.js` through `fixtures/ownWorld.js`: the base's kind, climate and star, the radius, the spot and each place dry, gentle and exactly where written, each place's five or more things whole inside it and none in another, each model's files and credit.

What it still lacks is in [the lane's left entry](../../left/universe/tessarim-what-it-still-lacks.md).
