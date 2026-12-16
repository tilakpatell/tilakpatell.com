# The kit guns lift their barrels

On 2026-12-16, `claude/capital-kit-pitch` (from `main`) laid the gun kit's barrels on the target. The kit (on `main` since merge train 16, #3095) stood on the ten capital ships with no gun of their own, and each turret turned to the Destroyer while its barrels stayed level.

- `src/runtime/imperial/capital/foeAim.js`, pure: `elevation(local, limits)` is the angle up from the mount's level to the target, held inside the gun's limits; `slewTo` steps toward it no faster than the gun's slew. Three tests.
- `capitalFoes.js`'s `kitTurrets` hands each gun's `Barrels` node and its limits (−0.09 to 1.05 rad, the Destroyer's own); `fightDraw.js` lifts them at `FOE_SLEW` as it turns the turret.
- Not seen in a browser or on a graphics card: the GUNS picture request on issue #2900 covers it.
