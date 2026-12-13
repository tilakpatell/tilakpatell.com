# The Citadel at the End of Time: the Marvel world, remade. The design

Date: 2026-12-13. Lane: the Marvel fandom (`marvel` on the universe map), its folder (`src/components/avengers/`), its pages and the map’s wiring to them. Hand-off: `docs/superpowers/HANDOFF-worlds.md`, “Avengers HQ”. Research: `docs/research/2026-12-13-mcu-citadel-and-doomsday.md` (the films’ facts, each with its source) and `docs/research/2026-10-05-web-swinging.md` (the swing). Rests on `2026-10-18-avengers-hq-fix-and-hub-design.md`, whose pieces 3 and 4 this replaces. Status: for the owner’s review; no code is written.

## What the owner asked

“I dont like the current avengers 3d world / site its not even a world I feel like we can do so much cooler nad more things with this. Like avengers doomsday themed site and stuff. … look at LOTR world of how high quality it is in terms of everything. … Marvel world is so big how can we make it amazing?”

Then, having seen four directions (a Doomsday clock, a patchwork world, a city, an atlas of worlds): “the compound and the games on there suck I want it so theres a 2d site page where the ship can crash land and also a centeral 3d land with the four things. Maybe make the centeral world the citadel at the end of time. Research MCU and make it in dpeth. Make specs detailed and high quality models and stuff no 2d and polygon stuff in 3d stuff.”

Asked three questions, the owner chose: the four things are the four directions, each a wing or a door off the Citadel; two separate arrivals, a gentle one at the Citadel and a crash onto the page; and “keep the swing rules but the compound is okay maybe expand it or keep it as one portion”.

Everything marked **(my call)** was decided here, not by the owner, and can be overruled.

## The answer in one paragraph

The Marvel planet gets two front doors. Fly in gently and you set down on a shelf of black rock at the End of Time, with the Citadel carved out of the asteroid ahead of you and the tree of every timeline filling the sky behind it. Fly in too fast and you come down through a page instead: the fandom’s 2D site page, themed on Doomsday, which your ship tears a furrow through and stays wrecked on. The Citadel is the hub. Its doors open by themselves onto a dusty hall whose floor is a clock; a lift goes up to the one spotless room, where a clock with two Earths on its arms says how close they are; behind the hall the house has fallen open onto a gold throne and the tree, which is the map; and two doors of light lead out, one to a slice of New York built for the swing and one to a patchwork land where the sky and the gravity change at a seam. The compound stays as one of the places the tree leads to. Everything a visitor can walk up to is a textured model made for it, and a test fails the build when a scene reaches for a box or a flat card.

## 1. What is there

Read from `main` at `dd5976fb`, and from a run of the dev server in headless Chromium (software GL, low quality, 1440 × 900) on 2026-12-13.

