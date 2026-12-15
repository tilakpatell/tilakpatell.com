# Named worlds on Astra's ground: the design

The owner, 2026-12-15: “draw the custom planets with astra too for rick and morty worlds. and star wars planets. For the main universe ones we will do it later but mainly I want hogwarts nad Middle earth to be like that eventually but middle earht might not work bc of art style unless you can do the same. Everything needs to be ultrarealisitc with that planet generation but needs its art style if it ahs one (like rick and morty)”.

Today a named world never reaches Astra: `planetSpecOf` (`src/lib/land/flight/planetSpec.js`) finds it in `WORLDS` first and returns its hand-made spec, drawn by the site's own ground. This design makes the galaxy's 17 Star Wars planets and the sector's 10 Rick and Morty worlds Astra's worlds, one at a time, each still itself. [The decision](../../decisions/2026-12-15-a-named-world-is-an-authored-astra-world.md) is the short form.

## 0. Two rules this design is held to

**Only the ground changes.** The owner, 2026-12-15: “stop replacing models ... if I made it dont change things ... Dont EVER do that make it accurate”. He asked for the planets' ground to be drawn by Astra, and that is the one thing that changes. Every landmark, building, set piece, model, creature, place, pit and prop that stands on a named world today is his: it is carried over exactly as made (its shape, proportions, parts, colours, its place relative to the world's origin) and set on the new ground. Nothing of it is rebuilt, restyled, simplified or dropped. What goes is the hand-made height field and its paint and tufts, which are a ground and not a model. The kit's scattered rocks, debris and spires are his models too: the spec carries the world's `clutter` whole, and a world does not turn on until they are drawn on the new ground. Where a thing cannot stand on the new ground as it is, the work stops and the orchestrator is told before anything is changed. The switch keeps his old world one flag away.

**Photoreal is the acceptance test.** The owner: “Make sure the astra switch KNOWS TO MAKE IT PHOTOREASLITC NOT LIKE HOW IT IS RN lookinglike 2000s KOTOR”. A named world on Astra reads as a photograph of a real place or its switch stays off: real relief from orbit to the ground with no seam between scales; ground materials from real 4K scanned sources with full PBR sets (rock, sand, soil, scree, each with normal, roughness and height) blended by slope, height and wetness, never one tiled texture or a painted colour; real atmosphere and haze in the sun's own colour; real shadows from terrain and cloud; cover at true size with true density falling off with distance; the planet's own suns and sky. No flat-lit ground, no fog standing in for distance, no low-poly horizon, no billboard plants, no tile that repeats from flight height. Every level draws Ultra's picture made cheaper, and each world's entry says what it costs. It is judged at Ultra, 3,840 px, on the owner's desktop from five angles or more (orbit, flight height, eye level at a place a visitor knows, a close surface, toward and away from the suns), old and new from the same angles; one that still looks like a game from the 2000s is not ready.

## 1. A named world is a row in Astra's catalogue

Astra already takes worlds it did not generate: the archive's exoplanets are plain rows handed to `catalog.js`'s `register` (`{ id, name, star, seed, k, r, m, axis, eq, tint, air, … }`), and everything downstream (`lookup`, the height, the climate, the renderer) reads the row. A named world enters the same way: an authored row, registered under an id of its own, `n1:<world>` (and `n1:<world>:<moon>` for a moon that is landed on, Endor and Yavin 4 under their giants). Nothing about it is a seed's luck: the seed is chosen, by hand, as the one whose ground is that planet, and it is written in the table.

## 2. The profile's shape

One row a world, in a new table, `src/lib/land/flight/namedAstra.js` (data only; the Rick and Morty session hands its ten in this shape):

