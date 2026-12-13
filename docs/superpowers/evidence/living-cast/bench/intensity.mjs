// Sim 5b: does director.js's intensity (the Left 4 Dead style breather) ever trip in a fight as sim 2 measures it?
// A fight of `len` s with `kills` kills evenly spaced and `dmg` shield lost evenly spaced, fed to the director as scene.js feeds it (hurt per frame, heat +1 a kill).
import { seeded } from './lib.mjs';
const { createDirector, INTENSITY } = await import(new URL('../../../../../src', import.meta.url).pathname + '/components/universe/director.js');
const { SIDES } = await import(new URL('../../../../../src', import.meta.url).pathname + '/components/universe/sides.js');
for (const [label, len, kills, dmg] of [['Normal lazy+assist (8.4 s, 2.7 kills, 25 lost)', 8.4, 3, 25], ['Normal pursuit+assist (4.2 s, 2.75 kills, 3 lost)', 4.2, 3, 3], ['Outlaw lazy+assist (8.8 s, 3.1 kills, 82 lost)', 8.8, 3, 82], ['Outlaw pursuit+assist (5.4 s, 4.7 kills, 37 lost)', 5.4, 5, 37], ['shot down from full in 10 s, no kills', 10, 0, 100], ['shot down in 3 s', 3, 0, 100]]) {
  const d = createDirector({ rand: seeded(3) });
  let heat = 0, peak = 0; const dt = 1 / 60; const hits = Math.max(1, Math.round(dmg / 13.2));
  const killT = Array.from({ length: kills }, (_, i) => (len * (i + 1)) / kills); const hitT = Array.from({ length: hits }, (_, i) => (len * (i + 0.5)) / hits);
  for (let t = 0; t < len + 1; t += dt) {
    let hurt = 0;
    while (hitT.length && hitT[0] <= t) { hitT.shift(); hurt += dmg / hits; }
    while (killT.length && killT[0] <= t) { killT.shift(); heat += 1; }
    d.update(dt, { side: SIDES.starwars, heat, busy: true, hurt, zone: 'place' });
    peak = Math.max(peak, d.intensity);
  }
  console.log(`${label}: peak intensity ${peak.toFixed(2)} (breather trips above ${INTENSITY.peak})`);
}
