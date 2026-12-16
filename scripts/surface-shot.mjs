/* global window, document, requestAnimationFrame */
// Pictures of a galaxy world from where you choose to stand (the
// checkpoints' before/after shots of the planets overhaul): each view is a
// thing to look at, how far off to stand and from which side (degrees,
// 0 = from +z), the player teleported there facing it, the world given a
// few seconds to settle. Through the dev server (npx vite --port 5188).
//
//   OUT=lab/shots node scripts/surface-shot.mjs <world> <x,z,dist,deg[,label[,pitch]]> …
//                  (pitch: the camera's, the scene's CAM.pitch range, below 0
//                  to look up at something tall)
//   QUALITY=low …  (the device tier)
//   PHASE_WAIT=600000 …  (ms to wait for the landing: a level pack under
//                  software rendering takes minutes)
//   ZONE=<id> …    (inside a zone: its id, the views then in the room's own
//                  frame, through the dev hook __surfaceDo('zone', id))
//   LOAD_WAIT=<ms> …  (how long a heavy world may take to load: 180000 by default)
//   ROUTE_QUERY=<k=v&…> … (the route's own query, after the hash: district=base)
//   LEVEL_WAIT=<ms> … (how long a game level may take to stream in round a view)
//   QUERY=<k=v&…> …  (more of the page's query: gamelight=off, the site's
//                  own light, for a before shot)
//   WEATHER=<state> …  (clear, dusk, overcast, storm: the level's weather,
//                  where the game lights the world, at once)
//   HASH=<#/route> …  (another page on the same engine: #/c-137/gazorpazorp,
//                  a Rick and Morty planet's site, RmSurface)
//   VIEW=<w>x<h> …  (the page's size: 1280x720 unless said)
//   SHIP=<crew> …   (the ship you come down in: xwing unless said; destroyer holds overhead)
//   MOVE_WAIT=<ms> … (how long the free roam's ground may take to move round
//                  a view far out, and the living ground to grow in round it)
//   AT=<ms since 1970> …  (the instant the clock is held at: a site whose weather
//                  is the forecast's, a Rick and Morty planet, shows that second's)
// The clock is held and the random numbers seeded as galaxy-check does, so
// two runs see the same.

import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { mkdirSync } from 'node:fs';

