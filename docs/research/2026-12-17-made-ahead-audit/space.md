# Space: what Houdini must make for space to be photoreal

A part of [the made-ahead audit](../2026-12-17-made-ahead-audit.md) (17 December 2026). The owner: “Houdini needs to maek space photorealistic”. This part asks, thing by thing (nebulae, rings, galaxies, comets, debris, stars, planets from orbit, atmospheres), what space draws today, and which of it a solve, a simulation or a path-traced render made ahead would lift furthest for its cost.

## Where space stands on `main` (61f31a17e)

Much of space is already drawn the way a film would want, and none of it needs Houdini:

- **The sky is measured:** NASA’s Deep Star Maps and Gaia’s all-sky picture at 8K with a 16K midplane strip, 109,400 HYG stars and 10,008 OpenNGC galaxies as their own points and ellipses (`src/components/universe/sky/survey.js`, `catalogSky.js`).
- **The real bodies wear real maps:** Earth from Blue Marble, Black Marble and ETOPO at 8K to 16K; the Moon, Mars and Mercury from their missions; Saturn’s rings from Cassini and Voyager at up to 8K (`planetMaps.js`, `solarMaps.js`, `solarRings.js`); Ceres, Vesta and Pallas on their measured shape models (`mainBelt.js`).
- **The nebulae are marched volumes** with ionisation fronts, dust shadows and an eye that adapts to the glow (`src/components/universe/nebula/`); the black hole is ray-traced (`holeLens.js`); the star’s disc follows the limb-darkening law.

