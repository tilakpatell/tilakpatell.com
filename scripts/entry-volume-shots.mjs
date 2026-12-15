/* global window, document */
// Pictures of the way into a generated planet's air, at chosen moments of the dive: the burn at its
// height, the cloud deck passed through, and the dive held in its cloud while the world is made
// (reentry.js's shell and volume, landing/sceneLanding.js's dive). The page's clock is Playwright's,
// paused as the air takes the ship and stepped a sixtieth of a second a frame, so each picture is of
// the moment named however slowly the software renderer draws. With the dev server up
// (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/entry-volume-shots.mjs [--quality low|mid|high|ultra] [--size 1280x720]
//     [--ship rv] [--at burn:1.0,cloud:1.75,held:3.4] [--tag before] [--speed 5.5] [--kind rock] [--body <id>]
//     [--time 2026-12-15T08:50:00Z]
// Writes <OUT>/<tag>-<quality>-<w>x<h>-<name>.png, and beside each a .json of the moment (the show's numbers,
// the lens on a 24 mm-high frame and the camera's pitch against the ground's level); --probe also shoots
// each without the plasma's skin and without its shell; --hud keeps the page's glass in the picture.
// scripts/entry-volume-sheet.mjs lays them out.
// It fails when the map never came, no body was found, the air never took the ship, or the page threw.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { bodyFinder } from './lib/endless-gas.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const quality = flag('--quality', 'mid');
const [w, h] = flag('--size', '1280x720').split('x').map(Number);
const ship = flag('--ship', 'rv');
const tag = flag('--tag', 'shot');
const speed = Number(flag('--speed', '5.5'));
const kind = flag('--kind', 'rock');
const asked = flag('--body', null); // (a body by its id, E:x,z:system:n: the same one before and after a change)
const moments = flag('--at', 'burn:1.0,cloud:1.75,held:3.4')
  .split(',')
  .map((s) => s.split(':'))
  .map(([name, t]) => ({ name, t: Number(t) }))
  .sort((a, b) => a.t - b.t);
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: { width: w, height: h } });
await ctx.addInitScript((kind) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify(kind));
}, ship);
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
// (the page's clock: now, or the hour asked, so worlds that turn by the wall clock show the same side lit
// to every run of a pair)
const at = flag('--time', null);
await page.clock.install(at ? { time: new Date(at) } : {});
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);