- **One route, one place.** `/avengers/:place?` (`src/App.jsx`) opens the compound, a `'glsl'` module (`src/components/avengers/hq/module.js:46`; `avengers/world/module.js`, id `avengers-compound`). 45,111 lines under `src/components/avengers/`. Eight doors (`world/links.js`: `workshop`, `lawn`, `training`, `range`, `operations`, `lab`, `gate`, `hangar`), each a separate full-screen game. Middle-earth, the world the owner holds up, is 148,205 lines: a book of 15 pages, a ride of 16 stages with 51 deeds and 11 places on a map of real geography, on the node renderer, with its own music.
- **What the first frame shows.** A lawn, a path, a flat glass wall, a helipad with cones and crates, one noon sky, a line of prompt. The hand-off lists Thor, Natasha and the Hulk as standing still.
- **What it is built from.** `world/scene.js` (1,458 lines), `grounds.js` and `world/scene/` build the buildings, masts, benches, planters and flags from boxes, cylinders and extrusions. The models are Spider-Man (`public/models/marvel/spiderman.glb` and its `.lo`), four credited Sketchfab figures (`public/models/sketchfab/avengers/`) and Poly Haven’s CC0 props (`public/hq/models/`).
- **What is good.** The swing: `world/rules/` (`aim`, `air`, `bump`, `camera`, `hero`, `plan`, `progress`, `tour`, `tuning`: 2,182 lines, tested, with a bot that plays the tour) and `world/swing.js`.
- **Who else reads the folder.** `mario64/sets.js` reads `hq/assets`; `universe/landings/marvel.js` reads `compound/models`, `people/models`, `world/borrow`, `world/castBody` and `world/people`; `App.jsx` and `CommandPalette.jsx` read `world/links`; `worlds/packs.js` reads `pack.js`.
- **Saves and marks.** Twenty-two `tp-hq-*` keys; fourteen achievements and `snap` (`src/components/Achievements.jsx:226-240`); `WORLD_MB['/avengers']` is 13 (`src/components/worlds/worlds.js:21`).
- **The planet on the map.** `universes.js:173-185`: id `marvel`, `to: '/avengers'`, world “Avengers HQ”. You play Spider-Man there (`universe/playAs.js:15`). Its crash throws up jewels (`crashFlavour.js:80`). Six stones ring it (`infinityStones.js`).
- **Two arrivals are nearly wired.** `universes.js:12` documents a `crashTo` field (“where flying into it too fast takes you, if not `to`”) that no planet sets; `pages/Universe.jsx:558` already reads it (`page ?? u.crashTo ?? u.to`). The speed that divides the two is `ENTRY.fast`, 10 map units a second (`universe/entry.js:35`). A hot entry into a planet outside `LIVE_CRASH` (`entry.js:268`, Hogwarts alone) is the scene’s own crash, which ends in `crashInto`. `playAs.js:32`’s `PAGES` says which arrivals are onto a flat page (Invincible’s alone).
- **A 2D world page exists to learn from.** `/invincible` is plain React with no three.js, still a world on the map and gated on phones; its figures are photographed once from the site’s models (`scripts/inv-figures.mjs`); a mocked gamepad checks it (`scripts/invincible-pad-check.mjs`).
- **A `'nodes'` world exists to learn from.** Hogwarts (`src/components/hogwarts/module.js`, `mb: 39`) and the Road (`middleearth/road/module.js`, `mb: 27`): `prepare` warms every pipeline under the veil (`src/lib/three/warmNodes.js`’s `warmUntilQuiet`), assets come through `rt.assets`, saves through `rt.saves`.
- **Where models come from.** The owner’s desktop makes them from a picture (`scripts/desktop/ask.mjs gen3d`; cuts of 120,000, 60,000 and 20,000 faces with 4096, 2048 and 1024 textures: `scripts/gen3d/`). Sketchfab models are found by `scripts/sketchfab-scout.mjs` (Creative Commons, never a game rip) and credited in `src/data/modelCredits.json`, whose test wants every credit used and shown. Meshy runs on the owner’s key.

## 2. Goals, non-goals, anti-goals

### Goals, measured

1. **Two arrivals.** Into the planet’s air at or under `ENTRY.fast` opens `/avengers/citadel`; over it opens `/avengers`. A browser script flies both and reads the route.
2. **The page stands alone.** No three.js in `/avengers`’ static closure; `WORLD_MB['/avengers']` 2 or under; every control reached by a gamepad.
3. **The Citadel opens on its picture.** The first frame after the veil has the doors, the lit window and the tree in it, and the pipeline guard holds nothing back in the first ten seconds of walking.
4. **Nothing built from primitives, nothing flat.** A test finds no primitive geometry and no sprite in the world’s scene files outside the named exceptions (§4.6); the folder adds nothing to the `faceted` measure.
5. **Every model accounted for.** Each file in the world’s manifest exists, has its cuts, its maps and its credit, and is under its size.
6. **Four wings, each a place.** From the hall, each is under a minute’s walk, has something to do and holds at least one front.
7. **The clock moves only by what you do.** A property test: over any run of deeds, the hand moves toward midnight only when a new front opens.
8. **It runs where the site runs.** Budgets by tier (§4.9), timed with `scripts/perf-probe.mjs` on a real GPU and on a supported tablet by touch.

### Non-goals

- The film’s plot. The site takes the premise the studio states, three universes on a collision course, and nothing else until the owner says so after the release.
- The ending. A last place opened by a full clock is sketched in §8 and designed later.
- A phone. Phones stay on Classic; the classic interests card and its free gauntlet stay as they are.
- New figures. No Marvel character is drawn in code or generated; the Citadel’s first stretch has no one in it but you.
- The city, the patchwork and the compound’s rebuild in full. Each gets a design of its own; this one fixes their shape, their bar and their doors.

### Anti-goals (a failure even if it works)

- A hub that is a menu with a skybox behind it.
- A box, a cylinder or a card standing where a thing should be, at any distance a visitor can reach.
- A clock that runs while you are away.
- Walls of lore to read in 3D. Reading is the page’s job.
- A studio still, a logo or a likeness committed to the repository or fed to a generator.
- Six thin places where two good ones would do.

