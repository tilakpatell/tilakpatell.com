# Ships, the cast, effects and the worlds

A part of [the made-ahead audit](../2026-12-17-made-ahead-audit.md) (17 December 2026): everything outside space and Tatooine. The ships and their moving parts, the people, every effect, the transitions and films, the other worlds’ buildings and the Classic page’s moving parts. Its ranking, sources and what it does not repeat are in the index.

## What is made where, on `main` (61f31a17e)

- **Effects:** nothing on `main` is a Houdini solve or an offline volume. Fire, smoke and explosions are cards, particles and noise marched in the browser; every 3D noise cube (the entry cloud’s 32³, the eruption’s 64³, the nebulae’s) is generated in the page. What is baked offline: Hogwarts’ entry film (H.264, 1080p), the 2017 game’s films, flipbooks, decals and debris on the bucket (its smoke and fire flipbooks are read only by a test fixture, `src/runtime/fixtures/particleProbe.js`), six wreck shapes in four cuts (`public/models/gen3d/break-*.glb`), the 4K scorch decals, the Road’s 512 × 128 sheets of four still frames each.
- **Meshes from code:** 7,359 primitive constructors outside the tests, and over 1,700 more through wrapper kits. Middle-earth 1,446 (every town), the universe 1,135 (the home stations, the traffic fleets), the galaxy 931 (stand-ins where its catalogue has no model), Hogwarts 611, Dickansh 518, Rick and Morty 504, the Avengers 412, the cockpits 410, the office 401. Tatooine 6.
- **Models:** 3,633 GLBs; `src/data/modelCredits.json` 536 entries (Sketchfab 276, the 2017 game 250), `public/games/credits.json` 936 (Meshy 737). The census of 14 December found 248 people with no normal map ([the asset census](../2026-12-14-asset-census.md)).

