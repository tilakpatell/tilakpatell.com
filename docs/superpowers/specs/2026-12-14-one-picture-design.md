# One picture, every world: the design

## What was asked

The owner, 2026-12-14, of the site against Astra: “i want one choesive thing like astra” and “I want it so it makes everything else look amazing”. Astra looks right because one shader makes the whole picture: one sun, one physical light model, one film curve at a fixed exposure, one sky, and nothing lifted by hand. [The universe is photoreal](../../decisions/2026-12-14-the-universe-is-photoreal.md) gave the direction and moved two scenes; this is the pipeline the rest join.

## What is wrong today

A look a world. Surveyed on `main` at `96fa4710`: 43 calls of `houseOn` or `createHouse` in 41 files, 2 of them physical (the universe map and the planet flight). Every other world wears the house look and adds its own lifts on top. The model census found 884 of the 1,042 models that fall short in worlds that wear the house look, so a better model pays nothing there until the light is physical.

H, A and D count the hemisphere, ambient and directional lights made in the folder (tests left out).

| world (folder under `src/components/`) | stage | the house call | tone map, exposure | lifts on top | fog | materials made there |
| --- | --- | --- | --- | --- | --- | --- |
| `universe` (the map) | its own, `post.js` | `houseOn`, `PHYSICAL`, no fog, no tone map | the post’s | 1 A | none | the reference |
| `expanse/flight` (generated planets, walked) | its own | `houseOn`, `PHYSICAL`, fog | ACES, metered per palette | 2 H, 4 D; its dome baked to the environment | the house’s sky fog | 6 Lambert, 15 standard |
| `universe/landings` | the map’s | none | the map’s | 12 point lights | none | 12 standard |
| `galaxy/surface` (named planets, walked) | classic and nodes | `createHouse(siteLook)`, no fog | ACES, its own | 3 H (0.9), a second sun as fill, its dome at 0.4 | `FogExp2` a site, and a sky fog | 18 standard |
| `galaxy` (space) | classic and nodes, the map’s post | `houseOn(key, ambient)`, no fog, no tone map | the map’s post | ambient 0.32, 2 keys | 2 | 30 standard, 49 basic |
| `cockpit` (the cabins; no `look.js`) | classic and nodes | none | Neutral or none, by grade | 4 A, 10 H (to 1.9), 23 D | none | 93 standard, 4 toon |
| `hyperspace3d` | its own | none | none | 2 A, 2 H, 6 D | none | toon, Lambert, Phong, matcap |
| `middleearth/shire` | `lib/stage3d` | `createHouse()` | Neutral × 1.4 | H 1.0 | `Fog` 46 to 210 | 2 Lambert, 14 standard |
| `middleearth/towns` (12) | `lib/stage3d` | `createHouse()`, 12 times | Neutral × 1.4 | 12 H, 12 D | 12 | 27 Lambert, 69 standard, 7 matcap |
| `middleearth/road` | the nodes stage | `createHouse(look)`, a vision hook | Neutral × 1.4 | 1 H | 1 | 8 Lambert |
| `middleearth/rush`, the Bridge, Gorgoroth | `lib/stage3d` | `houseOn`, no fog | Neutral, 1.05 to 1.15 × 1.4 | an H each; the Bridge’s “under” D 0.7; Gorgoroth’s fill D 0.45 | `FogExp2` each | standard |
| `albuquerque/world` | `lib/stage3d` | `createHouse()` | Neutral, an exposure an hour × 1.4 | H 0.95, a sky environment | `Fog` 170 to 1,500 | 49 standard |
| `albuquerque/casa`, `metherria` | `lib/stage3d` | `houseOn`, no fog | Neutral, 1.1 | H 0.55 to 0.7, three’s room at 0.45 to 0.7 | none | standard |
| `office/world` | `lib/stage3d` | `houseOn(key, hemi)` | Neutral 0.94 × 1.4 | H 1.15, a “day” D 0.35, the kit’s environment at 0.6 | none | 29 standard |
| `office` (tour, toss) | its own | none | ACES | 1 H, 2 D | 1 | 54 standard |
| `music/world` | `lib/stage3d` | `houseOn(sun, hemi)` | Neutral 1.08 × 1.4 | H 0.55 | `Fog` 70 to 1,100 | 31 standard |
| `caribbean/tide` | `lib/stage3d` | `houseOn`, no fog | Neutral 0.92 × 1.4 | H 0.35 | `FogExp2` | 4 standard |
| `cybertron/world` | its own | `houseOn`, no fog | Neutral, its pick × 1.4 | H 1.0, a rim D 1.0 | none | 3 standard |
| `cybertron/game` | the map’s post | `houseOn`, no fog, no tone map | the map’s post | 5 H, 5 D, three’s room at 0.45 | `Fog` an area | 12 standard |
| `cybertron/rollout` | `lib/stage3d` | `houseOn` with its environment | Neutral × 1.4 | 1 H | 1 | 30 standard |
| `deathstar` (the station, the trench) | its own | `createHouse` for its tone, `houseOn` with no tone map | the house’s | ambient 0.55 and H 0.45 (the trench), a rim D 0.7, an environment at 0.1 to 0.32 | `FogExp2` (the trench) | 28 standard, 3 Lambert |
| `deathstar/inside` | its own | `houseOn(hemi)`, no key | Neutral × 1.4 | H 0.35, 1 A | none | 32 standard |
| `avengers/hq` | its own stage | `houseOn(sun, env)` | Neutral or its own | 2 H, 2 D | 2 | standard |
| `avengers/world`, `citadel`, `incursion` | `lib/stage3d`, its own | none | mixed; the incursion ACES | the citadel 1 H 2 D; the incursion 1 A | 1 each | 49 standard, 14 physical |
| `hogwarts` | nodes, `lib/three/light` | `createHouse(look)` three times | its own grade | 5 H, 3 D, 18 point | 2 | 46 Lambert, 39 standard |
| `hogwarts/rooms` | nodes | none | its own | 12 H, 15 point | none | 95 standard |
| `rickmorty/world` | `rickmorty/stage` | `createHouse()` | Neutral 1.05 | H 1.3 (5 in all) | 3 | painted: 127 basic, ink |
| `rickmorty/world/roy` | `lib/stage3d` | `houseOn`, no fog | Neutral, an exposure a level | H 1.2; a second scene’s H 2.0 and D 1.5 | `Fog` | painted |
| `rickmorty/citadel` | `rickmorty/stage` | `houseOn`, no fog | Neutral | H 1.15 | `Fog` 80 to 360 | painted |
| `rickmorty/portal` | `lib/stage3d` | `houseOn`, no fog | Neutral, an exposure an arena × 1.4 | H 1.0 | `Fog` an arena | 7 toon |
| `mario64`, `minecraft`, `dotmatrix`, `earth`, `curve` | their own | none | Neutral or none | Mario’s fill H 0.4 | 1 each | their own shaders |

