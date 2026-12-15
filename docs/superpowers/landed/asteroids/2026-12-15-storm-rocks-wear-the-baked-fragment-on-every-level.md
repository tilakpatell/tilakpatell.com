# Storm rocks wear the baked fragment on every level

**Storm rocks wear the baked fragment on every level** (2026-12-15, `claude/asteroids-storm-rocks`). This finishes the hand-over's item 5, `claude/asteroids-storms`'s work in progress, merged onto `main`.

- `src/components/universe/meteors.js`: `STORM_ROCK` (`frag-a`, the belt's stony tone `#898277`). A storm's rocks take the baked generated fragment at the level's rung (`loadHero(..., { far: false })`: 150,000 triangles on Ultra down to 1,200 on Low, no far rung fetched), fitted to the stone's size so a hit lands where it did. Before, they took Meshy's 2,500-triangle `asteroid.glb` above Low and a bare stone on Low. The ice is still Meshy's.
- `src/components/universe/heroRocks.js`: `heroMaterial(hero, { color, still })`, one material for a hero rock: its baked normal and occlusion maps, the airless light, no paint, and no environment fill (`envMapIntensity` 0, as `belt.js`'s `BELT_ENV`). The belt and the storms both use it.
- `scene.js` passes the device's `detail`. `scripts/lib/rock-views.mjs` gains `storm-rock`, one of a storm's biggest rocks held by the ship.
- Tested: `meteors.test.js` (a bolt meets the hero rock at its face), `heroRocks.test.js` (no environment fill).
- The branch's two work-in-progress pictures were dropped: they were side by side and had not been looked at. The storm-rock shots are taken on the owner's GPU: `docs/superpowers/left/universe-space/asteroids-verify-on-the-gpu.md`.
