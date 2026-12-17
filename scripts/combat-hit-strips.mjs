// A hit on your ship as the lens tells it, frame by frame, for the combat UI's pictures (lib/feel/film.js,
// the design's §5): against a dev server already up, the universe map at Low, the ship flying, each case set up
// and then the clock stepped (Playwright's own: performance.now, requestAnimationFrame and the timers) so the
// frames after the hit are at the same instants every run.
//
//   node scripts/combat-hit-strips.mjs --url http://127.0.0.1:5188 --label after [--out lab/combat-hit] [--reduced]
//
// Cases: a shields hit (the shields full: the film must not move), a hull hit over the darkest view (out past the
// Core) and over the brightest (facing the home sun from off its heat), and entering critical (the shields under 35 and a hit: the vignette
// draws in). For each, frames at 0, 16, 33, 50, 80, 120 and 200 ms after the hit, and one strip of them,
// `<out>/<label>[-reduced]-<case>.png`, with each frame's mean brightness in `<out>/<label>[-reduced].json`.
// A kill's pause moves no pixel and is held by the tests beside lib/feel; a loss is not here yet.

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
const STEPS = [0, 16, 33, 50, 80, 120, 200];
mkdirSync(out, { recursive: true });

// (opened as the flight checks open it, scripts/lib/flight-open.mjs; motion reduced by the site's own setting)
const { browser, page, errors } = await openUniverse(base, { store: reduced ? { 'tp-motion': '"reduced"' } : null });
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
  await page.clock.runFor(SETTLE);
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
  await page.evaluate(() => window.__universeDebug.hurt(4));
  const frames = [];
  const seen = [];
  let at = 0;
  for (const ms of STEPS) {
    if (ms > at) await page.clock.runFor(ms - at);
    at = ms;
    frames.push((await page.screenshot({ type: 'png' })).toString('base64'));
    seen.push({ ms, mean: await brightness() });
  }
  const after = await page.evaluate(() => ({ shield: window.__universeDebug.state.shield, crash: Boolean(window.__universeDebug.state.crash), state: document.querySelector('.universe-hud')?.getAttribute('data-state') ?? null }));
  report.cases[c.id] = { what: c.what, before, after, frames: seen };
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
  console.log(`ok   ${c.id} (shields ${before.shield} → ${after.shield}, ${after.state ?? '-'}): ${seen.map((s) => `${s.ms}:${s.mean ? s.mean.r + '/' + s.mean.g + '/' + s.mean.b : '-'}`).join(' ')}`);
}
report.errors = errors;
writeFileSync(join(out, `${tag}.json`), JSON.stringify(report, null, 2));
console.log(errors.length ? `FAIL ${errors.length} page errors: ${errors[0]}` : 'ok   no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
