# Worlds, space, the sky and free roam, raised together. The design

2026-12-05. The owner’s ask, in his words: “architect and work on the world generation and space generation and quality of the sky. I want everything to be high quality and work on free roam for gameplay performance UI UX and everything.” Six sessions take a lane each, at once (a seventh, W3, since his second ask the same day, and an eighth, W4, for what W3 measured and left), and a coordinator holds the lines between them. This page is those lines: who owns which files, what done looks like, and how the six merge without treading on one another.

## What is there today

Read from the hand-offs (`HANDOFF-galaxy.md`, `HANDOFF-universe.md`) and the code on `main` at `70aeb7cf`.

- **Generated worlds.** Every Expanse planet and moon has its own ground: a field on its sphere (`src/lib/land/flight/sphereField.js`, eight characters in `characters.js`, climate and biomes), streamed as leaves under `/fly/e:…`, baked into its orbit map from the same field. The fifty roster planets are held byte for byte (`planetSpec.test.js`’s `ROSTER_LOCK`).
- **Generated space.** `src/components/expanse/gen/` makes sectors, systems, orbits, things and gargantuans from `UNIVERSE_SEED`; `src/lib/space/regions.js` leans what a region holds. Ids are addresses (`src/lib/space/address.js`) that live links name.
- **The sky in space.** The universe map’s sky is generated from where the ship is (`src/components/universe/sky/`, `mapSky.js`, `src/lib/space/gas.js`); the galaxy’s is a bake of a galaxy seen from inside (`src/components/galaxy/sky.js`, twin `nodes/sky.js`).
- **The sky from the ground.** The Star Wars surfaces draw theirs through the light stack (`src/lib/three/light/sky.js`, `clouds.js`, `fog.js`; `galaxy/surface/sky.js`, `skyDome.js`, `nodes/sky.js`, `nodes/skyfog.js`); the planet flight draws a dome of its own with the planet’s weather, clouds, rings and moons.
- **Free roam.** On a Star Wars world with no mission running the ground has no edge (`galaxy/surface/roam.js`, `terrain.js`, `wayside.js`, `living.js`), with jobs to take (`jobs.js`, `jobPlay.js`, J for the board).

What the hand-offs say is left, and what this design takes up: the live stars are one world’s set wherever the ship is, and a long cruise keeps an old band; no lane draws flora colour on a generated planet, and its chart stretches past πR; moons are spaced closer than their radii; the endless ground has no small towns; jobs pay the wallet and nothing else; and none of it has been judged as one picture.

## The bar

One sentence a lane: a visitor who stops and looks should find nothing that reads as a stand-in.

- **A picture is judged by eye, close and far.** Before shots on `main` first, the after beside them in the pull request. A lane looks at its own screenshots (the horizon, the ground at the feet, the sky at the zenith and at the rim, a phone’s width) and fixes what reads flat, banded, tiled, speckled, popped or empty.
- **No frame is lost to it.** Draw calls and triangles no higher at any checked route, said as numbers; nothing new compiles or allocates mid-play; anything made as you move is made over frames, in a worker where it can be, and put in on one frame. Each lane names its worst frame before and after.
- **Every tier.** Low and mid as well as high: a lane’s work starts from `lib/device`’s tier and lowers itself under `lib/three/pace`.
- **Pure first.** A generator, a rule or a table is a tested module with no three.js and no React; the drawing reads it.
- **The same on both renderers.** A look that has a node twin gets its twin’s half in the same pull request, held by `scripts/twin-parity.mjs` where a row exists.

## The lanes

Each lane owns its files. Another lane’s files are read, never edited; a need in someone else’s file is a message to the coordinator, who decides which lane takes it. The big shared scene files (`galaxy/surface/scene.js`, `expanse/flight/scene.js`, `universe/scene.js`) take wiring only, a few lines a lane, with the work itself in a module beside them.

### S1. The sky in space

Owns `src/components/universe/sky/`, `src/components/universe/mapSky.js`, `src/lib/space/gas.js`, `src/components/galaxy/sky.js` and `src/components/galaxy/nodes/sky.js`.

Done looks like: the live stars are the place’s own, not one world’s set, on the universe map; the band is made again on a long cruise without a hitch, not only behind a jump; stars hold as points at every sharpness with a believable spread of colour and brightness, no banding in the gas or the dark, no seam at a cube’s edge; the galaxy’s sky and its twin still agree (`twin-parity galaxy:sky:`). Shots at the design’s poses (`heartward`, `heart`, `region-edge`, `region-in`, `region-other`) and three galaxy systems.

