# Docks you walk into, stations of every kind, and far space that holds

Status: design, written 9 December 2026, before any code. The owner asked to see the data and the plan first: “show me first after collecting data and what you plan to do. Then we will implement”. Nothing here is built yet. The research behind it is [the research note](../../research/2026-12-09-space-docks-and-far-space.md); the far-from-home numbers and pictures are [the evidence](../evidence/far-from-home/README.md); the open lines are [the docks’ hand-off](../HANDOFF-docks.md).

## What the owner asked for

> “When i juped really far from home the game got really laggy and background got weird etc. Also the space docks and stuff need more models and make it so they have interiors we can walk and trading. Make more sessions. we need docks with aliens (specific to universe which as all manner, then rick and morty aliens, then star wars). and different stations with people and ships. research space from rick and morty and star wars and how we cna improve it. Make pr and detailed spec and merge and show me first after cillecting data and what you plan to do . Then we will implement”

Read as five asks, in the owner’s order:

1. **Far from home stays smooth and looks right.** A long jump should not bring lag or a broken picture.
2. **More station models.** Not one shape for every station.
3. **Interiors you walk, and trading there.** Docking takes you inside; you trade with the people there.
4. **Docks with aliens, three kinds**: the universe’s own (“all manner” of aliens), Rick and Morty’s, Star Wars’. Different stations with people and ships.
5. **“Make more sessions.”** Taken two ways, both kept: more stations (more kinds of place to dock), and the work cut into sessions, each a pull request of its own (“The lanes”, below). If the owner meant something else, this is the line to correct.

## What is wrong or missing today

### Far from home

Measured on 2026-12-09 in this container’s software GL (SwiftShader) at mid, 1280 × 800, the X-wing parked, by teleporting the ship along x from home to 61,000, a million, ten million, thirty million and a hundred million units (`__universeDebug.teleport`). The numbers, the method and the pictures are [the evidence](../evidence/far-from-home/README.md). Software GL draws a frame in a quarter of a second, so its frame times say nothing about a real chip; what the page itself does each frame (the main thread’s share, timed per `requestAnimationFrame` callback) and what it sends the GPU are what to read.

- **Each long jump lands with a hitch.** At a million, ten million and a hundred million units the first seconds hold one frame of 1.4 to 1.9 s; at 61,000, where part of the old cache still serves, the worst was 0.55 s. Broken down at ten million: one frame that is all GPU work (a 3 MB texture upload and 76 draws, the old sky and the new both drawn), then a frame of 108 ms of the page’s own work and **26 MB of buffers uploaded at once**, then several frames of 35 to 45 ms. At thirty million the same burst came as 47 MB and 26 MB in two frames (76 ms of the page’s work in the second). Thirty-three worker answers are taken in over the arrival, 77 to 99 ms of main thread between them.
- **Once there, it is not slower.** Settled far out, the page’s own work is 8 to 15 ms a frame against 15 to 18 at home, and flying with the boost at ten and thirty million is no slower than at home. A cruise far out still costs one long GPU frame now and then, as the sky’s band is made again where the ship now is (a 3.3 MB upload).
- **Every frame re-sends buffers, home or far.** About 2.6 MB of vertex data goes up every frame at rest at home (55 MB over 21 frames, 13 calls a frame) and 1.3 MB far out. Nearly all of it is one mesh, the far stars (`src/components/universe/farStars.js`): its eight attributes, about 1.5 MB together, are marked changed on every frame, some of them twice, whether they changed or not (`range()`, around line 441), and the ship’s engine and exhaust instances follow at 16 KB each. On a laptop’s shared memory that is bandwidth spent for nothing.
- **The ship does not break up; its light changes.** Three causes were looked for and ruled out. The camera’s planes are the same at every distance (near 0.06, far 45,000, a 24-bit depth buffer, no log or reversed depth: probe 4), so it is not depth. The X-wing’s outline, panels and stripes are the same at a million, ten million and a hundred million units ([the strip](../evidence/far-from-home/ship-by-distance.jpg)), so it is not 32-bit vertex positions: the map is drawn round the camera every frame (`src/components/universe/relative.js`) and the ship is nine plain meshes on the classic WebGL renderer, whose matrix products are done in doubles. And the stair-stepped edges are there at home too: software GL keeps the runtime at its lowest step from the first frame (level 4, drawing at half size), and holding it at full size ten million out leaves the ship as it was (probe 5). What does change is the ship’s colour. Its light is the nearest star’s, leaning to the colour of the space it is in (`lighting.js`’s `lightAt`, `sky/place.js`’s `spaceLightAt`, the reflection made again round each new star: `scene.js` near line 5511). So between galaxies the canopy goes pale, the hull takes the gas cloud’s green, and a hundred million out the edges go peach. That is by design, but next to a sky that has also changed it reads as the picture going wrong. One thing this container cannot test: on a real chip, the arrival’s long frames (below) can trip the runtime’s pace watchdog, which lowers the drawing size and sheds effects for a while (`lib/three/pace.js`, `universe/qualityStep.js`). That would make the ship and the sky look soft and odd for some seconds after a long jump; lane 1 reads `__RUNTIME__.quality` on a laptop and a tablet to find out.
- **The sky far out is not broken, but it is not explained either.** At ten million the ship is out between galaxies: the band is gone, a few smudged galaxies and a green-blue cloud of gas remain, the stars are sparse. A hundred million out the ship is in another galaxy, a system round it (the world Aiveeqi and the Krokirkxa Exchange in view) but no band across the sky. That is the design (the sky is what is out there), but a visitor who jumps that far with no word reads it as the background going wrong ([the grid](../evidence/far-from-home/sky-by-distance.jpg)).

