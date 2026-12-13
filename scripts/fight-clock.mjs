// The fight round the ship against the wall clock, on a fixed clock in Node
// (no browser): a hunters' pack (hunterRules.js's createHunt) flown at a
// ship going straight on at cruise, its frames as the universe map's
// runtime gives them at a frame rate: each frame's time held to the cap
// (MAX_DT, 0.05 s), the ship given the wall clock's (handling.js's catchUp),
// and the fight either on the frame's time (before) or on the ship's clock
// in short steps (handling.js's fightSteps, as the scene runs it: after).
//
//   node scripts/fight-clock.mjs [--seconds 60] [--seeds 12] [--json]
//   node scripts/fight-clock.mjs --cost
//
// --cost: what one step of the fight's rules costs (the hunters' pack of six
// with an ace, a wing of three, and a skirmish of its own out ahead, each
// stepped once, as fightSteps runs them n times on a slow frame), in ms on
// this machine's processor, its middle and its 95th in a hundred: their
// drawing (hunters.js's, skirmishes.js's views) is not in it.
//
// Per wall second, at 60, 20, 15 and 10 frames a second: how far the
// hunters fly (their mean speed), how many shots they fire, and how many a
// wing of two fires at them, each as a share of 60's. Under 20 a second, before, they fall
// behind the wall clock (the frame's time is held to the cap); after, they
// keep up, to STEP.most a frame.

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const SECONDS = Number(opt('seconds', 60));
const SEEDS = Number(opt('seeds', 12));
const JSON_OUT = args.includes('--json');
const MAX_DT = 0.05;

const { createServer } = await import('vite');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const load = (p) => vite.ssrLoadModule(p);
  const { createHunt } = await load('/src/components/universe/hunterRules.js');
  const { createWing } = await load('/src/components/universe/wingRules.js');
  const { SHIP } = await load('/src/components/universe/ship.js');
  const { catchUp, fightSteps } = await load('/src/components/universe/handling.js');
  const seeded = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // one fight at `fps`, the fight's clock `way` ('frame' or 'ship'): per wall second, the hunters' way flown and shots, the wing's way flown
  const run = (fps, way, seed) => {
    const hunt = createHunt({ rand: seeded(seed) });
    const wing = createWing({ rand: seeded(seed + 99) });
    let s = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: SHIP.cruise, vy: 0 };
    hunt.pack('empire', s, { size: 4, ace: false });
    wing.join('xwing', s, 2);
    const wall = 1 / fps;
    const ms = Math.min(MAX_DT, wall) * 1000;
    const k = catchUp(ms, wall * 1000);
    const steps = { n: 1, each: 0 };
    let flown = 0;
    let shots = 0;
    for (let t = 0; t < SECONDS; t += wall) {
      const dt = ms / 1000;
      // (the ship keeps the wall clock, as it does on the map)
      s = { ...s, z: s.z - s.speed * dt * k };
      if (way === 'ship') fightSteps(dt, k, steps);
      else (steps.n = 1), (steps.each = dt);
      for (let i = 0; i < steps.n; i++) {
        const was = hunt.live.map((h) => ({ h, x: h.pos.x, y: h.pos.y, z: h.pos.z }));
        for (const e of hunt.update(steps.each, s)) if (e.type === 'shot') shots += 1;
        for (const w of was) if (w.h.alive) flown += Math.hypot(w.h.pos.x - w.x, w.h.pos.y - w.y, w.h.pos.z - w.z) / Math.max(1, was.length);
        wing.update(steps.each, s, hunt.targets.filter((o) => !o.prey)); // (the scene's: the hunters after you, scene.js's helpFrom)
      }
    }
    return { speed: flown / SECONDS, shots: shots / SECONDS, wing: wing.fired / SECONDS };
  };
  const mean = (fps, way) => {
    const sum = { speed: 0, shots: 0, wing: 0 };
    for (let seed = 1; seed <= SEEDS; seed++) {
      const r = run(fps, way, seed * 7919);
      for (const key in sum) sum[key] += r[key] / SEEDS;
    }
    return sum;
  };
  if (args.includes('--cost')) {
    const { createSkirmish } = await load('/src/components/universe/skirmish.js');
    const times = [];
    for (let seed = 1; seed <= 6; seed++) {
      const hunt = createHunt({ rand: seeded(seed) });
      const wing = createWing({ rand: seeded(seed + 1) });
      const sk = createSkirmish({ rand: seeded(seed + 2) });
      let s = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: SHIP.cruise, vy: 0 };
      hunt.pack('empire', s, { size: 6, ace: true });
      wing.join('xwing', s, 3);
      sk.start({ at: { x: 0, y: 0, z: -60 }, heading: 0.4, faction: 'empire', escort: 'xwing', civil: 'transport' });
      for (let i = 0; i < 1800; i++) {
        s = { ...s, z: s.z - s.speed / 60 };
        const t0 = performance.now();
        hunt.update(1 / 60, s);
        wing.update(1 / 60, s, hunt.targets.filter((o) => !o.prey));
        sk.update(1 / 60, s);
        if (i >= 120) times.push(performance.now() - t0); // (after the first two seconds: warmed)
      }
    }
    times.sort((a, b) => a - b);
    const at = (p) => times[Math.min(times.length - 1, Math.floor(p * times.length))];
    const cost = { calls: times.length, p50Ms: +at(0.5).toFixed(3), p95Ms: +at(0.95).toFixed(3), maxMs: +times[times.length - 1].toFixed(3) };
    console.log(JSON_OUT ? JSON.stringify(cost, null, 2) : `one step of the fight (six hunters and an ace, a wing of three, a skirmish): ${cost.p50Ms} ms middle, ${cost.p95Ms} ms at the 95th, ${cost.maxMs} ms most (${cost.calls} calls)`);
    process.exit(0);
  }
  const out = { seconds: SECONDS, seeds: SEEDS, rows: [] };
  const base = mean(60, 'frame');
  for (const fps of [60, 20, 15, 10]) {
    for (const way of ['frame', 'ship']) {
      const m = fps === 60 && way === 'frame' ? base : mean(fps, way);
      out.rows.push({ fps, clock: way === 'frame' ? 'before' : 'after', hunterSpeed: +m.speed.toFixed(3), shotsPerS: +m.shots.toFixed(3), wingShotsPerS: +m.wing.toFixed(3), speedShare: +(m.speed / base.speed).toFixed(3), shotsShare: +(m.shots / base.shots).toFixed(3), wingShare: +(m.wing / base.wing).toFixed(3) });
    }
  }
  if (JSON_OUT) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(`${SEEDS} fights of ${SECONDS} s each, per wall second, as a share of 60 a second's`);
    for (const r of out.rows) console.log(`${String(r.fps).padStart(3)} fps ${r.clock.padEnd(6)}  hunters ${r.speedShare.toFixed(3)}  shots ${r.shotsShare.toFixed(3)}  wing's shots ${r.wingShare.toFixed(3)}`);
  }
} finally {
  await vite.close();
}
