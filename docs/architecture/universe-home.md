# Architecture: the home stations’ insides

The six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal), walked: each a place of its own on the spine the landing built, a file a station, with a section here a station. How the ship lands in a station’s bay, goes down the lift, walks through the screen into the page and launches back out is [a home station’s bay](universe-space.md#a-home-stations-bay); the rest of `src/components/universe/` is in [the universe map](universe.md). Open work is in [the insides’ hand-off](../superpowers/HANDOFF-home-insides.md); what landed, in [the universe’s record](../superpowers/landed/universe.md). One of the map’s parts: [the index](../architecture.md) lists them all.

## Where things live

### The home stations’ insides

- `scripts/home-inside-check.mjs` — a home station’s inside looked at room by room in a browser. It starts its own dev server, parks the ship by the station, lands by E with the walk chosen, then stands you in each room in turn (the dock’s `put`: a walk across a bay drawn in software takes minutes) and takes a picture from each end with the whole frame’s draw calls and triangles, the chip’s textures and geometries; a page error or a frame over half its quality level’s row of `src/lib/budgets.js` fails it (`--no-budget` reports only). `--station <id>|all`, `--quality`, `--rooms`, `--at "x,z,yaw"` for a view of your own, `--card <slot>` for an exhibit’s card; pictures and `report.json` into `lab/home-inside/`.
- `src/components/universe/places/home/` — the six stations, a file each ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), [the decision](../decisions/2026-12-13-a-home-station-is-a-file-of-its-own-on-a-shared-spine.md)). `index.js` (pure, tested) is the registry (`STATIONS`, `stationOf`) and says a station’s shape: its `hall` (kind, size, height, and its `floors` where it is more than one deck), its own room `kinds`, its `wings` (rooms and doors of its own off the spine, in the rooms library’s format, given the spine’s boxes) and its `things` (placed with `places/homePlan.js`’s tools: `panel`, `prop`, `onWall`). `home.js`, `experience.js`, `projects.js`, `resume.js`, `contact.js` and `terminal.js` are the stations. A station’s own scene, a file named for it beside them (its id, then `Scene.js`), is found by its name by `places/homeDress.js` (a glob, so it is fetched with its station and no other) and exports `createScene({ id, tier, accent, plan, things, words, inRoom, keep, load, url, shows })` → `{ ready?, update?(dt, me), dispose?() }`: what moves or is built in code there, drawn only while its room is, stepped with who walks (`me`: x, z, yaw, room). `places/homePlan.js` lays each on the spine (the bay, the lobby, the hall, the screen room) and `index.test.js` holds each to a station the rooms library takes. Dev hook: `window.__universeDebug.dock.put(x, z, yaw)` stands you anywhere inside; `dock.now().me` says where you are and the rooms there are. Checked by `scripts/home-inside-check.mjs`.

## Home: the concourse

`home/home.js`. Today the atrium alone, 24 by 16 m under a 9 m roof: the portrait, what I work on now, off the clock, Northeastern, the three rows of skills and the focus areas on its walls, a hologram turning over the holotable, a shelf and a sofa. To come: [the hand-off](../superpowers/HANDOFF-home-insides.md), H1.

## Experience: the hall of roles

`home/experience.js`. Today a gallery 14 by 32 m, 7 m tall: a case a role against the walls, left and right in turn, the oldest by the lobby, each with its plaque and its badge, and the timeline down the floor. To come: H2.

## Projects: the workshop

`home/projects.js`. Today a workshop 24 by 20 m, 9 m tall: the Game Boy emulator’s console in the middle with its words on its plinth, three projects’ cases and the bench. To come: H3.

## Résumé: the archive

A library two decks tall ([the decision](../decisions/2026-12-13-the-archives-upper-deck-stands-on-its-book-walls.md), [the evidence](../superpowers/evidence/home-archive/README.md)): the reading room on the spine, 36 by 20 m under an 11 m roof, and three wings off its upper deck. To come: [the hand-off](../superpowers/HANDOFF-home-insides.md), H4’s part two (its regulars, things to do and lamplight).

- `home/resume.js` (pure; `resume.test.js`) is the plan. `ARCHIVE` holds its numbers (the upper deck 4.4 m up) and `archiveOf(at)` everything the plan and the scene both stand on: the galleries as blocks (a floor is solid to the ground in the rooms library, so what is under a gallery is the book wall that carries it), the two stairs of twelve risers that flank the way in, the balustrades, the rows bookcases stand in, the ladders’ rails, the carts’ way. The hall says its decks as `hall.floors` (`home/index.js`’s shape; `places/homePlan.js` hands them to the room). The nave, 8 m wide from the lobby’s door to the screen’s, holds nothing: the walk to the screen is the 20 m it was. On the ground: the celestial globe and the archivist’s desk either side of the nave, four reading tables, and the résumé’s four sections in standing frames. Up the stairs: the stacks to the west (22 by 20 m, eight rows of shelves either side of an avenue), the round vault beyond them (the résumé under glass, the catalogue’s cabinets), the print room to the east (the press, the lectern with the PDF). `CASE` is the models’ sizes as they came. Its words are `places/homeWords.js`’s `resumeHall` (the slots `globe`, `enquiry`, `vault`, `catalogue` and `press` are the archive’s own, cards without a panel).
- `home/resumeScene.js` is what is built in code and what moves, a room’s only while that room is drawn: the galleries’ walnut faces, fascias and balustrades, the stairs and their runners, the floors (painted on canvases: parquet, the runner, the vault’s rings), a walnut lining over the station’s wall units on the upper deck and in the wings, the ceiling’s beams; the two ladders, which keep level with you along their book walls and wander when you are away; the carts up and down the stacks’ avenue, which stop for you; the chandeliers; a flock of books turning in the nave’s void that dips to you, and the tables’ books, which rise and open as you come up; the stars round the globe; the pages going round the print room’s line; the vault’s light. Its special collections, a keepsake a world on plinths along the galleries (the Sorting Hat, the Matrix, a portal gun, an hourglass, a doubloon, an owl), are the repository’s own models, loaded by their URLs.
- `scripts/meshy-home-resume.mjs` (its task ids in `scripts/meshy-home-resume-tasks.json`) made the archive’s fourteen models, three cuts each, into `public/models/universe/home/resume/`; `places/homeDress.js` draws them by `resume/<piece>`.
- Two changes outside the lane’s files, each for a room of more than one deck: `src/lib/rooms/nav.js`’s `route` leaves out a solid that says its height and stands on another deck than the floor at its place (a wall’s units under a gallery turned the way on the gallery; `nav.test.js`), and `places/dockScene.js`’s `put` and its jump stand you on the floor at the place, so `__universeDebug.dock.put` reaches a gallery and an upper room.
- Checked by `node scripts/home-inside-check.mjs --station resume` (the upper rooms too); a gallery by `--at "-15.5,-12,0"`.

## Contact: the comms room

`home/contact.js`. Today a comms room 16 by 16 m, 7 m tall, its east and west walls windows to space: the console, the dish and a panel a channel (email, GitHub, LinkedIn, this site). To come: H5.

## The Terminal: the server room

`home/terminal.js`. Today a server room 16 by 24 m, 6 m tall: two rows of four racks, their lights blinking, the old terminal typing a session, the shell’s `help` and `neofetch` on the walls. To come: H6.
