// How many of the main belt's rocks near the ship change, shown or hidden, as the rock block steps a tile.
// node scripts/belt-pop-count.mjs → JSON: per radius, rocks that flip at one step, with the ship at the belt's fullest
import { resolve } from 'node:path';
import { createServer } from 'vite';

const server = await createServer({ root: resolve('.'), server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { tileRocks, MAIN_TILE, shownAt } = await server.ssrLoadModule('/src/components/universe/mainBeltDraw.js');
  const { densityField } = await server.ssrLoadModule('/src/components/universe/mainBelt.js');
  const { SOLAR_BODIES, SOLAR_MINOR } = await server.ssrLoadModule('/src/components/universe/solarSystem.js');
  const { SUN } = await server.ssrLoadModule('/src/components/universe/layout.js');
  const jupiterAt = SOLAR_BODIES.find((b) => b.id === 'jupiter').at;
  const density = densityField({ samples: 60000, jupiterAt, sunAt: SUN.at });
  const rocks = tileRocks();
  const S = MAIN_TILE.size;
  const ceres = SOLAR_MINOR.find((b) => b.id === 'ceres').at;
  // (the ship just short of a block step along x, near Ceres)
  const corner0 = ceres.map((v) => Math.round(v / S) * S);
  const shown = (corner, o) => (shownAt ? shownAt(o, corner, density) : o.u < density.at(corner[0] + o.x, corner[1] + o.y, corner[2] + o.z));
  const world = (corner, o) => [corner[0] + o.x, corner[1] + o.y, corner[2] + o.z];
  const ship = [corner0[0] + S / 2, corner0[1], corner0[2]];
  const corner1 = [corner0[0] + S, corner0[1], corner0[2]];
  const key = (p) => p.map((v) => Math.round(v)).join(',');
  const before = new Map(rocks.map((o) => [key(world(corner0, o)), shown(corner0, o)]));
  const out = {};
  for (const R of [1000, 2000, 4000]) {
    let flips = 0, near = 0, shownNear = 0;
    for (const o of rocks) {
      const p = world(corner1, o);
      if (Math.hypot(p[0] - ship[0], p[1] - ship[1], p[2] - ship[2]) > R) continue;
      const b = before.get(key(p));
      if (b === undefined) continue;
      near++;
      const a = shown(corner1, o);
      if (a) shownNear++;
      if (a !== b) flips++;
    }
    out[`within ${R}`] = { rocks: near, shownAfter: shownNear, flippedAtStep: flips };
  }
  console.log(JSON.stringify({ ceres, densityAtShip: density.at(...ship), ...out }, null, 1));
} finally {
  await server.close();
}