### The stations and the docks

- **One station for every generated place.** `src/components/universe/places/stationLook.js` draws every generated station as the same shape (a hub, a ring on four spokes, a docking arm) in one bone colour, scaled by size alone, as two instanced draws for up to eight in view. A station has a type (`market/stations.js`’s six: mining, industry, farming, research, military, frontier) and sits in an area (`market/areas.js`: the Core, five neighbourhoods, two portal mouths, two pockets, seven region kinds), but neither changes how it looks. The home system’s six portfolio stations are each hand-built (`universe/stations.js`).
- **Docking is a panel.** `places/dock.js` decides docked or not; the scene then sells the data bank, checks the hold and pays bounties, and the page shows the side panel’s place card with a Hangar button and the Market tab (`places/PlaceCard.jsx`, `places/MarketTab.jsx`, `places/WorksPanel.jsx`). There is nothing in 3D: no bay, no people, no other ships, no way inside.
- **Trading is a board.** The one economy (`src/components/universe/market/`) already has most of what makes trading worth doing by the research’s measure: prices remembered at each station, your own selling pushing a price down until it recovers, deliveries and a station’s orders, where a good is wanted, rares far out. It has no face: no stall, no vendor, no goods you can see.
- **What exists to build on** (the code map, gathered for this design):
  - **Aboard the Death Stars** (`src/components/deathstar/inside/`): a world on the runtime with room graphs as data, a pure walker against wall segments, doors, A* over doors and lifts, rooms built within two doors and freed past four, an over-the-shoulder camera and a first-person switch, talk trees, people on the AI toolkit. The closest template for an interior.
  - **The galaxy’s zones** (`galaxy/surface/`): cantinas and corridors built in code, entered by a door with no fade.
  - **The Citadel and Mortytown** (`rickmorty/citadel/`): a walkable station, a lift that hides building the floor below, an instanced crowd whose nearest dozen come alive.
  - **The universe’s own landings on foot** (`universe/foot.js`, `footScene.js`): walking inside the map’s own scene, guns, abilities, the menu, the way back to the ship.
  - **Crowds**: `lib/three/crowd.js` (GPU-skinned, one draw a body, a far model), `lib/three/folk.js` (the dyeable people), `lib/three/animBudget.js`.
  - **Species already modelled**: Star Wars, 14 of the 25 a dock wants (`public/models/galaxy/crew/`, `src/lib/cast/bodies.js`); Rick and Morty, about 25 (`public/games/meshy/`, `public/models/c137/rm/`); original aliens, the Quaternius space kit’s (`public/kit/space/`) and the space creatures.
  - **Kits**: Kenney’s Space Station Kit props (`public/games/kenney/station-*`); Quaternius’s Ultimate Space Kit. No modular sci-fi interior kit (walls, floors, doors) is committed.
  - **A vendor already**: `universe/npcs/brains/merchant.js` (Saul, Lando: a ship that parks at a station and offers a part).

## The design

