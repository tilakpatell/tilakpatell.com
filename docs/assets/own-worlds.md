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

## Tessarim (desert)

Theme: the valley of a vanished people who measured the sky. Iron-red sandstone with desert varnish, pale sand in every joint, old bronze gone brown and green. Its row is `named/tessarim.js`, off. Each of its three places is laid out by hand (`COURT`, `RING`, `CAIRNS`): the sundial ringed by four roofless colonnades, the fallen observatory between three more, and the boulder heaps of the Cairns. The sundial and the observatory were made for it (70 credits); the colonnades and the boulders are credited Sketchfab models, chosen when the account's Meshy credits had run out.

| file | what | source | author | licence |
| --- | --- | --- | --- | --- |
| `atlas-tessarim-gnomon` | a colossal stone sundial, its gnomon a leaning blade of sandstone on a carved dial floor | Meshy task `01a27d92-113a-7134-956a-602dc7ae8fe8` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-tessarim-ring` | a ruined stepped observatory with its bronze armillary ring fallen against the steps | Meshy task `01a27d92-2685-70a1-842e-a79320231563` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-tessarim-colonnade` | a colonnade on a stepped platform, its roof long gone (125,068 triangles at source) | [Egyptian Ruins](https://sketchfab.com/3d-models/egyptian-ruins-9a780c7a62fb438fa6fdbdfcfc38a484) | local.yany | CC BY 4.0 |
| `atlas-tessarim-outcrop` | a heap of weathered boulders on sand, scanned | [Rocks 3D scan](https://sketchfab.com/3d-models/rocks-3d-scan-b9220720cec942fd870fd9c8af9c1494) | hermes3 | CC BY 4.0 |

Looked at and not used: a rock formation scanned in the Judean Desert, whose description gives CC BY-NC-SA though its licence field says CC BY (the stricter is kept, and the site takes no non-commercial or share-alike model); a red rock pile scanned with its white ground card; columns with lotus capitals, too plainly of one real people.

## Thalmere (ocean)

Theme: a tide-harvest people whose town stands in the sea. Verdigris copper scales over pale coral stone, weathered grey timber gone green at the waterline, white rotor-sail towers with a faded teal stripe. Its row is `named/thalmere.js`, off. The Sailhalls is a harbour town laid out by hand (`named/thalmere.js`'s `HARBOUR`): four halls in its middle, nine fish-houses on stilts along its waterfront, five houses on piles round its edge, twelve skiffs moored and six rafts out on the harvest grounds, thirty-six things inside 170 m. The halls and the beacon were made for it (70 credits); the town's other four things are credited Sketchfab models, chosen when the account's Meshy credits had run out.

| file | what | source | author | licence |
| --- | --- | --- | --- | --- |
| `atlas-thalmere-sailhall` | a harbour hall under an upturned hull roofed in copper scales, with two rotor-sail towers, on its quay | Meshy task `01a27d79-6de3-728c-9f64-8f86c6008d74` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-thalmere-beacon` | a tide beacon of stacked coral-stone drums under a copper cap | Meshy task `01a27d79-8251-7263-9dfe-cc84965e78d2` | the site owner, with Meshy AI | Meshy paid-plan output |
| `atlas-thalmere-stacks` | sea stacks, scanned in Altanwinny Bay, Donegal (592,574 triangles at source) | [Sea stacks in Altanwinny Bay](https://sketchfab.com/3d-models/sea-stacks-in-altanwinny-bay-2ed0cf52a4f543b4b4f628da8e676650) | Carraig Nua Geoscience (Gweedore) | CC BY 4.0 |
| `atlas-thalmere-fishhouse` | a fish-house on stilts with its jetty (123,942 triangles at source) | [Dock Pier](https://sketchfab.com/3d-models/dock-pier-9528bbe1ecb04ea8bae283c773e1fcb5) | pixol3d | CC BY 4.0 |
| `atlas-thalmere-lakehouse` | a tall timber house on piles green with weed | [Medieval Lake Village, House 4](https://sketchfab.com/3d-models/medieval-lake-village-house-4-with-interiors-e628862beddc4bb294d31e2515f1bf31) | aagames | CC BY 4.0 |
| `atlas-thalmere-skiff` | an old green-painted clinker skiff | [Old Boat](https://sketchfab.com/3d-models/old-boat-a9ce4ca0cac14f448c72bb94ad193437) | donnichols | CC BY 4.0 |
| `atlas-thalmere-raft` | a log raft with its gear | [Raft](https://sketchfab.com/3d-models/raft-48fb810caf0941328a6619a9a948b565) | _SeF_ | CC BY 4.0 |

Looked at and not used: a harbour tug scanned at Milford Haven (its owner's name on its hull), a beached buoy and a Venetian boat on its trailer (each scanned with the ground it stood on), and a Mirror dinghy on a bed of leaves.

A scan made in the older specular-glossiness way (the house on piles) is turned to metal-roughness before it is cut (`scripts/atlas-dressing.mjs`'s `stood`): the publisher scales only metal-roughness maps, and its 8K maps would otherwise leave a cut over its budget.
