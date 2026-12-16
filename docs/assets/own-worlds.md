# The dressing of the worlds new to the site

What stands on the named worlds that are the site's own (`src/lib/land/flight/named/<id>.js`, a row with its `site`: [the decision](../decisions/2026-12-16-a-world-new-to-the-site-carries-its-own-half-in-its-row.md)): a few things made for each world with Meshy, to that world's own theme, and real scans from Sketchfab where a scan is the truest thing (ice, rock, ruin). Files under `public/models/gen3d/atlas-<world>-<name>[.hq|.lo|.ultra].glb`, read by the flight as the world's landmarks; each has its line in `public/games/credits.json` under `gen3d/atlas-<world>-<name>`, which `fixtures/ownWorld.js` holds.

## How they are made

`node scripts/atlas-dressing.mjs ask <name>` then `fetch <name>` (`NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1` where a proxy holds the keys). A made model's request body is `scripts/lib/meshy-spec.mjs`'s: text to 3D, meshy-7.5, the mesh as generated at 4K geometry, PBR maps at 4K, 35 credits; its task id is kept in `scripts/atlas-dressing-tasks.json` so nothing is paid for twice. `scripts/gen3d/web.mjs` cuts each to the site's levels: ultra 300,000 triangles, high 120,000, mid 60,000, low 20,000, colour maps as WebP at 4,096, 4,096, 2,048 and 1,024 px. A scan is taken only where its author offers it for download, and gets the three lower cuts (its source is under 350,000 triangles). The site never calls Meshy or Sketchfab at runtime.

A scan's cut is a changed copy (simplified, its maps re-encoded): every scan here is CC BY 4.0, which allows that with credit.

## Kelvane (ice)

Theme: a world of ice-cutters. Sawn blue glacier ice, grey weathered timber, rusted steel lattice, orange marker paint; nothing polished.

| file | what | source | author | licence |
| --- | --- | --- | --- | --- |
| `atlas-kelvane-station` | a survey station on stilts: three insulated cabins, an observatory dome, a guyed mast | Meshy task `01a27d72-2e52-7626-b733-a2a9ddd16995` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-icecut` | a quarry works: terraces of sawn ice, strapped blocks, an A-frame block crane, a loaded sledge, a winch hut | Meshy task `01a27d76-f10c-77c5-8032-559163f8414f` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-ice-forms` | ice formations, scanned at Ice Castles, New York (335,490 triangles at source) | [Ice Castles NY, Ice Formations](https://sketchfab.com/3d-models/ice-castles-ny-ice-formations-293eff95dafc409f8d203374e0ff45be) | Katie Alois (kalois) | CC BY 4.0 |

Looked at and not used: “Svalbard Ausfonna Glacier Wall” by Sircher (CC BY 4.0). It is a thin sheet, the glacier’s top with a strip of its front and nothing under it, and stood on level ice it reads as slabs floating over the ground.