Six parts, A to F. Each part says what it is and where it lives; “The lanes” cuts them into sessions.

### A. Far space holds

The ship, the sky and the frame rate a hundred million units out are what they are at home, and a long jump’s work is done in the tunnel, not in the first frames after it.

1. **The ship’s picture.** First, on a laptop’s chip and on a supported tablet, read whether the runtime’s quality steps down after a long jump (`window.__RUNTIME__.quality`: its level, its scale, its events). If it does, the arrival work in point 2 is the fix, and the pace watchdog is told a jump’s arrival is not a reason to step down (it is held through the drop, as a level load is). Second, the light far out: away from every star the ship keeps a floor of light from the nearest galaxy’s direction, in a neutral colour, so it reads as itself; the space colour leans the shade at most a third of the way. Done when the ship close up at a million, ten million, a hundred million and a billion units has the same shape as at home, its light readable, and the runtime’s level after the drop is the level before it.
2. **The arrival.** A long jump’s work goes into the jump. The destination is known when the drive engages, so the sectors there are asked for then (`expanse/scene/expanse.js`’s pool), the sky’s band and gas for there are made a face at a time behind the tunnel (`mapSky.js`, as a jump already does), and new materials are compiled with `compileAsync` while it plays. The drop out waits until the queue is empty or a ceiling is reached (`jumpRun.js`’s `dropNow`), so the first frame out has nothing left to build. What is taken in on the main thread is spread at a few milliseconds a frame, nearest first. Worker answers carry their numbers as transferred typed arrays, not cloned objects (the hand-off already names the 30,000-object clone, 5 to 11 ms page-side, and a stars-only maker for the beyond as fixes). A teleport (a link, the nav map’s jump to a far place) gets the same: a short hold under the jump’s own cover while the queue empties.
3. **Nothing re-sent for nothing.** The far stars (`farStars.js`) mark their attributes changed only when the stars they hold change (a new region, a new focus), and their per-frame motion moves into the shader as uniforms; the engines’ and exhausts’ instances are written only when a ship moves. Probe 4 lists the rest by mesh. Done when an idle frame at home uploads under 0.2 MB.
4. **The sky far out says where you are.** Out between galaxies the sky is meant to be sparse; the HUD says so once as you arrive there (for example “Intergalactic space · the nearest galaxy 4.2 Mly”, with the galaxy’s name as the deep field gives it), and the deep field’s nearest galaxies stay bright enough to read as places. No change to what the sky is; a word, and the nearest galaxies’ floor of brightness. The words go in `src/components/universe/words.js`.
5. **Checked.** The four probes become one script, `scripts/far-check.mjs`: at home and at each distance, the arrival’s worst frame, the page’s work per frame, the uploads, the planes, the quality level, and the ship and sky shots, written to `lab/far/` and compared against home. Any maths that bounds this (the spread of a queue over frames, the floor of light) is stated and proved in `proofs/Proofs/FarSpace.lean`.

### B. Stations of every kind

A station’s look says its family, its type and its area. Every generated station is assembled from a kit of exterior parts by its seed, so no two in a system are the same, and the shape tells you what it does.

- **The families and where each is found** (by `market/areas.js`’s ids):

| family | where | the look |
| --- | --- | --- |
| The universe’s own | the Core, the five neighbourhoods, the seven region kinds | clean modular parts, the region’s own colours (`lib/space/gas.js`’s shade), a sign script of the site’s own |
| Rick and Morty | the Curve Rift (`rift`) and the Curve (`curve`): the Rick and Morty sector | domes, bulbous curves, bridges, glowing signs that pun on Earth brands, lime portal green and purples; each station one look, as the show does a world |
| Star Wars | the Maelstrom’s mouth (`maelstrom`); later the Star Wars galaxy’s ports (`starwars`) | the used universe: patched mismatched plates, cables, warm tungsten lamps, a glyph script of the site’s own in the spirit of Aurebesh; an Imperial variant (symmetric, ribbed grey, cold light) and a Mon Calamari one (organic, blue and teal) |

- **The archetypes**: a family times a type gives the silhouette and the parts. The type comes from `stationTypeOf` as now; two places get archetypes of their own.

