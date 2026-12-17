# The far galaxies, simulated and baked

## What was asked

The owner, 17 December 2026: “Everything must be photorealistic and AAA style”, “Houdini needs to make space photoreal”. For the far galaxies on the universe map’s sky the brief is simulated discs and ellipticals, right from any side, in place of the drawn log spiral with a glow, judged in a 3840×2160 frame from the game beside a telescope photograph of the same type (M51 and M74, NGC 1300, M104 and NGC 891, M87). The real catalogue galaxies (OpenNGC) and the measured Milky Way stay as they are.

## What is wrong today

`src/components/universe/sky/galaxyField.js` and `galaxyVolume.js` march a box round each galaxy through a procedural disc: arms are `cos(m·φ)` along a log spiral, clumps and dust are a turbulence map, the colours a chosen teal or violet. Real arms are broken and uneven; the dust lanes are as thin as hairs on each arm’s inner edge, with feathers and spurs; the HII regions are pink beads strung along the arm downstream of the dust; the clusters break into grains. A noise cannot put any of those where the gas would.

## The design

### The family

A member is one baked galaxy, `galaxy_family.member(kind, seed)`: spiral, barred, lenticular (a ring galaxy on the sky: an early-type disc with its gas in a ring) or elliptical. The seed varies the arms’ number and pitch, the bar’s length and strength, the gas, the bulge. The sky’s kinds map to types in `bakedGalaxies.js`’s `SKY_KIND_TYPE`; a sky galaxy picks its member by its own seed and turns and mirrors it by that seed.

### The simulation (`scripts/houdini/space/galaxies/galaxy_sim.py`)

A 2D particle-mesh gas in a flat rotation curve (a cored logarithmic potential) plus a rigidly turning perturbation (a spiral density wave, a bar, a weak oval):

- isothermal pressure (`-c² ∇ ln Σ`), collisional damping toward each cell’s mean velocity (what makes the gas shock where it meets the arm), and its own gravity by FFT on an isolated mesh (what breaks the shocked arm into spurs and clumps);
- the gas alone near Toomre’s Q of 1.5 to 2 between the arms, so it breaks up only where the arms squeeze it;
- clusters born where the gas is squeezed above its own ring’s mean (a Schmidt-like rate), kept in a ring that writes the newborn over the oldest, so the young are always there; they orbit on as stars, moved every four gas steps;
- feedback: for their first 7 Myr the young clusters push on their gas as a pressure `v_fb² Σ_young` (v_fb 0.2, 44 km/s), so a clump makes a few clusters and comes apart. Without it the clumps collapsed to points that made stars for ever, and in the first game frame the brightest 0.1 % of the pixels held 60 % of the young light, white knots on a brown disc. At 0.35 the knots were gone but a tenth of the gas was blown past the disc’s edge (a flat disc keeps the push a real one vents out of the plane);
- the bar’s pull rises as r² inside it and falls as r⁻³ outside, and a barred member’s arms end at its outer Lindblad resonance;
- the patterns’ pull in closed form; one cloud-in-cell stencil a step serves every deposit and read.

Units: the disc’s radius 1, the circular speed 1, one unit of time 67 Myr.

### The layers (`galaxy_maps.py`)

Face-on surface densities over [-1.1, 1.1]² of the disc’s radii, 4096 pixels across: `old` and `thick` analytic (an exponential with the wave’s gentle arms; a Ferrers bar); `young` (clusters under 150 Myr) and `mid` (20 Myr to 1 Gyr), each cluster shed as points along its orbit, further with age, as an association is sheared; `hii`, each young cluster’s ionising light over its Strömgren radius, lit where the gas is; `dust`, the gas column times its metals, cleared round HII regions. Each gas particle is splatted with a kernel as wide as its neighbourhood, so dense lanes are sharp to the pixel and the gaps smooth. Narrow kernels are sampled in space, not by FFT, which rang into crosses.

### The game’s side (`src/components/universe/sky/`)

`bakedGalaxies.js` (pure): the switch `?galaxies=baked`, the steps a level (Ultra 160, High 112, Mid 64, Low 40), the atlas to load and the meta’s packing. `bakedGalaxyMaps.js`: the loader. `bakedGalaxyShader.js`: the march, with the volume’s vertex shader; each layer spread through its own sech² height, dust absorbing and reddening step by step, the spheroid in closed form along the ray and dimmed by the dust in front of its nearest point, and the globulars as a projected spherical system. `galaxyField.js` draws it on every level when the switch is on.

## How it is checked

- `python -m unittest test_galaxies`, in `scripts/houdini/space/galaxies/`: mass kept, blurs keep light and grow no cross, the closed-form pull against differences, arms gather the gas, the cluster ring keeps the young, feedback breaks clumps up, layers finite and positive, the offline march.
- `npx vitest run src/components/universe/sky/bakedGalaxies.test.js src/components/universe/sky/galaxyField.test.js`: the switch on every level, the slots, the loader, the shader’s uniforms and varyings.
- `node scripts/houdini/space/galaxies/galaxy-shots.mjs`: four types at 30, 8 and 2.5 radii, baked and as today, at 3840×2160 Ultra, each beside a photograph of its type at the same size on the screen.

## Not in scope

Tidal tails (the Antennae: two discs and a 3D brick), the catalogue galaxies, the Milky Way’s band, the resolved stars of the nearest galaxy (they follow today’s drawn arms and are not drawn with the baked family).
