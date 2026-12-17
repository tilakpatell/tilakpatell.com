# Her windows show where she is when you go below

**Her windows show where she is when you go below** (2026-12-17, `claude/capital-map-below`). Taking the lift below from flight on the universe map, the Star Destroyer’s windows and sunlight now show where she is on the map, in place of the tour’s standing orbit.

- **Files.** `src/components/universe/ships/whereSheIs.js` (new, tested: `outsideHere`, `trueSine`, `LEAST`); `scene.js` sets the outside (`src/runtime/imperial/outsideState.js`’s `setOutside`) as the lift is taken, from her pose, the sun and the map’s worlds at their live places; `aboard/ShipLift.jsx` lets it go on leaving.
- **What it does.** The sun’s way and the world biggest in her sky are turned into her own frame (bow −z, starboard +x, up +y: her heading, pitch and bank undone). The world’s angular size is its true one, the map’s law undone ([the decision](../../../decisions/2026-12-17-the-windows-take-a-worlds-true-size-from-the-maps-law.md)); its colours are taken as the tour’s windows take a world’s (`outsideOf`’s). Under about a ninth of a degree across, open space.
- **Tests.** `ships/whereSheIs.test.js`, 8 cases (her frame, her heading and pitch, from where she is, the law, the biggest world, the colours, open space, no place).
