# Every crew fires its own

2026-12-08, `claude/cool-goldberg-vvcjo5`. The owner asked for the bullets and blasters of the crews’ ships on the universe map to be improved and mapped to the abilities, drawn “as actual nice looking bullets/grenades that are on theme with the ship/character”. Every picture here is headless software GL’s (SwiftShader), 1400 × 900, under the map’s bloom (`universe/look.js`’s `LOOK.bloom` through `UnrealBloomPass`).

## Before

[before-all.jpg](before-all.jpg), and a crew each close up ([X-wing](before-xwing.jpg), [Falcon](before-falcon.jpg), [cruiser](before-cruiser.jpg), [RV](before-rv.jpg)): `main`’s drawing on the same sheet. Every crew’s guns fired the same bolt (`lib/three/bolts.js`) in the crew’s colour, the RV’s a laser’s blue; the secondary fired a fan of smaller copies of it; every heavy round was the same flat diamond with a cone behind it and a glow, in the crew’s rack colour (`rounds.js`). Artoo’s salvo was a flat lozenge and Walt’s Say my name a flat hexagon (`powerFx.js`). Nothing said which weapon was which but the HUD’s name.

## After

[after-all.jpg](after-all.jpg), and close up ([X-wing](after-xwing.jpg), [Falcon](after-falcon.jpg), [cruiser](after-cruiser.jpg), [RV](after-rv.jpg)). Each shot is what its weapon is named in `weapons.js`’s arsenal (`shotLooks.js` says which):

| crew | guns | the secondary | the ordnance | the power that shoots |
| --- | --- | --- | --- | --- |
| Luke and Artoo, the X-wing | laser cannons: a long red bolt | ion scatter: short pale-blue bolts with arcs crackling round them | proton torpedoes: a hot core with a star’s flare and a tail | the torpedo salvo: the proton torpedoes |
| Han and Chewie, the Falcon | quad lasers: a pair side by side | flak burst: shells that burst as their time runs out | concussion missiles: a gunmetal body, fins and a red band, its flame and smoke | Chewie on the quad guns: the pair |
| Rick and Morty, the cruiser | laser: Rick’s green | plasma scatter: green blobs with a tail | portal grenades: a canister, its lamp lit, in a portal’s swirl | (none shoots) |
| Walt and Jesse, the RV | pistol: a brass tracer, a hot head and a streak | shotgun: pellets, the same small | fulminated mercury: a cut crystal that glints | Say my name: the crystal, four and a half times as big |

A part fitted in the hangar fires as itself whoever flies it (an ion burst is ion bolts on any ship; Megatron’s arm cannon its own fusion shot), and a paint job’s bolt colour is still the guns’. The galaxy’s ships fire the same, through `shared/flying.js`, as bright as its battle’s lasers.

## How they are drawn

- **The bolts** (`shotForms.js`) are `lib/three/bolts.js`’s way: a core nearly white and well past the bloom’s threshold inside shells of the colour, each wider and fainter, the light in the vertex colours so a tracer’s streak cools toward its tail. A form is one geometry in two groups, worn by a colour’s pair of plain additive materials: no new shader. A shot is one mesh and two draws, as each bolt was on the map.
- **The rounds** (`ordnance.js`) are bodies of meshes and sprites: lit metal for the missile and the grenade’s canister, a gem with flat facets for the crystal (`// faceted:`), sprites from small `DataTexture` masks for the glows, flares and swirl, and tapered cones for the tails. One of each is kept hidden in the scene, so its shaders are built with the scene’s and the first shot doesn’t stall.

## The numbers

What a shot in flight costs, counted from its geometry and materials (a draw a material group or a sprite; the triangles drawn), `main`’s against this branch’s:

| a shot | before | after |
| --- | --- | --- |
| a bolt of the guns or the secondary, on the map | 2 draws, 1,008 triangles, every one | 2 draws: 672 triangles (tracer, pellet, flak), 996 (ion), 1,008 (laser, plasma), 1,392 (fusion); the quad pair 2,016, both bolts in one mesh |
| a bolt in the galaxy | 1 draw, 24 triangles | as on the map |
| a heavy round | 3 draws, 26 triangles | the missile 3 draws, 526 triangles; the torpedo 4, 524; the crystal 4, 124; the grenade 4, 2,390 |
| Artoo’s salvo, its four torpedoes | 2 draws (instanced), 800 triangles | 16 draws, 2,096 triangles |
| Walt’s crystal | 1 draw, 20 triangles | 4 draws, 124 triangles |

With nothing in flight nothing is drawn, as before: the bodies kept to build the shaders (15 draws’ worth) are hidden. The salvo’s 16 are drawn for its 3.4 s and no longer.

In the game on the map, at low quality, the scene drawn once with the shots and once with them hidden (`renderer.info`’s difference, through `window.__universeDebug`): a quad pair 2 draws and 2,016 triangles; the six flak shells of a burst in sight 12 draws; a missile 3 draws and 526 triangles. The scene round them drew 83 to 89 times.

## The commands

- The sheet: `scripts/preview/shots.html` on the dev server (`?crew=xwing` a crew close up, `&t=0.4` seconds into flight); the pictures by a Playwright screenshot of it once `body[data-ready]` is set.
- The checks: `node scripts/flight-probe.mjs order --line 0` (and `--line 1`, `--line 2`), `node scripts/flight-probe.mjs crash --expect clear`, all ok. The galaxy’s probes (`galaxy-bolt`, `galaxy-capital`) did not open: their opener waits for a ship picker the galaxy no longer shows, on `main` as here.
