// A hit on your ship as the lens tells it, frame by frame, for the combat UI's pictures (lib/feel/film.js,
// the design's §5): against a dev server already up, the universe map at Low, the ship flying, each case set up
// and then the clock stepped (Playwright's own: performance.now, requestAnimationFrame and the timers) so the
// frames after the hit are at the same instants every run.
//
//   node scripts/combat-hit-strips.mjs --url http://127.0.0.1:5188 --label after [--out lab/combat-hit] [--reduced]
//
// Cases: a shields hit (the shields full: the film must not move), a hull hit over the darkest view (out past the
// Core) and over the brightest (facing the home sun from off its heat), and entering critical (the shields under 35 and a hit: the vignette
// draws in). For each, a frame 16 ms before the hit and frames at 0, 16, 33, 50, 80, 120 and 200 ms after it, and
// one strip of them, `<out>/<label>[-reduced]-<case>.png`, with each frame's mean brightness in
// `<out>/<label>[-reduced].json`. The hit comes from the camera's right (`__universeDebug.hurt`'s `from`), so it
// kicks; the kick is measured as the camera's turn from the frame before the hit, and given as the pixels a fixed
// star moves at 1920 × 1080 through the scene's own lens (its field of view).
// The map draws only when something wakes it, so every step asks it for a frame (`seatAt(null)`, which leaves the
// seat as it is and calls the scene's invalidate), as flight does every frame; without that the first frame after
// a case is set up was the last one drawn before it (another view).
// A kill's pause moves no pixel and is held by the tests beside lib/feel; a loss is not here yet.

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
const out = arg('--out', 'lab/combat-hit');
const reduced = process.argv.includes('--reduced');
const tag = `${label}${reduced ? '-reduced' : ''}`;
const STEPS = [-16, 0, 16, 33, 50, 80, 120, 200];
mkdirSync(out, { recursive: true });

// (opened as the flight checks open it, scripts/lib/flight-open.mjs; motion reduced by the site's own setting)
const { browser, page, errors } = await openUniverse(base, { store: reduced ? { 'tp-motion': 'reduced' } : null });
const ctx = page.context();
await page.waitForTimeout(3000); // (the first frames' loads settle)

// each case: how to set it up (in the page), then the hit
// (`heading`: 'dark' or 'bright', the darkest or the brightest of eight headings, measured before the cases run)
const CASES = [
  { id: 'shields', what: 'a shields hit, the shields full', heading: 'dark', shield: 100 },
  { id: 'hull-black', what: 'a hull hit, over the darkest view', heading: 'dark', shield: 30 },
  { id: 'hull-bright', what: 'a hull hit, over the brightest view', heading: 'bright', shield: 30 },
  { id: 'critical', what: 'entering critical: the shields under 35, a hit', heading: 'dark', shield: 20 },
];
const SETTLE = 2500; // ms of the stepped clock after a case is set up: the chase camera eased in, the last answer gone

const brightness = async () =>
  page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) return null;
    const t = document.createElement('canvas');
    t.width = 64;
    t.height = 36;
    const g = t.getContext('2d');
    g.drawImage(c, 0, 0, 64, 36);
    const d = g.getImageData(0, 0, 64, 36).data;
    let r = 0;
    let gr = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) (r += d[i]), (gr += d[i + 1]), (b += d[i + 2]);
    const n = d.length / 4;
    return { r: +(r / n).toFixed(1), g: +(gr / n).toFixed(1), b: +(b / n).toFixed(1) };
  });

const report = { label, reduced, url: base, steps: STEPS, cases: {} };
// (a step of the clock with a frame asked for, as flight has every frame)
const tick = async (ms) => {
  await page.evaluate(() => window.__universeDebug.seatAt(null));
  await page.clock.runFor(ms);
};
// the camera's way ahead and its lens, to measure the kick by
const lens = () =>
  page.evaluate(() => {
    const g = window.__universeDebug;
    const c = g.camera;
    const e = c.matrixWorld.elements;
    const s = g.state.ship;
    const r = (v) => Math.round((v ?? 0) * 10000) / 10000;
    return { f: [-e[8], -e[9], -e[10]], fov: c.fov, ship: [r(s.heading), r(s.pitch), r(s.bank)], reduced: document.documentElement.dataset.motion === 'reduced' };
  });
