# The exteriors in space: before and after, from fixed cameras

2026-12-14, `claude/space-exteriors-aaa`, [the hand-off](../../HANDOFF-space-exteriors.md). Every picture is `node scripts/space-exteriors-shots.mjs` (its header has each camera), 1,280 × 720, headless Chromium drawing in software: no frame time here says anything of a graphics chip. A view’s file is `<view>-before.jpg` and, once its structure is rebuilt, `<view>-after.jpg`, on High; `<view>-low-…` on Low.

## Before (main at 34242a0f; the station’s three, the gate and the wreck field shot again at af4f52e4, under the film curve)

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

## The Star Wars gate’s ring, the lattice’s built things and the wreck field (2026-12-14, `claude/stations-own`)

| pair | what changed, and what did not |
| --- | --- |
| `gate-before.jpg`, `gate-after.jpg` | the ring wears the hull’s plating over raised plates of its own, and the field’s light falls off across it from the inner edge where it washed the whole ring one blue. The ring’s outline, its lamps and the field are as they were. The plating’s tile reads as small squares at this distance, not as hull panels the size of the ring’s sections |
| `graveyard-before.jpg`, `graveyard-after.jpg` | the field’s grey shards are hulls built from the kit: worn plates torn away in patches, frames, engine bells, a lamp or two still lit. From the fixed camera they are still small, and each is a tube with its plates gone, not a ship one could name |
| `thing-outpost-after.jpg`, `thing-relay-after.jpg`, `thing-shipyard-after.jpg`, `thing-derelict-after.jpg` | the lattice’s outpost, relay, yard and derelict from `scripts/preview/station-kit.html?thing=<kind>`. There is no before in the same camera: in the map they are met by chance, and were Meshy’s props from Mid up and primitives on Low. The beacon and the rig were looked at and not kept as pictures |

The whole frame (`renderer.info.render`): the gate 55 draw calls and 1,235,374 triangles before, 55 and 1,239,214 after; the wreck field 55 and 1,227,598 before, 64 and 1,605,438 after, which is sixty hulls of 3,400 to 9,000 triangles each on High (382,000 in all; 134,000 on Mid and 84,000 on Low, whose cut has flat plates and half the frames). Neither was shot again on Low. Software GL only: none of it has been timed on a graphics chip.

## The gate’s plating at its own scale (2026-12-15, `claude/stations-gate-plating`, stacked on `claude/stations-own`)

Before is `claude/stations-own` at 83abd9c4, the same fixed camera.

| pair | what changed, and what did not |
| --- | --- |
| `gate-plating-before.jpg`, `gate-plating-after.jpg` (High) | the plating was laid flat across each face at a repeat of a third of the mouth’s radius, a chequer of small squares; it is laid round the ring along its arc at a repeat of about two sections, so its panels are a third of a section, under raised plates with darker ribs over their seams and a band between their rows. The field’s light on it is as it was |
| `gate-plating-low-before.jpg`, `gate-plating-low-after.jpg` (Low) | the same chequer at 1,024 on the plainer sections; they carry the same panels and ribs |
| `gate-plating-close-after.jpg` | the ring at a station’s size from close by, in `scripts/preview/station-kit.html?gate=1`: the plates, ribs and the plating’s louvres hold, the plating’s relief read again five times finer over it |

The ring (sections and pylons, every instance): 10,112 triangles before and 13,568 after on High and Mid, 2,288 and 3,584 on Low; draws unchanged (four). The whole frame: High 104 draw calls and 2,994,936 triangles before, 107 and 2,998,780 after (the traffic passing differs); Low 56 and 359,567 after (the before was shot again with its maps in, its numbers not kept). Software GL only.

## The wreck field’s ships, and the plating on the built things (2026-12-15, `claude/stations-wrecks-ships`, stacked on `claude/stations-gate-plating`)

Before is `claude/stations-own` at 83abd9c4, the same fixed camera; the close pictures are `scripts/preview/station-kit.html?wreck=<i>`.

| pair | what changed, and what did not |
| --- | --- |
| `wrecks-ships-before.jpg`, `wrecks-ships-after.jpg` (High) | a ribbed tube a wreck becomes a ship: from here a frigate snapped in two, its prow, bridge and stern adrift. The field is still small from this camera |
| `wrecks-ships-low-before.jpg`, `wrecks-ships-low-after.jpg` (Low) | the tube with its engine bells becomes the freighter (its bridge block, broken spine and engines) and the frigate behind it, plated |
| `wreck-frigate-close-after.jpg`, `wreck-freighter-after.jpg`, `wreck-gunship-after.jpg` | the three from close by: a lofted prow, a bridge with its windows, guns, decks and bulkheads where the hull broke, frames standing out of torn plating, engines; the plating’s panels a deck high |
| `wreck-frigate-low-after.jpg` | the frigate on Low: the same ship without its small parts and chamfers |
| `thing-outpost-plating-before.jpg`, `thing-outpost-plating-after.jpg` | the lattice’s outpost: its plating was laid at one repeat in twenty-two of its own sizes, so it wore none; it wears its panels now. Every built thing had the same fault, and the wrecks too |

Triangles, the three ships together: High 22,810 (the tubes 19,108), Mid 4,982 (6,680), Low 4,854 (6,016); the field of sixty about 456,000 on High where it was 382,000. The whole frame: High 64 draw calls and 1,605,494 triangles before, 70 and 1,679,506 after; Low 59 and 315,554 before, 69 and 296,212 after (the traffic passing differs). Software GL only.

## A station’s windows, rooms behind their glass (2026-12-15, `claude/stations-window-rooms`, stacked on `claude/stations-wrecks-ships`)

Tarae Yards’ upper hab in `scripts/preview/station-kit.html?model=st-own-mining`, before on `claude/stations-wrecks-ships`, after with the rooms; `view({ az: 15, el: 2, dist: 0.45, look: [0, 0.36, 0] })` and, close, `view({ az: 40, el: -4, dist: 0.2, look: [0, 0.36, 0] })`.

| pair | what changed, and what did not |
| --- | --- |
| `windows-before.jpg`, `windows-after.jpg` (High) | a band of flat lit squares, each with a lamp bar, is a band of small rooms: a lit back wall over a dark run of furniture, the walls and floor. From further off a room is its mean, so the band no longer sparkles |
| `windows-close-before.jpg`, `windows-close-after.jpg` (High) | a flat pane becomes a room a window deep whose walls move as the eye does; the dark panes are glass as they were |
| `windows-close-low-before.jpg`, `windows-close-low-after.jpg` (Low) | the same rooms on Low, the same shader |

A lit pane was two boxes (24 triangles) and is one quad (2) with its room in the shader: Tarae Yards 65,168 triangles to 57,710 at High and 16,430 to 13,040 at Low; the farm 45,300 to 42,654, the trading post 54,900 to 49,494. A planned station is one draw more a cut (its rooms). Software GL only: the shader has not been timed on a chip.