| type | the universe’s own | Rick and Morty | Star Wars |
| --- | --- | --- | --- |
| mining | a rig bolted into an asteroid, ore conveyors, a spoil plume | a Plutonian dig dome on a rock | a Kafrene-like ring between asteroid chunks |
| industry | a forge spindle, radiator fins, a foundry glow (the Dyson forge’s) | a Gear World cog station, turning | a shipyard gantry (Corellian grey) |
| farming | habitat drums, greenhouse domes, a mirror | a Mega Tree farm dome | a hydroponic barge |
| research | a sensor spire, a dish, lab pods | a Rick outpost (a small Citadel dome) | an observatory with a dish |
| military | a bastion ring with turrets and bays | a Federation outpost (grey, dark red, a ring) | an Imperial checkpoint station |
| frontier | patched modules on a truss, a lit market ring | Furp Rock Plaza: an asteroid hub of shops | a Roost-like salvage ring of stripped ships |
| the pirate haven (`haven`) | a hollowed asteroid with a hidden mouth | Blackjack 9’s casino neon | a Daiyu-like vice port |
| the ship graveyard (`grave`) | a station grown out of wrecks | the dead Citadel’s scrap field | a salvage yard |

- **The kit**: parts built in code to the house style (round where round, creased where they turn, grained: `lib/three/grain.js`), with the family’s palette and lamps: hub drums, spindles, torus rings, spokes, habitat cans, solar wings, radiators, dishes, trusses, cargo pods, domes, gantries, a rock to bolt into, and the **hangar mouth**: a lit opening with a shimmering field you fly into. A grammar per archetype (pure, `places/stationKit.js`, tested) picks and places the parts from the seed and the size. A station a visitor stops at may also be a model: a landmark of each family (Furp Rock Plaza, a Roost-like ring, the forge) made ahead of time and credited (“Models”).
- **Drawing**: each part kind is one instanced mesh across every station in view, so a system’s stations cost the kit’s part kinds, not the stations’ number; far off, a station is a merged stand-in, then a lit point. `stationLook.js`’s `MAX` of eight rises to what the parts cost under `budget.js`’s row.
- **Ships round them**: the everyday traffic already flies, docks and launches by `lanes.js`; it flies in and out of the hangar mouths, and a family’s station draws its family’s ships (`galaxy/models.js`, `fleetRickmorty*.js`, `trafficModels.js`).

### C. Docking into the bay

- **The approach.** At a station, E (“E Dock · Krokirkxa Exchange”) asks for a berth; the ship is taken in as the portal gun’s pull takes it (`gunPull.js`’s `runIn`, the run’s law): lined up on the hangar mouth, slowed, through the field and onto a pad. The stick takes it back until the field. Docking by flying in slowly still works (`dock.js`).
- **The lift that hides the load.** The pad lowers the ship into the hangar (two to four seconds, its lamps counting down), and that is the time the interior is built, its models fetched and its materials compiled. If it is ready sooner, it is shorter; if a slow device is not ready, the lift holds with its lamps going round, never a frozen frame.
- **On foot.** The camera comes down beside the ship, and you are standing in the bay as your crew member, over the shoulder (V for first person), with the keys you walk with on a planet (`foot.js`), the ground menu on Esc and the Cargo tab in it.
- **Leaving.** Walk back to your ship and press E (“E Board · your X-wing”), or open the menu’s “Leave the station”: the lift rises, the ship launches out of the mouth onto the map where it was, facing out. The map was kept as it was the whole time, so nothing reloads.

### D. The interior

