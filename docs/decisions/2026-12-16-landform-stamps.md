# A world's signature landforms are stamps cut from real elevation data

## Context

The owner, 16 Dec 2026: "make it like the more detailed game with hand shapes but we preset and bake the worlds when a person goes there the first time and it's in depth" (coordination issue #3001, comment 7776807848). The open-worlds research (`docs/research/2026-12-16-how-open-worlds-make-their-land.md`) found that the worlds that read as real (Ghost of Tsushima, Red Dead Redemption 2, Horizon) are hand-shaped, scanned or measured, then baked. Astra's landforms today are noise profiles (`landforms.js`): every caldera and canyon has the same shape, and none reads as a place. Erosion over noise gives ranges that drain, but no landform worth flying to.

## Decision

A world's signature landforms (canyons, calderas, strato and shield volcanoes, fjords, alpine ranges, rifts, craters with central peaks, dune fields, karst, deltas) are **stamps cut from real elevation data**. The bake sets them into the world and erodes them again with it.

- **Sources:** Copernicus GLO-30 and GLO-90 for Earth (with the licence's credit and notice, as for the Everest massif). MOLA MEGDR and HiRISE DTMs for Mars, and LOLA GDR for the Moon (public domain, credited). Icy moons only where a usable DEM exists.
- **A stamp** (`src/astra/stamps/format.js`) is normalised: the region's tilt is removed, its rim stands at 0 and its relief is 1, so the bake can scale, turn and mirror it. It carries its own drained area, its roughness and a mask along the form's outline.
- **Two sizes.** Forms at least eight finest bake texels across (about 40 km on an Earth-size world) go into the bake. Smaller ones (buttes, dunes, karst towers, cirques) are placed by the bake and drawn at runtime.
- **Placement** is a pure function of the world's seed and the baker's version, through an integer hash (`hash.js`), so every visitor and every player gets the same world.
- **Data** lives on R2 by hash, with a committed manifest. Git holds only the code and each stamp's recipe.

## Consequences

- Real elevation is the cheapest honest source of hand shape: it already holds the proportions, the drainage and the wear that a photograph of the place shows.
- A stamp is a foreign piece of ground. It shows from orbit unless it is set on the local surface, its edge is warped, and the bake's rivers run over it afterwards. Blending and re-erosion are part of the stamp's contract, not an option.
- The same few stamps would repeat across many worlds. Each placement turns, mirrors and stretches its stamp and warps its edge, and each world uses a stamp only a few times.
- The library is fetched and cleaned ahead of time, once, by `scripts/stamps/`. Nothing is called at runtime.

Rejected: hand-sculpted heightmaps per world (they cannot scale to every address), and stamps without re-erosion (the outline and the foreign drainage show).

## Revisit when

- the bake's finest texel shrinks below about 1 km, so detail stamps can move into the bake;
- a measured AAA-style look comes from simulation alone (glacial and fluvial erosion over plates) without stamps;
- a licence on a source changes.
