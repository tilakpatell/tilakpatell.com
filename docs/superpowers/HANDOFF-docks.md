# Hand-off: docks, stations and far space

A lane of the universe map (`src/components/universe/`): stations of every kind, docking into a bay you walk out of, interiors with people, aliens and ships, trading in person, and far space holding its frame rate and its picture a long jump from home. Today a station is one generated shape (`places/stationLook.js`), docking opens the side panel’s place card and Market tab (`places/dock.js`, `PlaceCard.jsx`, `MarketTab.jsx`), and nobody is inside. A long jump lands with a hitch of one to two seconds and a burst of 26 to 47 MB of uploads, and the ship and sky far out read as broken though the ship’s shape is not ([the evidence](evidence/far-from-home/README.md)). Nothing of the design is built yet.

## The designs

- `specs/2026-12-09-docks-stations-and-far-space-design.md`: what the owner asked, what is wrong today, the design in six parts (far space, station families and archetypes, docking into the bay, the interior, trading in person, the cast), the lanes, the models, devices, tests, the owner’s questions.
- `../research/2026-12-09-space-docks-and-far-space.md`: Rick and Morty’s and Star Wars’ ports, species, ships and goods, what is in the site already and what is new; what shipped games do with stations, docking and interiors; 32-bit floats far from the origin, transfer against clone, `compileAsync`; the sources.
- `evidence/far-from-home/README.md`: five probes’ numbers from home out to a hundred million units, and the two pictures (`ship-by-distance.jpg`, `sky-by-distance.jpg`).

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “docks” or “far space” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

The lanes, in order; the design’s table says what each rests on and when it is done. Lanes 1 and 2 can run side by side; 5, 6 and 7 can once 3 is in. The owner answers the design’s five questions before lane 3 starts (where the interior runs, money, new goods and haggling, Star Wars’ borderline, the order).

- **0. The sequel-era names out.** `src/components/universe/market/trade.js` line 201 has `jakku: 'frontier'`; `src/components/galaxy/wilds.js` lines 129 to 213 have Jakku, Exegol, Ahch-To and Hosnian Prime. Take them out (a wild world gets a name of its own era), and widen the ban test in `src/components/galaxy/charted/index.test.js` to read both files, so it fails with any of them put back.
- **1. Far space holds** (design part A). Start on a laptop’s chip and a supported tablet: read `window.__RUNTIME__.quality` (level, scale, events) before and after `__universeDebug.teleport(1e7, 0, 0)`, to learn whether the arrival’s long frames step the quality down. Then: ask for the destination’s sectors when the drive engages and hold the drop (`jumpRun.js`’s `dropNow`) until the queue is empty; compile with `compileAsync` under the tunnel; take worker answers as transferred typed arrays (`expanse/scene/expanse.js`); hold the pace watchdog through a drop; mark `farStars.js`’s attributes changed only when its stars change (`range()`, near line 441), and the engines’ and exhausts’ instances only when a ship moves; give the ship a floor of neutral light away from every star (`lighting.js`’s `lightAt`); a word on the HUD out between galaxies (`words.js`). The probes become one script, far-check, beside the other checks in `scripts/`.
- **2. Stations of every kind** (part B). `places/stationKit.js`: a code-built kit of parts (hubs, rings, spokes, docking arms, hangar mouths, radiators, solar wings, habitat drums, antennae) put together by a grammar a family times a type, drawn instanced; the families by area and the archetype table are in the design. A stations-look script shoots each one.
- **3. Docking into the bay and the interior’s skeleton** (parts C, D). E asks for a berth and the ship is run in as `gunPull.js`’s `runIn` takes it; a two-to-four-second lift hides the build; you walk out as on a landing (`foot.js`, `footScene.js`). The Death Star’s room rules move down into a rooms library in `src/lib/` (layout, doors, nav, streaming) with their tests and its picture unchanged; `places/interior.js` builds the room graph (bay, lift lobby, concourse, exchange, bar, workshop, observation deck, a room for the station’s type) on a 4 m grid from Quaternius’s MegaKit or Kenney’s Space Station Kit (CC0). Half the `lib/budgets.js` row for the tier.
- **4. Trading in person** (part E). Stalls by goods family open `MarketTab` with a `family` prop; the workshop sells parts (`npcs/brains/merchant.js`’s list), the job board the station’s contracts, the bar its tips; goods bought go to the ship as crates.
- **5. The universe’s own docks** (part F). `places/species.js` (eight body plans with a region’s colours and dress) and `places/cast.js` (who stands where, by family, room and type); the nearest dozen alive, the rest instanced stills (the Citadel’s way, `lib/three/crowd.js`).
- **6. Rick and Morty’s docks.** The Curve and the Rift: the cast already in `public/games/meshy/` and `public/models/c137/rm/`, then Glootie, Shleemypants, Traflorkians, Glorzo and Nippalians from the desktop’s gen3d job; a Furp Rock Plaza and a Gear World cog station as landmarks.
- **7. Star Wars’ docks.** The Maelstrom’s mouth: the fourteen species in `src/lib/cast/bodies.js` and `public/models/galaxy/crew/`, then Quarren, Duros, Ithorian, Kel Dor, Toydarian, Devaronian, Nikto, Pyke and Gran and four droids; outer-rim, Imperial and Mon Calamari dressing. Nothing after Episode VI but *The Mandalorian* and *Ahsoka*.
- **8. Life.** Ships parked and loaded in the bay, loaders carrying crates, the bar, talk trees keyed on family, room and hold, the job board’s people; a five-minute visit with something to do in every room.

## Checks

- Today, before any lane: `npx vitest run src/components/universe/places src/components/universe/market src/components/deathstar` (the dock, the market, the place card; the Death Star’s rooms that lane 3 moves).
- Far space, until the far-check script exists: the dev server up, `?quality=mid#/universe`, `__universeDebug.teleport(1e7, 0, 0)` from the console, and `window.__RUNTIME__.quality` read before and after; the evidence README says what each probe read.
- Each lane adds its own check as the design’s “What is tested” lists: far-check, stations-look, dock-check, a `dock` journey in `scripts/perf-probe.mjs`, `scripts/devices-check.mjs`. Every picture looked at, and on a real chip before a lane is called done: this container draws in software.

## The owner’s rules

- 2026-12-09: “When i juped really far from home the game got really laggy and background got weird etc. Also the space docks and stuff need more models and make it so they have interiors we can walk and trading. Make more sessions. we need docks with aliens (specific to universe which as all manner, then rick and morty aliens, then star wars). and different stations with people and ships. research space from rick and morty and star wars and how we cna improve it. Make pr and detailed spec and merge and show me first after cillecting data and what you plan to do . Then we will implement”
- Phones use Classic only, in both orientations; touch is tested on a supported tablet ([the decision](../decisions/2026-12-05-phones-stay-on-the-classic-site.md)).
- No sequel trilogy anywhere in the Star Wars content; after Episode VI, only *The Mandalorian* and *Ahsoka* (`docs/health/RULES.md`).
- No runtime calls to asset services: every model is made or fetched ahead of time, committed and credited (`docs/health/RULES.md`).
- The universe’s standing rules hold here too: nothing a visitor can do is lost, pure first, draw calls and triangles no higher at a checked route, one pull request a lane merged on its own ([the universe’s hand-off](HANDOFF-universe.md)).
