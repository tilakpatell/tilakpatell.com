# Architecture: the home stations’ insides

The six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal), walked: each a place of its own on the spine the landing built, a file a station, with a section here a station. How the ship lands in a station’s bay, goes down the lift, walks through the screen into the page and launches back out is [a home station’s bay](universe-space.md#a-home-stations-bay); the rest of `src/components/universe/` is in [the universe map](universe.md). Open work is in [the insides’ hand-off](../superpowers/HANDOFF-home-insides.md); what landed, in [the universe’s record](../superpowers/landed/universe.md). One of the map’s parts: [the index](../architecture.md) lists them all.

## Where things live

### The home stations’ insides

- `scripts/home-home-models.mjs` — fetches the Home station’s CC0 furniture from Poly Haven (stools, tables, lamps, chairs, benches, plants, a tree, rocks, a bronze) into `public/models/universe/home/home/`, three cuts a model named as `places/homeDress.js`’s `homeUrl` asks (`<name>hq.glb`, `<name>.glb`, `<name>lo.glb`), with `index.json` (each cut’s triangles and bytes) and each one’s credit in `public/games/credits.json` ([where it comes from](../assets/home-stations.md)). `node scripts/home-home-models.mjs [name …] [--again]`.
- `scripts/home-inside-check.mjs` — a home station’s inside looked at room by room in a browser. It starts its own dev server, parks the ship by the station, lands by E with the walk chosen, then stands you in each room in turn (the dock’s `put`: a walk across a bay drawn in software takes minutes) and takes a picture from each end with the whole frame’s draw calls and triangles, the chip’s textures and geometries; a page error or a frame over half its quality level’s row of `src/lib/budgets.js` fails it (`--no-budget` reports only). `--station <id>|all`, `--quality`, `--rooms`, `--at "x,z,yaw"` for a view of your own, `--card <slot>` for an exhibit’s card; pictures and `report.json` into `lab/home-inside/`.
- `src/components/universe/places/home/` — the six stations, a file each ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), [the decision](../decisions/2026-12-13-a-home-station-is-a-file-of-its-own-on-a-shared-spine.md)). `index.js` (pure, tested) is the registry (`STATIONS`, `stationOf`) and says a station’s shape: its `hall` (kind, size, height), its own room `kinds`, its `wings` (rooms and doors of its own off the spine, in the rooms library’s format, given the spine’s boxes) and its `things` (placed with `places/homePlan.js`’s tools: `panel`, `prop`, `onWall`). `home.js`, `experience.js`, `projects.js`, `resume.js`, `contact.js` and `terminal.js` are the stations. A station’s own scene, a file named for it beside them (its id, then `Scene.js`), is found by its name by `places/homeDress.js` (a glob, so it is fetched with its station and no other) and exports `createScene({ id, tier, accent, plan, things, words, inRoom, keep, load, shows })` → `{ ready?, update?(dt, me), dispose?() }`: what moves or is built in code there, drawn only while its room is, stepped with who walks (`me`: x, z, yaw, room). `places/homePlan.js` lays each on the spine (the bay, the lobby, the hall, the screen room) and `index.test.js` holds each to a station the rooms library takes. Dev hook: `window.__universeDebug.dock.put(x, z, yaw)` stands you anywhere inside; `dock.now().me` says where you are and the rooms there are. Checked by `scripts/home-inside-check.mjs`.

## Home: the concourse

`home/home.js` (pure, tested by `home/home.test.js`), drawn by `home/homeScene.js` ([the decision](../decisions/2026-12-13-the-concourse-grows-sideways-under-an-orrery-hung-over-the-way.md), [the pictures and the counts](../superpowers/evidence/home-concourse/README.md)). The hub every crew passes through, 1,680 m² where the atrium was 384:

- **The atrium** (the hall on the spine), 48 by 16 m: as deep as it was, so the walk from the ship to the screen is the same length and straight ahead, and twice as wide either side of it. Its slab is 13 m up, out of sight over a false ceiling at 8.5 m (`ATRIUM.soffit`) with a dome let into it over the middle, the sun in the dome among stars behind bronze ribs (one shader on the dome’s cap). The portrait, the shelf, “Now”, Northeastern and the focus areas are on its walls, the holotable’s lounge is west of the way and a ring of chairs east of it, and each wing’s name is over its door.
- **The orrery** hangs under the dome, over the way and clear of heads (`ORRERY`): the home sun, three armillary rings turning, and every world of the home system on a ring of its own, the six stations each a lit pod in its station’s colour. Each hangs on the bearing it has from the sun on the map this moment (`orreryPlace`, from `systems.js`’s `worldAt` on `worldsNow.js`’s clock), so the six go round here as they do out there; the system is drawn on the floor under it, and its plaque is on the north wall.
- **The cantina** (west, 18 by 20 m, 5 m): the inside kit’s bar with stools along it, five tables each under a hung lamp, two booths, “Off the clock” on its wall.
- **The garden** (east, 18 by 20 m, 10 m): a pool with ripples going out from a bronze in its middle, four raised beds with a tree in each, benches, fireflies, and the three rows of skills on its walls.
- **The observation gallery** (north-east, beside the screen room, 16 by 12 m, 7 m; the kit’s `observation` kind, so its north and east walls are windows to space): chairs in pairs turned to the windows, a globe of light turning on its stand, and the worlds out of the windows named on its wall.
- **The lobby** has the directory: every page of the site on a panel, and E at it opens a card with a link to each.