### S2. The sky from the ground

Owns `src/lib/three/light/sky.js`, `clouds.js` and `fog.js`, `src/components/galaxy/surface/sky.js`, `skyDome.js`, `nodes/sky.js` and `nodes/skyfog.js`, and the planet flight’s dome (`src/components/expanse/flight/weather.js`, and the `SKY_*` shader in `expanse/flight/scene.js`, lifted into a module of its own beside it).

Done looks like: the horizon meets the fog with no line; the sun has a disc, a glow and a believable scatter at noon and low; clouds have depth and light from the sun’s side; a night sky has stars, and the moons and rings a world’s row names; a generated planet’s sky agrees with its air (its colour, its weather, its star). No world’s recorded picture moves that has one (Hoth’s is its record’s). Shots on four Star Wars worlds without a level pack and four generated planets, each by day and by its darkest hour.

### W1. Generated planets’ ground

Owns `src/lib/land/flight/` (the field, the characters, the biomes, the tint, the leaves, the stream), `src/lib/space/variety.js` and `worldTables.js`, and `src/components/expanse/flight/ground.js`, `groundCore.js`, `terrain.worker.js`, `kitClutter.js` and `water.js`.

Done looks like: each of the eight characters reads as land of its kind from the air and at the feet (ranges with valleys that drain, coasts, dunes, mesas, cliffs that are rock), biomes that blend without speckle, ground that keeps its grain under the camera and its shape at the horizon, flora in the planet’s own colours, no seam or pop between leaves, and the chart re-centred past πR if it can be done whole. The fifty roster planets stay byte for byte; the orbit map still bakes from the same field; whoever changes a planet’s ground bumps `TERRAIN_VERSION`. Judged on `scripts/planet-contact-sheet.mjs` and on foot at eight planets.

### W2. Generated space

Owns `src/components/expanse/gen/`, `src/lib/space/regions.js`, `traits.js` and `planetLook.js`, and the drawing of what the generator newly places.

Done looks like: a generated system reads as a system (stars of believable kinds and companions, orbits spaced so no moon’s park is swept by a sibling, belts and rings where they belong), regions that differ at a glance, a mined-out moon that shows its workings, and nothing drawn bare. Every id a live link can name still resolves to the same place: what the generator makes today is held by its fingerprint tests, so new variety comes as layers added over it, never a reshuffle. Generation stays off the frame (`frameGuard` at a sector’s face). Judged on `scripts/universe-endless-check.mjs` and flown round six systems in three regions.

### W3. Systems that turn, and light by distance

Added the same day, from the owner’s second ask: “Make it so planets spin and each planet including our custom planets is in a proper solar system etc. and planets that don’t have a star see the light reflection off as they don’t have a sun to illuminate him and different distances give different light amounts and speeds of orbit etc”.

Owns `src/components/universe/lighting.js`, `planets.js`, `deep.js`, `neighbourhoods.js`, `eclipse.js` and the hand-made worlds’ layout, and the motion and light of what `src/components/expanse/scene/` draws (shared with W2, who draws what the generator newly places there: small edits, added not moved). W2 keeps the generator and its clock (`expanse/gen/orbits.js`); a change W3 needs there is asked of the coordinator.

Done looks like: every planet and moon turns on an axis of its own, hand-made and generated alike; every hand-made world (the stations, the fandoms’ planets, the wonders) belongs to a star it goes round or is said to have none, its year set by its distance as the generated ones’ already are (`revsFor`), on the shared clock so every pilot sees it in the same place, with everything that reads a world’s place (the nav map, the autopilot and its parks, arrivals, links, the pilots online, saves) following it; a world is lit by its own star, by the square of its distance, so a near world is bright and a far one dim, seen and not only computed; and a world with no star (a rogue, a wanderer between systems) has no day side: it shows by the light of space and the stars alone, dark but never lost against the sky. Arrivals still find the world they came for. Every id resolves where it did. Judged by flying to a near world, a far one and a rogue in the Core and past the rim, shot before and after, and by `lighting.test.js`.

### W4. The hand-made worlds go round their stars

Added when W3 handed in: W3 landed the spin, the light by distance, the starless worlds and a drawn star for every neighbourhood, measured the orbits of the hand-made worlds and stopped before them, since every reader of a world’s place takes it as fixed. W4 starts from `main` with W3’s note (“Systems and light, what’s left” in `HANDOFF-universe.md`) as its brief.

