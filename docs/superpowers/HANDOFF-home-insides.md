# Hand-off: the home stations’ insides

A lane of the universe map (`src/components/universe/places/home/`): the six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal) made places of their own to walk, each big, lit well, with visitors from the worlds and things to do; and the Classic site and the Universe a step apart, with no loading between them. Today each station is still the four rooms the landing bays built (the bay, a lobby, a hall, the screen room; `docs/architecture/universe-home.md`), a station to a file since lane 0, with nobody in it, nothing to do but read and the same three lights everywhere; and leaving the map for a classic page throws the map away. The docks’ hand-off (`HANDOFF-docks.md`, lane 12) keeps what is left of the landing itself: the bay, the seal, the lift, the launch.

## The designs

- `specs/2026-12-13-home-stations-lived-in-design.md`: what the owner asked, what is there and what is missing, the design in seven parts (a file a station, the visitors, things to do, the light, the six stations, the models, the two sites a step apart), the lanes.
- `../decisions/2026-12-13-a-home-station-is-a-file-of-its-own-on-a-shared-spine.md`: why a station is a file on the spine the landing built, and why what the rooms share is built once.
- `specs/2026-12-11-home-landing-bays-design.md`: the landing, the five rooms, the walk through the screen: what this lane builds on.
- `../decisions/2026-12-07-the-two-views-meet-under-a-veil.md`: the switch between the two sites as it is, which lane S changes.
- `evidence/home-landing-bays/README.md`: what the insides looked like and measured before this lane.

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “home stations’ insides” or a station’s name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

The lanes, each a pull request of its own, merged on its own. A shared system’s lane says its part of a station’s shape at the head of its own pure half, and shows itself at one station with a few rows added as the last property of that station’s object, which the station’s lane then makes its own. F1 has landed (the visitors: `places/homeCast.js`’s head says how a station adds its `cast`); F2, F3 and S run side by side; a station’s first part (H, part one) runs beside them, its second part once F1 to F3 are on `main` (`ls src/components/universe/places/homeCast.js src/components/universe/places/homeDo.js src/components/universe/places/homeLights.js` says). A session works in its lane’s own files; `places/homePlan.js`, `places/homeDress.js` and `places/dockScene.js` are the spine’s, every station’s: a change there is small, said in the pull request, and never a reformat.

- **F2. Things to do** (part C). `places/homeDo.js` (pure, tested: a station’s `todo` rows and their shape, what happening does each, what is done, the save `tp-home-done`, the prize paid once), the `use` spot beside read and page (E there is the station scene’s to answer: `home/<id>Scene.js` gains `use(spot, me)`), the list on the HUD (the kit’s QuestList) and on a board in the bay, a toast as one is done, the prize through `useEarn.js`, a sheet for a thing played (the counter’s, `places/useSheet.js`). Shown at one station (the Terminal: its breakers and its shell, or Home’s orrery) so it is seen working. Adds `todo` to the shape. The hands: keys, a controller and a tablet’s touch each reach every thing to do.
- **F3. The light** (part D). `places/homeLights.js` (pure, tested: a station’s lamps and each room’s grade, their shape; which lamps the pool takes for where you stand; the grade eased through a door, its easing proved in Lean) and its drawing (a fixed pool of lights by quality level made once under the lift, each lamp’s glow, cone and floor pool, the lead’s shadow on high and ultra, a reflections’ room a station in `insideLight.js`). Shown at one station (Experience: a museum’s spots on its cases) with before and after pictures at each quality level and the frame’s count. Adds `lights` and `grade` to the shape.
- **S. The two sites a step apart** (part G). The map kept under a classic page and shown again on its next frame (`src/runtime/useWorld.js`, `runtime.js`, `pages/Universe.jsx`, `App.jsx`’s page key); the map’s code fetched at idle on a classic page and the rest begun as the switch is reached for; the veil lifting on a drawn frame (`components/ViewWay.jsx`, `lib/viewWay.js`); the one switch saying where it puts you, with its key (`components/ViewSwitch.jsx`); the scroll and the ship kept. Its own decision, its numbers (the press to the first frame, both ways, first and second time, before and after) and `scripts/view-way-check.mjs` taught the kept map. Never a phone.

- **H1. Home: the concourse.** Part one: `home/home.js`’s hall grown and its wings (the cantina, the observation gallery, the garden), the orrery and the dome in `home/homeScene.js`, its models. Part two: someone from every world, the things to do (the orrery’s course, the regulars, the bar, the postcards), its light.
- **H2. Experience: the hall of roles.** Part one: `home/experience.js`’s nave, an alcove a role with its diorama, the rotunda, the docent, in `home/experienceScene.js`. Part two: the docents and museum-goers, the passport, the tour and the questions, a museum’s light.
- **H3. Projects: the workshop.** Part one: `home/projects.js`’s floor, the test range, the arcade, the fabricator and the catwalk, the crane, arms and conveyor in `home/projectsScene.js`. Part two: the bots and engineers, the demos, the keepsake, the conveyor, the cabinet, the foundry’s light.
- **H4. Résumé: the archive.** Part one: `home/resume.js`’s reading room on two decks, the stacks, the vault, the print room, the ladders and books in `home/resumeScene.js`. Part two: the scholars and archivists, the archivist’s way, the seals, the print, lamplight.
- **H5. Contact: the comms array.** Part one: `home/contact.js`’s control room, embassy row, the post room, the blister, the dish and the tubes in `home/contactScene.js`. Part two: the envoys and couriers, the dish’s signals, the probe, the coordinates, the night watch’s light.
- **H6. The Terminal: the core.** Part one: `home/terminal.js`’s aisles, the round core chamber over its well, the den, the cooling plant, the core in `home/terminalScene.js`. Part two: the droids and hackers, the shell, the breakers, the logs, the core’s light.

