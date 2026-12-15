# Metal on the galaxy’s unfinished ships

The owner asked to “make sure they have color and are textured and high res 4k textures”. The galaxy’s Arquitens and Lucrehulk main hulls have no UVs or colour map. The Lambda has no maps anywhere. Twelve ships in the raw file audit have a sparse material or a small map.

## The finish

Author a tiled set of plates from scratch. Give each seam, inspection cover, grille, fastener and chipped edge its own relief, paint, occlusion, roughness and metalness. Compress the 4,096 px set once with mipmaps. Take the smaller files from those mips. Use the same maps across the fleet with a paint and plate size chosen for each hull, retaining the artist’s markings, glass and running lights. Share the maps across ships and slots. A failed texture fetch leaves the original ship in place.

Project on each triangle’s widest face in ship space. This keeps a plate on a pylon in scale with one on the main hull. Bind the maps on the template’s own UV channel while the original UVs keep their markings. Leave the far copies small.

## Checks and limits

Check the source materials, the UVs, cut sizes and map bindings, then draw the ships under directional light, environment and shadows in Chromium. The raw file audit keeps reporting what a GLB carries without the sidecars. A top-down check of the supplied Naboo model revealed five missing bays in the Lucrehulk’s ring. Continue the surviving cross-section through those gaps, retaining the open bow. The flight, authored hit shapes, mission data and original extracted files stay as they are.