## 3. Constraints

- **The owner’s rule for Marvel** (`HANDOFF-worlds.md`, “The owner’s rules”): the figures are other people’s credited models, only posed and moved; the site adds no Marvel artwork of its own. Kept as written.
- **Places are the site’s own reading (my call).** The Citadel, the city and the domains are built from the films’ descriptions in the research note, from concept pictures made for the site. No film still is committed or used as a generator’s input, which is stricter than Invincible’s rule and matches Hogwarts’ (“no studio art: the castle is the site’s own reading”). No studio mark appears anywhere: the tower carries no name and the round window gets a lattice of the site’s own.
- **The site’s own words.** Names are the films’ (the Citadel at the End of Time, the Sacred Timeline, 616); every sentence is the site’s. The comics’ name for a patchwork world is not used: the film has not said it.
- **Phones and touch** (`docs/health/RULES.md`, “Device support”): every entry stops on a phone; touch play is tested on a supported tablet.
- **Islands.** Nothing imports across worlds. What the map’s landing and the 64 tribute read from `avengers/` today keeps its path and its exports until their own change.
- **The house style** (`RULES.md`, “One finish, every world”) and the sizes: a file under 800 lines, 1,500 the ceiling; textures WebP or KTX2; no runtime call to an asset service.
- **Reduced motion.** No crash show and no dive: the ship is simply there, landed or wrecked.

## 4. The shape

### 4.1 Routes

| route | what | drawn as |
| --- | --- | --- |
| `/avengers` | the page: Doomsday, and where a crash ends | 2D, React |
| `/avengers/citadel` | the hub: the shelf, the causeway, the hall | 3D, `'nodes'` |
| `/avengers/citadel/clock`, `/avengers/citadel/atlas` | the same world, opened in the study or at the throne | the same module |
| `/avengers/city` | New York for the swing | 3D, `'nodes'`, its own design |
| `/avengers/patchwork` | the stitched land | 3D, `'nodes'`, its own design |
| `/avengers/compound`, `/avengers/compound/<building>` | the compound, as it is | 3D, `'glsl'` until its rebuild |

The eight old addresses (`/avengers/workshop` to `/avengers/hangar`) redirect to `/avengers/compound/<building>`; `world/links.js` and its test move with them and `scripts/hq-links-check.mjs` checks the new ones. The map’s row becomes `world: 'The Citadel at the End of Time'`, `to: '/avengers/citadel'`, `crashTo: '/avengers'`. Without 3D, or on a chip the gate refuses, `/avengers/citadel` shows the house’s unfit card with one button, to the page.

### 4.2 Two arrivals

- **Gently.** The dive plays as it does today (the burn, the cloud deck in the planet’s air colour, the white-out) and hands on with `outcome: 'smooth'` to `go(u)`, which opens `u.to`. The Citadel’s module takes a `landing` prop as Hogwarts’ does and brings the ship down itself: out of violet cloud, round the east side of the asteroid, onto the shelf, for the ships `src/components/cutscene/wayIn.js`’s `LIVE` lists for it. For any other ship the cover lifts on you standing on the shelf with a mooring lamp lit, as every other world opens.
- **Too fast.** `marvel` stays out of `LIVE_CRASH`, so a hot entry is the map’s own crash into the planet, jewels and all, and `crashInto` opens `u.crashTo`. Two things are new: `playAs.js` learns that a crash at `marvel` is an arrival onto a page (a second list beside `PAGES`, so the gentle arrival stays a world’s), and the navigation carries the impact’s speed and the ship’s id in its state, as `homeNavigation` carries a station’s landing.
- **E, Enter and the panel’s button** fly the ship in under `landing/approach.js` as they do now: a glide becomes the gentle arrival, engines flat out become the crash. The panel’s button reads “Land at the Citadel”.
- **By link.** `/avengers` opened by hand shows the page with no wreck. `/avengers/citadel` opened by hand puts you on the shelf on foot.
- **In development.** `?landing=smooth|crash` on either route, as Hogwarts has.

Touched: the `marvel` row in `universes.js`, `playAs.js`, `pages/Universe.jsx`’s `crashInto`, `cutscene/wayIn.js`, `worlds/worlds.js`’ `WORLD_MB`, `handheld/rules.js`’ gate (every new path is big-screen only), the guide’s and the tour’s lines that say “Avengers HQ”.

