# Hand-off: the exteriors in space

Every built thing the ship sees from outside on the universe map (`/universe`): the generated stations and their hangar mouths, the Star Wars gate’s ring, the Vault’s hoops, the lattice’s relays, beacons, outposts and rigs, the wrecks, and the loose rock and ice. The owner’s bar is his own hangar (`evidence/hangar-reference/` on branch `claude/wizardly-heisenberg-pmemhp`): structure built hard-surfaced in code or from a kit, tiled PBR plating at 4K on High and Ultra, light from fixtures that are seen, near-black unlit sides. Today none of it stands beside that: [the before pictures](evidence/space-exteriors/README.md). Not this lane’s: the six home stations and their hangars, ships, planets, the sky and the map’s film curve.

## The designs

- `evidence/space-exteriors/README.md`: the fixed cameras, each structure’s before picture and, as each lands, its after.
- `specs/2026-12-09-docks-stations-and-far-space-design.md`, part B: the stations as a kit of parts, the design this lane returns to.
- `../decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md`: a station is built in code from a kit, the same on every level; it reverses `2026-12-09-a-generated-station-is-a-whole-meshy-model.md` for each station as its plan lands.
- `../assets/space-hull.md`: the plating’s sets, where they came from and how they are baked.
- `../decisions/2026-12-14-the-universe-is-photoreal.md` and `../health/RULES.md`, “Photoreal”: the look everything here is held to.

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “exteriors”. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

What draws each structure today, and the order they are rebuilt in, the most seen first. Each is one pull request with its before and after pair from `scripts/space-exteriors-shots.mjs`. The kit everything is built from has landed (`src/lib/three/hull/`, `places/stationParts.js`, `places/stationPlans.js`; [the decision](../decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md)), with the universe’s own eight stations on it. The Star Wars gate’s ring, the lattice’s built things and the wreck field are on it too. Two that were on this list are other lanes’ now: the Vault’s shell was rebuilt by the pocket spaces’ lane (`vaultIron.js`), and every loose rock and piece of ice (`meteors.js`, `expanse/scene/nearThings.js`, the rock rows of `things/shapes.js` and `meshyProps.js`, `lib/three/stone.js`) is the asteroids’ lane’s.

| # | the structure | what draws it today | what is wrong |
| --- | --- | --- | --- |
| 1 | twelve of the twenty generated stations | `places/stationLook.js`’s unplanned path: whole Meshy models (`public/models/universe/stations/`, 2,048 colour, 1,024 normal), a hub and a ring of primitives on Low | soft generated shapes with their detail painted on, no emitters, a haze quad for a lit bay; Low is another station. The universe’s own eight are planned; the weathered six (`sw`: `worn` for their skin, and the `rust` set, listed in `scripts/space-hull-textures.mjs` and not yet baked) and the Curve’s six (`rm`) each want a plan in `stationPlans.js` from `stationParts.js`’s parts, then its model’s files and its row in `stationKit.js`’s `MOUTHS` go |
| 2 | mines, caches, buoys | `mines.js`, `events/playSignals.js`, `events/playWork.js`, `meshyProps.js` (`mine`) | a Meshy prop at 1,024 and primitives, few emitters. The lattice’s outposts, relays, beacons, rigs, yards and derelicts are built from the kit (`things/built.js`): the same for these |
| 3 | the giant hulks and a fight’s derelict | `things/gargantuans.js`, `events/playFights.js` (Meshy’s `derelict` from Mid up) | primitives and a generated model. The wreck field’s hulls are built from the kit (`wrecks.js`, `stationParts.js`’s `hulk`): the same hull for these, which leaves `derelict.glb` unused |

Owed on what has landed:

- **A station’s own shadow.** The sun casts no shadow of a station on itself (the map’s shadow map is the ship’s): its big forms are shaded by their facing alone. With the lane that owns the map’s shadows.
- **A real chip.** The kit’s maps are about 65 MB of files on High (19 on Mid, 6 on Low) and a station 60,000 triangles in 8 draws: a frame time beside one, and several, on an M-series Mac and an RTX card; and the far cut’s hand-over at `NEAR` seen in motion.
- **The eight, looked at closer.** Each was judged from two sides in the preview and once in the map; the farm’s greenhouses are green vaults, not glass with crops seen through it, the graveyard’s hulks are tubes with their plates gone, not ships one could name, and every station’s hangar is the same shed. A second pass on each, the weakest first.
- **The gate’s plating, closer.** The ring’s tile (`gateRing.js`’s `TILE`) reads as small squares from the approach; its sections want panels of their own size, and the field’s light on them is a ramp by distance, not the field’s own colour as it moves.
- **The hulks as ships.** A wreck is `hulk`: a ribbed tube with its plates torn away. A bow, a bridge and a broken back would make it a ship; the field is sixty of them, 382,000 triangles on High, not timed on a chip.
- **A station by its seed.** Two stations of one kind are one plan turned and tinted apart; a plan can take its seed (which racks are full, which windows lit, a wing more or less).
- **Traffic and the dock.** `scripts/dock-check.mjs` run at a planned station by each pair of hands: the ship runs into the plan’s mouth (`planMouth`), where a room now is.

The portals (the Curve Rift, the sector portals, the gun’s) are shaders with no frame: nothing built to resurface. The Citadel is the Curve’s. Nothing here has been seen on a graphics chip: this container draws in software.

## Checks

- `node scripts/space-exteriors-shots.mjs [--quality high|mid|low] [--views station,station-mouth,vault,gate,graveyard] [--tag before|after]`: each structure from its fixed camera, with the frame’s draw calls and triangles.
- `scripts/preview/station-kit.html?model=st-own-mining&level=high` (or `?thing=outpost`, a lattice thing) through the dev server: one planned station under the map’s light, from round it (`window.__kit.view({ az, el, dist, sun })`), in seconds where the map takes minutes.
- `npx vitest run src/lib/three/hull src/components/universe/places/stationPlans.test.js src/components/universe/places/stationMeshes.test.js`: the builder, every plan in the map’s frame at every detail, and its meshes.
- `npx vitest run src/components/universe/places/stationKit.test.js src/components/universe/places/stationLook.test.js`, and `node scripts/dock-check.mjs` once a station’s mouth moves: docking runs the ship into it.

## The owner’s rules

- 2026-12-14, of the whole site against his hangar: “I want you to make it so it doesnt look like shit and looks like this hangar and the quality like that”; “Everything that has low textures and no proper lighting and AAA style like the hangar needs work”; and of the order, “work on universe and pocket dimensions and the exterior first”.
- Photoreal, and every level the same place: Low and Mid get the same structure, lights and shadows, scaled by map size, counts and distance, never another model (`../health/RULES.md`).
- Built in code and scanned or baked materials before a generated model; a model, if one is made, only through `scripts/lib/meshy-spec.mjs`.
- The universe’s standing rules hold here too ([the universe’s hand-off](HANDOFF-universe.md)): nothing a visitor can do is lost, pure first, a changed picture is on purpose with its before beside it.
