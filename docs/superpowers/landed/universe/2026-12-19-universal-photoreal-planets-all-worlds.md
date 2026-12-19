# Universal photoreal planets across all worlds

Date: 2026-12-19. Branch: `agy/universal-photoreal-planets-all-worlds`, from `main` at `9120d9b398`. Pull request: #__PR__.

## What landed

- **Planet kit (`src/astra/planets/`)**. Twelve modules including the test suite cover eight archetypes, named world presets, seeded surfaces and clouds, dual-sun lighting, atmosphere shells, Cassini rings and ring mist, asteroid archetypes, and Milky Way grading ([its map entry](../../../architecture/graphics.md)). The surface contract keeps `uSunDir`, `uSunColor`, `uSunIntensity`, `uSecondarySun*`, `uAtmoP`, `uAmbientIntensity = 0.0`, `bondAlbedo` and `planetShineColor`. Live: `asteroidArchetypes.js`'s `upgradeInstancedRocks`. The noise, cloud and specular nodes have one caller, the staged twin `galaxy/nodes/bodyShaders.js`. `createPhotorealPlanet`, the Cassini ring, the ring mist and the velvet grade have no caller outside the tests.
- **Planet assets (`public/astra/planets/`)**. Eleven files. Tatooine's orbit maps are the colour and the normal, each at mid and high. The rest are the Cassini giant's albedo and normal maps, three ring strips (albedo-alpha, LUT and transmission; the last is not read yet), and an ice-boulder mesh with its thickness map.
- **The galaxy's bodies, live (GLSL)**. `bodyShaders.js` lights a moon by Lommel-Seeliger with an opposition surge (`BODY_MOON`), a giant by Minnaert (`BODY_GAS`) and a sea by a Fresnel glint, and drops the 0.018 and 0.012 night floors to nought on painted worlds too. `bodyFamilyShaders.js` breaks the bare rock of the desert, ice, lush, lava and moon families into ridges and Voronoi crags; the desert also gets a second band of strata, talus aprons and cracked salt. `bodies.js`: every changed air's shell lower (its top 1.024 to 1.036 of the radius, from 1.035 to 1.07) and its density retuned (Tatooine's 1.3 to 0.72, Endor's 2.3 to 1.15), Tatooine's rock threshold 0 and its bump up, Tatooine in the site's own orbit maps (`maxTier: 'high'`, no ultra `.ktx2`), Endor's skin air the look's own colour, and the shell's multiple scattering from Mid up. The skin insertion lines stay byte for byte. `bodySkin.test.js` and `bodies.fixture.json` move by those changes alone.
- **The gates**. `gatewayGlsl.js`'s tunnel, shared by the map's Star Wars gate and the galaxy's gate home, is a lensed wormhole: a near-black throat, a few far stars bent into arcs, a hair-thin photon ring and faint dust, flaring only on a surge or a crossing. Its crackle and containment glow are thinner. `homeGateDraw.js`'s `GOLD_HYPERSPACE` is an obsidian throat, amber dust and a platinum ring, in place of the painted gold and violet swirl.
- **The galaxy's sky and the Death Star II**. `sky.js` takes the faint haze between the star clouds to nothing with a toe on its luminance. `world.js` draws the Death Star II's shield as a grazing rim over a grid of hexagonal energy cells laid on a cube's faces (no pole pinch), in place of a plain cyan Fresnel shell.
- **Rocks and belts**. Galaxy `rocks.js` and its twin, `universe/belt.js` and `beltNodes.js` (a belt without hero rocks; each far batch and its close batch the same rock), and `expanse/scene/belt.js` swap the baked asteroid archetypes in once they load. `mainBeltDraw.js` adds `tilePebbles`: 260 small rocks a tile about the main belt's rocks, drawn only.
- **The Sun, the rings and the flight's shadow**. `universe/sun.js` and `sunNodes.js` use RGB limb darkening (`solarLimb.js`'s `LIMB`), the third fall drawn in from 4 to 9 and the far one replaced by the forward aureole rolled off at 2.5 radii. `solarRings.js` adds a forward-scatter lift when backlit. `expanse/scene/ringLook.js` reads the 2048-wide Cassini strip, mipped by the pixel's footprint, at a lighter shadow (`RING.shadow` 0.02). `expanse/flight/flightSun.js` snaps each cascade's bounds to the drawn texels inside the filter border (`astra/post/csmSnap.js`).
- **Staged WebGPU/TSL**. `galaxy/nodes/` uses the shared planet noise, cloud and specular nodes, Hapke for moons, GGX for the rest, the Mie ring on a skinned world's rings, and the asteroid geometry. Its painted skin's stand-in maps are linear now: WebGPU binds no sampler to a nearest-only texture, and Tatooine's twin, drawn before its map was in, did not compile (`nodes/bodies.test.js` holds it). `shading: 'glsl'` stays the default on `/galaxy`, `/universe` and `/fly` pending a coordinated `shading: 'nodes'` flip. That flip is not ready: the twin no longer draws what the GLSL does (the table below).

## What was measured

| Budget | Result |
| --- | --- |
| Strictly fewer than 600 lines per planet JS file | 12 files, largest 563 lines |
| New raw GLSL sites | 0 (`glsl-sites` 694 of 694). Lighting changes use existing GLSL sites. |
| New renderer instances or animation loops | 0 (`renderers` 10 of 10, `loops` 60 of 60) |
| New `TODO` or `FIXME` comments or `flatShading: true` | 0 |
| Surface contract and archetypes | Eight archetypes and zero ambient floor. Separate terrestrial and gas-giant uniforms checked in GLSL and WGSL. |

__MEASURED__