await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model), 'the map came up');
// (the map's own loading, its chart and first light, done: the hooks are made again as it settles)
ok(await until(() => window.__universeDebug?.state?.model && !document.querySelector('.loading-veil:not(.is-done)'), null, 600000), 'the map has loaded');
await page.waitForTimeout(2000);
await page.keyboard.press('w');
await until(() => window.__universeDebug?.state?.clock > 0.5);
await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
ok(await until(() => window.__universeDebug?.expanse?.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000), 'E:1,0 loaded');
const { intoSystem } = bodyFinder({ page, until });
let body = null;
if (asked) {
  // (into the system it is in, as intoSystem goes into one, and wait till it's built)
  const sys = asked.split(':').slice(0, 3).join(':');
  const there = await page.evaluate((id) => {
    const d = window.__universeDebug;
    for (const sec of d.expanse.sectors().values())
      for (const s of sec.systems) if (s.id === id) return (d.teleport(s.at[0], s.at[1] + s.reach * 0.3, s.at[2] + s.reach * 0.8, 0, -0.25), true);
    return false;
  }, sys);
  if (there && (await until((id) => window.__universeDebug.expanse.built().has(id) && window.__universeDebug.landing.pending() === 0, sys, 300000))) body = asked;
}
// (a body whose air burns and clouds: an airless moon would show the dive with nothing to draw)
for (let k = 0; k < 8 && !body; k++) {
  const { found } = await intoSystem(k, kind);
  if (!found) continue;
  const aired = await page.evaluate((kind) => window.__universeDebug.landing.nearest(kind, true), kind);
  if (aired && (kind !== 'rock' || aired.split(':').length === 4)) body = aired;
}
ok(Boolean(body), `a ${kind} with air found (${body}: ${JSON.stringify(body && (await page.evaluate((id) => window.__universeDebug.landing.airOf?.(id) ?? null, body)))})`);
if (body) {
  // (a few seconds for the orbit maps and the ship's model to settle before the dive)
  await page.waitForTimeout(4000);
  ok(await page.evaluate(([id, v]) => window.__universeDebug.landing.diveAt(id, v), [body, speed]), `${body}: put just off its air at ${speed}`);
  // (the clock paused before the press, and stepped a sixtieth of a second a frame from here on)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1500));
  await page.keyboard.down('w');
  let taken = false;
  for (let n = 0; n < 600 && !taken; n++) {
    await page.clock.runFor(17);
    taken = await page.evaluate(() => Boolean(window.__universe().diving));
  }
  await page.keyboard.up('w');
  ok(taken, `${body}: its air takes the ship`);
  if (taken) {
    // (the page's glass hidden, its HUD, lines and cards: the picture alone)
    if (!args.includes('--hud')) await page.addStyleTag({ content: 'body *:not(canvas):not(main):not(main *) { visibility: hidden !important; } main *:not(canvas) { visibility: hidden !important; } canvas { visibility: visible !important; }' });
    // (the page goes on to the flight once its world is made: -1, and the moments left are not shot)
    const tauOf = () => page.evaluate(() => window.__universeDebug?.landing?.state().tau ?? -1);
    for (const m of moments) {
      // a sixtieth of a second a frame till the dive is at the moment asked (the page draws each)
      let tau = await tauOf();
      for (let n = 0; n < 900 && tau >= 0 && tau < m.t; n++) {
        await page.clock.runFor(17);
        tau = await tauOf();
      }
      if (tau < 0) {
        console.log(m.name.padEnd(6), 'not shot: the page went on to the flight first');
        break;
      }
      // (with the lens and the angle the camera has: its focal length on a 24 mm-high frame from its field
      // of view, and its pitch against the ground's level under the ship)
      const s = await page.evaluate(() => {
        const d = window.__universeDebug;
        const st = d.landing.state();
        const c = d.camera;
        const look = c.getWorldDirection(new d.THREE.Vector3());
        const m = d.state.model?.group;
        const at = m ? m.getWorldPosition(new d.THREE.Vector3()) : null;
        // (the planet's middle in the world: the show's holder sits there)
        const holder = d.scene.getObjectByName('landing:entry');
        const mid = holder ? holder.getWorldPosition(new d.THREE.Vector3()) : null;
        const up = at && mid ? at.clone().sub(mid).normalize() : new d.THREE.Vector3(0, 1, 0);
        const lens = 12 / Math.tan((c.fov * Math.PI) / 360);
        const pitch = (Math.asin(Math.max(-1, Math.min(1, look.dot(up)))) * 180) / Math.PI;
        // (what the frame drew: its draw calls and triangles, the show's own among them)
        const info = d.renderer.info.render;
        let showDraws = 0;
        d.scene.getObjectByName('reentry')?.traverseVisible((o) => o.isMesh && o.material && showDraws++);
        return { tau: st.tau, fx: st.fx ?? null, held: st.held, lens: Math.round(lens), pitch: Math.round(pitch), fov: Math.round(c.fov * 10) / 10, draws: info.calls, triangles: info.triangles, showDraws };
      });
      const path = `${out}/${tag}-${quality}-${w}x${h}-${m.name}.png`;
      await page.screenshot({ path, timeout: 120000 });
      if (args.includes('--probe')) {
        const seen = await page.evaluate(() => {
          const d = window.__universeDebug;
          const show = d.scene.getObjectByName('reentry');
          const shell = show?.getObjectByName('entry:shell');
          const flow = shell?.children.find((o) => o.isInstancedMesh)?.material.uniforms.uFlow.value;
          const look = d.camera.getWorldDirection(new d.THREE.Vector3());
          const mats = [];
          d.state.model?.group.traverse((o) => o.isMesh && mats.push({ name: o.name, transparent: o.material.transparent, depthWrite: o.material.depthWrite, layers: o.layers.mask }));
          return { flow: flow?.toArray(), look: look.toArray(), dot: flow ? flow.dot(look) : null, parts: shell?.children.length, mats: mats.slice(0, 12) };
        });
        console.log('probe', JSON.stringify(seen));
        const sky = await page.evaluate(() => {
          const d = window.__universeDebug;
          const far = d.scene.getObjectByName('entry:cloud:far');
          if (!far) return null;
          const u = far.material.uniforms;
          const up = u.uShip.value.clone().normalize();
          const st = d.landing.state();
          return { sun: u.uSun.value.toArray(), up: up.toArray(), day: u.uSun.value.dot(up), lo: u.uLo.value, hi: u.uHi.value, r: u.uShip.value.length(), centre: u.uCentre.value.toArray(), scale: u.uScale.value, id: st.id };
        });
        console.log('sky', JSON.stringify(sky));
        for (const hide of ['skin', 'shell']) {
          await page.evaluate((hide) => {
            const shell = window.__universeDebug.scene.getObjectByName('entry:shell');
            for (const o of shell.children) o.visible = hide === 'skin' ? o.isInstancedMesh : !o.isInstancedMesh;
          }, hide);
          await page.clock.runFor(17);
          await page.screenshot({ path: path.replace('.png', `-no-${hide}.png`), timeout: 120000 });
        }
        await page.evaluate(() => window.__universeDebug.scene.getObjectByName('entry:shell').children.forEach((o) => (o.visible = true)));
      }
      console.log(m.name.padEnd(6), path, JSON.stringify(s));
      writeFileSync(path.replace('.png', '.json'), JSON.stringify({ moment: m.name, quality, size: [w, h], tag, ship, body, ...s }));
    }
  }
}
console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 30).join('\n')}` : 'no errors');
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
