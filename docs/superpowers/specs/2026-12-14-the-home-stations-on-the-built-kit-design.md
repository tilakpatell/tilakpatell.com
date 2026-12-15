# The home stations on the built kit: the owner’s reference station, in the dock

## What was asked

The owner built a station himself and put it beside the site’s (2026-12-14):

- “Look at the quality and how good it is compared to our current hangar which used meshy and so much stuff and ended up looking like dogshit.”
- “I dont care why it looks shit now I want you to make it so it doesnt look like shit and looks like this hangar and the quality like that. Fix the site to make it go from that to AAA.” “This is for all of the different hangars.”
- “Yes make the hangar code convert it 1:1 and make sure it works with our overall new system.”
- Of the levels: “every iteration has the same as the best but mid and low is just more performant … visually try’s to mimic ultra”, and “Give low everything too just make it work.”
- Of the inside the site had: “Just delete the one we have and use the new one.”
- Of its ship: “Get rid of the plane and make it so our ship can fly and land or crash and land and the animations are perfect but it needs this realistic design.”

His station is on the branch `claude/hangar-source` (`hangar-source/projects/`: the station, 28 of its own pictures, its tools). It is reference material and is never merged.

## What was there

Each home station’s inside was the four rooms the landing bays built, dressed from a shared kit of generated and CC0 models; Projects’ was a foundry with a moving set. The pictures before, at High and Low, are in `docs/superpowers/evidence/home-stations/` (`*-before.jpg`, `shots-before.json`): Projects’ hall at High was 221 draw calls and 2.3 million triangles and read as flat grey plates under even light, with no reflection that belonged to the room.

## The design

### The kit: `src/lib/three/built/`

His kit, ported with its names and sums, for any place built in code. Nothing in it knows a station.

- **Painted surfaces.** `paint.js` is his painter: a canvas’s colour, height, roughness and metal painted in step, the normal map from the height, the roughness and metal packed with a cavity term. `surfaces.js` and `surfacesRooms.js` are his recipes, mechanically ported. `maps.js` paints a surface the first time a look asks for it, at the level’s size.
- **Looks.** `looks.js` is his table of materials by name; `library.js` makes each once (`L.deck`, `L.rm.prom.wall`), with his lamps (`glow`: unlit, brighter than white) and screens.
- **Building.** `builder.js` merges every box, tube and shape of one material into one mesh, its UVs in metres.
- **A room.** `room.js` gives a room its own copies of the shared materials and patches their fragment shader once: the room’s reflection cube read as the room’s box, the floor’s mirror with its blur by roughness, a second fine normal. `probe.js` takes each room’s cube twice (one bounce). `mirror.js` draws the floor’s mirror. `roomRules.js` holds the levels.
- **The levels.** A row a level, and every row has every effect: Low paints at 512, takes cubes at 128, mirrors at a quarter size every other frame and shadows every third; Ultra paints the deck at 2,048 and mirrors at three quarters. Nothing is switched off.

### The station: `src/components/universe/places/home/station/`

His station’s own files, moved onto the kit by a script and then by hand only where the site differs: `world*.js` (the sky, the hangar, the promenade, the four bays, the deck), `dress.js`, `exhibits*.js`, `exterior.js`, `interact.js` (its eighteen things to use) and `stage.js` (its rooms, sun, pool of lights, cube bake and frame). `plan.js` (pure) says where it stands in the dock: turned half round and moved 30 m, so its door is the bay’s mouth; its rooms and doorways as the rooms library’s; what blocks a walker; and its berth. `data.js` holds where each exhibit is and takes its words from `src/data/`.

### In the dock

A station module may now bring its own plan (`plan()`), say that it stages its own rooms (`staged`: the shell and the shared kit are not built under it) and give a berth. `home/projects.js` does all three, and `home/projectsScene.js` builds the station, hands the walker what blocks it and makes each thing to use a spot of the dock’s, so E, the prompt and a touch are the dock’s own. The dock’s lights are graded to nothing in its rooms (it has its own), and what is lent into the hangar, the ship and who walks, reflects the hangar’s own cube.

### The landing

[The decision](../../decisions/2026-12-14-a-station-lands-its-ships-in-its-own-hangar.md). `places/hangarRun.js` (pure) turns a berth into the dock’s mouth and carries the map’s space into the station’s. The ship is held at the door’s field until the inside is ready, then goes in through a blink and lands on the deck you walk: gently onto pad 01, fast past it, or crashed toward the back wall. Boarding launches it.

### Against his picture

His chain is clamp, ambient occlusion, bloom, tone curve, grade. The map’s is the site’s film ([the map is shot on film](../../decisions/2026-12-14-the-map-is-shot-on-film.md)): no occlusion pass, a stronger glare, the film’s curve. The station is judged by the same camera against his 28 pictures (`scripts/station-check.mjs` stages it alone under his chain; `scripts/home-stations-shots.mjs` photographs it in the dock).

## What is tested, and how it is checked

- Pure and tested in Node: the painter (`built/paint.test.js`), the builder, the looks and the room’s rules (`built/*.test.js`), the station’s plan (`station/plan.test.js`), its words against the site’s data (`station/data.test.js`), the berth, the glide and the carry (`places/hangarRun.test.js`), the dock’s states for a hangar (`places/dockHangar.test.js`), a station with a plan of its own (`places/homePlan.test.js`).
- In a browser: `node scripts/station-check.mjs --views hangar --against <his pictures>` (the station alone, a count of pixels apart), and `node scripts/home-stations-shots.mjs --tag after --station projects` with `--film` and `--launch` for the landing and the way out.
- Everything measured so far is software GL. Nothing here says what a graphics chip draws, or how fast.

### The ship’s size

[The decision](../../decisions/2026-12-14-a-ship-in-a-hangar-is-its-true-size.md), made on the owner’s word after the first picture in the dock. The landed ship is its true length, and the hangar’s ship volume is built for it from the same parts (`home/station/plan.js`’s `HANGAR`), with pads by class.

## Not in scope here

The other five stations (next, as a family on the kit); the node renderer’s twin of the room’s patches; the reference’s hull as the bay on the map; an occlusion pass and a place’s own glare in the map’s chain; people in the station.
