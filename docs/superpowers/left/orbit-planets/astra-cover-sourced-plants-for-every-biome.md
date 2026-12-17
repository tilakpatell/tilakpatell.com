# Astra's cover: sourced plants for every biome

The orchestrator's read of the first 4K set of the `plants` switch (desktop run 49640879557, 2026-12-16): scale and black foliage are fixed, and nothing in the frame is photoreal. Trees are a few flat leaf fans on a low-polygon stem, crowns have no depth, the ground is a brown plane with sparse identical tufts, nothing shades anything, and from 60 m the far trees are identical blobs past a bare ring. The owner's instruction is more biomes, each in depth, with high quality models.

**A source that covers most of it.** Sketchfab's PlantCatalog publishes botanically named plants, each species in many grown forms and sizes, all CC Attribution and downloadable (960 models seen through the API on 2026-12-16; faces from a few hundred to over a million a model, so a species brings its own levels of detail). By biome, counted as models:

- Temperate forest: Northern red oak (66, with 2 branches and 4 seedlings), Black poplar (33), Lombardy poplar (32), Rosemary willow (29), Red horse chestnut (16), Red oak leaf litter (25), Green ivy (6).
- Taiga and mountain: Norway spruce (34), Engelmann spruce (26), Mountain hemlock (40), Black spruce (15), Colorado blue spruce (12).
- Understory and meadow: Male fern (23), Common polypody fern (44), Large-leaved lupine (17), Yellow bush lupine (13), Golden dewberry (5).
- Desert and dry scrub: Saguaro (14), Joshua tree (14), Barbary fig (14), Beaked yucca (8), Spineless yucca (10), Golden barrel cactus (5), French tamarisk (4), Elephant foot (9).
- Savanna: African baobab (8), Candelabra tree (8), Dragon tree (11).
- Tropical and coast: Date palm (49), Canary Island date palm (21), Butterfly palm (31), Royal palm (6), Alexander palm (8), Frangipani (41), Royal poinciana (16), Blue jacaranda (14), Hong Kong orchid tree (32), Bamboo palm (14), Cabbage tree (16).

Not there: birch, aspen, maple, ash, pine, fir, cedar, cypress and tupelo of Astra's eighteen forms; mangrove; tundra shrubs; mosses. Those stay Astra's own forms until a source is found, or are asked of the orchestrator as generated models with reference pictures.

Other scans found for ground pieces (CC Attribution): matousekfoto's "Forest pine tree needles ground soil" (c9f8f46dd7ea4e4bb175b6a6c6bc646a), "Large pile of leaves" (48807f86fd03406aa6b813ca026b0ad1), "Beech tree trunk with rough bark" (370e9dc12784494f9166f8be12c44ef6); perz_scans' "Pine Tree Fallen Trunk Scan 02" (f5ad948275cd4d13ba3ce2040b72ed47); toxiccrack's "Tree stump in a german forest" (d3fdff34f8cb4152854d170532a33c64); 3dhdscan's "Clover Spring" (ff99cb2d6b97453eb2220f5de0aed60c).

**The rule it is built under.** Astra's own trees and plants are the owner's and are not swapped out: sourced species are additions, each world's stand drawing the sourced model where one exists for the kind it names and Astra's form elsewhere, with the reason stated in the pull request (a scanned-quality model against a few leaf fans).

**The pieces, in order.**
1. (Done for the red oak, 2026-12-16: `scripts/astra-plants.mjs`, `docs/assets/astra-plants.md`.) A fetch-ahead script: a species list (uid, author, licence, link, faces, native texture size) to GLBs with meshopt and KTX2 tiers on the bucket, three or four sizes a species as its levels, credits written to the page the site shows. Nothing fetched at run time.
2. A plant kit in `src/astra` that instances a loaded species in place of a form (`grove.js`'s pools), with the leaf light, shade and wind the forms have, and its far card baked from the model itself so the hand-over is the same tree.
3. Layered ground: litter, seedlings, ferns and herbs by the cover's rule table, dense near the eye.
4. Shade on the ground and between crowns: with the ground-shadow lane (draft #2843, not merged), asked through the orchestrator.
5. One biome at a time, forest first, each with its 4K set.
