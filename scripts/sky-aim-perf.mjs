// Time what the aim works through as the nose moves and after a jump, in Node, warmed, on one clock:
//   the sky's stars bright enough to aim at (sky/stars.js's targets: every star of a full book, at the high
//     tier's reach, made again as each answer comes in after a jump and each 500 units flown),
//   the generated systems round the ship (places/around.js's aimStars: 27 sectors, once a second),
//   and the star the nose is on (aim.js's aimFrom over the lot, every flying frame).
//   node scripts/sky-aim-perf.mjs [checkout]
// Pass a checkout to time its revision (its own node_modules), as flight-lattice-perf.mjs does.
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(process.argv[2] ?? '.');
const server = await createServer({ root, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const time = (fn, n) => {
  for (let i = 0; i < Math.min(5, n); i++) fn(i);
  const samples = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    fn(i);
    samples.push(performance.now() - t);
  }
  samples.sort((a, b) => a - b);
  return { median: +samples[samples.length >> 1].toFixed(3), p95: +samples[Math.floor(samples.length * 0.95)].toFixed(3) };
};
try {
  const { fullSector, UNIVERSE, LEAD } = await server.ssrLoadModule('/src/components/expanse/shared/gen.js');
  const { leadJob } = await server.ssrLoadModule('/src/components/expanse/gen/job.js');
  const { SECTOR } = await server.ssrLoadModule('/src/lib/space/address.js');
  const { createStarBook, starReach } = await server.ssrLoadModule('/src/components/universe/sky/stars.js');
  const { aimStars } = await server.ssrLoadModule('/src/components/universe/places/around.js');
  const { aimFrom, aimTargets } = await server.ssrLoadModule('/src/components/universe/aim.js');

  // the ship out in the Expanse, a few sectors east of home, as a jump leaves it
  const C = [3, 0, 1];
  const ship = [C[0] * SECTOR + 1200, 300, C[2] * SECTOR - 900];
  const book = createStarBook({ reach: starReach({ level: 'high' }), most: LEAD });
  book.centre(ship);
  book.take(leadJob({ type: 'lead', key: 'k', universe: UNIVERSE, sectors: book.next(1e6), most: LEAD }).answer);
  const sky = time((i) => book.targets([ship[0] + i * 40, ship[1], ship[2]]), 60);
  const skyList = book.targets(ship).map((t) => ({ ...t, at: [...t.at] }));

  const sectors = new Map();
  for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sectors.set(`E:${C[0] + x},${C[2] + z},${y}`, fullSector(UNIVERSE, C[0] + x, C[2] + z, y));
  const near = time(() => aimStars(sectors, ship, { max: 2000 }), 40);
  const nearList = aimStars(sectors, ship, { max: 2000 });

  const all = [...aimTargets('main', null), ...nearList, ...skyList];
  // (the nose swept round a turn, a frame a step, keeping the one it had as the scene does)
  let keep = null;
  const nose = (i) => {
    const a = i * 0.004;
    return [-Math.sin(a), Math.sin(i * 0.01) * 0.2, -Math.cos(a)];
  };
  const aim = time((i) => (keep = aimFrom(ship, nose(i), all, keep)?.id ?? null), 1500);
  const report = { stars: book.verts, skyTargets: skyList.length, systems: nearList.length, targets: all.length, ms: { skyTargets: sky, aimStars: near, aimFrom: aim } };
  console.log(JSON.stringify(report, null, 2));
} finally {
  await server.close();
}