// a turn of the camera as the pixels a fixed star moves at 1920 × 1080 (a star at the middle: f·tan θ)
const pxOf = (a, b, fov) => {
  const d = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return (540 / Math.tan((fov * Math.PI) / 360)) * Math.tan(Math.acos(d));
};
await page.clock.install();
// (where each view is: out past the Core in black space, as scripts/market-check.mjs goes; and off the home sun, far
// enough that its heat takes nothing from the shields, which it does where the map starts)
const SPOT = { dark: [61000, 0, 0], bright: [0, 0, 2500] };
const face = async (spot, heading, shield) => {
  await page.evaluate(({ at, heading, shield }) => {
    const g = window.__universeDebug;
    g.state.crash = null;
    g.teleport(at[0], at[1], at[2], heading, 0);
    g.state.shield = shield;
  }, { at: SPOT[spot], heading, shield });
  for (let t = 0; t < SETTLE; t += 100) await tick(100);
};
// the darkest heading at the dark spot and the brightest at the bright one, of eight each
const views = [];
const HEADING = {};
for (const spot of ['dark', 'bright']) {
  const seen = [];
  for (let i = 0; i < 8; i++) {
    await face(spot, (i / 8) * Math.PI * 2, 100);
    const m = await brightness();
    seen.push({ spot, heading: +((i / 8) * Math.PI * 2).toFixed(3), mean: m ? m.r + m.g + m.b : 0 });
  }
  seen.sort((a, b) => a.mean - b.mean);
  HEADING[spot] = spot === 'dark' ? seen[0].heading : seen[seen.length - 1].heading;
  views.push(...seen);
}
report.views = views;
for (const c of CASES) {
  await face(c.heading, HEADING[c.heading], c.shield);
  const before = await page.evaluate(() => ({ shield: window.__universeDebug.state.shield, crash: Boolean(window.__universeDebug.state.crash) }));
  if (before.crash || !(before.shield > 0)) errors.push(`${c.id}: the ship was not whole before the hit (${JSON.stringify(before)})`);
  const frames = [];
  const seen = [];
  let at = STEPS[0];
  let was = null;
  for (const ms of STEPS) {
    if (ms > at) await tick(ms - at);
    else if (ms === STEPS[0]) await tick(16);
    at = ms;
    if (ms === 0) {
      // the hit, from the camera's right: its point in the map, beside the ship
      await page.evaluate(() => {
        const g = window.__universeDebug;
        const s = g.state.ship;
        const e = g.camera.matrixWorld.elements;
        g.hurt(4, null, { x: s.x + e[0] * 6, y: s.y + e[1] * 6, z: s.z + e[2] * 6 });
      });
    }
    frames.push((await page.screenshot({ type: 'png' })).toString('base64'));
    const l = await lens();
    was ??= l;
    seen.push({ ms, mean: await brightness(), kickPx: +pxOf(was.f, l.f, l.fov).toFixed(2), fov: +l.fov.toFixed(2), ship: l.ship, reduced: l.reduced });
  }
  const after = await page.evaluate(() => ({ shield: window.__universeDebug.state.shield, crash: Boolean(window.__universeDebug.state.crash), state: document.querySelector('.universe-hud')?.getAttribute('data-state') ?? null }));
  const kickPx = Math.max(...seen.map((f) => f.kickPx));
  report.cases[c.id] = { what: c.what, before, after, kickPx, frames: seen };
  // the strip: the frames side by side, each under its time
  const strip = await ctx.newPage();
  await strip.setViewportSize({ width: 320 * STEPS.length, height: 210 });
  await strip.setContent(
    `<body style="margin:0;background:#111;color:#ddd;font:12px sans-serif;display:flex">${frames
      .map((f, i) => `<div style="width:320px"><img src="data:image/png;base64,${f}" style="width:320px;height:180px;display:block"><div style="padding:6px">${STEPS[i]} ms · ${c.id}${reduced ? ' · reduced' : ''} · ${label}</div></div>`)
      .join('')}</body>`,
  );
  await strip.screenshot({ path: join(out, `${tag}-${c.id}.png`) });
  await strip.close();
  console.log(`ok   ${c.id} (shields ${before.shield} → ${after.shield}, ${after.state ?? '-'}, the kick at its most ${kickPx.toFixed(2)} px): ${seen.map((s) => `${s.ms}:${s.mean ? s.mean.r + '/' + s.mean.g + '/' + s.mean.b : '-'}`).join(' ')}`);
}
report.errors = errors;
writeFileSync(join(out, `${tag}.json`), JSON.stringify(report, null, 2));
console.log(errors.length ? `FAIL ${errors.length} page errors: ${errors[0]}` : 'ok   no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