`home.js` owns the plan (the hall, the three wings, every panel and its slot, what the walker goes round) and `furnitureOf`, where each of the seventy-odd pieces of CC0 furniture stands; the scene draws them (one instanced mesh a part of each model a room), with everything built in code: the ceiling and dome, the orrery, the pool and beds, the lamps’ glows and their pools of light. The new exhibits’ words (`orrery`, `directory`, `worlds`, the wings’ signs) are `places/homeWords.js`’s, as the rest are. To come, part two (the regulars, the things to do, its light): [the hand-off](../superpowers/HANDOFF-home-insides.md), H1.

## Experience: the hall of roles

`home/experience.js`. Today a gallery 14 by 32 m, 7 m tall: a case a role against the walls, left and right in turn, the oldest by the lobby, each with its plaque and its badge, and the timeline down the floor. To come: H2.

## Projects: the workshop

`home/projects.js`. Today a workshop 24 by 20 m, 9 m tall: the Game Boy emulator’s console in the middle with its words on its plinth, three projects’ cases and the bench. To come: H3.

## Résumé: the archive

`home/resume.js`. Today an archive 16 by 20 m, 7 m tall: four cabinets, the résumé on a lectern and its four sections as papers on the walls. To come: H4.

## Contact: the comms room

`home/contact.js`. Today a comms room 16 by 16 m, 7 m tall, its east and west walls windows to space: the console, the dish and a panel a channel (email, GitHub, LinkedIn, this site). To come: H5.

## The Terminal: the core

`home/terminal.js` (pure, tested by `home/terminal.test.js`), `home/terminalScene.js`, `scripts/home-terminal-kit.mjs` ([the decision](../decisions/2026-12-13-the-terminals-core-is-drawn-in-code-and-dressed-from-the-kit.md), [the numbers](../superpowers/evidence/home-terminal/README.md)). A mainframe, seven rooms:

- **The server hall**, 36 by 24 m under an 8 m roof (the server room was 16 by 24): sixty racks in six rows (`AISLES`), face to face over three cold aisles and back to back over two hot ones. The middle aisle is cold and clear, so the screen is straight ahead and no further than it was. Each hot aisle is shut in under amber glass, a door at each end of each run, and is a solid to the walker. Cross aisles lead to the wings’ doors. Cable trays overhead carry dashes of light west to the core.
- **The core chamber**, west, round (`round: true`, 28 m across, 14 m tall): a ring of deck round a square well 16 m a side (`CORE`), a bridge from the door’s side to the platform round the data core. The core is a column from the well’s foot, 26 m down, to the roof: its inner light scrolls, a sheath round it, five rings turning on their own tilts, a pulse falling down it into the well. It turns faster and beats quicker the nearer you stand (`update(dt, me)`). Consoles and pipe columns stand round the wall (`coreRing`); conduits cross the deck to the well.
- **The operator’s den**, north-east, 12 by 12 m: the old terminal’s desks (the exhibit that says the shell), the big screen typing, `help` and `neofetch`, and a bank of twelve small scopes drawn as you watch (one canvas, repainted five times a second while the den is in sight).
- **The cooling plant**, south-east, 14 by 12 m (`PLANT`): six chillers, a fan turning on each, four fans in the walls, pipe runs overhead, cold air rising.

The words are `places/homeWords.js`’s, by slot: `rack`, `crt`, `help`, `fetch` as before, and `cold`, `hot`, `core`, `well` (counts read from `src/data/`) and `cooling`.

What stands there: the racks and the old terminal are the landing’s Meshy pieces; the rest is twenty-two pieces cut from the station kit’s own pack (Quaternius’s MegaKit, CC0) by `scripts/home-terminal-kit.mjs` into `public/models/universe/home/terminal/kit.glb` (its sheets at 1,024; `kitlo.glb` at 512 for low), credited in `public/games/credits.json`. The scene merges every still piece into one mesh a room a material; only the fans’ blades, the core’s rings and the motes are stepped. It adds no light: what glows is unlit, and the core’s pulse is its glow’s, until the light’s lane gives the station lamps.

Checked by `node scripts/home-inside-check.mjs --station terminal --quality mid --at "-21,-20,1.5708;-29.5,-20,1.5708;20,-26,-1.5708;20,-14,-1.5708"` (the chamber from its door, the platform, the den and the plant from theirs: a small room’s own shot stands the camera in its wall). To come: [the hand-off](../superpowers/HANDOFF-home-insides.md), H6’s second part.