### 4.3 The page

`/avengers`, in `src/components/avengers/page/` with `src/pages/Avengers.jsx` putting it together, as Invincible’s page is made. It is the Doomsday-themed site the first ask named, and it is where everything to read lives. Top to bottom:

1. **The masthead: the clock.** A night sky on a 2D canvas, two discs in it, this Earth and the other, as far apart as the clock says (`clock/rules.js`’s `separation`). Over it a clock face and one line: how many fronts are held of how many. It draws only while it is on screen and the tab is showing.
2. **The wreck**, only after a crash (below).
3. **Four ways in.** Four broad panels, the clock, the atlas, the city and the patchwork, each with a still of the place, what is held there and one button that opens it in 3D; a fifth, smaller, for the compound. The stills are photographs of the built worlds, taken headless by a script as `scripts/inv-figures.mjs` takes Invincible’s figures, so the page shows the real thing and downloads no model. A wing not built yet has no panel.
4. **Three universes, one collision.** The premise as the studio states it, drawn as three strands, 616, 828 and 10005, bending toward one point, with a short file on each: whose it is and where the films showed it.
5. **The saga.** Every film and series in release order on one strip, grouped by phase, the strip branching where the multiverse opens. Each has its year, one line in the site’s words and what it added to the rules. The data is `page/saga.js`, with a test that the years ascend and no title repeats.
6. **The ledger of worlds.** The designations said on screen and what each is, with a note that the main one is 616.
7. **The stones.** The six, what each was and that the main timeline’s were destroyed in 2018, beside the stones the visitor has won in the compound’s games (`tp-hq-stones`, read as `board/records.js` reads a best).
8. **The archive**, closed: the soundboard, the scenes and the photos the page has today.
9. Credits (`<ModelCredits where="avengers">`) and the world switcher.

**The crash.** The cover lifts in the fireball’s colour on the page’s top. The visitor’s own ship, drawn live by the cutscene thread’s worker on an OffscreenCanvas as an entry scene’s ship is (a script under `src/components/cutscene/worlds/`), comes in burning from the top right, crosses the masthead and cracks its glass, and strikes below it. The panels in its path are knocked a few degrees askew and settle. A furrow opens down the page, a torn edge with embers in it, as long as the impact was fast. The ship stops at the furrow’s end, canted and smoking, and the worker’s last frame is read back as a picture (as `universe/places/leadShot.js` reads a figure back) and set into the page in the ship’s place, so nothing 3D stays running. About four and a half seconds; any key skips to the end. Then a card on the wreck: “Your ship is down.”, with **Walk to the Citadel** (opens `/avengers/citadel`, on foot at the shelf) and **Patch it and launch** (back to the map, the ship put back over the planet’s air as any crash puts it). The wreck and the furrow stay for the visit (`tp-mv-wreck`, kept for the tab) and go when you launch. The clock’s hand does not move for a crash.

The page is its own look (`look.js`: `own`), keeps the condensed poster lettering the HQ has, is navigable by a controller and holds still under reduced motion.

### 4.4 The Citadel: the place

`src/components/avengers/citadel/`, a `'nodes'` module on the runtime, id `citadel`. The plan, in metres **(my call)**, north up the page:

- **The asteroid.** About 420 long and 260 wide, black rock with a vein of gold through it that pulses slowly. The house is carved from its crown: no wall meets the rock at a line, the rock becomes the wall.
- **The shelf**, at the south tip: a ledge 40 by 25 where the ship sets down, the rock falling away into cloud on three sides.
- **The causeway.** 180 metres north and 30 up, in three flights. Robed figures four metres tall stand along it in pairs, each holding half an hourglass; they have no faces and are no one’s likeness. A fourth plinth near the top lies broken across the stair.
- **The doors.** Fourteen metres tall. They open by themselves when you are within twelve metres and close behind you.
- **The hall.** A nave 60 long, 24 wide and 30 high, dark, with dust in the light that comes down from its clerestory. The room is a clock: the floor is a dial twenty metres across, inlaid in the gold vein, and a pendulum hung from the vault swings over it. Its columns are tessellated, each face turned a little from the last.
- **West and east of the dial**, in two transepts, the doors of light: west to the patchwork, east to the city.
- **North of the dial**, the lift. It starts by itself when you step in.
- **Up the lift, the study.** The one clean room, behind the one lit window. A fire, a desk, two chairs, things to do with time on the desk, and a wall of glass onto the tree. The clock stands before the glass (§4.5).
- **Behind the lift, the ruin.** The north end of the house has fallen in. A broken stair climbs through it to a gold throne in the open, empty, and beyond the throne the trunk of the tree goes up out of sight. This is the atlas.

