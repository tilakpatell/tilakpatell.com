# The first Death Star's trench is the one the ship flies

**The first Death Star's trench is the one the ship flies** (2026-12-16, `claude/deathstar-trench-run`). At Yavin, three trenches disagreed. His hull modelled one 0.43 units wide and 0.25 deep on the galaxy's station of 34. The ship's solid (`trenchBand`) let the pilot down a band 1.08 wide to 2.02 under the hull. The trench run's model (`universe/trench.js`, 1.68 wide, 2.47 deep) was loaded by `galaxy/world.js`, but nothing called its `near()`, so every section stayed hidden, and a pilot who dived in flew inside the hull's mesh.

The trench run's model is the one kept, at the scale the solid and the trench run already share, because the band and the model already fit each other and the pilot flies it. His hull is cut to it instead:
- On every level, `galaxy/deathStarLook.js`'s `reshapeTrench` moves his rims, walls and floor out and down to the trench run's channel, 2% wider and 3% deeper so its sections cover his walls up close. His walls then stand for them further off, carrying the panels and lit windows from #2884, now on every level.
- `world.js` calls `near` each frame (main’s 561ae3b14, landed beside this), and so does its twin, `nodes/worldParts.js`, now, so the sections stream in within 110 units of the camera (75 on a small screen).
- `universe/ship.js` holds a ship down in a trench at its walls and no longer lifts it through them (`TRENCH_WALL`, tested; on the universe map's trench too).

#2884's Ultra-only deepening to 0.46 is replaced: the flyable trench is on every level, so the drawn one is too. Cost, every level alike:
- His hull: no triangle or draw more.
- The trench run's sections near the camera: in the preview, 155,000 to 335,000 triangles and 7 to 20 draws more (the sections' own, as `trench.js` has always drawn them on the universe map), only while the camera is within 110 units of the trench.

Pictures: `node scripts/deathstar-look-shots.mjs` (the `dive` view is the trench as flown).