```js
{
  id: 'tatooine',                  // the site's id: routes, saves and builds keep it
  on: false,                       // this world's own switch
  ground: 8,                       // this world's ground version once on (see 6)
  astra: {                         // Astra's row, in Astra's own names and units
    k: 2,                          // kind: 0 rock, 1 wet, 2 dry, 6 ice; 3 or 4 a giant (no ground)
    seed: 4127.5,                  // chosen by hand
    r: 5232,                       // radius, km
    m: 0.52,                       // Earth masses (gravity and the air's scale height follow)
    eq: 318, temp: 316,            // K
    ocean: 0, ice: 0,              // share of the surface
    air: 0.02, pressure: 0.9, ray: [0.19, 0.44, 1], cloud: 0.05,
    tint: 0xd9b47a,
    spin: 23, tilt: 12,            // hours, degrees
    world: { haze: 0.2 },          // Astra's `world` fields, where one is wanted
    rings: false,
  },
  host: { stars: [{ spec: 'G1', r: 1.02 }, { spec: 'K0', r: 0.86 }], axis: 1.0 },  // its sun or suns, and its orbit (AU)
  moons: [{ name: 'Ghomrassen', r: 400, axis: 80000 }],                            // seen in its sky
  parent: null,                    // or the named giant a moon goes round ('endor' → its giant's row)
  spot: { lat: 14.2, lon: -31.5 }, // where the world's origin stands on the sphere: the visitor's old (0, 0)
  style: null,                     // or a style layer's name (see 5)
  materials: null,                 // or the world's own ground materials from real 4K sources (see 5a)
  needs: [],                       // what Astra cannot draw yet for it, by lane (see 4)
}
```

What stays in `planetTables.js`'s `WORLDS` row and is carried onto the Astra spec unchanged: the name, the places (`pois`, `pits`), the `landmarks` and `hero` with the owner's own models, the `clutter` (the kit's models, scattered), the `suns`, life and events. What goes when a world turns on is the ground alone: its `biomes` (the height field's shape), its ground paint and tufts, and the `palette` the paint was mixed from.

Carried over on Tatooine, the first: Mos Eisley, the Lars homestead and Jabba's palace (its three places, each with its landmark's models: the cantina, the blocks, the huts and the rest of `planetTables.js`'s row), the Pit of Carkoon, its rocks, debris and spires, its two suns. Each later world's row is listed the same way in its own entry as it lands.

## 3. The resolver and the one hook

`src/lib/land/flight/namedSpec.js`: `namedAstraSpecOf(world)` → a hosted spec, or null when the world has no row or its switch is off. It registers the row with Astra (once), makes the spec as `astraSpec.js` does from Astra's world, lays the authored places on Astra's ground with `hosted.js`'s `placedRound` (each kept as far off and the same way from the spot as it was, moved to gentle dry land by `gentleNear`), and carries the authored half named above.

The one hook in `planetSpecOf`, where it finds a named world:

```js
if (w) return namedAstraSpecOf(w) ?? { ...specOf(…), ...ROSTER_EXTRA };   // was: return { ...specOf(…), ...ROSTER_EXTRA }
```

Nothing else in `planetSpec.js`, `astraSpec.js` or `hosted.js` is edited for a world; #2698, which rewrites `planetSpec.js`, keeps that one line.

## 4. The special cases, one by one