**The sky.** Violet and indigo, nebula cloud lit from within, lightning far off. Where the first season showed one band of light round the asteroid, this is after: the strands have grown into the tree, green and gold, its roots passing under the asteroid and its crown above it. The storm below the shelf is the Void, seen from above and never entered.

**Materials.** Two only, as the set had: the black rock and the gold vein. The rock is one scanned PBR set laid triplanar with the house’s anti-tiling; the vein is a mask in the node material that lifts gold out of it, rough where it is dull and lit where it pulses. Dust is a layer on every up-facing surface but the study’s. The study adds glass, flame and dark cloth on the chairs, nothing else.

**Light.** Outside, the tree is the key light, green-gold from the north, with the storm’s violet as fill. In the hall, shafts from the clerestory and the vein’s glow. In the study, the fire and the tree through the glass, as the set was lit by its fire and a nebula outside. Shadows from the sun pass the house already has (`src/lib/three/light/sun.js`), aimed from the tree.

**Who you are.** Spider-Man, as the map says, on the one figure the site has with a full set of moves. Here he walks, runs and jumps; the swing is off inside and on in the city and the compound. No one else is in the house.

### 4.5 The four wings

#### The clock

`src/components/avengers/clock/rules.js`, pure, read by the world and by the page:

- `FRONTS`, a list that only grows: `{ id, wing, name }`. A front is one thing to hold: a deed done, a place steadied.
- The save is `{ v, held, seen }` under `tp-mv`, through `rt.saves`, with a plain reader for the page.
- `minutes(state)` is how far the hand stands from midnight: `1 + 11 × held ÷ total`, from one minute with nothing held to twelve with everything.
- `separation(state)`, 0 to 1, is how far apart the two Earths stand: on the clock’s arms, on the page’s masthead, and later in the city’s sky.
- Nothing in it reads the time of day. A front added by a later lane moves the hand toward midnight once, which is true: there is more to hold.
- A stone already won in the compound (`tp-hq-stones`) counts as its front held, so nobody who played starts from nothing.

In the study the clock is a thing: a brass and gold movement two and a half metres tall, a dial with one hand, and two globes on arms that part as the hand goes back. Its moving parts are separate models so they can turn. The first front is winding it. A monochrome screen on the desk, analogue as the TVA’s are, lists the fronts and which are held.

#### The atlas

The throne and the tree. `src/components/avengers/atlas/tree.js` (pure, seeded, tested) grows the tree: a trunk, boughs, and a branch for each place, each branch a bundle of strands. The strands are tubes along curves with a core that brightens toward the camera, thousands of them in one instanced draw, soft where they cross.

- Look at a branch and hold the use key: it brightens, the others dim, and a card names it: its designation where the films give one, what it is, how many of its fronts are held.
- Choose it, and a door of light rises from the floor beside the throne. The door is the site’s own: a pane a hand deep that bends what is behind it and fades where it meets the stone, not a flat card.
- The branches: **home** (616: the compound), **the city** (616), **the patchwork** (no number: it is stitched), and dim branches with no card for places not grown yet. 828 and 10005 are on the tree from the start, dim, because the premise names them.
- The front here: find the branch that is home and steady it, holding a strand that is fraying until it takes its colour back.

#### The city

Its own design follows; this fixes its shape. An original slice of Manhattan, three long blocks by five short, about 900 by 430 metres **(my call)**, streamed a block at a time as the galaxy’s ground streams tiles (`src/lib/land/cover.js`). At dusk, going to night, with the second Earth low over the avenue at the size the clock says.

- **Built from a kit of façade models**: a brownstone bay, a cast-iron loft bay, a glass curtain bay with rooms behind it (`src/lib/three/roomGlass.js`), cornices, fire escapes, water towers, roof plant, shopfronts under invented names. Street furniture and traffic come from the CC0 city packs (`docs/assets/city-packs.md`).
- **Two landmarks of the site’s own**: a gold and black tower with no name on it, and a brownstone on a quiet street with a round window.
- **The swing** is the way round. The rules under `avengers/world/rules/` that are the swing (`aim`, `air`, `bump`, `camera`, `hero`, `tuning`) move to `src/components/avengers/swing/`, which the city and the compound both read, their tests going with them and the old paths left as barrels until the compound’s rebuild.
- **Three fronts**: close a tear over the avenue by swinging its ring of anchors in time; clear the tower’s roof; carry a light from the quiet street to the bridge without touching the ground.

