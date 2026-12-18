// Your ship lost, frame by frame, for the combat UI's pictures (lib/feel/loss.js, the design's §5): against a dev
// server already up, the universe map at Low, the ship flying out past the Core in black space and over the brightest
// view, each shot down by the real path (`__universeDebug.hurt` past the last of its shields), and then the clock
// stepped (Playwright's own) so the frames after the loss are at the same instants every run.
//
//   node scripts/combat-loss-strips.mjs --url http://127.0.0.1:5188 --label after [--out lab/combat-loss] [--reduced]
//
// For each case a frame 16 ms before the loss and frames at 0, 16, 33, 80, 150, 300, 600, 1000 and 2000 ms after it,
// one strip of them, `<out>/<label>[-reduced]-<case>.png`, and per frame in `<out>/<label>[-reduced].json`: the
// camera's distance from the wreck, as a multiple of the chase's distance at the moment of loss (the camera's
// distance from the ship in the frame before); the clock's scale over the step (the crash's age gone by over the
// real time gone by); how far the camera turned since the frame before, as the pixels a fixed star moves at
// 1920 × 1080; the HUD's state. Every step asks the map for a frame (`seatAt(null)`), as the hit strips do.

/* global window, document */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const arg = (k, d = null) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const base = arg('--url', 'http://127.0.0.1:5188');
const label = arg('--label', 'now');
const out = arg('--out', 'lab/combat-loss');
const reduced = process.argv.includes('--reduced');
const tag = `${label}${reduced ? '-reduced' : ''}`;
const STEPS = [-16, 0, 16, 33, 80, 150, 300, 600, 1000, 2000];
mkdirSync(out, { recursive: true });

const { browser, page, errors } = await openUniverse(base, { store: reduced ? { 'tp-motion': 'reduced' } : null });
const ctx = page.context();
await page.waitForTimeout(3000);

const SPOT = { dark: [61000, 0, 0], bright: [0, 0, 2500] };
const CASES = [
  { id: 'black', what: 'shot down over black space', spot: 'dark', heading: 0 },
  { id: 'bright', what: 'shot down facing the home sun', spot: 'bright', heading: Math.PI },
];
const SETTLE = 2500;

const tick = async (ms) => {
  await page.evaluate(() => window.__universeDebug.seatAt(null));
  await page.clock.runFor(ms);
};
// the camera, the ship (or the wreck) in the map, the crash's age and the HUD's state
const look = () =>
  page.evaluate(() => {
    const g = window.__universeDebug;
    const c = g.camera;
    const e = c.matrixWorld.elements;
    // (the ship's own model, which is the wreck once it is down, where the map has it)
    const p = g.state.model.group.getWorldPosition(g.camera.position.clone());
    const eye = [e[12], e[13], e[14]];
    return {
      f: [-e[8], -e[9], -e[10]],
      fov: c.fov,
      dist: Math.hypot(eye[0] - p.x, eye[1] - p.y, eye[2] - p.z),
      age: g.state.crash?.age ?? null,
      hold: g.state.crash?.hold ? { from: g.state.crash.hold.from, dist: g.state.crash.hold.dist } : null,
      state: document.querySelector('.universe-hud')?.getAttribute('data-state') ?? null,
      reduced: document.documentElement.dataset.motion === 'reduced',
    };
  });
const pxOf = (a, b, fov) => {
  const d = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return (540 / Math.tan((fov * Math.PI) / 360)) * Math.tan(Math.acos(d));
};
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);

await page.clock.install();
const report = { label, reduced, url: base, steps: STEPS, cases: {} };
for (const c of CASES) {
  await page.evaluate(({ at, heading }) => {
    const g = window.__universeDebug;
    g.state.crash = null;
    g.teleport(at[0], at[1], at[2], heading, 0);
    g.state.shield = 100;
  }, { at: SPOT[c.spot], heading: c.heading });
  for (let t = 0; t < SETTLE; t += 100) await tick(100);
  const frames = [];
  const seen = [];
  let at = STEPS[0];
  let prev = null;
  let chase = null;
  for (const ms of STEPS) {
    if (ms > at) await tick(ms - at);
    else if (ms === STEPS[0]) await tick(16);
    const real = ms - at;
    at = ms;
    if (ms === 0) {
      // shot down from the camera's right: the shields to one, and a hit past them
      await page.evaluate(() => {
        const g = window.__universeDebug;
        const s = g.state.ship;
        const e = g.camera.matrixWorld.elements;
        g.state.shield = 1;
        g.hurt(40, { x: s.x + e[0] * 6, y: s.y + e[1] * 6, z: s.z + e[2] * 6 });
      });
    }
    frames.push((await page.screenshot({ type: 'png' })).toString('base64'));
    const l = await look();
    if (ms === STEPS[0]) chase = l.dist;
    const scale = prev && prev.age != null && l.age != null && real > 0 ? (l.age - prev.age) / (real / 1000) : null;
    seen.push({ ms, dist: r2(l.dist), times: r2(l.dist / chase), scale: r2(scale), turnPx: prev ? r2(pxOf(prev.f, l.f, l.fov)) : 0, age: r2(l.age), state: l.state, hold: l.hold, reduced: l.reduced });
    prev = l;
  }
  report.cases[c.id] = { what: c.what, chase: r2(chase), frames: seen };
  const strip = await ctx.newPage();
  await strip.setViewportSize({ width: 320 * STEPS.length, height: 226 });
  await strip.setContent(
    `<body style="margin:0;background:#111;color:#ddd;font:12px sans-serif;display:flex">${frames
      .map((f, i) => `<div style="width:320px"><img src="data:image/png;base64,${f}" style="width:320px;height:180px;display:block"><div style="padding:4px 6px">${STEPS[i]} ms · ${c.id}${reduced ? ' · reduced' : ''} · ${label}<br>× ${seen[i].times ?? '-'} the chase · clock ${seen[i].scale ?? '-'}</div></div>`)
      .join('')}</body>`,
  );
  await strip.screenshot({ path: join(out, `${tag}-${c.id}.png`) });
  await strip.close();
  console.log(`ok   ${c.id} (chase ${r2(chase)}): ${seen.map((s) => `${s.ms}:×${s.times}/${s.scale ?? '-'}`).join(' ')}`);
}
report.errors = errors;
writeFileSync(join(out, `${tag}.json`), JSON.stringify(report, null, 2));
console.log(errors.length ? `FAIL ${errors.length} page errors: ${errors[0]}` : 'ok   no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
