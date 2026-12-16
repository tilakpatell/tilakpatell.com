# A hull's shade gets little from the environment

Measured 2026-12-16 in software GL on the universe map at High, with the X-wing, the pace held at step 0 and the film's grain off. The figure is the mean linear colour of the ship's pixels, found as the pixels that change when the ship is hidden. "Probe off" is `__universeDebug.light.parts({ probe: false })`: the old `AmbientLight` in place of the SH probe and the live cube.

| pose | whole ship, probe off → on (R) | lower half, probe off → on (R) |
| --- | --- | --- |
| middleearth-limb (a lit world below) | 0.163 → 0.167 | 0.049 → 0.051 |
| falcon-sun | 0.090 → 0.109 | 0.315 → 0.310 |
| station | 0.123 → 0.104 | 0.084 → 0.046 |

Planet-shine is in, and it is small: a lit Middle-earth under the ship adds about 5% to the lower half. At the station the probe gives the shade **less** than the ambient it replaced (0.046 against 0.084), which is part of the owner's "the ships are super dark" (2026-12-16). Under the map's sky radiance (about 0.01), a dielectric hull at roughness 0.6 takes almost nothing from the cube. The pose's camera sits behind and above the ship, so no pose shows the underside straight on.

Owed, in order:

1. **A pose under a lit world.** Add one where the camera looks up at the ship's belly against a sunlit planet, then measure again. The worlds' share in the SH probe (`spaceLight.js`, `planetSH`) and in the cube should then read clearly, and if it does not, raise them. Planet-shine is a world's albedo times its lit fraction, seen by the solid angle it fills.
2. **Horizon occlusion and the double count in the galaxy.** A reflection direction under the surface's geometric horizon should fade out (finish.js, the direct-light lane's file: through the orchestrator). Then take the galaxy's `AmbientLight` out of the hull light now that its live sky is the environment (`left/galaxy/the-galaxys-ambient-is-counted-beside-its-live-sky.md`).
3. **SSR on the map, High and Ultra**, falling back to the live cube; canopy glass that reflects and transmits; and room probes for the Falcon's inside (the Destroyer's decks have theirs). After that, move `createSkyReflect` into `src/lib`, once the sky lane's grain PR has landed.

The desktop sheet of /universe at Ultra and Low (run 49708575417, #2893's branch) was still queued when this was written.
