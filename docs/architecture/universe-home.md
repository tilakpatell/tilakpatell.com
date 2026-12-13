# Architecture: the home stations’ insides

The six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal), walked: each a place of its own on the spine the landing built, a file a station, with a section here a station. How the ship lands in a station’s bay, goes down the lift, walks through the screen into the page and launches back out is [a home station’s bay](universe-space.md#a-home-stations-bay); the rest of `src/components/universe/` is in [the universe map](universe.md). Open work is in [the insides’ hand-off](../superpowers/HANDOFF-home-insides.md); what landed, in [the universe’s record](../superpowers/landed/universe.md). One of the map’s parts: [the index](../architecture.md) lists them all.

## Where things live

### The home stations’ insides

- `scripts/home-inside-check.mjs` — a home station’s inside looked at room by room in a browser. It starts its own dev server, parks the ship by the station, lands by E with the walk chosen, then stands you in each room in turn (the dock’s `put`: a walk across a bay drawn in software takes minutes) and takes a picture from each end with the whole frame’s draw calls and triangles, the chip’s textures and geometries; a page error or a frame over half its quality level’s row of `src/lib/budgets.js` fails it (`--no-budget` reports only). `--station <id>|all`, `--quality`, `--rooms`, `--at "x,z,yaw"` for a view of your own, `--card <slot>` for an exhibit’s card, `--talk <who>` to stand before one of the cast, shoot their prompt, press E and shoot their line, `--eyes` to look through your own eyes; a row says how many are in the station and how many alive (`folk`); pictures and `report.json` into `lab/home-inside/`.
- `src/components/universe/places/home/` — the six stations, a file each ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), [the decision](../decisions/2026-12-13-a-home-station-is-a-file-of-its-own-on-a-shared-spine.md)). `index.js` (pure, tested) is the registry (`STATIONS`, `stationOf`) and says a station’s shape: its `hall` (kind, size, height), its own room `kinds`, its `wings` (rooms and doors of its own off the spine, in the rooms library’s format, given the spine’s boxes) and its `things` (placed with `places/homePlan.js`’s tools: `panel`, `prop`, `onWall`). `home.js`, `experience.js`, `projects.js`, `resume.js`, `contact.js` and `terminal.js` are the stations. A station’s own scene, a file named for it beside them (its id, then `Scene.js`), is found by its name by `places/homeDress.js` (a glob, so it is fetched with its station and no other) and exports `createScene({ id, tier, accent, plan, things, words, inRoom, keep, load, shows })` → `{ ready?, update?(dt, me), dispose?() }`: what moves or is built in code there, drawn only while its room is, stepped with who walks (`me`: x, z, yaw, room). `places/homePlan.js` lays each on the spine (the bay, the lobby, the hall, the screen room) and `index.test.js` holds each to a station the rooms library takes. Dev hook: `window.__universeDebug.dock.put(x, z, yaw)` stands you anywhere inside; `dock.now().me` says where you are and the rooms there are. Checked by `scripts/home-inside-check.mjs`.
- `src/components/universe/places/homeCast.js`, `homeFolk.js`, `HomeSay.jsx` — the visitors: who is in a home station, where, and what they do (lane F1; [the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part B; [the decision](../decisions/2026-12-13-a-stations-people-are-still-copies-and-the-nearest-alive.md); [the evidence](../superpowers/evidence/home-visitors/README.md)). `homeCast.js` (pure, tested; its turn and a walker’s pace proved in `proofs/Proofs/HomeCast.lean`) owns the table of who can turn up (`FOLK`: sixty-odd figures from every world and the universe’s own eight aliens, each a model by its URL with its height, its rig and its clips; no world’s code is imported), the shape of a station’s `cast` rows (said at its head: `who`, `room`, `does` stand, sit, work or walk, `at`, `to`, `line`, `core`), where each is placed by the seed (`castOf`: clear of the furniture, the doors, the pad and the way down the middle; standers face to face, a sitter on a sofa, a worker beside a panel, a walker’s round), who is alive (`pickLive`, `LIVE` by quality level), who you are at (`talkNear`), the greeting (`greetStep`) and a walker’s step (`stepWalk`). `homeFolk.js` draws them: everyone a still copy baked from its idle and instanced, a draw a body a room; the nearest few alive on `src/lib/three/animator.js` under `animBudget.js`; walkers on `src/lib/rooms/nav.js`, the doors opening for them. `places/homeDress.js` makes it with the station and hands it who walks; `places/dockScene.js` asks it who you face (a spot of kind `talk`) and walks you round whoever stands; E is `scene.js`’s `homeSay`, shown by `HomeSay.jsx` on the HUD kit’s Bubble. Its models: `public/models/universe/home/folk/` (`scripts/meshy-home-f1.mjs`, its task ids in `scripts/meshy-home-f1-tasks.json`). Dev hook: `window.__universeDebug.dock.now().me.folk` (`people`, `live`). Checked by `scripts/home-inside-check.mjs --talk <who> --eyes`.

## Home: the concourse

`home/home.js`. Today the atrium alone, 24 by 16 m under a 9 m roof: the portrait, what I work on now, off the clock, Northeastern, the three rows of skills and the focus areas on its walls, a hologram turning over the holotable, a shelf and a sofa; and thirteen regulars from several worlds (its `cast`, the last property of its object: lane F1’s showing, Home’s own lane’s to make its own), one walking between the lobby and the hall, one sat, one at work, two in the bay. To come: [the hand-off](../superpowers/HANDOFF-home-insides.md), H1.

## Experience: the hall of roles

`home/experience.js`. Today a gallery 14 by 32 m, 7 m tall: a case a role against the walls, left and right in turn, the oldest by the lobby, each with its plaque and its badge, and the timeline down the floor. To come: H2.

## Projects: the workshop

`home/projects.js`. Today a workshop 24 by 20 m, 9 m tall: the Game Boy emulator’s console in the middle with its words on its plinth, three projects’ cases and the bench. To come: H3.

## Résumé: the archive

`home/resume.js`. Today an archive 16 by 20 m, 7 m tall: four cabinets, the résumé on a lectern and its four sections as papers on the walls. To come: H4.

## Contact: the comms room

`home/contact.js`. Today a comms room 16 by 16 m, 7 m tall, its east and west walls windows to space: the console, the dish and a panel a channel (email, GitHub, LinkedIn, this site). To come: H5.

## The Terminal: the server room

`home/terminal.js`. Today a server room 16 by 24 m, 6 m tall: two rows of four racks, their lights blinking, the old terminal typing a session, the shell’s `help` and `neofetch` on the walls. To come: H6.
