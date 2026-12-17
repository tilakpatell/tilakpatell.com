# Made galaxies are their real size on the systems’ law, hold the simulation’s systems, and turn a little fast

## Context

The universe’s made galaxies (`src/lib/space/galaxies.js`) can be flown into. The owner, 17 December 2026: “Make sure since galaxies are travel able that they are scaled right and have proper stars/systems and animations and that Houdini generates this and makes it super in depth”. Asked three questions, he chose: true size, the galaxies spread apart; the systems inside placed by the simulation; true speed with depth. Then: “Actually speed you can increase a bit but the others Keep same”.

Today a made galaxy’s radius is 7 to 15 sectors (0.84 to 1.8 million map units), and the cells that space them are 240 sectors. `docs/health/SCALE.md` says a thing that holds systems, as a nebula does, is a distance, drawn by the law that spaces systems, `betweenSystems` (`src/components/universe/sizes.js`: 10,913 map units between neighbouring generated systems for the 5 light-years near the Sun, so 2,183 units a light-year).

## Decision

- **Size.** A baked type is sized by a real galaxy of its type, as the site’s catalogue sizes one (its distance times the tangent of half its major axis): M51, NGC 1300, M104 and M87, 38,000 to 57,000 light-years in radius, a member spread 0.6 to 1.4 times by its seed. The major axes are the site’s own catalogue’s (`public/astra/explorer/assets/galaxies.bin`, OpenNGC): M51 is 13.71′ there. The distances are measured ones, each with its paper: M51 8.58 Mpc and M104 9.55 Mpc (McQuinn et al. 2016, the tip of the red giant branch), NGC 1300 18.99 Mpc (Anand et al. 2021’s adopted distance), M87 16.8 Mpc (the Event Horizon Telescope, 2019). This close a redshift is a poor ruler: it put NGC 1300 at 73 million light-years, not 62. On the systems’ law that is 8.4 to 12.4 × 10⁷ map units, 46 to 147 times today’s (`bakedGalaxyScale.js`).
- **Spacing.** By the same law, as far apart as real neighbours: the Milky Way and Andromeda, 2.5 million light-years. With two cells in five holding a galaxy, a cell is 1.84 million light-years, 4.0 × 10⁹ map units, 33,503 sectors (today 240).
- **Systems.** The density the system generator places systems by inside a galaxy is the baked face-on layers times each population’s sech² height: the same numbers the far picture is drawn from, so the arms seen from outside are made of systems that can be visited. Houdini builds the full 3D model from the simulation (`scripts/houdini/space/galaxies/galaxy_houdini.py`): star particles by population, heated with age, a bulge, globulars and a dust VDB, in light-years. It checks the game’s march from any side, inside included.
- **Turning.** The arm pattern turns rigidly at the simulation’s own pattern speed, which is how real arms move. From outside a galaxy, time runs 100,000 years a second, so a spiral’s pattern turns once in about 40 minutes. It eases to real speed (none, to the eye) inside one and a half radii, so the systems a pilot flies among never move.

## Consequences

- The changes to `galaxies.js` (sizes and cells) and to the system generator belong to other lanes. They go behind `?galaxies=baked`, off by default, through the manager.
- **The rulers disagree.** The size audit’s “170,000 times too small” is measured on `U` (`src/lib/space/milkyway.js`, 20 million map units a parsec, the real Milky Way’s places). The generator’s systems sit 2,800 times closer than `U` would put them. Made galaxies follow the generator’s law, because their systems are the generator’s. The seam stays where the audit found it (item 7), and this does not choose between the two.
- Jumps between galaxies grow 140 times longer in map units; the jump’s own law (`HYPER`, `jumpSeconds`) decides how long that takes to fly.
- The real sizes’ major axes are OpenNGC’s, to be checked against the site’s catalogue file once it may be read here.

## Revisit when

The two rulers are joined into one, or the catalogue file shows a reference galaxy’s size is off by more than a tenth.