- **Z. The six together.** One walk of each by `scripts/home-inside-check.mjs --station all` at every quality level, the frame’s count beside half its row; the guide’s page for a station’s keys; a supported tablet’s touch; `WORLD_MB`; the pictures in an evidence folder; what a real chip says (the owner’s laptop).

Owed to every lane, since a cloud session draws in software: frame times on a real chip, and touch by hand on a supported tablet.

Left of F1, for whoever takes the visitors on (none of it holds a station’s lane up):

- **The bubble over the speaker’s head.** `places/HomeSay.jsx` holds the kit’s Bubble over the middle of the view, where whoever you face stands; following their head needs the scene to say where it is on the screen each frame.
- **Voices.** A line is read, not heard: `lib/voiced.js` has voices for some of the worlds’ people (the Bubble takes a `voice`).
- **The droids and Cybertron’s bots alive.** The astromech, the power droid and the mouse droid are still copies (`rig: 'still'`); the 2017 game’s droids have clips of their own in packs (`src/lib/three/ownRig.js`), and Cybertron’s bots skeletons with none in their files.
- **A walker out of sight stands still.** Whoever walks is alive first, but only while its room is drawn, and takes one of the level’s few; a station with many walkers, or a crowd walking far off, would want `src/lib/three/crowd.js`’s baked clips.
- **Sitting anywhere but a sofa**, and working at a prop rather than beside a panel: `homeCast.js`’s `SEATS` and its worker’s place are the two tables to grow.

### Meshy

The owner’s key was given for this work (2026-12-13) and holds 10,079 credits (`curl -s https://api.meshy.ai/openapi/v1/balance -H "Authorization: Bearer $MESHY_API_KEY"`). It lives only in a session’s gitignored `.env.local` (`MESHY_API_KEY=…`); it is never printed, committed, or written in a pull request. A cloud session’s environment has an older key of the same name that holds 1 credit, and Node’s `--env-file` gives way to the environment, so a script is run with the file’s key put first: `MESHY_API_KEY="$(grep '^MESHY_API_KEY=' .env.local | cut -d= -f2-)" node scripts/…`. A share a lane, so no lane starves another: 900 a station (H1 to H6), 1,800 for F1’s aliens and their rigs, 300 for F3’s lamps, the rest held back. A lane reads the balance before and after and says both in its pull request; it makes nothing the repository already has (`ls public/models/universe/home public/games/meshy public/models`, and `grep -rn '<the thing>' scripts/meshy*-tasks.json`), and keeps its task ids in a committed `scripts/meshy-home-<lane>-tasks.json` beside its own `scripts/meshy-home-<lane>.mjs` (the pattern: `scripts/meshy-home.mjs` for `scripts/meshy-galaxy-buildings.mjs`), its models in `public/models/universe/home/<id>/`, three cuts each, credited in `public/games/credits.json`.

## Checks

- `npx vitest run src/components/universe/places/home src/components/universe/places/homePlan.test.js src/components/universe/places/homeDock.test.js src/components/universe/places/homeBays.test.js src/lib/homeLanded.test.js`: a file a station, each a station the rooms library takes, every exhibit and the screen walked to, the landing’s rules.
- `node scripts/home-inside-check.mjs --station <id> --quality mid`: lands there, stands you in each room and shoots it both ways into `lab/home-inside/`, with the frame’s draw calls and triangles against half the quality level’s row; `--at "x,z,yaw"` for a view of your own, `--card <slot>` for an exhibit’s card. Every picture looked at.
- By hand, the dev server up and `?quality=mid#/universe`: `__universeDebug.home.press()` parked by a station, then `__universeDebug.dock.put(x, z, yaw)` stands you anywhere inside, `__universeDebug.dock.now().me` says where you are and what rooms there are.
- The switch: `node scripts/view-way-check.mjs`.
- Before any push: the five in `docs/SESSION.md`, step 5.

## The owner’s rules

- 2026-12-13: “I want you for the home system to design intracte interiros for all the different stations and make them unique and amazing and it should look polished with things to do inside. Not boring and it should be big and have aliens and stuff from the various worlds and diensions. use meshy to make them or find online. Make sure lighting is great and also that theres a option in the ui ux and nice area to switch from that to the website etc. Some people like universe website others just website and then someitmes they wanna swtich etc. Make it seamless and without loading so it looks super nice and make prs and merge. Make sessiosn to make the interiors nice interactive and unqiue.”
- 2026-12-13, of Meshy’s key: “give to all the different sessions to use”.
- The home stations’ earlier words stand ([the docks’ hand-off](HANDOFF-docks.md), 2026-12-11): each dock unique, “has all my information and unique things”, “text spacing and ui spacing and Ui UX is perfect”, “animations are flawless without lag”.
- Phones use Classic only, in both orientations; touch is tested on a supported tablet ([the decision](../decisions/2026-12-05-phones-stay-on-the-classic-site.md)).
- Content is data: the roles, projects and résumé in `src/data/` change only when the owner asks; a station says what its page says.
- No sequel trilogy; no copied dialogue beyond a short famous line; nothing private in the public repository; no runtime calls to asset services (`docs/health/RULES.md`, “The owner’s standing rules”).
- The universe’s standing rules hold here too: nothing a visitor can do is lost, pure first, the frame within its budget, one pull request a lane merged on its own ([the universe’s hand-off](HANDOFF-universe.md)).
