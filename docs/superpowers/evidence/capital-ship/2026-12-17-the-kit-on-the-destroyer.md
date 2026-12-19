# The gun kit stood on the Star Destroyer, for a look (2026-12-17)

A look for the capital ships manager’s decision (#3001), not a change to the site: whether the site’s gun kit serves the Destroyer’s six batteries that fire today from a point on the plating, before any new model is asked for. Nothing under `src/` changed.

Made by `node scripts/capital-kit-look/shoot.mjs <out> '<views>'` (its page `scripts/capital-kit-look/index.html`): the hull’s lighter cut (`public/models/imperial/star-destroyer.lo.glb`, 1,600 m), her eight heavy houses mounted as the site mounts them (`lib/three/destroyerTurrets.js`, 26 m), and at each of `lib/capital/batteries.js`’s `layoutFor(1600, { heavy: 0 })` places a ray straight down onto the plating, the kit’s gun stood where it lands, turned to its battery’s facing. Chromium’s software GL, 1,600 × 1,000: what draws, not how it looks.

## The sizes

- **Ion gun, 14 m** (`gun-kit-ion-cannon`): the kit’s own plan sizes it 13 to 14 m on the capital ships of her class it already arms (the Mon Calamari cruiser, 1,200 m; the Providence, 1,088 m). Beside her 26 m heavy houses it is a little over half a house: a slower gun of less weight (`KINDS.ion`: damage 30 against shields, every 6 s; a heavy gun 40 against hull, every 4 s).
- **Point-defence gun, 5 m** (`gun-kit-point-defence`): the kit’s plan for the same ships. It shoots at fighters, so it is a light mount that turns fast: smaller than the TIE it fires at (7.24 m), a fifth of a heavy house.

## The mounts

| battery | the rules’ place (x, y, z m) | where the ray met the plating | the plating under the gun’s footprint | seen |
| --- | --- | --- | --- | --- |
| ion, starboard | 193, 32, −80 | 193, 33.7, −80 | 3.7 m from corner to corner | on the plating, its base across a raised panel’s edge; outboard of the long trench, not in it |
| ion, port | −193, 32, −80 | −193, 33.7, −80 | 3.7 m | the same, mirrored |
| point defence 1 | 0, 80, −600 | 0, 35.3, −600 | 0.3 m | on the bow’s spine, clean |
| point defence 2 | 0, 80, −200 | 0, 107.9, −200 | 1.1 m | on the spine just ahead of the superstructure’s first step, clean |
| point defence 3 | 0, 80, 200 | 0, 178.0, 200 | 0.4 m | down in a slot between two of the superstructure’s blocks: walled in, its arc blocked |
| point defence 4 | 0, 80, 600 | 0, 239.2, 600 | 7.3 m | against the command tower’s wall, its footprint across a step: buried on one side |

The rules’ heights (32 m and 80 m) mean nothing on this hull: a mount has to come from the plating, not from `layoutFor`.

## The pictures

- [The whole ship and three closes](2026-12-17-the-kit-on-the-destroyer-software-gl.jpg): from above, with rings (red ion, amber point defence, green the heavy houses); the starboard ion gun close with the houses’ drums in frame; the third point-defence place; from the deck’s level, aft.
- [Each point-defence place close, and the ion gun with a house](2026-12-17-the-kit-on-the-destroyer-close-software-gl.jpg).