| the case | worlds | what happens |
| --- | --- | --- |
| a gas giant, no ground | Bespin | kind 3; the spec is `soft`, the site's cloud deck as now, Astra's giant seen from orbit and in the deck's sky; Cloud City stays a landmark on the deck |
| a city-planet | Coruscant | Astra's ground is the bedrock and the orbit view; the city is the site's (the owner's models), covering the ground to the horizon. Waits: needs a city cover no lane draws yet. Last of the seventeen |
| an ocean world | Kamino, Scarif | kind 1, `ocean` near 1 (Kamino) or islands (Scarif); the platforms and the beach stand on Astra's sea level. Kamino's storm sea waits on the sea and weather lanes |
| a lava world | Mustafar, Nevarro | kind 2 over 1,100 K (Mustafar); Nevarro cooled, black flows. Waits on the lava lane's ground |
| a forest moon | Endor, Yavin 4, Kashyyyk, Sorgan | kind 1 with high cover; the trees are Astra's cover. Kashyyyk's wroshyr trees (hundreds of metres) wait on the cover lane |
| a swamp | Dagobah | kind 1, low relief, near-total cloud and haze; waits on the marsh in Astra's cover |
| ice | Hoth | kind 6. Not first: the multiplayer fly check flies `/fly/hoth` |
| dry | Tatooine, Geonosis, Mandalore | kind 2: what Astra draws best today. The proof world is one of these |
| temperate | Naboo, Lothal | kind 1 |
| `soft` and `step` worlds | any | a `soft` world keeps its deck; `step` (terraced ground) is the old ground's and goes with it |
| a pit | Carkoon, Dagobah's cave, Mandalore's mine | cut into the flight's field and the depth leaves at its place, as now; Astra's pixels are not cut, so the pit's own mesh must cover its mouth: checked in the proof |

Each `needs` entry becomes a file under `docs/superpowers/left/orbit-planets/` addressed to its lane; a world with an unmet need stays off.

## 5. The style layer

Photoreal is the default, and Star Wars takes none: its planets are photoreal, as the films are. A world with an art style (`docs/health/RULES.md`, “Art style”) carries `style: '<name>'`, a row in `src/lib/land/flight/worldStyles.js`. A style never removes light or a material's response; it changes what is designed, in three places:

- **Palette**: the ground's, the sea's, the sky's and the cover's colours, as a map applied to Astra's shading inputs (the tint, the Rayleigh triple, the cover's layer tints), not a filter over the finished frame, so the key, the sky's light and shadows still work on it.
- **Shape language**: the relief's character (rounder, taller, more terraced: Astra's relief character and octave weights) and the places' silhouettes.
- **Cover**: which plants and rocks stand on it and how they are drawn (the show's flora as models with full PBR in place of Astra's eighteen species).

Inputs a style row gives: `{ palette: { ground, rock, sea, skyLow, skyHigh, cover }, relief: { amp, round, terrace }, cover: { kit, density }, line: null }`. The first Rick and Morty world proves the palette and the cover; the relief and anything drawn in `src/astra` for it is asked of the ground and cover lanes.

Whether this answers the owner's doubt about Middle-earth: yes for its ground. Middle-earth as the site draws it is a painted, storybook land, and a palette, a rounder relief and its own trees on a real sphere, lit by the real sky, is that look made physical. What a style layer cannot do is author geography: the Shire beside Mordor is a map, not a seed, and needs an authored height map laid over Astra's ground. That is its own design, written down as left. Hogwarts is a place on Earth (the Highlands): Earth's real ground, a castle and a style for its grounds.

## 5a. A world's own materials

The owner, of a named world with no match in Astra's catalogue: “if thereis nothing matching then tell it to source 4k textures and stuff similar to the astra real worlds and make it”. So a row may carry `materials`, the world's own ground from real sources, in the place of Astra's generated layers:

```js
materials: {
  layers: [                                   // up to six, the size of Astra's cover array
    { id: 'dune',  maps: '/astra/named/tatooine/dune',  scale: 4.0 },   // each a full PBR set: colour, normal, roughness, height
    { id: 'reg',   maps: '/astra/named/tatooine/reg',   scale: 3.0 },
    { id: 'rock',  maps: '/astra/named/tatooine/rock',  scale: 6.0 },
    { id: 'scree', maps: '/astra/named/tatooine/scree', scale: 2.5 },
  ],
  rules: [                                    // where each lies, first match highest: Astra's own inputs
    { layer: 'rock',  slope: [0.45, 1] },
    { layer: 'scree', slope: [0.25, 0.45] },
    { layer: 'dune',  height: [-50, 400], region: 'dunesea' },
    { layer: 'reg' },
  ],
  sky: null,                                  // or a measured sky's maps, where a world has one
  credits: ['<source, author, licence>'],     // every map credited, licensed, at its native size, with KTX2 tiers
}
```