- **Where it runs.** Drawn by the universe page’s own scene at the origin, the map hidden and stepped no further while you are inside, as a landing on foot is today (`startFoot`, `footScene.js`). A world of its own on the runtime (the Death Star’s way, its own route) would cost the map a reload each way; the owner decides (“Questions for the owner”), and lane 3 records the choice in `docs/decisions/`. Drawn at the origin, nothing inside is far from it, whatever sector the station is in.
- **The rules move down.** The Death Star’s room graph, walker, doors and A* (`deathstar/inside/rules/layout.js`, `walker.js`, `doors.js`, `nav.js`) move to `src/lib/rooms/` (pure, tested, no three.js), and the Death Star imports them from there: worlds are islands, and two worlds now need them. The move changes no pixel of the Death Star (`docs/health/RULES.md`, “A repair changes no pixel”; `scripts/deathstar-check.mjs` before and after).
- **Skeletons times dressing.** A station’s interior is a room graph from its seed, its type and its size (pure, `places/interior.js`, tested), from these rooms on a 4 m grid:
  - **the hangar bay**: your ship on its pad, two to four others parked, loaders, droids, crates, the field and the system beyond it;
  - **the lift lobby**: the way between the bay and the rest;
  - **the concourse**: the stalls and the crowd, a hall or a ring by the station’s shape;
  - **the exchange**: the board for the whole market, the job board, the station’s orders;
  - **the bar**: the tips and rumours, music, the people worth talking to;
  - **the workshop**: repairs, the works (refinery and workshop), the Shipyard;
  - **the observation deck**: a window onto the real system outside, its star and planets where they are;
  - and a room for the type: an ore hall (mining), a foundry floor (industry), a greenhouse (farming), a lab (research), a briefing room and armoury (military), a patched market (frontier), a den (haven), a salvage yard (grave).

  A small station is a bay, a lobby, a concourse with a bar corner and a workshop; a big one has every room. The same graph wears its family’s dressing: wall and floor kit, palette, light temperature, signs, props, sounds. Three skeleton sizes per family is the start, as Elite’s seven templates serve thousands of ports.
- **The kit inside.** A modular sci-fi kit on the grid (walls, floors, doors, windows, pillars, stairs, rails) from Quaternius’s Modular Sci-Fi MegaKit or Kenney’s Space Station Kit (both CC0, fetched ahead of time, `scripts/assets-fetch.mjs`), re-skinned per family in the house look; the Kenney props already on the site for furniture; hero props (a stall, a bar, a terminal, the lift) built or made per family. Each room’s still parts merged under one material, repeated props instanced, a few lamps that move at most, the emissive panels doing the rest under the bloom.
- **Streaming.** Rooms within two doors of you are built, past four freed (the Death Star’s `scene/stream.js`), and the whole interior of a small station fits at once.
- **Budgets.** Inside, a station draws within half its quality level’s row of `src/lib/budgets.js` (half the calls and triangles, so the window onto the system and the crowd fit), counted with `renderer.info` before and after each lane, and downloads within the row’s `visitMB` for the first visit to a family and nothing for a second.

### E. Trading in person

The economy stays one economy; the dock gives it people and things to see.

- **Stalls by family of goods.** A concourse has a stall for each family of goods the station trades (`market/goods.js`’s raw, salvage, trade, refined, made, specialty), its vendor behind it and its goods stacked in front, crates in each good’s colour and shape (`market/looks.js`). E at a stall (“E Trade · Ore and ice”) opens the Market tab for that family in a world dialog (`places/MarketTab.jsx`, given a `family` to show; the same buttons, the same sale), and the exchange’s terminal opens the whole board. What a stall sells is the station’s own list (`tradesOf`) within its family, and it buys all of its family, as the board does.
- **The rest of the station’s services, in places.** The workshop’s bench opens the works (`places/WorksPanel.jsx`) and the repairs; its outfitter opens the Hangar on its Shipyard page; the job board opens the deliveries and the station’s orders (`contracts.js`, `orderAt`); the bartender and the people at the bar say where a good is wanted (`wanted.js`’s `wantsNear`) and pass on the tips (`tips.js`), in their own voice.
- **What is bought shows.** A good you bought is carried to your ship as crates on a loader; what you sold is unloaded. The hold’s gauge follows as it does now.
- **Owner’s calls, not in the first cut**: haggling with a vendor (a few percent, bounded by your standing, never under what the goods cost at base, proved in Lean); each family’s new goods (Rick and Morty’s time crystals as contraband, Isotope-322, fleeb juice; Star Wars’ coaxium, beskar, blue milk, death sticks as contraband), which change the economy’s tables; and a family’s money as a word (flurbos, peggats) over the one credit.

### F. Who is there: people, aliens and ships

