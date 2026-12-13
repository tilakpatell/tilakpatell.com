// Sim 5: what the director (director.js) sends, and when. Its own update() run at 10 Hz for 30 minutes a seed, with the Star Wars side,
// at a place (the home system) and in the void, on each difficulty's pace. A hostile pick is "busy" for FIGHT seconds (sim 2's measured fight), a kill adds heat as scene.js does (+1 a kill, heat falls 1 per 45 s).
import { seeded, mean, fmt, diffjs } from './lib.mjs';
const R = new URL('../../../../../src', import.meta.url).pathname + '/components/universe';
const { createDirector, EVENTS, withWhere, PACE, INTENSITY, ARRIVAL } = await import(`${R}/director.js`);
const { SIDES } = await import(`${R}/sides.js`);
const HOSTILE = new Set(Object.entries(EVENTS).filter(([, e]) => e.heat > 0).map(([k]) => k));
function run({ seed, level, zone, minutes = 30, fight = 8, kills = 2.7, side = 'starwars', travelling = false }) {
  const rand = seeded(seed);
  const d = createDirector({ rand });
  const sd = withWhere(SIDES[side], { sun: true, near: [] });
  let heat = 0, busyUntil = -1, t = 0; const picks = []; let pendingKills = 0, killAt = [];
  const dt = 0.1;
  for (; t < minutes * 60; t += dt) {
    heat = Math.max(0, heat - dt / 45);
    while (killAt.length && killAt[0] <= t) { killAt.shift(); heat += 1; }
    const id = d.update(dt, { side: sd, heat, busy: t < busyUntil, travelling, calm: false, zone, pace: diffjs.DIFFICULTY[level].pace, big: t < busyUntil });
    if (id) {
      picks.push({ id, t });
      if (HOSTILE.has(id)) { busyUntil = t + fight; for (let k = 0; k < Math.round(kills); k++) killAt.push(t + fight * ((k + 1) / Math.round(kills))); }
    }
  }
  return picks;
}
console.log(`PACE first ${PACE.first} gap ${PACE.gap}; INTENSITY ${JSON.stringify(INTENSITY)}; hostile events (heat > 0): ${[...HOSTILE].join(', ')}`);
for (const level of ['normal', 'hard', 'outlaw']) for (const zone of ['place', 'void']) {
  const all = []; const firsts = []; const gaps = []; const hgaps = []; const counts = {}; let hostile = 0, total = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const p = run({ seed, level, zone });
    if (p.length) firsts.push(p[0].t);
    for (let i = 1; i < p.length; i++) gaps.push(p[i].t - p[i - 1].t);
    const h = p.filter((x) => HOSTILE.has(x.id));
    for (let i = 1; i < h.length; i++) hgaps.push(h[i].t - h[i - 1].t);
    hostile += h.length; total += p.length;
    for (const x of p) counts[x.id] = (counts[x.id] ?? 0) + 1;
  }
  const mix = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / total).toFixed(0)}%`).join(', ');
  console.log(JSON.stringify({ level, zone, 'first event at s': fmt(firsts, 0), 'gap between events s': fmt(gaps, 0), 'events/10 min': (total / 40 / 3).toFixed(1), 'hostile/10 min': (hostile / 40 / 3).toFixed(1), 'gap between hostile s': fmt(hgaps, 0), 'seconds fighting per 10 min (8 s a fight)': ((hostile / 40 / 3) * 8).toFixed(0), mix }));
}
