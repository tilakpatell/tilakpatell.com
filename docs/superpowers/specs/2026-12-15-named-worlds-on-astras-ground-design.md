# Named worlds on Astra's ground: the design

The owner, 2026-12-15: “draw the custom planets with astra too for rick and morty worlds. and star wars planets. For the main universe ones we will do it later but mainly I want hogwarts nad Middle earth to be like that eventually but middle earht might not work bc of art style unless you can do the same. Everything needs to be ultrarealisitc with that planet generation but needs its art style if it ahs one (like rick and morty)”.

Today a named world never reaches Astra: `planetSpecOf` (`src/lib/land/flight/planetSpec.js`) finds it in `WORLDS` first and returns its hand-made spec, drawn by the site's own ground. This design makes the galaxy's 17 Star Wars planets and the sector's 10 Rick and Morty worlds Astra's worlds, one at a time, each still itself. [The decision](../../decisions/2026-12-15-a-named-world-is-an-authored-astra-world.md) is the short form.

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
  needs: [],                       // what Astra cannot draw yet for it, by lane (see 4)
}
```

What stays in `planetTables.js`'s `WORLDS` row and is carried onto the Astra spec unchanged: the name, the places (`pois`, `pits`), the `landmarks` and `hero` with the owner's own models, the `suns` only until the host's stars are drawn by Astra, life and events. What goes when a world turns on: its `biomes` (the ground's shape), `ground`, `clutter` and `palette`, which are Astra's to make from the profile.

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

## 6. What a visitor built

Each world has its own ground version (`ground` in its row; `planetSpec.js`'s `TERRAIN_VERSION` stays the generated worlds'). When a world turns on, builds keep their local coordinates round the spot and take their height again from Astra's ground, as version 7 did. What cannot survive: a build whose place is now sea or steeper than a build may stand on. It is not deleted: it is moved to the nearest gentle dry land by `gentleNear` and the owner of the build is told once; if none is found within the world's build reach it is kept in the store, not drawn, and listed. Saved ids and routes (`/fly/tatooine`, `?at=`) are unchanged: the id is the site's, and a spot's latitude and longitude are read on the new sphere from the world's `spot`.

## 7. Order

1. The mechanism with no world on: the table's shape, the resolver, the hook, the per-world version, tests (a profile yields its kind, radius and suns; its places land on gentle dry ground; its id still resolves; off, the spec is today's to the byte).
2. One Star Wars planet, **Tatooine**: dry ground, two suns, three places, a landmark and a pit, so it proves the profile, the host's stars, the places and the pit at once. Twenty-one scripts name it and none changes while its switch is off. One Rick and Morty world, chosen with that session; Gazorpazorp (dry) is proposed, so the style layer is proved on the ground Astra draws best.
3. Each with its sheet (orbit, flight height, the ground at a place a visitor knows; reference, old, new) at 3,840 px on the owner's desktop, and the judge's word. Its switch turns on only then.
4. The rest, a few worlds a pull request, the dry and temperate ones first, the ones with a `needs` entry as their lanes land.

## 8. Not in this design

The universe map's ten (Cybertron, Middle-earth, Caribbean, Albuquerque, Scranton, Avengers, Invincible, C-137, Earth, Dot Matrix): later, in the owner's words. Hogwarts and Middle-earth: eventually, as section 5 says. Astra's own picture (ground, cover, clouds, weather, lava, sea) belongs to its lanes.