- **A cast table a family**, pure (`places/cast.js`, tested): which species stand in which room, how many, what they do, by the family, the area and the room, seeded so a station’s people are its own on every visit. A few from the other two families walk every dock (the universe is a crossroads: a Rodian at a Rick outpost, a Gromflomite at the Core).
- **The universe’s own aliens, all manner.** A species is data: a body plan, a head, a skin, a size, a garb, a way of moving, a name’s syllables (`places/species.js`, tested). Eight body plans to start (an upright biped, a tall thin one, a stout one, a four-legged trader, a serpent, a floating jelly, a six-legged insect, a small crawler), each a model made ahead of time with its rig and moves, dyed and dressed per species (`lib/three/folk.js`’s way), with the Quaternius aliens and astronauts and the site’s people beside them. A region’s stations lean to its own species, so the Rime’s folk differ from the Dyson forge’s.
- **Rick and Morty’s.** The figures already modelled first (Gromflomites, Gazorpians, Bird People, Squanchies, Gear People, Meeseeks, Plutonians, Zigerions, Mr. Poopybutthole, Scary Terry, Zeep, Unity’s hosts, Krombopulos Michael, Ricks and Mortys), then the new ones the research names: Glootie, Shleemypants, Traflorkians as the dock hands, Glorzo, Nippalians.
- **Star Wars’.** The fourteen species in the cast first (Rodians, Twi’leks, Mon Calamari, Sullustans, Gamorreans, Jawas, Ugnaughts, Trandoshans, Weequay, Aqualish, Bith, a Hutt, Wookiees, Neimoidians) and the droids built, then Quarren, Duros, Ithorians, Kel Dor, a Toydarian junk dealer, Devaronians, Nikto, Pykes, Gran, and the mouse droid, the pit droid, the ASP labour droid and 2-1B. Nothing of Episodes VII to IX, and after Episode VI only *The Mandalorian* and *Ahsoka* (`docs/health/RULES.md`), so nothing of *The Book of Boba Fett* or *Skeleton Crew*; Anzellans only if the owner says.
- **What they do.** Routines on the AI toolkit (`src/lib/ai/`): vendors at their stalls, buyers going stall to stall and queueing, drinkers at the bar, dock hands at the ships, loaders carrying crates, a few walking between the bay and the concourse; the nearest dozen alive, the rest as instanced stills or impostors (the Citadel’s way). Talk trees with the site’s own lines (a short famous line at most), keyed on family, room and what you carry; voices later, through the voices job.
- **Ships in the bay.** Two to four parked ships of the family, some being loaded or worked on, and through the field the traffic coming in and leaving.

## The lanes

One pull request each, in this order; each starts from `main`, reads this design and [the hand-off](../HANDOFF-docks.md), and moves its line from the hand-off’s “Left” to the universe’s record when it lands. Lane 1 stands alone and goes first: it is the bug.

| lane | what | rests on | done when |
| --- | --- | --- | --- |
| 0 | The sequel-era names out of `market/trade.js` and `galaxy/wilds.js`, and the ban test widened to reach both | nothing | the test fails with any of them put back |
| 1 | Far space holds (A) | nothing | `far-check` passes at every distance: the ship’s shape matches home’s and its light reads, the quality level after the drop is the level before it, the arrival’s worst frame under 50 ms of page work on a laptop’s chip with nothing compiled after the drop, an idle frame under 0.2 MB uploaded |
| 2 | Stations of every kind (B): the exterior kit, the archetypes, the hangar mouths, the traffic in and out | nothing | each family times type drawn and shot (`scripts/stations-look.mjs`), a system’s stations in budget |
| 3 | Docking into the bay and the interior’s skeleton (C, D): the rooms library moved down, the interior graph, the kit inside, the lift, walking, leaving | 2 for the hangar mouth | dock, walk every room, board and leave, in a browser and on a tablet’s touch; the Death Star unchanged to the pixel |
| 4 | Trading in person (E): stalls, vendors, the exchange, the workshop, the job board, the bar’s tips, goods carried | 3 | buy at a stall and sell at another station, the hold and the purse right, with keys, a pad and touch |
| 5 | The universe’s own docks (F): the species kit and its models, the cast table, the routines, the dressing per region | 3 | each region’s station peopled, its species its own, in budget |
| 6 | Rick and Morty’s docks (F): the dressing, the cast with the new figures, the landmarks | 3 | a dock in the Curve and the Rift peopled and dressed, in budget |
| 7 | Star Wars’ docks (F): the dressing (outer rim, Imperial, Mon Calamari), the cast with the new species and droids, the landmarks | 3 | a dock at the Maelstrom’s mouth peopled and dressed, in budget |
| 8 | Life: ships in the bay, loaders, talk trees, the bar, the job board’s people | 4 to 7 | a visit of five minutes with something to do in every room |

Lanes 2 and 1 can run side by side; 5, 6 and 7 can run side by side once 3 is in. Each lane that adds models updates the credits and, if a family’s download grows, its row.

