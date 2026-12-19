# The second Death Star is made in code

## Context

The galaxy's second Death Star was N8's Sketchfab model (CC BY 4.0), cut for the web by `scripts/deathstar-hd.mjs`: 12,214 triangles in ten draws, its open side made of alpha-masked shells, its hull a lattice of gaps plated over. gal_94's row 4 (2026-12-18) listed what it lacked beside *Return of the Jedi*'s miniature. Its broken edge was a smooth cut with no girders or decks behind it. Its lights were a few large uniform squares. Its plating was a blocky grid. Its dish was painted on, and the shield round it read as a solid cyan bubble. A second set of maps on the same mesh (the Stage 2 atlas) could not add what the geometry did not have.

## Decision

The site makes the station itself, in code: its unfinished side, girders, decks, reactor shaft and core, plating, lights and concave dish. `scripts/blender/deathstar2/` writes the shape, the maps and the geometry in Python and numpy; Blender exports them; `scripts/deathstar2-ilm.mjs` packs four files (Ultra, High, Mid and Low, and far off), each four draws. N8's model leaves the galaxy, and `deathstar-hd.mjs`'s `ds2` and `lod` steps refuse to run, so they cannot write it back. The credit moves to `public/games/credits.json` as the site's own (`galaxy/deathstar2`).

## Consequences

Every part of the look can be changed by changing a number and running the script again; the bake is seeded, so the same numbers give the same station. The Ultra file is 20.5 MB to download (N8's was 9.3 MB) and about 140 MB of GPU memory for its maps (N8's about 250 MB, as WebP decoded to RGBA). High's is 7.7 MB and about 37 MB (N8's 3.4 MB and about 110 MB); Mid and Low's 2.7 MB and about 13 MB. It draws 495,042 triangles on Ultra (N8's 12,214). The Endor surface's sky copy (`surface/catalog/forest.js`'s `ds2sky`) is still N8's, from Sketchfab, and is not changed here.

## Revisit when

The owner asks for the station's look to change. Or a frame budget on High or Mid is broken by the station (it is one object; its cut levels are `LEVELS` in `scripts/blender/deathstar2/geometry.py`). Or the surface's sky copy is to match it.
