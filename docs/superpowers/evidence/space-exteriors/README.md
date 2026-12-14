# The exteriors in space: before and after, from fixed cameras

2026-12-14, `claude/space-exteriors-aaa`, [the hand-off](../../HANDOFF-space-exteriors.md). Every picture is `node scripts/space-exteriors-shots.mjs` (its header has each camera), 1,280 × 720, headless Chromium drawing in software: no frame time here says anything of a graphics chip. A view’s file is `<view>-before.jpg` and, once its structure is rebuilt, `<view>-after.jpg`, on High; `<view>-low-…` on Low.

## Before (main at 34242a0f; the station’s three shot again at af4f52e4, under the film curve)

| view | file | what it shows |
| --- | --- | --- |
| a generated station, whole | `station-before.jpg` | Tarae Yards (the universe’s own mining station): one generated mesh, soft edges, the rock a dark smear, no light of its own but the bay’s painted glow |
| its hangar mouth | `station-mouth-before.jpg` | the bay is a picture of an inside on a flat face behind a haze quad; chrome smears on the legs; crates with no seams |
| the same station on Low | `station-low-before.jpg` | another station: a hub, a torus and a post of primitives, with twelve box lamps |
| the Vault | `vault-before.jpg` | three plain brown tori and dot lamps round the phone |
| the Star Wars gate | `gate-before.jpg` | flat grey ring sections with no plating; the whole ring washed blue |
| the wreck field | `graveyard-before.jpg` | flat dark cylinders, cones and slabs, unlit |

The whole frame, the ship parked at the station (`renderer.info.render`): High 53 draw calls and 1,262,507 triangles; Low 47 and 116,989.

## The mining station built from the kit (2026-12-14, `claude/station-kit`)

[The decision](../../../decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md). The same camera and station as the before (Tarae Yards, sector 1, 0, 0), main at af4f52e4 before and with the kit after.

| pair | what changed, and what did not |
| --- | --- |
| `station-before.jpg`, `station-after.jpg` (High) | one soft generated mesh becomes a built structure: habs under raised plates, racked cargo, radiators, a dish and a mast, a scanned rock. Its windows from here are speckle, not rooms |
| `station-mouth-before.jpg`, `station-mouth-after.jpg` (High) | the bay was a picture behind a haze; it is a room lit by its own strips, with a pad, a door, stores, hazard bars on its jambs and approach lights. No shadow is cast by the hab on the hangar under it: the map’s shadow is the ship’s alone |
| `station-low-before.jpg`, `station-low-after.jpg`, `station-mouth-low-before.jpg`, `station-mouth-low-after.jpg` (Low) | Low drew a hub and a torus; it draws the same station, lighter (no chamfers, no small parts, 1,024 maps). The hull is dark here: Low’s own light on this side of the station, which also leaves the ship dark; and the rock’s normals glitter at this size |
| `station-mid-after.jpg`, `station-mouth-mid-after.jpg` (Mid) | the same at 2,048 maps with the small parts |
| `station-plating-close-after.jpg` | the plating at 4,096 a third of a station’s size off, in `scripts/preview/station-kit.html`: seams, rivets and louvres hold; a lit window this close is a flat pane with a lamp bar, not a room |

The whole frame (`renderer.info.render`, the ship parked at the station):

| level | view | draw calls before → after | triangles before → after |
| --- | --- | ---: | ---: |
| High | station | 55 → 62 | 1,298,671 → 1,347,652 |
| High | mouth | 56 → 63 | 1,299,401 → 1,347,652 |
| Mid | station | not shot → 63 | not shot → 409,484 |
| Low | station | 44 → 53 | 149,869 → 173,905 |
| Low | mouth | 44 → 53 | 149,729 → 173,905 |

A station is 8 draws a cut (seven materials and its rock) where the model was 1 and the stand-in 2. The plan built: 64,028 triangles at High, 59,000 at Mid, 16,000 at Low, 15,000 far; 25 to 140 ms in Node once warm (a worker in the page). The kit’s maps, shared by every planned station: 65.3 MB of files at 4,096 (High, Ultra), 19.1 MB at 2,048 (Mid), 5.4 MB at 1,024 (Low), fetched when a planned station first comes into reach; the model they replace was 1 to 2 MB and its light cut 0.3 MB. On the chip, mipmaps counted: the plating and the worn plate 21 MB a 4K map (UASTC), the dark steel and the rock 11 MB (ETC1S), about 105 MB the eleven at High where the model’s three maps were 32 MB.

## The universe’s other seven stations (2026-12-14, `claude/stations-own`)

Each of the seven dressed on the same station (Tarae Yards, `--dress`, from three quarters on so a long station is not seen end on), `station-own-<archetype>-before.jpg` on main and `-after.jpg` with its plan, High.

| pair | what changed, and what did not |
| --- | --- |
| `station-own-industry-…` | a spindle through a furnace whose slots glow, radiators fanned round it, plate on a gantry. Its hangar is the same shed every station has |
| `station-own-farming-…` | three round habs under curved plates, four greenhouses lit from within, a mirror on an arm. The greenhouses read as green vaults, not glass with crops under it |
| `station-own-research-…` | a sensor spire over a lab block, a dish, pods, solar wings |
| `station-own-military-…` | an armoured wheel with turrets round its rim and a command tower on its hub, the hangar through the rim |
| `station-own-frontier-…` | mismatched habs and racked cargo along a truss, a lit wheel of stalls round it |
| `station-own-haven-…` | a dark hangar sunk in a scanned rock, lit amber, shacks on braced platforms |
| `station-own-grave-…` | four hulks with their plates gone in patches welded round a core, a salvage crane. The hulks are tubes with frames, not ships one could name |

The whole frame at each (`renderer.info.render`), which has whatever traffic was passing in it, so the pairs are a guide and not a measure: before 57 to 142 draw calls and 1.31 to 1.41 million triangles, after 66 to 111 and 1.37 to 1.54 million. A plan is 7 or 8 draws a cut where a model was 1. Built at Mid (the preview’s count): the bastion 34,000 triangles, the foundry 41,000, the farm 40,000, the observatory 31,000, the trading post 52,000, the haven 25,000, the graveyard station 38,000. Their Meshy models and light cuts, gone: 15 MB.