Owns the readers of `layout.js`’s `POSITIONS` wherever they are (the map’s scene, the ship’s parks and autopilot, carries, arrivals and saves, lanes and waypoints, the chart and the flat map, labels, picking and the eclipse), `universe/systems.js`, and `expanse/gen/keepOuts.js`, which W2 has let go of.

The coordinator’s rulings: ramps, hubs and beacons keep their ids and take their place from `worldAt` on the shared clock, so nothing new is sent between pilots; the generator’s keep-outs become the ring a world sweeps; a neighbourhood whose ring would cross a sector’s face or sweep the Citadel is laid again or its world is held still and said to be; the stations and the gate stand still.

Done looks like: each hand-made world with a star goes round it, the nearer the faster, the same for every pilot; its label, its ramp, a parked ship and a pilot on foot stay on it; a save comes back at the same place over it; no generated system is swept. Judged by one world shot at two clock times a quarter of its year apart, in the scene and on the flat map, and by the universe checks before and after.

### R1. The endless ground of the Star Wars worlds

Owns `src/components/galaxy/surface/roam.js`, `terrain.js`, `wayside.js`, `living.js`, `flora.js`, `ground.js` and `groundPaint.js`, `src/lib/land/layers.js`, `cover.js`, `flats.js`, `rivers.js` and `paths.js`, and `surface/sites/city.js` for the towns.

Done looks like: the land past a world’s ring is worth the walk (ranges, valleys, water where the world has it, each world in its own character), the small towns the living free roam design’s lane 2 left unbuilt stand out there, waysides vary by world, and the ground moves under you with no hitch (the swap’s own frame measured, before and after) and no ring seen. Draw calls and triangles no higher at the landing. Judged with `scripts/surface-shot.mjs` and `__surfaceDo('roamNow')` on four worlds without a level pack, at the landing and 2 km out.

### R2. Free roam’s play and its HUD

Owns `src/components/galaxy/surface/jobs.js`, `jobPlay.js`, `modes.js`, `ModeMenu.jsx`, `WorldTab.jsx` and `flow.css`, the surface’s HUD wiring in `SurfaceView.jsx`, and new kit parts under `src/runtime/hud/` if one is needed.

Done looks like: there is always something to do and a way to find it (what you have found out there stays found and shows on the map or compass; a job says where to go and how far; more kinds of job from what R1’s ground holds, read through its exports), a job pays more than the wallet where the design allows, and the HUD is the house’s (one prompt, one toast, numbers through refs, readable over the ground, a phone’s thumbs measured). Nothing a visitor can do is lost. Judged with `scripts/jobs-check.mjs` and a phone’s width.

## How the six merge

