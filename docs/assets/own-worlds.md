# The dressing of the worlds new to the site

What stands on the named worlds that are the site's own (`src/lib/land/flight/named/<id>.js`, a row with its `site`: [the decision](../decisions/2026-12-16-a-world-new-to-the-site-carries-its-own-half-in-its-row.md)): a few things made for each world with Meshy, to that world's own theme, and real scans from Sketchfab where a scan is the truest thing (ice, rock, ruin). Files under `public/models/gen3d/atlas-<world>-<name>[.hq|.lo|.ultra].glb`, read by the flight as the world's landmarks; each has its line in `public/games/credits.json` under `gen3d/atlas-<world>-<name>`, which `fixtures/ownWorld.js` holds.

## How they are made

`node scripts/atlas-dressing.mjs ask <name>` then `fetch <name>` (`NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1` where a proxy holds the keys). A made model's request body is `scripts/lib/meshy-spec.mjs`'s: text to 3D, meshy-7.5, the mesh as generated at 4K geometry, PBR maps at 4K, 35 credits; its task id is kept in `scripts/atlas-dressing-tasks.json` so nothing is paid for twice. `scripts/gen3d/web.mjs` cuts each to the site's levels: ultra 300,000 triangles, high 120,000, mid 60,000, low 20,000, colour maps as WebP at 4,096, 4,096, 2,048 and 1,024 px; a small thing that stands many times is cut lighter (`top`). The flight loads the ultra cut at Ultra, the high one at High, the low one at Low (`modelSources`'s `lo`) and the mid one otherwise. A thing with lamps keeps its emission map (`glow`). A scan is taken only where its author offers it for download, and gets the three lower cuts (its source is under 350,000 triangles). The site never calls Meshy or Sketchfab at runtime.

A scan's cut is a changed copy (simplified, its maps re-encoded): every scan here is CC BY 4.0, which allows that with credit.

## Kelvane (ice)

Theme: a world of ice-cutters. One set of materials through everything: sawn blue-white ice, grey weathered timber, rusted steel, dull tin, faded orange paint, amber lamps; nothing polished, nothing clean. Nine made pieces (315 credits), each a cluster of many things, laid out by hand as one camp (`named/kelvane.js`'s `CAMP`: the flight's `settle` stands a part at each of its `spots`), and one scan.