#### The patchwork

Its own design follows; this fixes its shape. One land of stitched domains with a wall of light at each seam. The first build is two domains and one seam, each domain about 300 metres square, as unlike as two places can be **(my call)**:

- **The golden realm**, after Asgard: a slab of rock in a sky of stars, a hall of gold pipes, and a bridge of light that carries you faster than you can run.
- **The tilted moon**, after Titan: burnt orange under a storm, wreckage half buried, the horizon leaning twenty degrees and gravity a third of the Citadel’s, so a jump is a long arc.
- **The seam.** A wall of light 400 metres long between them. Within six metres of it the sky, the fog, the key light and the music cross-fade by distance, as the Road cross-fades its stages’ light (`middleearth/road/daylight.js`’s `mixLight` is the model, not an import), and gravity eases across the same band. You can stand in it and see both skies.
- **Two fronts a domain.**

If the seam does not hold a frame on a tablet, the domains become two doors on the tree and the wall goes. Next in line, in order: Wakanda, the Mirror Dimension, Sakaar, New York on 828.

#### The compound

It stays, as one portion, at `/avengers/compound`, reached from the home branch of the tree and from the page. Its games, stones, tour, backpacks and saves are untouched by this design. Its rebuild is a later design: onto the node renderer, its code-built buildings replaced by models to §4.6’s bar, and room to grow. Whether the eight building games go when it is rebuilt is the owner’s to say (§10): the owner called them poor, and then called the compound okay.

### 4.6 The model bar

The owner’s words: “high quality models and stuff no 2d and polygon stuff in 3d stuff”. For every 3D scene under this design:

1. **A solid thing is a model.** A GLB with its own base colour, normal, roughness and metal, and occlusion maps. Ground and rock made by rule are displaced meshes under scanned PBR sets, never a flat plane.
2. **No primitives.** No box, cylinder, sphere, cone, plane, extrusion, lathe or polyhedron is constructed in a scene file for anything seen. The exceptions are named where they are made, with an `// effect: <why>` comment: a collider that is never drawn, the sky’s dome, a full-screen pass, and the volumes of light (doors, strands, shafts, particles).
3. **Nothing flat stands in for a thing.** No sprite, billboard or card for an object, a figure, a tree, a crowd or a far building. Far things are the model’s low cut. Particles are soft where they meet a surface and take the scene’s light.
4. **Words are on the HUD.** A sign in the world is modelled, with relief. Nothing floats.
5. **Sharp up close.** On High, a thing you can stand against has 512 texels a metre or more, anything else near 256. The high cut (4096) is for the heroes named in the manifest; everything else ships its 2048 cut and its `-sm`.
6. **Nobody stands frozen.** A figure within 20 metres has at least an idle on its own skeleton.
7. **Moving parts are their own models**: a door’s leaf, a pendulum, a clock’s arm.
8. **Heaps are dropped, not placed** (`RULES.md`, “Piles are set by physics”): the rubble in the ruin and on the stair is a rigid-body drop baked ahead of time.

**Where a model comes from**, in order: the owner’s desktop, from a concept picture made for the site (a three-quarter view on a plain ground, drawn from the research note’s descriptions); a CC0 scan or kit (Poly Haven, ambientCG, Quaternius, the city packs); for a figure only, a credited Sketchfab model the scout finds; Meshy when the owner runs it. Each concept picture is kept in `docs/gen3d/` beside its model’s name.

**What holds the bar:** `src/components/avengers/models.test.js` scans the scene files of `citadel/`, `atlas/`, `city/` and `patchwork/` for primitive constructors and sprite materials outside the marked exceptions, and checks the manifest (`avengers/manifest.js`: every row’s file, cuts, maps, faces, bytes and credit). The `faceted` measure stays at 0. Six fixed cameras a place are shot at High on a real GPU and laid beside the concept pictures in the evidence folder; the owner’s eye is the last check.

**The Citadel’s models, first stretch.** Faces are the top cut’s; H marks a hero that ships its 4096 cut on High.

