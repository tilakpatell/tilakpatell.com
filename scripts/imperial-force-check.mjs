/* global window, document, requestAnimationFrame */
// The Force in the Star Destroyer's tour, in a browser (src/runtime/imperial/force.js, lib/force/powers.js):
// the hangar opened, the eye stood facing a stack of its loose things, and each power used in turn; a
// picture caught mid-effect, the meter and the power's rest read, and how far each body moved. Fails when a
// push or a slam moves nothing in reach, the meter does not fall by a power's cost, a power that has just
// been used is not resting, or the page throws.
//
//   node scripts/imperial-force-check.mjs [--quality high] [--out lab/imperial-force] [--port 5299] [--size 1280x720] [--wait 900]
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const quality = String(args.quality ?? 'high');
const out = resolve(ROOT, String(args.out ?? 'lab/imperial-force'));
const port = Number(args.port ?? 5299);
// how long the hangar and its loose things may take to come in (seconds): software GL at High wants many minutes
const wait = Number(args.wait ?? 900) * 1000;
const [sw, sh] = String(args.size ?? '1280x720').split('x').map(Number);
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: { width: sw || 1280, height: sh || 720 } });
ctx.setDefaultNavigationTimeout(300000);
await ctx.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  window.__tpNoShaderChecks = true;
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const rows = [];
let failed = false;
const fail = (why) => {
  failed = true;
  console.error(`FAIL ${why}`);
};

// where the eye stands: between the aft stacks, facing the starboard crates
const STAND = { x: 11.6, z: 26.6, yaw: -Math.PI / 2 };
const ORDER = ['push', 'pull', 'grip', 'slam', 'sense', 'throw'];
// a frame in software can take seconds: the check waits in frames, not milliseconds
const frames = (n) => page.evaluate((k) => new Promise((done) => {
  let left = k;
  const next = () => (--left <= 0 ? done() : requestAnimationFrame(next));
  requestAnimationFrame(next);
}), n);

try {
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&view=hangar`, { waitUntil: 'domcontentloaded' });
  const armed = await page
    .waitForFunction(() => window.__imperialTour?.force?.()?.bodies?.length > 0 && !document.querySelector('.imperial-status'), null, { timeout: wait, polling: 500 })
    .then(() => true, () => false);
  if (!armed) throw new Error('the Force never armed in the hangar');
  const stand = () =>
    page.evaluate(({ x, z, yaw }) => {
      const cam = window.__imperialTour.camera();
      cam.rotation.order = 'YXZ';
      cam.position.set(x, 1.7, z);
      cam.rotation.set(-0.12, yaw, 0);
    }, STAND);
  await stand();
  await page.waitForTimeout(2500);
  for (let i = 0; i < ORDER.length; i++) {
    const name = ORDER[i];
    // (the slam and the sense after a breath, so the meter can pay)
    if (name === 'slam' || name === 'sense') await page.waitForTimeout(6000);
    const before = await page.evaluate(() => {
      const f = window.__imperialTour.force();
      return { state: f.state(performance.now() / 1000), at: f.bodies.map((b) => b.pivot.position.toArray()) };
    });
    // (the meter read at once after the use: by the next frames in software it is filling again)
    const [res, spent] = await page.evaluate((n) => {
      const r = window.__imperialTour.power(n);
      return [r, window.__imperialTour.force().state(performance.now() / 1000).meter];
    }, name);
    let flung = null;
    if (name === 'grip') {
      // G again while it holds, before any picture (a picture in software outlasts the hold): thrown
      await frames(1);
      flung = await page.evaluate(() => [window.__imperialTour.force().state(performance.now() / 1000).gripping, window.__imperialTour.power('grip')]);
      await frames(2);
      await page.screenshot({ path: join(out, `grip-throw-${quality}.jpg`), type: 'jpeg', quality: 84 });
      // and a grip held, for its picture, once it has rested
      await page.waitForTimeout(5000);
      await stand();
      await page.evaluate(() => window.__imperialTour.power('grip'));
      await frames(4);
    } else await frames(2);
    const shot = `${name}-${quality}.jpg`;
    await page.screenshot({ path: join(out, shot), type: 'jpeg', quality: 84 });
    await frames(8);
    const after = await page.evaluate(() => {
      const f = window.__imperialTour.force();
      return { state: f.state(performance.now() / 1000), at: f.bodies.map((b) => b.pivot.position.toArray()) };
    });
    const moved = after.at.map((p, k) => Math.hypot(p[0] - before.at[k][0], p[1] - before.at[k][1], p[2] - before.at[k][2]));
    const row = { name, ok: res?.ok ?? false, why: res?.why ?? null, touched: res?.touched ?? [], meter: [Math.round(before.state.meter), Math.round(spent ?? before.state.meter)], rest: after.state.rests?.[name] ?? null, most: Math.round(Math.max(0, ...moved) * 100) / 100, shot, ...(flung ? { held: flung[0], thrown: flung[1]?.ok ?? false } : {}) };
    rows.push(row);
    console.log(JSON.stringify(row));
    if ((name === 'push' || name === 'slam') && row.ok && row.touched.length && row.most < 0.05) fail(`${name} touched ${row.touched.length} and moved none`);
    if (row.ok && name !== 'grip' && !(after.state.rests?.[name] > 0)) fail(`${name} is not resting after its use`);
    if (row.ok && !(row.meter[1] < row.meter[0])) fail(`${name} spent nothing from the meter`);
    if (name === 'throw' && row.why !== 'blade') fail('throw was not refused for want of a blade');
    if (name === 'grip' && row.touched.length && !(row.held && row.thrown)) fail(`the grip did not hold and throw (held ${row.held}, thrown ${row.thrown})`);
    await stand();
  }
  const pushed = rows.find((r) => r.name === 'push');
  if (!pushed?.ok) fail(`push was refused: ${pushed?.why}`);
  else if (!pushed.touched.length) fail('push touched nothing from the stand: the stand or the props have moved');
} catch (err) {
  fail(String(err));
  await page.screenshot({ path: join(out, `failed-${quality}.jpg`), type: 'jpeg', quality: 70 }).catch(() => {});
} finally {
  await writeFile(join(out, `report-${quality}.json`), JSON.stringify({ quality, rows, errors }, null, 2));
  await browser.close();
  await server.close();
}
if (errors.length) fail(`page errors:\n${errors.join('\n')}`);
process.exit(failed ? 1 : 0);
