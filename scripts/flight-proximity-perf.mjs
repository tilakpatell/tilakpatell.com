// Compare only the ship’s interaction work along a fixed flight through 27 loaded sectors.
// Pass another checkout as the argument to measure that revision with the same probe.
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(process.argv[2] ?? '.');
const server = await createServer({ root, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', logLevel: 'error' });
const percentiles = (values) => {
  values.sort((a, b) => a - b);
  return { p50: values[Math.floor(values.length * 0.5)], p95: values[Math.floor(values.length * 0.95)] };
};
try {
  const { fullSector, UNIVERSE } = await server.ssrLoadModule('/src/components/expanse/shared/gen.js');
  const { createThingPlay } = await server.ssrLoadModule('/src/components/universe/things/index.js');
  const sectors = [];
  for (let z = -1; z <= 1; z++) {
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) sectors.push(fullSector(UNIVERSE, x, y, z));
    }
  }
  const play = createThingPlay({ sectors: () => sectors, pay: () => {}, universe: UNIVERSE });
  const state = { ship: { x: 0, y: 0, z: 0 }, shield: 100, clock: 0 };
  const proximity = [];
  const ordinary = [];
  for (let i = 0; i < 330; i++) {
    state.ship.x = 1000 + i * 4;
    state.ship.z = 1400 - i * 3;
    // Every other sample crosses the quarter-second interval for prompts and nearby hazards.
    const check = i % 2 === 0;
    const start = performance.now();
    play.update(state, check ? 0.26 : 1 / 60, 12345 + i / 60);
    const ms = performance.now() - start;
    if (i >= 30) (check ? proximity : ordinary).push(ms);
  }
  const systems = sectors.flatMap((s) => s.systems);
  console.log(JSON.stringify({ systems: systems.length, planets: systems.reduce((n, s) => n + s.planets.length, 0), proximityMs: percentiles(proximity), ordinaryMs: percentiles(ordinary) }, null, 2));
} finally {
  await server.close();
}
