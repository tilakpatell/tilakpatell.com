# Hand-off: the exteriors in space

Every built thing the ship sees from outside on the universe map (`/universe`): the generated stations and their hangar mouths, the Star Wars gate’s ring, the Vault’s hoops, the lattice’s relays, beacons, outposts and rigs, the wrecks, and the loose rock and ice. The owner’s bar is his own hangar (`evidence/hangar-reference/` on branch `claude/wizardly-heisenberg-pmemhp`): structure built hard-surfaced in code or from a kit, tiled PBR plating at 4K on High and Ultra, light from fixtures that are seen, near-black unlit sides. Today none of it stands beside that: [the before pictures](evidence/space-exteriors/README.md). Not this lane’s: the six home stations and their hangars, ships, planets, the sky and the map’s film curve.

## The designs

- `evidence/space-exteriors/README.md`: the fixed cameras, each structure’s before picture and, as each lands, its after.
- `specs/2026-12-09-docks-stations-and-far-space-design.md`, part B: the stations as a kit of parts, the design this lane returns to.
- `../decisions/2026-12-09-a-generated-station-is-a-whole-meshy-model.md`: the choice this lane proposes to reverse, with a decision of its own when the kit lands.
- `../decisions/2026-12-14-the-universe-is-photoreal.md` and `../health/RULES.md`, “Photoreal”: the look everything here is held to.

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “exteriors”. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

What draws each structure today, and the order they are rebuilt in, the most seen first. Each is one pull request with its before and after pair from `scripts/space-exteriors-shots.mjs`.

| # | the structure | what draws it today | what is wrong |
| --- | --- | --- | --- |
| 1 | the hull’s materials, for all that follows | `lib/three/grain.js` (128-pixel tiles), `public/textures/universe/plates*.webp` (1,024) | nothing tiled at 4K; no shared plating, trim or glass set |
| 2 | the twenty generated stations | `places/stationLook.js`, `places/stationKit.js`; whole Meshy models (`public/models/universe/stations/`, 2,048 colour, 1,024 normal), a hub and a ring of primitives on Low | soft generated shapes with their detail painted on, windows baked into the colour, no emitters, a haze quad for a lit bay; Low is another station |
| 3 | the Star Wars gate’s ring | `galaxy/gateRing.js` (drawn by `galaxy/gateway.js` from `planets.js`) | flat grey sections, a 128-pixel grain on High alone, no plating or depth |
| 4 | the Vault’s hoops and lamps | `vault.js`, `phone.js` | three plain brown tori, no maps |
| 5 | loose rock and ice | `meteors.js`, `expanse/scene/nearThings.js`, `things/shapes.js`, `meshyProps.js` (`asteroid`, `ice`: 1,024 colour) | 1,024 maps close to; the home belt is another lane’s (pull request 2467) |
| 6 | relays, beacons, outposts, rigs, mines, caches, buoys | `things/shapes.js`, `things/drawers.js`, `meshyProps.js`, `mines.js`, `events/playSignals.js`, `events/playWork.js` | Meshy props at 1,024 to 2,048, primitives on Low, few emitters |
| 7 | wrecks and hulks | `deepspace.js`’s `graveyard`, `things/gargantuans.js`, `meshyProps.js`’s `derelict` | three flat dark primitives, no maps, no light |

The portals (the Curve Rift, the sector portals, the gun’s) are shaders with no frame: nothing built to resurface. The Citadel is the Curve’s. Nothing here has been seen on a graphics chip: this container draws in software.

## Checks

- `node scripts/space-exteriors-shots.mjs [--quality high|mid|low] [--views station,station-mouth,vault,gate,graveyard] [--tag before|after]`: each structure from its fixed camera, with the frame’s draw calls and triangles.
- `npx vitest run src/components/universe/places/stationKit.test.js src/components/universe/places/stationLook.test.js`, and `node scripts/dock-check.mjs` once a station’s mouth moves: docking runs the ship into it.

## The owner’s rules

- 2026-12-14, of the whole site against his hangar: “I want you to make it so it doesnt look like shit and looks like this hangar and the quality like that”; “Everything that has low textures and no proper lighting and AAA style like the hangar needs work”; and of the order, “work on universe and pocket dimensions and the exterior first”.
- Photoreal, and every level the same place: Low and Mid get the same structure, lights and shadows, scaled by map size, counts and distance, never another model (`../health/RULES.md`).
- Built in code and scanned or baked materials before a generated model; a model, if one is made, only through `scripts/lib/meshy-spec.mjs`.
- The universe’s standing rules hold here too ([the universe’s hand-off](HANDOFF-universe.md)): nothing a visitor can do is lost, pure first, a changed picture is on purpose with its before beside it.