What is still painted, primitive or noise made in the browser is where this part looks. Every 3D noise volume in space is generated in the browser (`nebula/volume.js`: “nothing is downloaded”); no VDB or offline 3D texture is on `main`. The Houdini space lane’s pillars (#3270, #3271) are the first, and its own measure puts their fine detail level with today’s Cradle, not past it (`STATE` 7793269889: 1.252 against 1.264).

**Frame** (the built site, headless Chromium on SwiftShader, 1280 × 720, High; software GL shows what is drawn, not its final look): [the front](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/front.jpg), the home Earth inside its ring of stations under the Veil.

**PICTURE REQUEST** (for the Houdini space lane, on the 5090 at 3,840 × 2,160 Ultra, before and after each finding): `node scripts/universe-check.mjs --quality ultra --poses overview,belt,belt-rock,in-nebula,veil-side,galaxy-near,vesper,chorus`, and `scripts/nebula-look.mjs --size 3840x2160` for the nebulae.

## The findings, ranked

Ranks in brackets are the audit’s overall ones; the rest are this part’s own. Costs are estimates (desktop hours / GPU hours).

<a id="s1"></a>
### S1. Rings from a particle solve, not a canvas strip (rank 4, score 6)

- **Where:** the hand-made rings: Aurelia’s and Glacia’s ringlets (`src/components/universe/deepspace.js:220`, `ringTexture`, painted on a canvas), the music world’s ring and the dust rings (`planets.js:342`, `:1031`: a `RingGeometry` with a 512 × 4 band painted on a canvas); and the generated rings (`expanse/scene/ringLook.js`: noise bands over Astra’s 8,192 × 4 strip).
- **Today:** a hand-made ring is a few painted bands, the same 512 texels across a ring thousands of kilometres wide, with no structure between them and no thickness. Saturn, beside them on the same map, wears Cassini’s measured strip at 8K: the contrast is the finding.
- **What science and film do:** a real ring is a measured radial profile of optical depth (Cassini’s stellar occultations), its gaps cut at resonances with moons, its particles following a power law in size (Cuzzi and others, “Ring particle composition and size distribution”, in *Saturn from Cassini-Huygens*, 2009); its brightness turns with phase, bright looking toward the star, dark from the unlit face where thick ([how space games light space](../2026-12-13-how-space-games-light-space.md)).
- **Tool and method:** Houdini POPs, as the lane’s rings builder (`claude/space-rings`, “generator, light and shader behind `?rings=photo`”) began: particles on Keplerian orbits with gaps at the resonances of each ring’s shepherds, a size distribution, self-shadowing; then read radially into strips: optical depth, colour lit from the sunward face, light transmitted to the unlit face, a phase function a ring. **Go further than the builder:** write the strips in the format the existing ring shaders already read (`ringLook.js`’s, `solarRings.js`’s), so every hand-made ring takes them with no new shader, and the measured Saturn and the made ones are one kind of thing.
- **Ships as:** an 8,192 × 4 WebP strip a ring (colour, transmission, optical depth, phase), under half a megabyte; Low reads the same strip at 2,048. A second step for a ship that flies through the plane: instanced ice and rock chunks within a few kilometres, placed by the same density (S4’s library).
- **Cost:** 4 / 1. **Lane:** Houdini space.

<a id="s2"></a>
### S2. Planets from orbit, baked at their size (rank 14, score 4)

- **Where:** every arrival at a world, its hero shot. The fandom worlds: `planets.js:1220` `buildPlanet`, maps by `planetMaps.js` from `scripts/build-fandom-planets.mjs`: 1,024 × 512, 2,048 on `-hq`, 4,096 as `-xl.ktx2` up close; `k8.json` and `real16.json` are both empty, so no fandom world has an 8K map. Generated worlds: `galaxy/bodies.js`, an orbit map rendered in the browser at 2,048 × 1,024, with Astra’s 4,096 weather and relief fields on approach (`astraOrbit.js`).
- **Today:** a fandom world from orbit is a painted map at 1K to 4K; its relief is a normal map, not a land shaped by anything; its clouds a layer. Earth, beside it, is a measured 8K to 16K photograph.
- **What AAA and film do:** Star Citizen paints global maps over a planet’s tiles and erodes inside them offline; films build a planet from orbit from rendered terrain and simulated cloud (Interstellar’s worlds were rendered terrain, not paintings); the reference is NASA’s Blue Marble.
- **Tool and method:** the pipeline’s globe asset ([the pipeline](astra-pipeline.md#p1), [Tatooine’s globe](tatooine.md#t6)) run for each fandom world from a spec of its own: a cube-sphere heightfield with plates and erosion at its scale (or the baked-geology lane’s output), colour from biome masks over scanned albedos so it reads as a satellite picture, normals from the height, a cloud cover from a 2D Pyro advection in the world’s jets (or Astra’s weather field), city lights from a settlement mask where the world is inhabited; and a Karma render from orbit as its twin. For a world the site already has on Astra’s ground, the bake and the flight must read the same height ([the generation checklist](../../health/WORLD-GENERATION.md), “one map”).
- **Ships as:** six cube faces at 4K a world (colour lossy WebP, normal and masks lossless), clouds at 4K; 8K faces on Ultra for the worlds listed in `k8.json`; 2K on Mid, 1K on Low; streamed face by face into the slots `nearMaps.js` already keeps.
- **Cost:** 30 / 15. **Lane:** Houdini space, with Tatooine and Astra’s pipeline (the globe asset is one).

<a id="s3"></a>
### S3. A library of nebula forms, lit ahead (score 3)

- **Where:** every nebula on the map (`nebula/index.js`, `shaders.js`: the march, and `PAINT`, a 2D fractal look for far clouds); the noise volume at 32, 48, 64 and 64 voxels made in the browser; the near march at 36, 107, 146 and 146 steps, the light march at 1, 2, 2 and 4 (`budget.js`’s `NEBULA`).
- **Today:** a cloud’s form is noise with fronts; its light toward its stars is a few steps, worked out at every `LIGHT_EVERY`-th sample and kept between; far off it is a painting. In the front frame the Veil already reads well. #3270 and #3271 give one family (pillars) a Houdini form; walls, globules and shells are “none good yet”.
- **What science and film do:** Hubble’s and Webb’s pictures (the Pillars of Creation, heic1501a; Barnard 68; the Veil’s shock sheets; the Helix’s knots) are what is judged against (ESA/Hubble and ESA/Webb release them under CC BY 4.0). Production volume rendering lights such clouds by multiple scattering from their embedded stars (Fong, Wrenninge, Kulla and Habel, “Production Volume Rendering”, SIGGRAPH 2017 course), and stores sparse volumes as bricks (Museth, VDB, ACM TOG 2013; NanoVDB, SIGGRAPH 2021).
- **Tool and method:** beyond the pillars, **three things #3270 does not yet do.** (1) **Bake the light:** render each brick’s in-scattered light from its own stars in Houdini (Karma’s volume light, single and multiple scattering) into a second channel, so the browser’s march reads light where it now marches toward a star in one to four steps; the dark cores with bright rims that make the pillars read are a lighting result more than a form. (2) **Far is near seen far:** render the same lit brick from a sphere of directions into an octahedral impostor, and retire `PAINT` for that cloud, so its far look is its own. (3) **A family a kind:** emission columns, dark globules, a remnant’s shock sheets, a planetary nebula’s knots, each solved (Pyro’s erosion of a clumpy cloud by a cluster’s light, as the lane’s `--solve pyro` already does for pillars) and judged beside its reference picture.
- **Ships as:** the site’s lossless WebP slice atlases (`sliceAtlas.js`): a form and its light as two channels, 64³ (0.2 MB), 128³ (about 1 MB) and 256³ (about 5 MB) a member by level, fetched near its cloud; a 2K to 4K impostor a cloud for the far view.
- **Cost:** 30 / 10. **Lane:** Houdini space.

<a id="s4"></a>
### S4. Rocks and debris from real shapes, fractured (score 3)

- **Where:** the belts round the ship and the rock streams between wonders: `lib/three/rock.js:67` `rock()` (an icosphere of detail 1 or 2, pushed about, pitted in the shader), `things/shapes.js`’s `stone()` (detail 3), `deepspace.js:1135` (`IcosahedronGeometry(1, 1)`), `grain.js`’s `lumpy` in 59 calls across the site. The hero rocks near the ship are measured asteroids (Lutetia, Eros, Itokawa, Bennu, `scripts/asteroid-bake.mjs`), and the Expanse swaps in Meshy rocks.
- **Today:** past the few heroes, a belt is lumps of one family, smooth at the silhouette. [The picture](../../health/GRAPHICS.md) forbids “a polyhedron of no detail”.
- **What science and AAA do:** small asteroids are rubble piles of boulders (Bennu, Ryugu), larger ones fractured monoliths; games ship scanned rock libraries with many LODs.
- **Tool and method:** Houdini, from the measured shapes and from scanned boulders: guided Voronoi and boolean fracture into shards with interior detail; rubble piles as boulders settled by rigid bodies under their own attraction; regolith and fine cracks in the high mesh; baked high to low; a library of 100 to 200 distinct rocks and shards.
- **Ships as:** each rock in four GLB cuts sharing a 4K atlas, octahedral impostors far off, instanced as today; Low takes the lighter cuts of the same rocks.
- **Cost:** 10 / 4. **Lane:** Houdini space (its rings builder has “then debris”).

<a id="s5"></a>
### S5. The black hole’s disc as a sheared volume (score 3)

- **Where:** the Maw and the galaxy’s holes, close in (`blackHole.js`, `holeLens.js`: 120 to 220 steps a pixel). The disc is “Astra’s sheared parcels, orbiting hot sectors and footprint-filtered disk crossings”: noise.
- **What film does:** Interstellar’s Gargantua traced light through a volumetric disc (James, von Tunzelmann, Franklin and Thorne, “Gravitational lensing by spinning black holes in astrophysics, and in the movie Interstellar”, *Classical and Quantum Gravity* 32, 2015).
- **Tool and method:** a Houdini Pyro solve of a thin turbulent disc in Keplerian shear (speed falling as the inverse square root of radius), run to a steady state, read in the disc’s own coordinates (radius, angle, height) as #3276 read its tunnel. The angle wraps, and the shader shears it with radius live, so the disc turns as a real one does without a sequence.
- **Ships as:** one slice atlas of about 256 × 64 × 32 (radius, height, angle bands), about 2 MB; Low 128 across. The trace samples it where a ray crosses the disc.
- **Cost:** 8 / 4. **Lane:** Houdini space.

<a id="s6"></a>
### S6. Far galaxies as rendered impostors (score 3)

- **Where:** the near field’s galaxies and the deep field (`sky/galaxyField.js`, `galaxyVolume.js`: 32, 64 or 98 steps over a 512² turbulence; `galaxyStars.js`; `deep.js`).
- **Today:** a galaxy is an analytic disc or a marched one; its arms are clumps of noise. The lane’s galaxies builder (`claude/space-galaxies`) has a simulation and a shader that has never compiled.
- **Tool and method:** particle galaxies in Houdini (a disc in a logarithmic spiral potential with a bar and a bulge; dust along the arms’ inner edges as a volume; star-forming knots), rendered in Karma with the dust’s extinction, into octahedral impostors of 8 × 8 views a morphology (Sa to Sd, barred, lenticular, ellipticals E0 to E7, irregular, edge-on with its lane), coloured by real populations and judged beside Hubble’s pictures.
- **Ships as:** a 4K WebP atlas a morphology, 3 to 6 MB, tinted and scaled per galaxy by `lib/space/galaxies.js`; 2K on Low.
- **Cost:** 14 / 6. **Lane:** Houdini space.

<a id="s7"></a>
### S7. Gas giants from a flow, not a noise deck (score 3)

- **Where:** the Expanse’s giants (`galaxy/astraGiantDeck.js`: a deck on a 512² noise made in the browser, four storm tracks) and the deep-space giants Aurelia and Glacia (`deepspace.js`, bands tinted by 4K scans).
- **What science does:** Juno’s and Cassini’s maps show zonal jets, shear-zone billows and long-lived vortices (public domain), the look that a flow gives and noise does not.
- **Tool and method:** a long 2D fluid solve in Houdini on a periodic plane in equirectangular coordinates, forced by alternating zonal jets so billows and vortices arise at the shear zones; baked as an 8K colour map and a flow map that the shader advects live (the flow-map method of Vlachos, “Water flow in Portal 2”, SIGGRAPH 2010).
- **Ships as:** 8,192 × 4,096 colour and a 2K flow map a giant (WebP); Low 2K and 512.
- **Cost:** 10 / 4. **Lane:** Houdini space.

<a id="s8"></a>
### S8. The home Sun close up (score 3)

- **Where:** the home Sun beside the front’s first view (`sun.js`: simplex granulation over a 1,024 × 512 map, 2,048 on High).
- **What science does:** NASA’s Solar Dynamics Observatory images the photosphere and the corona continuously (public domain): granulation, spots and faculae; loops and prominences at the limb.
- **Tool and method:** an 8K photosphere map and a short looping granulation sequence from SDO’s continuum images; prominences as Pyro along the field lines of a few dipoles, baked to bricks for the limb.
- **Ships as:** an 8K WebP map (4K on Mid, 2K on Low), a flipbook of 16 frames at 2K for granulation close in, two or three 128³ bricks.
- **Cost:** 10 / 3. **Lane:** Houdini space.

<a id="s9"></a>
### S9. Atmospheres from orbit as tables made ahead (score 3)

- **Where:** every world’s limb on the map (`lib/three/atmosphere.js`: a Rayleigh and Mie march of 4, 5, 8 or 16 steps on a shell).
- **What the field does:** precomputed transmittance, multiple scattering and sky-view tables (Bruneton and Neyret, EGSR 2008; Hillaire, EGSR 2020), which Astra already has (`src/astra/airtables.js`).
- **Tool and method:** not Houdini: bake each world’s tables ahead from its own air and read them on every level, so Low draws Ultra’s limb in fewer samples, not a different one.
- **Ships as:** three small float tables a world (well under 1 MB). **Cost:** 4 / 0.5. **Lane:** none of the five (the air and light work); the space lane may take it.

<a id="s10"></a>
### S10. Comets with a tail that physics bends (score 1.5)

- **Where:** the comet set piece (`setpieces.js:314-326`: a sprite head, billboard tails, a Meshy nucleus) and the Expanse’s (`things/shapes.js`: a cone for a tail).
- **What science does:** a dust tail is grains released along the orbit and pushed by sunlight in proportion to their size, curving into fans (Finson and Probstein, *Astrophysical Journal* 154, 1968); the ion tail runs straight from the Sun in streamers; nuclei have measured shapes (Rosetta’s 67P, Deep Impact’s Tempel 1; licences to check before use).
- **Tool and method:** a POP solve of grains with that law along the orbit, read into a brick in the tail’s frame; the ion tail as Pyro filaments; the nucleus from a shape model.
- **Ships as:** a 256 × 64 × 64 tail brick, a 64³ coma, a nucleus GLB. **Cost:** 8 / 3. **Lane:** Houdini space (the rings builder lists comets next).

## What space does not need from Houdini

- **The sky, the stars and the galaxies’ catalogue** are measured; nothing made would beat them.
- **The real planets and Saturn’s rings** wear mission maps at up to 16K.
- **Vacuum has no air:** no fog, shimmer or drifting dust between ships ([the picture](../../health/GRAPHICS.md)); a Houdini haze in space would break the rule.
- **The hyperspace walls** are in hand (#3276) and not ranked here.