| file | what | source | author | licence |
| --- | --- | --- | --- | --- |
| `atlas-kelvane-station` | a survey station on stilts: three insulated cabins, an observatory dome, a guyed mast | Meshy task `01a27d72-2e52-7626-b733-a2a9ddd16995` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-icecut` | a quarry works: terraces of sawn ice, strapped blocks, an A-frame block crane, a loaded sledge, a winch hut | Meshy task `01a27d76-f10c-77c5-8032-559163f8414f` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-cabins` | a row of four cutters’ cabins: snow-laden tin roofs, orange doors, lit windows, a boardwalk | Meshy task `01a27da8-ca6e-74db-be0a-61c764f4062b` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-blockyard` | a block yard: rows of strapped ice blocks on pallets, a roller ramp, a steam saw rig | Meshy task `01a27da8-dcb5-76d5-b766-95742a7daf16` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-haul` | a tracked crawler hauling three sledges of ice blocks | Meshy task `01a27da8-eef4-751a-9c3f-4114bfbb4f3c` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-stores` | a stores yard: a tin workshop shed, fuel tanks, drums, crates, a generator, a lamp mast | Meshy task `01a27da8-ff9c-77a9-a20c-c7f5d33e02c7` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-windwall` | a windbreak of ice blocks laid like masonry, with a gate and pennants | Meshy task `01a27da9-1119-72d6-aadc-90a2e019fc15` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-lampmast` | a guyed lamp mast on a sled base (cut lighter: it stands fourteen times) | Meshy task `01a27da9-2458-729f-943f-a80920fca80a` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-watertower` | a meltwater tank tower with its frozen overflow | Meshy task `01a27da9-394d-7469-8e20-1fd4ba7b6e0c` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-kelvane-ice-forms` | ice formations, scanned at Ice Castles, New York (335,490 triangles at source) | [Ice Castles NY, Ice Formations](https://sketchfab.com/3d-models/ice-castles-ny-ice-formations-293eff95dafc409f8d203374e0ff45be) | Katie Alois (kalois) | CC BY 4.0 |

Looked at and not used: “Svalbard Ausfonna Glacier Wall” by Sircher (CC BY 4.0). It is a thin sheet, the glacier’s top with a strip of its front and nothing under it, and stood on level ice it reads as slabs floating over the ground.

## Thalmere (ocean)

Theme: a tide-harvest people whose town stands in the sea. Verdigris copper scales over pale coral stone, bleached timber, white rotor-sail towers with a faded teal stripe, sea-green glass. Its row is `named/thalmere.js`, off; its harbour is three models so far, not yet a place at Kelvane's density.

| file | what | source | author | licence |
| --- | --- | --- | --- | --- |
| `atlas-thalmere-sailhall` | a harbour hall under an upturned hull roofed in copper scales, with two rotor-sail towers, on its quay | Meshy task `01a27d79-6de3-728c-9f64-8f86c6008d74` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-thalmere-beacon` | a tide beacon of stacked coral-stone drums under a copper cap | Meshy task `01a27d79-8251-7263-9dfe-cc84965e78d2` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-thalmere-stacks` | sea stacks, scanned in Altanwinny Bay, Donegal (592,574 triangles at source) | [Sea stacks in Altanwinny Bay](https://sketchfab.com/3d-models/sea-stacks-in-altanwinny-bay-2ed0cf52a4f543b4b4f628da8e676650) | Carraig Nua Geoscience (Gweedore) | CC BY 4.0 |

## Tessarim (desert)

Theme: the valley of a vanished people who measured the sky. Iron-red sandstone with desert varnish, pale sand in every joint, old bronze gone brown and green. Its row is `named/tessarim.js`, off; three models so far.

| file | what | source | author | licence |
| --- | --- | --- | --- | --- |
| `atlas-tessarim-gnomon` | a colossal stone sundial, its gnomon a leaning blade of sandstone on a carved dial floor | Meshy task `01a27d92-113a-7134-956a-602dc7ae8fe8` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-tessarim-ring` | a ruined stepped observatory with its bronze armillary ring fallen against the steps | Meshy task `01a27d92-2685-70a1-842e-a79320231563` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-tessarim-anvil` | a desert rock formation, scanned in the Judean Desert (359,414 triangles at source) | [Desert Rock Formation, Judean Desert, Israel](https://sketchfab.com/3d-models/desert-rock-formation-judean-desert-israel-faada592a83a4a05825e9140bb295688) | Doron Altaratz (doron_altaratz) | CC BY-NC-SA 4.0: its description's word (its licence field says CC BY); the stricter is kept, so it is non-commercial and this cut carries the same licence |

## Irrowen (jungle) and Brannoch (volcanic): models only, no row yet

Made and cut, waiting for their worlds' rows. Irrowen: a gorge people who catch the rain (mossy stone, woven thatch, green-brown copper). Brannoch: black sand and green slopes, steadings of basalt columns round steam vents (black basalt, turf, patinated copper).

| file | what | source | author | licence |
| --- | --- | --- | --- | --- |
| `atlas-irrowen-raincatcher` | a rain-catcher tower: a mossy stone cistern under a great copper funnel, chutes spiralling down to basins | Meshy task `01a27d93-6888-7401-bb2e-63672fa48bae` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-irrowen-market` | a market hall on stilts under steep woven roofs | Meshy task `01a27d93-7ad8-7315-bd6c-372d0a77e1dd` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-brannoch-steading` | a turf-roofed steading of basalt columns with a copper stack on a steam vent, and a drystone fold | Meshy task `01a27d93-8fbe-77db-825e-0e5031555462` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-brannoch-glasshouse` | three glasshouses piped to a copper heat tower over a fumarole | Meshy task `01a27d93-a317-7451-befa-7b636f89c4f6` | the site owner, with Meshy AI | Meshy paid-plan output |