| name | what | faces | |
| --- | --- | --- | --- |
| `mv-crown-centre`, `-west`, `-east` | the carved front in three, the rock becoming wall | 120,000 each | H |
| `mv-crown-tower` | the tower with the one lit window | 120,000 | H |
| `mv-rock-a` to `-f` | cliffs and outcrops for the asteroid’s body | 20,000 each | |
| `mv-shelf` | the landing ledge | 30,000 | |
| `mv-stair-run`, `mv-stair-landing` | the causeway’s two modules | 20,000 each | |
| `mv-sentinel-left`, `-right` | the robed figure with half an hourglass | 60,000 each | H |
| `mv-sentinel-fallen` | the fourth, broken across the stair | 30,000 | |
| `mv-door-left`, `-right` | the doors’ leaves | 40,000 each | H |
| `mv-hall-bay` | one bay of the nave: two columns and their vault | 60,000 | |
| `mv-hall-column` | a tessellated column, alone | 30,000 | H |
| `mv-dial` | the floor’s clock, inlaid | 40,000 | H |
| `mv-pendulum` | the bob and its rod | 20,000 | |
| `mv-lift-car`, `mv-lift-gate` | the lift | 40,000, 15,000 | |
| `mv-study` | the room’s shell and window frame | 80,000 | |
| `mv-fireplace`, `mv-desk`, `mv-chair` | the study’s furniture | 40,000, 40,000, 30,000 | H |
| `mv-curio-a` to `-f` | an hourglass, an astrolabe, a sextant, an armillary, a stack of pages, a small bell | 10,000 each | |
| `mv-clock-base`, `-dial`, `-hand`, `-arm-a`, `-arm-b`, `-globe-here`, `-globe-other` | the clock, in the parts that move | 60,000 for the base, 10,000 to 20,000 the rest | H |
| `mv-ruin-wall-a` to `-c`, `mv-ruin-stair` | the fallen north end | 60,000 each, 40,000 | |
| `mv-throne` | the gold throne, empty | 120,000 | H |
| `mv-rubble-a` to `-d` | fallen stone, for the drop | 4,000 to 10,000 | |

Fifty asks. They stream: the shelf, the causeway and the front at boot; the hall as you climb; the study as the lift rises; the ruin as you pass the lift. The manifest’s `tier` and `pos` say which (`docs/asset-manifest.md`).

### 4.7 Moving and the HUD

The walk, the jump and the camera are the compound’s (`swing/`’s `hero`, `bump` and `camera`). Use is E, or a controller’s use button through `src/components/games/pad.js`; touch is the HUD kit’s sticks. The HUD is the runtime’s kit (`src/runtime/hud/`): the place’s name, a chip with the clock’s hand, a prompt when something answers, and a Menu with the page, the four wings, the compound and the map. In the hall the chip is the only thing on screen.

### 4.8 Sound

The site’s own, synthesised in the page as the Red Book’s music is: a slow line on a sine with a slide in it, after the theremin the series’ score leans on, over bowed drones and a tick that is the pendulum’s. The hall has the pendulum and your steps in a long reverb; the study has the fire; the ruin has wind and the tree’s low hum. No film music and no voices.

### 4.9 Tiers and performance

Starting budgets **(my call)**, to be corrected by the first timing:

| tier | draws in view | triangles in view | shadows | post |
| --- | --- | --- | --- | --- |
| High | 250 | 1,200,000 | the sun pass, 2,048 | bloom, occlusion, SMAA |
| Medium | 180 | 600,000 | the sun pass, 1,024 | bloom |
| Low | 120 | 300,000 | baked | none |

The module’s `mb` is 30 or under for the first stretch. Repeated models are instanced (sentinels, bays, rocks, strands). `lowerQuality` steps down as Hogwarts’ does.

### 4.10 Saves and achievements

`tp-mv` (the clock: held, seen, where you were), `tp-mv-wreck` (the tab’s). Every `tp-hq-*` key stays. Four new achievements **(my call)**: `endoftime` (through the doors), `hotlanding` (a crash onto the page), `woundclock`, `homebranch`. The compound’s fourteen stay with it.

## 5. Copy

Short, plain, the site’s own. The hall’s first prompt: “The floor is a clock. So is the room.” The study’s: “One room is kept clean. Someone meant to come back.” At the throne: “Nobody is sitting here. Look up.” The wreck’s card is in §4.3. The page calls the film by its title and states its premise in one sentence of the site’s own.

## 6. Testing and evidence

