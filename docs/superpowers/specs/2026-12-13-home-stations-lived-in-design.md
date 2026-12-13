# The home stations, lived in: a place each, people in them, things to do, and the two sites a step apart

## What was asked

The owner, 2026-12-13: “I want you for the home system to design intracte interiros for all the different stations and make them unique and amazing and it should look polished with things to do inside. Not boring and it should be big and have aliens and stuff from the various worlds and diensions. use meshy to make them or find online. Make sure lighting is great and also that theres a option in the ui ux and nice area to switch from that to the website etc. Some people like universe website others just website and then someitmes they wanna swtich etc. Make it seamless and without loading so it looks super nice and make prs and merge. Make sessiosn to make the interiors nice interactive and unqiue.” Then, of Meshy’s key: “give to all the different sessions to use”.

## What is there today, and what is missing

The six home stations round the sun (Home, Experience, Projects, Résumé, Contact, the Terminal) each have a landing bay and an inside to walk ([the design](2026-12-11-home-landing-bays-design.md), [the evidence](../evidence/home-landing-bays/README.md)). Looked at again on 2026-12-13:

- **One plan, six times.** Every station is the same four rooms in a line (the bay, a lobby, a hall, the screen room). Only the hall’s size and its dozen things differ: thirteen Meshy pieces between all six, and panels of words. A hall is 16 to 32 m long; the walk from the ship to the screen is about 60 m of mostly empty floor.
- **Nobody is home.** You and your lead are the only figures. The repository holds some hundreds of rigged people and creatures from every world (below), and none stands in a station.
- **Nothing to do but read.** E opens a card of words at an exhibit, or the page at the screen. Nothing moves, answers, is won, found or kept.
- **Lit by three lights.** The scene’s key, fill and ambient, set once for indoors (`places/insideLight.js`); no lamp of a room’s own, no pool of light, no shadow of your own, the same grey in every room of every station.
- **The two sites are a loading page apart.** Leaving the map for a classic page throws the map away (`runtime/useWorld.js` unmounts it on the next tick); coming back builds it again, the chunk, the scene and its shaders, under the “Charting the universe” page: about 4 s of shaders and 7 s in all on a return, measured in software ([the launch’s decision](../../decisions/2026-11-08-the-launch-makes-the-universe-behind-it.md), [the loading page’s](../../decisions/2026-12-07-the-loading-page-charts-the-universe.md)). The veil over the change ([its decision](../../decisions/2026-12-07-the-two-views-meet-under-a-veil.md)) lifts when the page commits, not when the map is drawn, so it lifts onto the loading page. Nothing fetches the map’s code ahead while a classic page is read.
- **Meshy.** The session’s own key held 1 credit; the owner’s key, given for this work, holds 10,079 (read from Meshy’s balance on the day).

## The design

### A. Each station is a place of its own, in a file of its own

A station says what it is in `src/components/universe/places/home/<id>.js` (pure; `home/index.js` gives the shape): its hall, any **wings** (rooms of its own off the spine, in the rooms library’s format, so a station can be several decks, round rooms, a bridge over a well), its things, and, as the shared systems below land, who is in it, what there is to do and how it is lit. What moves or is built in code there is its **scene**, `home/<id>Scene.js`, found by its name and fetched with its station. The spine stays (the bay your ship stands in, the lobby, the hall, the screen room with the page on its wall), so the way to the page is still straight ahead and everything the landing’s design built still works; a station grows sideways, up and down from it.

Six sessions can then build six stations at once with no file between them. `scripts/home-inside-check.mjs` stands you in each room in turn and shoots it, with the frame’s count.

### B. The visitors

`places/homeCast.js` (pure, tested): the table of who can turn up, each a model already in the repository, loaded by its URL (a world’s code is never imported: worlds are islands), with its height, its rig and its clips; and a station’s `cast`, who stands, sits, works or walks where. `places/homeFolk.js` draws them: the nearest few alive on the shared animator (`src/lib/three/animator.js`, `clipLibrary.js`, `locomotion.js`, under `animBudget.js`), the rest still copies in one instanced draw a body; walkers go by the rooms library’s paths and step round you; someone you come up to turns and greets you, and E hears their line.

Who is in the repository to draw on (counted 2026-12-13): about ninety rigged Rick and Morty figures with idle and walk clips (`public/games/meshy/`) and a hundred more unrigged creatures (`public/models/c137/rm/`); thirty-nine Star Wars species and people on the shared skeleton (`public/models/galaxy/crew/`), the droids and beasts with their own clips (`public/models/galaxy/bf2017/crew/`, `public/models/galaxy/surface/`); Hogwarts’ twenty-seven and Middle-earth’s twenty-nine, each with idle, walk and run; Cybertron’s bots; the Office’s seventeen and Albuquerque’s fifteen; Invincible’s thirteen with their own talk clips; the Avengers; Jack Sparrow; Mario’s; the CC0 astronauts and mechs (`public/kit/space/`). Most stand on one 24-bone skeleton, so any library clip (talk, sit, drink, wave, the counter’s) plays on any of them. Each station’s regulars are its own (below); the universe’s own aliens, which no world has yet, are made on Meshy, rigged, with idle and walk clips.

