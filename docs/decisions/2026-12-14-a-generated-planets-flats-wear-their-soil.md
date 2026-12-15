# A generated planet’s flats wear their soil, and its ground keeps its grain to the haze

## Context

The owner’s list (2026-12-14, [photoreal](2026-12-14-the-universe-is-photoreal.md)) asks for scanned materials blended by slope and height, with macro variation so no tile repeats; through the coordinator the same day, “All textures in the universe should be high res”, the generated planets first, close ground at 4K where the device holds it and 2K as High’s floor.

[The survey](../research/2026-12-14-a-planets-surface-against-the-photoreal-list.md) read the desert’s ground as a lawn. Two causes, found in `astraStone.js` afterward. A generated planet wears one scan by its kind, and for a desert, an ice world, a rock and an ocean world that scan is bedrock (`strata.webp`, cracked slabs): on a dune its strength is held to about an eighth so the sand does not read as paving, which leaves nothing. And the scan is drawn only while a pixel is under about 0.9 m of ground and nearer than 780 m; past that the ground is its palette under three noises. The survey’s own line, that the scans were too coarse (“a metre and more a texel”), was wrong: Astra’s are 4,096 px over 8 m, 2 mm a texel. The fault was which scan, and how far it reached.

## Decision

Where soil lies (flat ground, off the ridges: the shader’s own `soil`), the ground is a soil’s scan and not the bedrock’s: sand on a desert, snow on an ice world, gravel on a rock or an ocean world (`astraSurface.js`’s `soilFor`; [the files and their credits](../assets/flight-soils.md)), through the same rotated lattice the bedrock is read by, colour, relief and roughness together, at its full strength. 2,048 px on High, 4,096 on Ultra. The bedrock keeps the ridges and the cliffs. A forest’s floor and molten rock are as they were.

The ground’s grain is carried past the fine tiling in two more bands, each the same scan read larger: about nine times the size while a pixel covers 0.12 to 9 m, seventy times from 1.6 to 70 m. Each band is read twice, turned, and mixed by the region’s noise, so neither repeats as a grid from the air. Soil’s scan where soil lies; the bedrock’s only where rock shows, since bedrock enlarged is slabs the size of a house.

## Consequences

- A dune is sand to the grain underfoot, and from altitude the ground is mottled at every distance to the haze.
- Four more texture reads a fragment for the bands (eight where soil and rock meet), and six for the soil’s lattice near the eye, on High and Ultra only. Not measured on a graphics chip.
- A visit fetches 1.7 to 3.9 MB more on High, 4.9 to 14.6 MB on Ultra; the repository grows by 34 MB.
- The soil comes in after the bedrock’s scan and eases up over half a second.
- No relief under the mesh still (parallax), no decal, and the rocks and plants scattered on it are as they were: the hand-off’s.
- Mid, Low and touch are unchanged: they wear no scan here today, which the photoreal rule says they should, lighter. Owed.

## Revisit when

A frame time on a real chip says the bands cost too much (drop the far one first), or the planets’ kinds are given more than one soil each.