- One pull request a lane, to `main`, merged on its own with a merge commit once `CI` is green. Never red, never forced, never another lane’s.
- A lane merges `origin/main` in just before its last push, and again if another lane landed while its CI ran. A clash in a hand-off or the backlog keeps both sides’ lines.
- Before the pull request: `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, and the lane’s own browser check with its screenshots looked at.
- Each lane writes its part of its area’s hand-off (Landed, Left) in its own pull request, and reports to the coordinator when it has merged or is stuck.
- The coordinator runs the whole of `main` once the six are in and writes what is left.

## What is not in this

No new dependency. No model made (the cloud has no GPU for `gen3d` and no key for Meshy): a lane that wants one writes the ask in its hand-off. No level pack’s world as a lane’s proof (the bucket is outside the cloud’s network). The roster’s fifty planets, Hoth’s recorded picture, the ship-customisation files and the owner’s content are as they were.

## How it landed

2026-12-05, the same day. Eleven pull requests from eight lanes, each merged on its own with a merge commit on a green `CI`, each looked at by the coordinator in its pictures before it went in. Three were sent back first: W1 for a forest world whose ground read as scorched, W2 for a ring whose face showed blocks and a mined moon whose workings were slabs, S2 for sand that went green at night and a hard line where the dark ground met the sky.

| lane | pull request | what it is |
| --- | --- | --- |
| W1 | #1510 | Generated planets’ ground |
| R2 | #1509 | Free roam’s play and its HUD |
| S1 | #1519 | The sky in space |
| R1 | #1518 | The endless ground of the Star Wars worlds |
| W3 | #1521 | Every world turns, light falls by distance, a world with no star has no day side |
| W2 | #1513 | Generated space: stars, rings, moons in lanes, mined moons |
| W3 | #1533 | Three suns where three glows were (Vesper, Chorus, Schism), and a world’s card says its system |
| S2 | #1528 | The sky from the ground |
| W2 | #1536 | Belts a region leans, white dwarfs and neutron stars |
| W4 | #1549 | Six hand-made worlds go round their stars on the shared clock |
| W2 | #1547 | Planets stand a whole reach apart, so none goes round inside a neighbour’s moons; the generator’s fingerprint retaken on purpose, with the owner’s yes in that session |

The whole of `main` with all of it in: `npm run lint`, `npm test`, `npm run build` and `node scripts/health.mjs --check --skip build` exit 0 (2,327 test files, 24,938 tests).

One thing was mended after the last merge. #1547 made each planet’s moons twice, once to space the planets and once to hand them on, and the generator’s speed test (`space.test.js`, ten sectors in under 600 ms) ran at 603 on CI. The coordinator and the descent lane (#1566) each found it and wrote the same cure the same hour: `systems.js` keeps the first making beside the planet and `addBodies` hands it on. #1566’s is the one on `main`; this pull request adds only a test that what is handed on is what would be made afresh. Ten sectors take about 270 ms here, from about 370, the fingerprint as #1547 left it and the test’s limit untouched.

Each lane’s Landed and Left are in its area’s hand-off (`HANDOFF-universe.md`, `HANDOFF-galaxy.md`) and its numbers and pictures under `docs/superpowers/evidence/` (`generated-ground`, `free-roam-play`, `sky-in-space`, `endless-ground`, `systems-and-light`, `generated-space`, `sky-from-the-ground`, `worlds-in-orbit`).

## What is left, across the lanes

For the owner’s yes or no:

- **The fifty’s flights keep the dark band at the horizon.** One line in `expanse/flight/module.js` would give the roster’s fifty the generated planets’ horizon and move fifty recorded pictures.

For a next session:

- **The generated systems’ orbits were measured and mended by the “Orbits and stellar physics” session**, not here (#1561, #1581): moons and companion stars go round the planets’ way now, the period law is finer so no two neighbours share a year, and the deep stars’ planets and the Twins are on the shared clock. Its own count after #1547: four pairs of planets still overlap, all in the roster’s systems that #1547 keeps whole.
- **Half the hand-made worlds are held still.** Six go round (Halcyon’s four, Ember’s two). Transformers, Music, Games, Middle-earth and the Wizarding World, Rick and Morty’s world and the Curve’s ten are held because their rings would cross a sector’s face, run through a nebula’s gas, or sweep a portal or the Citadel; `systems.js`’s `HELD` says why for each and `worldRings.test.js` measures it. Laying those neighbourhoods again is the work; the hand-off has the measure each needs. The stations stand still by a ruling made for the first landing; the owner’s later “stars and planets and everything have orbits”, said to another session (“Orbits and stellar physics”), would lift it, and that session measured it and stopped before writing: the six stations share one ring 140 from the home sun and would turn as one in a year of 14 minutes, eight of W4’s guard tests assume a station stands still, and about thirty fixed places of the Core share that ground. It is a lane of its own on the site’s first screen and waits on the owner’s word; the guards may be widened for it (a named list of what stands still, worlds on one ring that turn as one), never blinded. The gate has no star.
- **Not flown in a browser:** an autopilot trip or a jump to one of the six worlds that go round, the Planet Remover carried beside one, and a traffic lane riding with one. They read the world’s live place and are covered by tests, not by eye.
- **Nothing was seen on a real chip.** Every picture and number is software GL in a container, so frame times are relative. The one number that went up: looking straight up on a generated planet at the high tier, the median frame 33 to 50 ms there.
- **Seen in the lanes’ pictures and not mended, since no lane owned them:** a laser bolt in planet flight is an unlit box and reads as a flat coral bar when it passes close to the camera (`expanse/flight/bolts.js`); a dark flat rectangle lies on the desert’s ground during “The dust rises”.
- **The endless check’s `link` step** fails in software GL on `main` as it did before the lanes (“no card”), and is still listed among the checks red there.
- A generated planet’s noon is its seeded spot, not where its star stood at the dive; no companion star, sibling planet or a moon’s own planet is in a generated planet’s sky.