The old look is also carried by the shared stages (`src/lib/stage3d.js`, `rickmorty/stage.js`, `middleearth/nodes/stage.js`, `avengers/hq/stage.js`: Neutral at 1.4, a grade pass), by `lib/three/kitNodes.js`, `puffsNodes.js` and `palette.js` (a Lambert unless the house says standard) and by `worlds/looks.js` (`tone: 'house' | 'none'`).

## The design

One set of numbers (`src/lib/three/pictureRules.js`, pure), one pipeline a renderer (`picture.js`, `pictureNodes.js`). A world calls `joinPicture` and gives up its own brightness.

- **One film, one exposure.** The map’s film (`lib/three/filmTone.js`) is the renderer’s tone mapper: three’s custom slot, its chunk rewritten once on the classic renderer, a function the library is taught on the node one. The exposure is `exposureOf(SUN)`, `SUN` the map’s own key, so the map and every world hold the same one. No world moves it.
- **One sun.** The world’s one directional light. The world gives its direction, colour and cloud cover; its level is `SUN` times what the air leaves of the beam at that elevation (Kasten and Young’s air mass, an optical depth of 0.2 overhead) times what the cover lets through. It casts a real shadow: one map over a square round what the camera follows, held on whole texels.
- **One sky, and it is the light.** The world’s own dome is drawn into a cube, turned from the picture it is drawn as into the light that photographs as that picture at the one exposure (the film’s inverse), and prefiltered into `scene.environment` at an intensity of one. A dome already drawn as light is taken as it is. Nothing else lights the shade: no hemisphere, no ambient, no fill.
- **The ground’s bounce.** Under the horizon the environment holds what the ground sends back: its albedo times the key on a level face and the sky over it, measured off the same cube.
- **One air.** Distance keeps `e^(−σd)` of what is seen and puts the horizon’s light, measured off that sky toward and away from the sun, in the rest; before the tone map. `σ` is from the visibility the world gives (Koschmieder). A world on the picture sets no `scene.fog`.
- **Physical materials.** A made material is a standard one. A world’s Lamberts and toon ramps are its own to move, in its own pull request.
- **Space.** A scene with no ground and no air says so: the key is the full sun less whatever hides it, from any side; the dome, if there is one, lights from all round; nothing bounces and nothing hazes. A side the star does not reach is as dark as the stars leave it, as Astra’s is.
- **A weaker chip, the same picture.** The shadow map and its square shrink together (4,096 over 160 m to 1,024 over 60 m), the sky’s cube from 256 to 32. Nothing else changes by tier.

A dome authored brighter than a photograph of a sky at this exposure floods the shade, because that is what such a sky would do. The dome is corrected in the world’s own pull request; the light is not turned down.

## Tested, and checked

- `pictureRules.test.js`, `picture.test.js`, `pictureNodes.test.js` (the twin’s names, uniforms and key the same as the classic’s) and `proofs/Proofs/Picture.lean`.
- `node scripts/picture-check.mjs` shoots one test scene (a grey card, white, chrome and red paint under a painted dome, a far wall for the air) on both renderers from the lit side, the unlit side and far off, and in space from both sides, and fails where the two disagree: the sky’s measure the same, and no more than 2.5% of a frame’s pixels further apart than 8 in 255 (the two filter a shadow’s edge differently).
- Each world’s pull request: before and after on High, from the lit and the unlit side.

## The order

The owner’s: space first (the map, the pocket universes, the exteriors), the hand-made worlds and the generated planets after. [The hand-off](../HANDOFF-one-picture.md) keeps the list and says how a world joins.

## Not in scope

Battlefront’s own engine. The map’s own files, the traced light (`lib/three/light/`) and the pace and budgets, which other lanes hold. An ink line or a deliberately drawn look: the owner is asked first (Rick and Morty’s figures keep their theme and take the light; Mario 64 and Minecraft are undecided).
