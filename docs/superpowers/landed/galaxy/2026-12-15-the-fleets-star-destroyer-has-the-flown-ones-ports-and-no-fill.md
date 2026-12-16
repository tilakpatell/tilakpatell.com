# The fleet’s Star Destroyer has the flown one’s ports and no fill

On 2026-12-15, `claude/destroyer-one-look` gave the galaxy’s close Star Destroyer (`src/components/galaxy/imperialFleet.js`’s `imperialModel`) one thing the flown hull has: its ports and bridge windows at half a plate square to the key (`dimPorts`, against the galaxy’s key of 2.2, `FLEET_KEY`: 0.091 where the file’s 2.5 stood). The tour’s outside already loads through `loadDestroyer` and has it. The paint’s layer (`src/lib/three/hullSurface.js`) is not taught to the fleet: it is GLSL, and this file is reached by the surface’s node scene, which may reach none (`runtime/shading.test.js`); it waits for its node twin. The far mesh is left; the fighters are untouched. `imperialFleet.test.js` holds it.

It also carries no fill now: `lightImperial` is asked for none on the Destroyer (`fill: false`). The fill was its paint as its own emissive map at 0.079 to 0.12, so 0.04 to 0.06 on every face, a quarter of the sunlit plate (0.26 · 2.2 / π = 0.18): the shade could never fall more than two stops under the light. The galaxy’s sky (`scene.environment`) and its ambient light the shade instead.

Left: the fleet’s TIEs still carry the fill ([the line](../../left/galaxy/the-galaxys-imperial-hulls-still-carry-a-fill.md)), and no picture of the galaxy with this change has been taken on a chip.
