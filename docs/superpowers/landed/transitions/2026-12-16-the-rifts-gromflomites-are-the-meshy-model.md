# The Rift's Gromflomites are the Meshy model

**The Rift's Gromflomites are the Meshy model** (2026-12-16, `claude/transitions-foes-models`). The owner: “everything has to be proper meshy and sketchfab highest quality textures and models for AAA. We are not doing cartoon stuff.”

- Through the Rift and Rick's portal home, the Gromflomites that fly at the ship were built in code (`universe/trafficModels.js`'s `gromflomite`: balls, rods and cones). `hyperspace3d/crossingBolts.js` now loads the site's Meshy Gromflomite (`public/games/meshy/gromflomite.glb`, `FOE_FILES`) as the crossing warms, as it already loaded the films' TIE for the gates. Each foe is its own copy with bones of its own (SkeletonUtils), laid head-first along the way it flies. The built one is used only where the file can't be had.
- Credits: none spent; the model was already the site's.
- Tested: `crossingBolts.test.js`, a figure warmed through `loadModel` is what flies.