How it meets Astra's per-pixel ground: Astra's `cover` switch already draws the near ground per pixel from a rule table of slope, height, shore and wetness over six scanned layers in one texture array (`src/astra/cover.js`, one sampler). A world's `materials` is that same array and that same rule table, with the world's own maps and rules in place of the default six: the catalogued real bodies get their maps the same way (Earth's and Mars's, by name, through the host's `ASSETS`). It asks the ground and cover lane for one thing, that the cover's layers and rules be read from the world's row and not a module constant, and it is asked in a file under `docs/superpowers/left/orbit-planets/`. The same block serves a Rick and Morty world under its style (the show's ground as real materials) and a Star Wars planet whose ground Astra's default layers cannot reach.

## 5b. Dot Matrix

Dot Matrix was put on Astra's ground by a route of its own while this was written ([its decision](../../decisions/2026-12-15-dot-matrix-grows-zones-on-astras-ground.md)): it stays its own page and engine, and reads Astra's `terrainHeight` on the CPU at one pinned address into a grid about 3 km square, carved by its zones and drawn with the site's scans. It stays as it is, and does not move onto an `n1:` row. The two do not disagree: both read a named place's height from one Astra world through `src/lib/space/world.js` and neither edits Astra. They differ because the things differ: Dot Matrix is a walked patch with ground carved by hand, where a sphere's renderer would be 100 s of loading for nothing seen; a planet is flown from orbit to the ground, which is what the hosted renderer is for. If Dot Matrix is ever flown to from the map, its pinned address becomes the `base` of a row here and its grid stays the walked ground. Its retro district is a style in the sense of section 5 and can name a row in `worldStyles.js` when that exists.

## 6. What a visitor built

Each world has its own ground version (`ground` in its row; `planetSpec.js`'s `TERRAIN_VERSION` stays the generated worlds'). When a world turns on, builds keep their local coordinates round the spot and take their height again from Astra's ground, as version 7 did. What cannot survive: a build whose place is now sea or steeper than a build may stand on. It is not deleted: it is moved to the nearest gentle dry land by `gentleNear` and the owner of the build is told once; if none is found within the world's build reach it is kept in the store, not drawn, and listed. Saved ids and routes (`/fly/tatooine`, `?at=`) are unchanged: the id is the site's, and a spot's latitude and longitude are read on the new sphere from the world's `spot`.

## 7. Order

1. The mechanism with no world on: the table's shape, the resolver, the hook, the per-world version, tests (a profile yields its kind, radius and suns; its places land on gentle dry ground; its id still resolves; off, the spec is today's to the byte).
2. One Star Wars planet, **Tatooine** (the orchestrator's ruling): dry ground, two suns, three places, a landmark and a pit, so it proves the profile, the host's stars, the places and the pit at once. Its bar, in words: a photograph of a real erg and rock desert under two suns, as Wadi Rum, the Namib or the Sahara's regs are photographed: dune fields with slip faces and ripples that hold at eye level, bare rock with strata and talus at its foot, dust in the air lit by the suns, hard double shadows, a horizon tens of kilometres off. Twenty-one scripts name it and none changes while its switch is off. One Rick and Morty world, chosen with that session; Gazorpazorp (dry) is proposed, so the style layer is proved on the ground Astra draws best.
3. Each with its sheet (orbit, flight height, the ground at a place a visitor knows; reference, old, new) at 3,840 px on the owner's desktop, and the judge's word. Its switch turns on only then.
4. The rest, a few worlds a pull request, the dry and temperate ones first, the ones with a `needs` entry as their lanes land.

## 8. Not in this design

The universe map's ten (Cybertron, Middle-earth, Caribbean, Albuquerque, Scranton, Avengers, Invincible, C-137, Earth, Dot Matrix): later, in the owner's words. Hogwarts and Middle-earth: eventually, as section 5 says. Astra's own picture (ground, cover, clouds, weather, lava, sea) belongs to its lanes.