- **Rules first, each with its test beside it:** `clock/rules.js` (the hand’s range, idempotent holds, the property in goal 7, the stones’ carry-over), `atlas/tree.js` (seeded, every place has one branch, no two labels overlap from the throne), `page/saga.js`, `world/links.js`’ redirects, the map’s two routes (`playAs.test.js`, `universes.test.js`: a crash at `marvel` is a page arrival to `/avengers`, a smooth one a world arrival to `/avengers/citadel`).
- **The bar:** `avengers/models.test.js` (§4.6) and `src/data/modelCredits.test.js`.
- **In a browser:** `scripts/mv-arrival-check.mjs` flies both arrivals through `__universeDebug.approach()` and reads the route, the wreck and the shelf; `scripts/mv-page-pad-check.mjs` walks the page by gamepad; `scripts/mv-citadel-check.mjs` drives `window.__CITADEL__` from the shelf to the study and the throne and counts held-back draws; `node scripts/autopilot-check.mjs --routes /avengers,/avengers/citadel`; `node scripts/devices-check.mjs` for the phone’s stop.
- **Timed:** `scripts/perf-probe.mjs` at each tier, on a real GPU and a tablet.
- **Evidence:** `docs/superpowers/evidence/marvel-citadel/README.md`: the numbers, the six cameras’ shots beside their concept pictures, what a software renderer could not judge.

## 7. Files

```
src/pages/Avengers.jsx                 the page (was the compound's page)
src/pages/Citadel.jsx                  the hub's page: gate, HUD, the module
src/components/avengers/
  page/        masthead, wreck, ways in, premise, saga, ledger, stones
  clock/       rules.js (pure), the reader for the page
  citadel/     module.js, look.js, pack.js; rules/ (plan, doors, lift, landing);
               world/ (asteroid, causeway, hall, study, ruin, sky, light); hud/
  atlas/       tree.js (pure), strands, doors of light
  swing/       the swing's rules, lifted from world/rules/
  manifest.js  every model: file, cuts, maps, faces, bytes, credit
  models.test.js
  compound/, world/, hq/, …            as they are, at /avengers/compound
public/models/gen3d/mv-*.glb           the models, by the desktop's pull requests
docs/gen3d/mv-*.webp                   their concept pictures
```

## 8. The order of work: lanes and pull requests

Each lane is one pull request, merged green, with its page in the docs.

| lane | what lands | needs |
| --- | --- | --- |
| M0 | this design and its research | |
| M1 | the routes: the compound to `/avengers/compound` with its redirects; `crashTo`; the page’s shell (masthead, premise, ledger, stones, archive). A gentle arrival still opens the compound | |
| M2 | the page whole: the saga, the crash and the wreck | M1 |
| M3 | the concept pictures and the fifty asks to the desktop, in batches of eight | can start with M1 |
| M4 | the Citadel’s first stretch: shelf, causeway, doors, hall. `to` turns to `/avengers/citadel` | M1, M3’s first batches |
| M5 | the clock: its rules, the lift, the study, the page’s masthead reading it | M4 |
| M6 | the atlas: the ruin, the throne, the tree, the door home | M4 |
| M7 | the city: its design, then its build | M6 |
| M8 | the patchwork: its design, then two domains and the seam | M6 |
| M9 | the compound to the bar: its design, then its build | M6 |

After these: a last place the full clock opens; the second Earth beside the planet on the universe map; an entry scene for the gentle arrival for every ship.

## 9. Decisions

The owner’s: a 2D page a crash lands on; a central 3D land that is the Citadel at the End of Time; the four directions as its wings; two separate arrivals; the swing kept; the compound kept as a portion; models throughout and nothing flat or blocky in 3D.

Mine, each open to the owner: the Citadel as it is after the second season, a standing house with a fallen north end, the throne and the tree; the clock in the study and the tree as the atlas; no one in the house but the visitor; places from the site’s own concept pictures, never a still; the comics’ name for the patchwork left unsaid; the golden realm and the tilted moon as the first two domains; the plan’s sizes and the tier budgets; the four achievements.

## 10. Left to the builder, and to the owner

- **To the owner:** whether the compound’s eight building games go when it is rebuilt, or stay; whether the page may show the five credited figures as photographs, as Invincible’s page shows its own; whether anything from the film itself may be used once it is out; the concept pictures, before any is sent to the desktop.
- **To the builder:** the exact plan of the hall once the bay model exists; how many strands the tree can afford a tier; whether the crash’s ship is drawn by the cutscene worker for every hull or a still for some; the first timing’s corrections to §4.9.