const [world, ...views] = process.argv.slice(2);
const out = process.env.OUT ?? '.';
const quality = process.env.QUALITY ?? 'high';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const chrome = findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'; // (CHROME, else the one Playwright keeps here: scripts/lib/chromium.mjs)
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// (VIEW=640x360: a smaller page, as galaxy-check takes it: a software GL's frame is a quarter the time)
const asked = /^(\d+)x(\d+)$/.exec(process.env.VIEW ?? '');
const ctx = await browser.newContext({ viewport: asked ? { width: +asked[1], height: +asked[2] } : { width: 1280, height: 720 } });
await ctx.addInitScript(([ship, at]) => {
  localStorage.setItem('tp-intro', '1');
  localStorage.setItem('tp-start', '"universe"');
  localStorage.setItem('tp-universe-ship', JSON.stringify(ship)); // (SHIP=destroyer …: the ship you come down in; the X-wing unless said)
  localStorage.setItem('tp-galaxy-panel', '"tucked"');
  sessionStorage.setItem('tp-galaxy-intro', '1');
  localStorage.setItem('tp-worlds', JSON.stringify('load')); // (the 3D, without the gate's asking)
  localStorage.setItem('tp-software', JSON.stringify('on')); // (past the Star Wars worlds' GPU gate, lib/fit: a software GL is the point here)
  const held = at ?? Date.UTC(2026, 9, 5, 12);
  Date.now = () => held;
  let seed = 7;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}, [process.env.SHIP ?? 'xwing', process.env.AT ? Number(process.env.AT) : null]);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${base}/?quality=${quality}${process.env.QUERY ? `&${process.env.QUERY}` : ''}${process.env.HASH ?? `#/galaxy/${world}/surface`}${process.env.ROUTE_QUERY ? `?${process.env.ROUTE_QUERY}` : ''}`);
// (the loading veil's tuning can hold for ever under a software GL: its "Go
// in anyway", pressed once it's offered, as a visitor would)
const landBy = Date.now() + Number(process.env.PHASE_WAIT ?? process.env.LOAD_WAIT ?? 180000);
while (!(await page.evaluate(() => Boolean(window.__surface?.()?.phase)))) {
  if (Date.now() > landBy) throw new Error('the world never came down (PHASE_WAIT)');
  const go = page.getByText('Go in anyway');
  if (await go.isVisible().catch(() => false)) await go.click().catch(() => {});
  await page.waitForTimeout(2000);
}
await page.waitForTimeout(4000);
// (past the landing: out of the ship and walking)
await page.evaluate(() => window.__surfaceDo('advance', 40));
await page.waitForTimeout(3000);
// (still landing: on a world with a long way down, more of it)
for (let i = 0; i < 4 && (await page.evaluate(() => window.__surface?.()?.phase)) !== 'walk'; i++) {
  await page.evaluate(() => window.__surfaceDo('advance', 30));
  await page.waitForTimeout(2000);
}
console.log('phase', await page.evaluate(() => window.__surface?.()?.phase));
// (nothing held back by the frame guard: in software GL it readies about a
// shader a frame, and a level pack's materials would still be waiting when
// the shot is taken; lib/three/frameGuard's holdNone)
await page.evaluate(() => window.__tpGuardOff?.());
// (the floor's light baked, if the world has one: a shot before it lands is
// the world without its shadows; one with no ground runs out the clock)
await page.waitForFunction(() => Boolean(window.__surfaceScene?.api?.ground?.stats?.baked), null, { timeout: Number(process.env.BAKE_WAIT ?? 150000), polling: 1000 }).catch(() => {});
// (the loading veil gone: its shader tuning can outlast the bake when the
// machine is busy, and a shot through it is of the veil)
const unveiled = () => page.waitForFunction(() => !document.querySelector('.loading-veil-card'), null, { timeout: Number(process.env.VEIL_WAIT ?? 300000), polling: 1000 }).catch(() => console.log('  (the loading veil still up: shot as it stands)'));
await unveiled();
if (process.env.WEATHER) console.log('weather', JSON.stringify(await page.evaluate((w) => window.__surfaceDo('weather', w, 0), process.env.WEATHER)));
const zone = process.env.ZONE ?? null;
let origin = [0, 0];
if (zone) {
  origin = await page.evaluate((id) => {
    window.__surfaceDo('zone', id);
    const z = window.__surface().zoneOrigin ?? [0, 0, 0];
    return [z[0], z[2]];
  }, zone);
  await page.waitForTimeout(4000);
}
for (const v of views) {
  const [x0, z0, dist = 40, deg = 0, label, pitch] = v.split(',');
  const x = Number(x0) + origin[0];
  const z = Number(z0) + origin[1];
  const a = (Number(deg) * Math.PI) / 180;
  const sx = x + Math.sin(a) * Number(dist);
  const sz = z + Math.cos(a) * Number(dist);
  const yaw = Math.atan2(x - sx, z - sz);
  await page.evaluate(([sx, sz, yaw, pitch]) => window.__surfaceDo('teleport', sx, sz, yaw, null, pitch), [sx, sz, yaw, pitch == null || pitch === '' ? null : Number(pitch)]);
  await page.waitForTimeout(7000);
  // (in the free roam, far out: the ground moved round the new spot at once,
  // as it would over a second at a GPU's frame rate, then MOVE_WAIT ms at most)
  if (await page.evaluate(() => Boolean(window.__surfaceScene?.roam?.()))) console.log('  roam', JSON.stringify(await page.evaluate(() => window.__surfaceDo('roamNow'))));
  await page.waitForFunction(() => !window.__surfaceScene?.roam?.()?.moving, null, { timeout: Number(process.env.MOVE_WAIT ?? 300000), polling: 1000 }).catch(() => console.log('  (the ground still moving: shot as it stands)'));
  // (and the living ground grown in round the new spot)
  await page.waitForFunction(() => !(window.__surfaceScene?.living?.()?.queued > 0), null, { timeout: Number(process.env.MOVE_WAIT ?? 300000), polling: 1000 }).catch(() => console.log('  (the living ground still growing: shot as it stands)'));
  // (on a game level: its cells round the new spot streamed in, LEVEL_WAIT ms at most)
  await page.waitForFunction(() => window.__surfaceScene?.level?.()?.ready !== false, null, { timeout: Number(process.env.LEVEL_WAIT ?? 600000) }).catch(() => console.log('  (the level still streaming: shot as it stands)'));
  await unveiled();
  const file = `${out}/${world}-${zone ? `${zone}-` : ''}${label ?? `${x0}_${z0}_${deg}`}-${quality}.png`;
  await page.screenshot({ path: file, timeout: 180000 });
  console.log(file);
  // (the frame's draws and triangles, as galaxy-check reads them, and the living ground's tiles)
  const frame = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const i = window.__surfaceScene?.renderer?.info?.render;
    r({ calls: i?.drawCalls ?? i?.calls, tris: i?.triangles, air: window.__surfaceDo?.('air') ?? null, living: window.__surfaceScene?.living?.() ?? null, roam: window.__surfaceScene?.roam?.() ?? null });
  }))));
  console.log('  frame', JSON.stringify(frame));
}
if (errors.length) console.log('errors:', errors.slice(0, 3).join(' | '));
await browser.close();