No sequel-trilogy figure; no copied dialogue beyond a short famous line; a figure says something true about the place it stands in, in the site’s words.

### C. Things to do

`places/homeDo.js` (pure, tested): a station’s list of things to do, each done by something that happens there (an exhibit read, a thing used, someone talked to, a set found, a game won); what is done is kept (`tp-home-done`), counted on the bay’s board and on the HUD’s list (the kit’s QuestList), and paid for once through the wallet (`useEarn.js`). A third kind of spot, **use**, beside read and page: E at it is the station scene’s to answer (a lever thrown, a dial turned, a demo run, a game opened in a sheet). Three to five a station, each about the owner’s real work or the station’s own machinery, each a minute or less, none needed to reach the page. Rules of anything played are pure and tested; anything that is maths is proved in Lean.

### D. The light

`places/homeLights.js` (pure, tested): a station’s lamps (where, what colour, how far they reach, which way a spot looks) and each room’s **grade** (the key, fill and ambient there, the haze, the exposure). Drawn by a fixed pool of real lights, the count by quality level, made once as the lift hides the build so no material is compiled twice, and handed each frame to the lamps nearest you; every lamp also has its own glow (for the bloom), its cone or shaft where the air would show it, and its pool on the floor, which cost no light. The grade eases as you go through a door. Your lead throws a shadow on high and ultra. Each station gets its own reflections’ room (`insideLight.js`’s `indoorRoom`, in its colours). Held to the frame: inside draws within half its quality level’s row (`src/lib/budgets.js`), as a trader’s station does.

### E. The six

Each is big (a hall at least twice today’s floor, and two to four wings), has a set piece that moves, regulars from the worlds that suit it, three to five things to do and a light of its own. The owner’s words on the panels stay, from `src/data/` through `places/homeWords.js`. A session may better its station’s plan below as it builds; what it keeps is the station’s idea and its page’s facts.

| station | the place | wings and set pieces | regulars | things to do | its light |
| --- | --- | --- | --- | --- | --- |
| Home | **The concourse**: the hub every crew passes through | the atrium under a dome with the sun in it; an orrery of the home system, the six stations going round as they do on the map; a cantina; an observation gallery, windows to space; a garden | someone from every world: this is where they all meet | set a course at the orrery (it marks a station or a world on the nav map); meet the regulars, each with one true thing about the owner; order at the bar; find the postcards from the worlds | warm amber from the dome, lamps at the bar, a cool rim from the windows |
| Experience | **The hall of roles**: a museum | the long nave with an alcove a role, each a small diorama of that work; a rotunda where the timeline winds up; a docent droid | docents and museum-goers: Star Wars’ droids and species, the Office’s people, a school party from Hogwarts | stamp a passport at each role’s alcove; follow the docent’s tour; three questions answered from the plaques | a museum’s: dark walls, a warm spot on each case, the timeline’s glow along the floor |
| Projects | **The workshop**: a working foundry | a floor under a gantry crane, robot arms building, a conveyor of prototypes; a test range; an arcade round the Game Boy emulator’s cabinet; a fabricator; a catwalk above | Cybertron’s bots, astromechs, engineers of every world | run each project’s demo at its bench; print a keepsake at the fabricator; mend the conveyor (a short sequence); play the cabinet | industrial: cold strips overhead, cyan in the machines, the welders’ orange flicker, the crane’s lamp moving |
| Résumé | **The archive**: a library two decks tall | a reading room with stacks and rolling ladders; the stacks beyond; a vault with the résumé under glass; a print room | Hogwarts’ scholars, Middle-earth’s elves and wizards, archivist droids | ask the archivist and be led to the shelf; find the four sections’ seals to open the vault; print the résumé (the PDF) | lamplight: green desk lamps, shafts from high windows with dust in them, candles |
| Contact | **The comms array**: an embassy and a post office | a control room looking out on the dish; embassy row, a booth and an envoy a world; a post room of tubes and mail drones; an observation blister | an envoy from each world, protocol droids, couriers | tune the dish to each world’s signal; send word (the channel you pick leaves as a probe, and its link opens); take each envoy’s coordinates (their world marked on the nav map) | a night watch: blue, console glow, the dish’s beacon sweeping through, the sun through the glass |
| Terminal | **The core**: a mainframe | the server hall grown to cold and hot aisles; a round core chamber, the data core a lit column over a well, a bridge to it; the operator’s den with the site’s real shell on a CRT; the cooling plant | astromechs, Cybertron’s Soundwave, a hacker or two | type at the shell (the site’s commands, and the station’s own: its lights, its doors, the core); throw the three breakers to bring the core up; read the logs | dark, green and amber from the racks, the core’s pulse moving the shadows, red strips until the core is up |

