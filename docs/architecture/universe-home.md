# Architecture: the home stations’ insides

The six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal), walked: each a place of its own on the spine the landing built, a file a station, with a section here a station. How the ship lands in a station’s bay, goes down the lift, walks through the screen into the page and launches back out is [a home station’s bay](universe-space.md#a-home-stations-bay); the rest of `src/components/universe/` is in [the universe map](universe.md). Open work is in [the insides’ hand-off](../superpowers/HANDOFF-home-insides.md); what landed, in [the universe’s record](../superpowers/landed/universe.md). One of the map’s parts: [the index](../architecture.md) lists them all.

## Where things live

### The home stations’ insides

- `scripts/home-inside-check.mjs` — a home station’s inside looked at room by room in a browser. It starts its own dev server, parks the ship by the station, lands by E with the walk chosen, then stands you in each room in turn (the dock’s `put`: a walk across a bay drawn in software takes minutes) and takes a picture from each end with the whole frame’s draw calls and triangles, the chip’s textures and geometries; a page error or a frame over half its quality level’s row of `src/lib/budgets.js` fails it (`--no-budget` reports only). `--station <id>|all`, `--quality`, `--rooms`, `--at "x,z,yaw"` for a view of your own, `--card <slot>` for an exhibit’s card; pictures and `report.json` into `lab/home-inside/`.
- `src/components/universe/places/home/` — the six stations, a file each ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), [the decision](../decisions/2026-12-13-a-home-station-is-a-file-of-its-own-on-a-shared-spine.md)). `index.js` (pure, tested) is the registry (`STATIONS`, `stationOf`) and says a station’s shape: its `hall` (kind, size, height), its own room `kinds`, its `wings` (rooms and doors of its own off the spine, in the rooms library’s format, given the spine’s boxes) and its `things` (placed with `places/homePlan.js`’s tools: `panel`, `prop`, `onWall`). `home.js`, `experience.js`, `projects.js`, `resume.js`, `contact.js` and `terminal.js` are the stations (a station may keep more files beside its own: Projects’ `projectsMoves.js`, [below](#projects-the-workshop)). A station’s own scene, a file named for it beside them (its id, then `Scene.js`), is found by its name by `places/homeDress.js` (a glob, so it is fetched with its station and no other) and exports `createScene({ id, tier, accent, plan, things, words, inRoom, keep, load, shows })` → `{ ready?, update?(dt, me), dispose?() }`: what moves or is built in code there, drawn only while its room is, stepped with who walks (`me`: x, z, yaw, room). `places/homePlan.js` lays each on the spine (the bay, the lobby, the hall, the screen room) and `index.test.js` holds each to a station the rooms library takes. Dev hook: `window.__universeDebug.dock.put(x, z, yaw)` stands you anywhere inside; `dock.now().me` says where you are and the rooms there are. Checked by `scripts/home-inside-check.mjs`.

## Home: the concourse

`home/home.js`. Today the atrium alone, 24 by 16 m under a 9 m roof: the portrait, what I work on now, off the clock, Northeastern, the three rows of skills and the focus areas on its walls, a hologram turning over the holotable, a shelf and a sofa. To come: [the hand-off](../superpowers/HANDOFF-home-insides.md), H1.

## Experience: the hall of roles

`home/experience.js`. Today a gallery 14 by 32 m, 7 m tall: a case a role against the walls, left and right in turn, the oldest by the lobby, each with its plaque and its badge, and the timeline down the floor. To come: H2.

## Projects: the workshop

`home/projects.js` (pure; its plan’s rules are `home/projectsMoves.test.js`’s): a working foundry ([the decision](../decisions/2026-12-13-the-foundry-moves-by-the-clock-and-is-dressed-from-poly-haven.md), [the evidence](../superpowers/evidence/home-projects-foundry/README.md)). Its rooms:

- **The foundry floor** (the hall, kind `shopfloor`, 48 by 20 m under a 12 m roof: twice the old workshop’s floor and no deeper, so the walk to the screen is what it was, straight down a lane kept clear). A bench a project along its walls (three featured, slots `project0` to `project2`; the five others, `other0` to `other4`), each a desk with a model of its own on it and its plaque over it; the old workbench with what else is on the go (`bench`). A conveyor of prototypes along the north wall with three robot arms at it, a build cell where two more weld a rover on a turntable, a gantry crane overhead taking a crate from the conveyor’s end to the stack, a machining centre, a press with its ram going, a catwalk above (seen, with its caged ladder; not walked yet), the air duct and pipes overhead, the shop’s kit round them.
- **The test range** (west, 16 by 20 m): three lanes from the firing line’s barriers to the targets’ rail, a probe a lane; its panel (`range`) is the Game Boy emulator’s test suite, in the page’s words.
- **The arcade** (east, 16 by 20 m): the emulator’s console in the middle with its words on its plinth (`console`), six cabinets round the walls, a corner to play in, the way to Dot Matrix (`world`).
- **The fabricator** (north-east, beside the screen room, 16 by 12 m): the printer, and what the projects are made of (`fab`, every project’s stack).

`projects.js` exports `SET`, where the set pieces stand; it gives the walker their ground and `home/projectsScene.js` draws them from it, so the two never disagree. `home/projectsMoves.js` (pure, tested) says how they move, each a function of the time alone: `craneAt` (the crane’s round: out, down, up with the crate, across, down, up), `beltAt`, `armAt` and `armTip` (an arm’s joints from three poses a job, and where its tool is), `targetAt` (a target on its rail, the bolt on its way, the flash as a test lands), `pressAt` and `printAt` (the head’s rows and how much of the print stands). `home/projectsScene.js` builds what code builds (a merged mesh a room for what is lit and one for what glows, vertex colours on one material each; the arms’ links instanced; the crane, the turntable, the printer’s gantry and the belt a mesh each) and steps a room’s only while it is drawn. It has no light of its own: the lamps’ glows are unlit, the crane’s cone and pool and the welders’ orange on the floor additive.

The words are `places/homeWords.js`’s `projects()`, from `src/data/projects.js`. The models: the station’s Meshy pieces (the handheld, the workbench, the sofa), twenty-three of Poly Haven’s (CC0) cut by `scripts/home-projects-cc0.mjs` into `public/models/universe/home/projects/` (three cuts each, `index.json` and `credits.json` beside them; [where they came from](../assets/poly-haven-home-projects.md)), and by their URL the space kit’s rover and C-137’s two arcade cabinets. `scripts/meshy-home-projects.mjs` holds the words for the station’s own Meshy pieces (a model a project, the cabinet, the keepsake) and `scripts/meshy-home-projects-tasks.json` their task ids: none is made yet. Checked by `node scripts/home-inside-check.mjs --station projects`. To come: [the hand-off](../superpowers/HANDOFF-home-insides.md), H3’s part two.

## Résumé: the archive

`home/resume.js`. Today an archive 16 by 20 m, 7 m tall: four cabinets, the résumé on a lectern and its four sections as papers on the walls. To come: H4.

## Contact: the comms room

`home/contact.js`. Today a comms room 16 by 16 m, 7 m tall, its east and west walls windows to space: the console, the dish and a panel a channel (email, GitHub, LinkedIn, this site). To come: H5.

## The Terminal: the server room

`home/terminal.js`. Today a server room 16 by 24 m, 6 m tall: two rows of four racks, their lights blinking, the old terminal typing a session, the shell’s `help` and `neofetch` on the walls. To come: H6.
