# Architecture: the simulated galaxies

The universe map’s made galaxies as a simulated family, baked ahead of time and drawn behind `?galaxies=baked` (off by default; off, the sky is as it was). Today’s galaxies, the sky they are drawn on and the rest of `src/components/universe/sky/` are in [the space round the ship](universe-space.md); open work is in [the sky and bodies’ hand-off](../superpowers/HANDOFF-universe-space.md). One of the map’s parts: [the index](../architecture.md) names them all, and [`DOCUMENTING.md`](../DOCUMENTING.md#an-architecture-entry) says how an entry is written.

## Where things live

### The family on the sky

- `src/components/universe/sky/bakedGalaxies.js`, `bakedGalaxyMaps.js` and `bakedGalaxyShader.js` — the baked family on the sky ([the design](../superpowers/specs/2026-12-17-baked-galaxy-family-design.md), [the decision](../decisions/2026-12-17-far-galaxies-are-baked-discs-marched.md)). With the switch on, `galaxyField.js` draws every level from them: one box a galaxy with the volume’s vertex shader, `bakedGalaxyShader.js` marching the member’s simulated face-on layers through their own heights (fewer steps on lower levels, the same picture), no turbulence and no resolved stars. `bakedGalaxies.js` (pure, tested) owns the switch, the steps a level, which atlas to load and the meta’s packing into the shader’s slots; `bakedGalaxyMaps.js` (tested) loads the bake’s `meta.json` and two lossless WebP atlases from `BAKED_BASE` (a folder of the public directory, copied in by the shot script and not committed) in `ahead()`.
- `src/components/universe/sky/bakedGalaxyScale.js` (pure, tested; not yet drawn) — the family at its real size ([the decision](../decisions/2026-12-17-made-galaxies-are-real-size-on-the-systems-law.md)): each type sized by a real galaxy as the catalogue sizes one, on the systems’ law (`betweenSystems`), the cells that space them as far apart as real neighbours, and the pattern’s turn, a time-lapse from outside easing to real speed inside.

### The bake

- `scripts/houdini/space/galaxies/` — the bake. `galaxy_sim.py` the gas and clusters, `galaxy_maps.py` the face-on layers, `galaxy_bake.py` the command, `test_galaxies.py` their tests (`python -m unittest test_galaxies` in the folder); `galaxy_houdini.py`, run by Houdini’s hython, stands a member up in 3D in light-years (star particles by population, a bulge, globulars and a dust VDB, saved with the `.hipnc` that made them). `galaxy-shots.mjs` shoots one galaxy of each type at 30, 8 and 2.5 radii, baked and as today, with 100 % crops and frame times; `galaxy-sizes.test.js` prints the family’s size table from the site’s own functions.