**Frames** (the built site, headless Chromium on SwiftShader, 1280 × 720, High; software GL shows what is drawn, not its final look): [the Road at Hobbiton](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/middle-earth-road.jpg) (hills of round bushes and trees of lumps: built in code), [the flight on Hoth](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/fly-hoth.jpg) (the model ship over smooth snow, the sun a flat white ellipse), and the rest of the routes in [the delivery part’s list](delivery.md#frames).

## The findings, ranked

Ranks in brackets are the audit’s overall ones; the rest are this part’s own. Costs are estimates (desktop hours / GPU hours).

<a id="e1"></a>
### E1. A library of explosions, solved and rendered (rank 2, score 7.5)

- **Where:** every ship that dies on the universe map, in the capital fight and in the Death Star’s rooms: `src/lib/three/explosions.js` (`explosionPlan`, `createExplosions`), called from `universe/scene.js`, `runtime/imperial/capital/fightDraw.js` and `deathstar/inside/scene/views.js`; Cybertron’s and the Avengers’ their own pooled sprites. `src/lib/three/fx/flipbook.js` exists, tested, and nothing draws through it.
- **Today:** a card shaded as a sphere, five octaves of noise eating its edge, white to orange to smoke in 1.4 s, with streak sparks and a ring. It reads as a game of 2010 against the owner’s rule; and in vacuum it billows as it would in air.
- **What AAA and film do:** pre-simulated fluid explosions rendered to flipbooks are the standard in shipped games (the 2017 game’s own sheets are on the bucket); lit by six directional light maps so the key in the scene lights them (“six-way lighting”, Unity’s VFX Graph write-up, 2022); played smoothly between frames by motion vectors (Lozar, “Frame blending with motion vectors”, 2016). In vacuum there is no buoyancy and no drag: a fireball of burning propellant flashes, expands evenly and goes dark fast, with sparks and debris carrying on in straight lines.
- **Tool and method:** Houdini Pyro, eight solves: a fighter, a gunship, a capital section, a torpedo, a missile, a ground blast in air, a fuel fire, a planet power’s shock. Space variants with buoyancy and drag at zero. Render each in Karma to 64 frames: emission from temperature by black body, density lit from six directions, motion vectors and alpha. Write the six-way and emission passes into atlases; a card shader lights them from the scene’s key (the star) and its environment, so an explosion sits in the one picture. `flipbook.js` is where it plays.
- **Ships as:** per explosion, an 8 × 8 atlas of 512² frames at 4K: emission (RGBM in WebP), two six-way light maps and the motion vectors (lossless WebP), about 6 to 10 MB; Low and Mid the same 64 frames at 256² in 2K atlases. Fetched on a fight’s first shot and kept for the page.
- **Cost:** 14 / 6. **Lane:** ships, animations and effects.

<a id="e2"></a>
### E2. Ships that break apart (rank 16, score 4)

- **Where:** a hunter that dies throws six generic wreck shapes (`fx/wreckage.js` over `break-*.glb`); a capital ship dies in a chain of blasts (`fx/blastChain.js`); `fx/ownParts.js`, which cuts a ship’s own mesh, is imported by nothing; no hero ship, the visitor’s included, breaks.
- **Today:** what flies off a dying ship is not that ship.
- **What AAA does:** pre-fractured hulls with interior faces and constraints that break on impact (Frostbite’s destruction; every space combat game’s hero kills).
- **Tool and method:** Houdini RBD per hero ship class: a guided fracture along the hull’s panel lines and frames, interior faces textured from a trim sheet (girders, cable runs, scorched insulation), glue constraints broken by the explosion of E1, solved once per class and variant. The pieces are played back from vertex-animation textures in rigid mode (SideFX Labs’ VAT), or kept as meshes for physics where the ship dies near the camera. Later, the same pieces settled at zero velocity make wreck fields to fly through.
- **Ships as:** a GLB of the fractured hull (each cut) and a VAT of position and rotation per piece (a few hundred pieces × 120 frames, about 0.5 MB as half floats), on R2; Low takes the lighter cut’s pieces.
- **Cost:** 30 / 10. **Lane:** ships, animations and effects.

<a id="e3"></a>
### E3. Ships seen in space at 256 to 512 (rank 19, score 4)

- **Where:** the galaxy’s and the map’s fleets. The effects lane’s survey (`STATE` 7792131142): the Executor at 512 with no normal map, the shuttle with no maps, the light cruiser and the Lucrehulk at 256, the Gozanti, the freighter, the transport and the core ship at 512; the census adds the Venator and the Mon Calamari cruiser at 256 with 128 normals.
- **Today:** hulls that fill a third of the screen in a fight are blurred colour.
- **What AAA does:** hulls carry trim sheets and tiled detail over a unique macro map, with baked occlusion and curvature-driven wear.
- **Tool and method:** in Blender (or Substance-style baking in Houdini’s Labs Maps Baker): unwrap again where the islands are poor; a unique 4K macro map (panel tone, streaks, scorch by cause), tiled 4K trim sheets for the plating, occlusion and curvature baked from the mesh, metalness binary as [how a ship takes space light](../2026-12-16-how-a-ship-takes-space-light.md) says. The shapes stay as the owner has them; this is their surfaces.
- **Ships as:** each ship’s cuts with 4K maps on Ultra, the existing `.lo.glb` path for Mid and Low; the trim sheets shared across a fleet.
- **Cost:** 14 / 4. **Lane:** ships, animations and effects.

<a id="e4"></a>
### E4. The Star Destroyer’s hull at the sizes that tell scale (rank 20, score 4)

- **Where:** the flown Destroyer and the capital fight (`lib/three/destroyer.js`, the owner’s model: 57k triangles, 8K colour and 4K normal, ARM and occlusion); #3230 breaks its hull into panel blocks.
- **Today:** the hull’s detail is in its maps; at 50 m it is plates, and at 5 km a mile-long hull has too little at the scale between, which is what tells the eye how big it is ([the picture](../../health/GRAPHICS.md), “Density tells scale”).
- **What AAA and film do:** capital hulls are dressed with greebles in layers, each at its own size, and their occlusion is baked so the plating reads under one key.
- **Tool and method:** Houdini, on the owner’s mesh: greebles scattered by rules (along panel seams, in trenches, round the superstructure), sized in three bands; baked into the hull’s 8K occlusion, normal and panel-tone maps for the far view, and kept as instanced meshes within a few hundred metres for the near.
- **Ships as:** the 8K maps (WebP) and a greeble kit of a few dozen meshes, instanced; the far bake on every level.
- **Cost:** 12 / 3. **Lane:** the Star Destroyer builder; its Houdini runs go to the desktop.

<a id="c1"></a>
### C1. The playable cast, finished (rank 18, score 4)

- **Where:** the people the visitor plays and meets most (the rigging lane’s census, #3278). Characters from Meshy on a 24-bone rig; hair is shading only (`lib/three/surface/hair.js`, Kajiya-Kay); capes are a Verlet cloth in the browser (`lib/three/cloth.js`); robes and flags are waved in the vertex shader or still.
- **Today:** most of the cast is albedo only, at 1K to 2K; hair is a shaded shell; cloth other than a cape does not move.
- **What AAA does:** 4K skin and cloth maps with detail normals; hair as cards with alpha, depth and flow (Epic’s groom-to-cards, Unreal 4.26 onward); cloth simulated offline and played as bones.
- **Tool and method:** for each playable character, in order of the owner’s “playable characters first”: (1) **surfaces** retextured at 4K with PBR from Meshy or baked in Blender from a sculpted high mesh, onto the shipped rig; (2) **hair** groomed in Houdini or Blender and cut into cards; (3) **cloth** (robes, cloaks, skirts) simulated with Vellum over each clip and turned into extra bones by SideFX Labs’ Skinning Converter (smooth skinning decomposition, Le and Deng, *ACM TOG* 2012), so a glTF skin plays it in any browser.
- **Ships as:** each character’s GLB with 4K maps on Ultra and its `.lo.glb`; the cloth bones in the same skin, a few extra joints a garment.
- **Cost:** 40 / 10. **Lane:** saber combat and rigging.

<a id="w1"></a>
### W1. The home stations, the site’s own menu (rank 15, score 4)

- **Where:** the six home stations round Earth, seen on every front page and docked at for Home, Experience, Projects, Contact, the Terminal and the Résumé: `src/components/universe/stations.js` (96 primitive calls, merged, with 1,024 plates baked by `scripts/bake-station-plates.mjs`), and their insides under `places/home/station/` (264 constructors and 321 builder calls; only the garden’s statue is a model).
- **Today:** the portfolio’s front door is built from boxes and cylinders, its rooms furnished from a primitive kit (`lib/three/built/props.js`: a sofa, a plant, a tree, a figure).
- **What AAA does:** kitbashed hero models over trim sheets, with baked light for rooms that do not change (“Precomputed Global Illumination in Frostbite”, O’Donnell, GDC 2018).
- **Tool and method:** each station as an original design (the rule that new buildings and props are original), kitbashed in Blender or built procedurally in Houdini from a hull kit and a trim sheet; its rooms dressed with finished furniture from the kit pipeline ([P3](astra-pipeline.md#p3)) and lit by a Karma bake.
- **Ships as:** a GLB a station (four cuts), its trim sheets at 4K, its rooms’ lightmaps as RGBM WebP; Low the same stations lighter.
- **Cost:** 40 / 6. **Lane:** none of the five.

### Below the twenty

| # | finding | where, today | tool, method and what ships | score | desk / GPU h | lane |
| --- | --- | --- | --- | ---: | --- | --- |
| W2 | Baked light in rooms that do not change | the Destroyer’s rooms, the stations, the RV’s coach and Hogwarts’ rooms take live light and screen-space occlusion only | a Karma (or Cycles) bake of indirect light a room, RGBM WebP lightmaps at 2K to 4K and a probe a room; three r187’s `LightMapper` is the in-browser alternative after an upgrade | 4 | 12 / 6 | the Star Destroyer builder for its rooms; the rest none |
| W3 | The hangar’s racked fighters | `src/runtime/imperial/fighters.js` builds them from primitives and a painted canvas, while the effects lane’s survey lists the site’s credited TIE model at 175k triangles with 4K maps | the finished model, instanced, its LOD cuts for the far racks | 4 | 4 / 0 | the Star Destroyer builder |
| W4 | Worlds’ skies as light | the worlds’ HDR skies are 2,048 × 1,024 on High and Ultra and 512 × 256 below (`public/hq/sky/*/env-hq.hdr`, `public/games/hdri/*-hq.hdr`) | 8K to 16K CC0 skies from Poly Haven for reflections, prefiltered, 1K kept for diffuse on Low | 4 | 3 / 0 | none |
| W5 | The Classic page’s landing | a ship landing on the HTML page leaves a canvas scorch and line sparks (`src/components/arrival/arrival.js`, `pageDamage.js`) | E1’s smallest flipbook and a scanned scorch, once E1 exists | 4 | 3 / 0 | ships, animations and effects |
| E5 | Ships’ moving parts | no ship plays a clip; foils merged and fixed; no ramp, dish, canopy or landing gear moves (the effects lane’s survey) | pivots and clips rigged in Blender, exported as glTF animation on the owner’s meshes | 3 | 12 / 0 | ships, animations and effects |
| E6 | Fire and smoke in the worlds | hearths, campfires, torches, chimneys and the volcano are noise cards; the Road’s fire sheets are four still frames (`middleearth/road/weather.js`) | E1’s method at small scale: Pyro fires and smoke columns as six-way lit flipbooks, looping | 3 | 10 / 3 | ships, animations and effects |
| E7 | Portals and jumps | the portal face is a 2D noise shader (`lib/three/rickPortal.js`); no refraction | a looping 2D fluid solve in Houdini baked to a density flipbook and a flow map, keeping the show’s look and the rule that the green portal is Rick’s | 3 | 8 / 2 | ships, animations and effects |
| E8 | The cloud deck on entry | a 32³ noise cube made in the page (`universe/entryCloud.js`, `cloudNoise.js`) | authored cloud bricks (the Nubis approach, Schneider, SIGGRAPH 2023 Advances) as slice atlases | 3 | 8 / 3 | ships, animations and effects |
| C2 | The rest of the cast | 248 people with no normal map, the C-137 crowd at 256 | Meshy retexture at 4K with PBR onto the shipped rigs, the census’s own fix | 2 | 30 / 4 | saber combat and rigging |
| W6 | The worlds’ towns and buildings | Middle-earth’s towns, the galaxy’s stand-in landmarks, Hogwarts’ rooms, the office, built from primitives | Houdini procedural architecture over trim sheets (SideFX’s Project Titan, 2021), finished in Blender, baked light; what is new is original | 2 | 80+ / 10 | none |
| E9 | Flags, banners, sails and awnings | waved in a vertex shader or still | Vellum in the wind, baked as looping VATs | 2 | 6 / 1 | ships, animations and effects |
| W7 | Waterfalls and rivers in the worlds | flat or curved planes with a streak texture (Rivendell, the galaxy’s surfaces) | a FLIP solve with whitewater, played as a mesh VAT and a foam flipbook | 1.5 | 10 / 4 | none |
| W8 | The entry films | only Hogwarts has one, drawn by the world’s own engine at 1080p | render each world’s film on the 5090 at 4K Ultra once its made-ahead assets are in, so the cut into live play still matches | 1 | 4 / 2 | none (the entry cutscenes’ hand-off) |

## What stays live

The ocean’s spectrum (`src/astra/sea/`) is Tessendorf’s method, as AAA seas are, and stays live; the engines’ jets, the sabers’ blades, the bolts and the shields are emitters that a bake would not improve; hyperspace’s walls are in hand (#3276).