## Models

What each lane needs made, and from where. Every model is made or fetched ahead of time and committed with its credit (`docs/health/RULES.md`: no runtime calls to asset services). The desktop’s jobs (`.github/workflows/gen3d.yml`, `motion.yml`) make a model from a prompt and reference pictures (`docs/gen3d/`), rig it and give it moves; a CC0 kit is fetched by `scripts/assets-fetch.mjs`.

| lane | models | source |
| --- | --- | --- |
| 2 | the exterior kit’s parts | built in code |
| 2 | a landmark station a family (three to start) | the desktop’s gen3d job, or built |
| 3 | the interior kit (walls, floors, doors, windows, pillars, stairs) | Quaternius’s MegaKit or Kenney’s Space Station Kit (CC0), re-skinned |
| 3 | the lift, a stall, a bar, a terminal, a workbench, a family each | built, or gen3d |
| 5 | eight alien body plans, rigged, with walk, idle, talk and work moves | gen3d and the motion job |
| 6 | Glootie, Shleemypants, Traflorkians, Glorzo, Nippalians | gen3d with reference pictures |
| 7 | Quarren, Duros, Ithorian, Kel Dor, Toydarian, Devaronian, Nikto, Pyke, Gran; the mouse, pit, ASP labour and 2-1B droids | gen3d with reference pictures |
| 8 | loaders, crates, fuel hoses | the kits and built |

## Devices

Phones keep the Classic site in either orientation, and every way into a dock (a link, a saved visit, a test address) stops before gameplay or a download on a phone, as every way into the universe does ([the decision](../../decisions/2026-12-05-phones-stay-on-the-classic-site.md)). On a tablet: the stick to walk, a button for E (talk, trade, board), the stall’s dialog sized for touch, checked on a tablet by touch both ways up. Every scene starts from `lib/device`’s tier, lowers itself under `lib/three/pace`, loads only what is near and is disposed on leaving.

## What is tested and how it is checked

- **Pure and tested beside each file**: the far arrival’s queue (what is taken in a frame, nearest first, the hold’s ceiling); the station kit’s grammar (every archetype’s parts placed without overlap, the hangar mouth reachable, the same seed the same station); the interior graph (every room reachable, doors on walls, the bay always there, sizes within the grid, the same seed the same graph); the rooms library (the Death Star’s tests moved with it); the cast table and the species (a family’s species only where they belong, counts within the room’s budget); the stalls (a stall sells the station’s list within its family and buys all of it); the dock’s states (approach, lift, inside, board, launch, and every way back out).
- **Proved in Lean**: the far-space bounds (lane 1), the haggle’s bound if the owner wants haggling, and any curve the docking run or the lift’s timing adds.
- **In a browser**: `scripts/far-check.mjs` (lane 1); `scripts/stations-look.mjs`, a shot of every family and type (lane 2); `scripts/dock-check.mjs`, flying in, walking every room, trading at a stall, boarding and leaving, with keys, a pad and touch at a tablet’s size (lanes 3 and 4); a `dock` journey in `scripts/perf-probe.mjs`; `scripts/devices-check.mjs` for the phones’ Classic and the tablets. Every picture looked at, and on the owner’s real chip before a lane is called done, since this container draws in software.

## Not in scope

- Other pilots inside a dock (online); a fight inside one; boarding another ship.
- The Star Wars galaxy’s own ports as interiors (the galaxy page shows `galaxyPort`’s Market tab today): the same kit and rooms can serve them later, as a lane of their own.
- A second currency; new goods; haggling (each the owner’s call, above).
- Anything of Episodes VII to IX.

## Questions for the owner

1. **Where the interior runs**: inside the universe page, as a landing does (recommended: the map stays warm, nothing reloads), or a world of its own with its own address, as the Death Star is?
2. **The families’ money**: credits everywhere, with flurbos and peggats only on signs (recommended), or shown as each family’s money?
3. **New goods** for each family, and **haggling**: yes or not now?
4. **Star Wars’ borderline**: the standing rule already keeps out *The Book of Boba Fett* and *Skeleton Crew*. Anzellans (first in Episode IX, back in *The Mandalorian*) and the 2026 film *The Mandalorian and Grogu*: in or out?
5. **The order of the lanes**: as above, far space first?
