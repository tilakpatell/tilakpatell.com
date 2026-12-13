# Architecture: the home stations’ insides

The six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal), walked: each a place of its own on the spine the landing built, a file a station, with a section here a station. How the ship lands in a station’s bay, goes down the lift, walks through the screen into the page and launches back out is [a home station’s bay](universe-space.md#a-home-stations-bay); the rest of `src/components/universe/` is in [the universe map](universe.md). Open work is in [the insides’ hand-off](../superpowers/HANDOFF-home-insides.md); what landed, in [the universe’s record](../superpowers/landed/universe.md). One of the map’s parts: [the index](../architecture.md) lists them all.

## Where things live

### The home stations’ insides

- `scripts/home-inside-check.mjs` — a home station’s inside looked at room by room in a browser. It starts its own dev server, parks the ship by the station, lands by E with the walk chosen, then stands you in each room in turn (the dock’s `put`: a walk across a bay drawn in software takes minutes) and takes a picture from each end with the whole frame’s draw calls and triangles, the chip’s textures and geometries; a page error or a frame over half its quality level’s row of `src/lib/budgets.js` fails it (`--no-budget` reports only). `--station <id>|all`, `--quality`, `--rooms`, `--at "x,z,yaw"` for a view of your own, `--card <slot>` for an exhibit’s card; pictures and `report.json` into `lab/home-inside/`.
- `src/components/universe/places/home/` — the six stations, a file each ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), [the decision](../decisions/2026-12-13-a-home-station-is-a-file-of-its-own-on-a-shared-spine.md)). `index.js` (pure, tested) is the registry (`STATIONS`, `stationOf`) and says a station’s shape: its `hall` (kind, size, height), its own room `kinds`, its `wings` (rooms and doors of its own off the spine, in the rooms library’s format, given the spine’s boxes) and its `things` (placed with `places/homePlan.js`’s tools: `panel`, `prop`, `onWall`). `home.js`, `experience.js`, `projects.js`, `resume.js`, `contact.js` and `terminal.js` are the stations. A station’s own scene, a file named for it beside them (its id, then `Scene.js`), is found by its name by `places/homeDress.js` (a glob, so it is fetched with its station and no other) and exports `createScene({ id, tier, accent, plan, things, words, inRoom, keep, load, shows })` → `{ ready?, update?(dt, me), dispose?() }`: what moves or is built in code there, drawn only while its room is, stepped with who walks (`me`: x, z, yaw, room). `places/homePlan.js` lays each on the spine (the bay, the lobby, the hall, the screen room) and `index.test.js` holds each to a station the rooms library takes. Dev hook: `window.__universeDebug.dock.put(x, z, yaw)` stands you anywhere inside; `dock.now().me` says where you are and the rooms there are. Checked by `scripts/home-inside-check.mjs`.
- `src/components/universe/places/homeLights.js` — a home station’s light of its own: lamps that are a room’s, a grade a room, your lead’s shadow ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part D; [the decision](../decisions/2026-12-13-a-stations-lamps-are-a-fixed-pool-handed-to-the-nearest.md)). `homeLights.js` (pure, tested) says the shape of a station’s `lights` rows and its `grade` at its head, makes the rows whole (`lampsOf`), says what is wrong with them (`lightProblems`, which its test holds every station to), eases a grade through a door (`sharesAt`, `gradeAt`) and picks the lamps the pool takes (`pickLamps`, `POOL` the count a quality level); the easing and the pool’s fade are proved in `proofs/Proofs/HomeLights.lean`. `homeLamps.js` (tested) draws it: the pool of real lights, each lamp’s fitting, lens, cone and floor pool in four meshes a lit room, the grade on the scene’s three lights, the reflections and the walls’ strips turned down, the shadows. `homeDock.js` makes it with the station; `dockScene.js` puts the pool in the scene while the map is hidden, waits for that before it makes the build’s shaders, steps it as you walk and gives the room’s exposure to `scene.js`; `insideLight.js`’s `indoorRoom` takes a station’s own colours for what its metal reflects. [How a station is lit](#how-a-station-is-lit) says how to add to one. Checked by `scripts/home-inside-check.mjs`, which now times a frame too (`ms`).

## Home: the concourse

`home/home.js`. Today the atrium alone, 24 by 16 m under a 9 m roof: the portrait, what I work on now, off the clock, Northeastern, the three rows of skills and the focus areas on its walls, a hologram turning over the holotable, a shelf and a sofa. To come: [the hand-off](../superpowers/HANDOFF-home-insides.md), H1.

## Experience: the hall of roles

`home/experience.js`. Today a gallery 14 by 32 m, 7 m tall: a case a role against the walls, left and right in turn, the oldest by the lobby, each with its plaque and its badge, and the timeline down the floor. Lit as a museum is (lane F3, the last properties of its object): the hall dark, its walls’ strips and its reflections turned down, a warm spot from the roof on each role’s case and a strip of the station’s colour either side of the timeline; the bay, the lobby and the screen room keep the hangar’s light. To come: H2, which makes that light its own.

## Projects: the workshop

`home/projects.js`. Today a workshop 24 by 20 m, 9 m tall: the Game Boy emulator’s console in the middle with its words on its plinth, three projects’ cases and the bench. To come: H3.

## Résumé: the archive

`home/resume.js`. Today an archive 16 by 20 m, 7 m tall: four cabinets, the résumé on a lectern and its four sections as papers on the walls. To come: H4.

## Contact: the comms room

`home/contact.js`. Today a comms room 16 by 16 m, 7 m tall, its east and west walls windows to space: the console, the dish and a panel a channel (email, GitHub, LinkedIn, this site). To come: H5.

## The Terminal: the server room

`home/terminal.js`. Today a server room 16 by 24 m, 6 m tall: two rows of four racks, their lights blinking, the old terminal typing a session, the shell’s `help` and `neofetch` on the walls. To come: H6.

## How a station is lit

A station’s file (`home/<id>.js`) says its light in two properties; `places/homeLights.js`’s head gives every field and its default. Nothing is drawn by the station: `places/homeLamps.js` draws the rows.

- **`lights`**: rows, or a function `({ B, H, things, glow }) → rows` given every room’s box, the hall’s, what `homePlan.js` placed (so a lamp can be put over a prop by its `piece`) and the station’s colour. A row is a `spot` (`at`, `to`, `colour`, `strength` in candela, `reach`, and `angle`, `soft`, `cone`, `pool`, `fitting`, `shadow` where the defaults do not serve), a `point` (`at`, `colour`, `strength`, `reach`, `glow`, `pool`) or a `strip` along the floor (`from`, `to`, `colour`, `strength`, `reach`, `spill`). Strength at d metres is `strength / d²`, beside the roof’s key of 2.7: a case 5 m under a 260 cd spot gets about 10.
- **`grade`**: `{ base, rooms: { [room id]: grade }, reflect }`. A grade sets the roof’s `key`, the `fill` and the `ambient` there (and their colours), the `haze` (how much a cone shows), the `exposure`, the walls’ own `strips` and the `reflections`, each INDOORS’s where it says nothing; it eases over 3 m either side of a door. `reflect` gives the colours of the room the station’s metal reflects. A dark room needs `strips` and `reflections` turned well down (Experience: 0.02 and 0.16), or the kit’s strips and the hangar’s reflections light it evenly whatever the three lights do.
- **The pool** decides how many rows are real light at once (`POOL`: 2 spots and 1 point on low, 3 and 2 on mid, 5 and 2 on high, 8 and 3 on ultra): the nearest to you, so a room may have many more rows than that. Rows are still; a light that moves is the station’s scene’s to ask for (the decision’s “revisit when”).
- **Checked** by `npx vitest run src/components/universe/places/homeLights.test.js` (every station’s rows and grades sound: a room that is there, a lamp inside it and under its roof) and looked at with `node scripts/home-inside-check.mjs --station <id> --quality mid` and again at `high` (the shadows), each frame’s calls, triangles and time in `report.json`.