### F. The models

Made ahead, committed and credited, never fetched from a service at run time (`docs/health/RULES.md`). In this order:

1. **What the repository has**: the casts above, the worlds’ props (a portal gun, the dejarik table, the Sorting Hat, the Matrix, a chest of doubloons, the gauntlet), the stations’ kit and the home pieces.
2. **Meshy**, with the owner’s key, for everything new a visitor stops at: a concept picture, then the textured model with PBR maps, three cuts (high, mid, low), a rig and clips for anything that walks; by `scripts/meshy-galaxy-buildings.mjs`’s pattern from a script of the lane’s own (`scripts/meshy-home-<lane>.mjs`, its task ids in its committed `-tasks.json`, so nothing is paid for twice). Each lane has a share of the credits ([the hand-off](../HANDOFF-home-insides.md)).
3. **CC0 from the web** where a kit does it better than a generated piece (Poly Haven, Quaternius and OpenGameArt answer from a cloud session; the owner’s packs are in `scripts/r2-packs.json`), with its page under `docs/assets/`.

A station’s models are fetched when you dock there, not with the map; a station that downloads more than it did raises `/universe`’s `WORLD_MB` by what a visit to it adds.

### G. The two sites, a step apart

The switch (`components/ViewSwitch.jsx`, on the nav, the map’s top row, the flight menu and ⌘K) already keeps the pick (`tp-start`) and takes the page’s own station or the station’s own page. What changes is what happens under it:

1. **The map is kept.** Leaving the map for a classic page parks it: its canvas hidden, its loop, its clocks and its sound stopped, everything on the chip kept. Coming back shows it on its next frame, the ship where it was: no chunk, no build, no shaders, no loading page. It is let go after a while unseen (ten minutes to begin with), when the tab has long been hidden, when the device is short of memory, or when another world needs the one renderer.
2. **The map is made ahead.** On a classic page, on a device that may have the map (never a phone; a device with a limited budget is asked first, as now), its code is fetched once the page is idle, and reaching for the switch (a pointer over it, focus on it) starts the rest. A first switch then waits on less; where the map still has to be made, the veil stays until the map has drawn a frame and says how far along it is, and the loading page is not seen.
3. **The veil lifts on a drawn frame**, both ways.
4. **One switch, in one place.** The same control at the same corner on both sites, saying where it will put you (“Universe · the Experience station”, “Classic · the Experience page”), with a key of its own; the classic page keeps its scroll and the map its ship, so going across and back is a glance, not a journey.
5. **In a station**, the way to the site is a place, not only a key: the screen room is the crossing (the walk through the screen, as built), and a directory in every lobby lists the site’s pages, each one a step away.

Phones stay on the Classic site: the switch offers nothing there but the bigger-screen card, as now.

## The lanes

| lane | what | rests on |
| --- | --- | --- |
| 0 | this design, a station a file, wings, a station’s own scene, `home-inside-check.mjs` | — |
| F1 | the visitors (B) | 0 |
| F2 | things to do (C) | 0 |
| F3 | the light (D) | 0 |
| S | the two sites a step apart (G) | — |
| H1 to H6 | a station each (E), in two parts: its plan, wings, set pieces and models; then its regulars, things to do and light | 0, then F1 to F3 |
| Z | the six seen together: one walk of each, the frame’s count, the guide’s page, a tablet | all |

Each is a pull request of its own, merged on its own; what is open is in [the hand-off](../HANDOFF-home-insides.md).

## What is tested and how it is checked

- `places/home/index.test.js`: a file a station, each a station the rooms library takes (no room over another, every room reached), every thing in a room that is there.
- `places/homePlan.test.js`: as before, over a station’s wings too: every exhibit and the screen walked to from beside the ship.
- Each shared system’s pure half beside it (`homeCast.test.js`, `homeDo.test.js`, `homeLights.test.js`), and each station’s own rules.
- In a browser: `node scripts/home-inside-check.mjs --station <id>` (a picture and a count a room, failing on a page error or a frame over half the row); the switch by `scripts/view-way-check.mjs`, taught the kept map.
- Every picture looked at; frame times on a real chip, the owner’s laptop and a supported tablet, before a lane is called done: a cloud session draws in software.

## Not in scope

- The generated (trader’s) stations: the docks’ lanes ([their hand-off](../HANDOFF-docks.md)); what is built here (the visitors, things to do, the light) is made so they can take it up.
- The stations’ outsides: finished in code, to be made as models by the docks’ own lane.
- Phones: Classic only.
- Other pilots seeing you inside a station.
- The classic pages’ own content: the pages are drawn as they are.
