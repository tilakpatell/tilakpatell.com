/* global window */
// A browser check of a pass through a planet's rings and of what a crash
// throws up that is the place's own, on the universe map (ringScene.js,
// crashFlavour.js). With the dev server up (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/ring-crash-check.mjs [--quality mid|low] [--crash music] [--no-rings]
// 1. Through the sitar planet's strings, a third of the way out: a pass met
//    (ringScene.js's last()), its line on the HUD, and the spray off the hull
//    (crash.js's cards and, from mid, the notes Meshy made).
// 2. Through its gap, two-thirds out: met a quarter as much or less.
// 3. Into a planet at the boost (the music planet unless --crash says): a
//    crash that throws up its own two kinds over the fireball.
// Pictures of each go to OUT, and the draw calls and triangles at rest are
// printed. On a checkout without the ring passes (main before them) steps 1
// and 2 are skipped, so the crash can be shot before and after. Headless
// Chromium draws in software, slowly: a picture is the frame nearest the
// moment asked for.
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const quality = flag('--quality', 'mid');
const crashInto = flag('--crash', 'music');
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('falcon'));
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
const shot = (name) => page.screenshot({ path: `${out}/ring-crash-${name}.png`, timeout: 180000 }).catch((e) => errors.push(`shot ${name}: ${e.message}`));
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 30 })
    .then(() => true)
    .catch(() => false);
// what the crash's pools show: the cards, the glints and each chunk model's
const pools = () =>
  page.evaluate(() => {
    const s = window.__universeDebug.scene;
    const seen = {};
    s.traverse((o) => {
      if (/^crash-(flakes|glints|chunk:)/.test(o.name) && o.visible && o.count > 0) seen[o.name] = o.count;
    });
    return seen;
  });

await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model), 'the map came up');
await page.waitForTimeout(2000);
await page.keyboard.press('w');
await until(() => window.__universeDebug.state.clock > 0.5);
await page.waitForTimeout(2000);
const rest = await page.evaluate(() => ({ calls: window.__universe().calls, triangles: window.__universe().triangles }));
console.log(`at rest: ${rest.calls} draw calls, ${rest.triangles} triangles`);
await shot('0-rest');

// the ship put `gap` off the sitar's ring at u (0 its inner edge … 1 its outer), at rest, its nose
// through it; then the camera given time to come round behind it before W flies it through
const through = (u, gap = 4) =>
  page.evaluate(
    ({ u, gap }) => {
      const d = window.__universeDebug;
      const r = d.rings?.rings().find((x) => x.id === 'music:0');
      if (!r) return null;
      const n = r.normal;
      const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const e = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]];
      const el = Math.hypot(...e);
      const rho = r.inner + u * (r.outer - r.inner);
      const p = r.at.map((a, i) => a + (e[i] / el) * rho + n[i] * gap);
      d.teleport(p[0], p[1], p[2], Math.atan2(n[0], n[2]), Math.asin(-n[1]));
      return { rho, was: d.rings.last()?.clock ?? null };
    },
    { u, gap },
  );

const ringsHere = !args.includes('--no-rings') && (await page.evaluate(() => Boolean(window.__universeDebug.rings)));
if (!ringsHere) console.log('skip the rings: asked to, or no ring passes on this checkout');
else {
  // 1. through the thick of the strings
  const a = await through(0.375);
  ok(Boolean(a), 'the sitar’s ring read where it is drawn');
  await page.waitForTimeout(4000);
  await page.keyboard.down('w');
  const met = await until((was) => (window.__universeDebug.rings.last()?.clock ?? null) !== was, a?.was ?? null, 120000);
  await page.keyboard.up('w');
  const first = await page.evaluate(() => {
    const h = window.__universeDebug.rings.last();
    return h && { id: h.id, band: h.band, f: h.pass.f, u: h.u, note: window.__universeDebug.state.note?.text ?? null };
  });
  ok(met && first?.band === 'music' && first.f > 0.1, `a pass through the strings met (${JSON.stringify(first)})`);
  ok(/sitar/.test(first?.note ?? ''), 'its line on the HUD');
  await shot('1-pass');
  const spray = await pools();
  ok(Boolean(spray['crash-flakes'] || spray['crash-chunk:note']), `the notes off the hull (${JSON.stringify(spray)})`);
  await shot('2-spray');

  // 2. through the gap: met as faintly as it is drawn, or not at all
  await page.waitForTimeout(1500);
  const b = await through(0.64);
  await page.waitForTimeout(4000);
  await page.keyboard.down('w');
  const again = await until((was) => (window.__universeDebug.rings.last()?.clock ?? null) !== was, b?.was ?? null, 15000);
  await page.keyboard.up('w');
  const gap = await page.evaluate(() => window.__universeDebug.rings.last()?.pass.f ?? null);
  ok(!again || gap < first.f / 4, `the gap met faintly (${again ? gap?.toFixed(3) : 'not at all'}, the strings ${first?.f?.toFixed(3)})`);
  await shot('3-gap');
}

// 3. into a planet at the boost: a crash that throws up its own
await page.keyboard.down('w');
await page.keyboard.down('Shift');
ok(await page.evaluate((id) => window.__universeDebug.diveAt(id, 20), crashInto), `${crashInto}: put just off its air at the boost`);
const hit = await until(() => Boolean(window.__universeDebug.state.crash) || !/#\/universe/.test(window.location.hash), null, 120000);
await page.keyboard.up('Shift');
await page.keyboard.up('w');
const crash = await page.evaluate(() => {
  const c = window.__universeDebug.state.crash;
  return c && { id: c.id, flavour: c.flavour ? { solid: c.flavour.solid, glow: c.flavour.glow } : null };
});
ok(hit && crash?.id === crashInto, `${crashInto}: a crash (${JSON.stringify(crash)})`);
if (await until(() => (window.__universeDebug.state.crash?.age ?? 9) >= 0.3, null, 60000)) {
  await shot(`4-${crashInto}-crash`);
  const thrown = await pools();
  console.log(`thrown up: ${JSON.stringify(thrown)}`);
  if (crash?.flavour) ok(Boolean(thrown['crash-flakes'] || Object.keys(thrown).some((k) => k.startsWith('crash-chunk:'))), `${crashInto}: its own debris thrown up`);
  const busy = await page.evaluate(() => ({ calls: window.__universe().calls, triangles: window.__universe().triangles }));
  console.log(`in the crash: ${busy.calls} draw calls, ${busy.triangles} triangles`);
}
if (await until(() => (window.__universeDebug.state.crash?.age ?? 9) >= 1.1, null, 60000)) await shot(`5-${crashInto}-after`);

console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 30).join('\n')}` : 'no errors');
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
