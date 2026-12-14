/* global window, document, requestAnimationFrame */
// What stands on a generated planet's ground, shot in a browser against a dev
// server already up: its trees, rocks and ice from low flight and on foot.
//
//   node scripts/flight-ground-life-shot.mjs --out <dir> [--label before] [--quality ultra|high|mid|low]
//     [--worlds e:1,0:0:1,e:1,0:0:4,e:1,0:0:6] [--port 5188] [--size 1280x720] [--at x,z]
//
// Each world gives two pictures, `<label>-<quality>-<world>-flight.png` (the
// ship held 38 m up, 190 m short of the nearest tree, or rock where the
// world has none) and `…-foot.png` (landed, the pilot 26 m from it), and a
// line of what was drawn: the ground's stats, each kit pool's instances a
// level and the meshes and triangles the scene hands the renderer. The
// container draws in software, so its frame times are not a graphics chip's:
// the counts are the numbers to compare.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const out = resolve(String(flag('out', 'ground-life-shots')));
const label = String(flag('label', 'shot'));
const quality = String(flag('quality', 'high'));
const worlds = String(flag('worlds', 'e:1,0:0:1,e:1,0:0:4,e:1,0:0:6')).split(/,(?=e:)/);
const port = String(flag('port', '5188'));
const at = flag('at') ? String(flag('at')).split(',').map(Number) : null;
const [width, height] = String(flag('size', '1280x720')).split('x').map(Number);
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const report = [];
let failed = 0;
for (const world of worlds) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const saved = { 'tp-intro': 1, 'tp-start': 'classic', 'tp-worlds': 'load', 'tp-software': 'on', 'tp-tour': 'skipped', 'tp-universe-online': 'off', 'tp-universe-ship': 'xwing' };
    for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, JSON.stringify(value));
    sessionStorage.setItem('tp-gl-anyway', 'true');
  });
  const wait = (fn, arg, timeout = 600000) => page.waitForFunction(fn, arg, { timeout, polling: 250 });
  const name = `${label}-${quality}-${world.replace(/[^a-z0-9]+/gi, '_')}`;
  try {
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}&gpu=webgl#/fly/${world}`, { waitUntil: 'commit', timeout: 120000 });
    await wait(() => !!window.__FLIGHT__?.ship);
    // (the cover over the way in has gone: what is shot is the flight)
    await wait(() => !document.querySelector('.way-cover'));
    // (the ground streamed in round the ship, as far as it will in the time)
    const streamed = (ms) => wait(() => {
      const st = window.__FLIGHT__.stats();
      return Number.isFinite(window.__FLIGHT__.groundUnder()) && st.pending === 0 && st.flying === 0 && st.stale === 0;
    }, null, ms).catch(() => {});
    const frames = async (ms) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done())));
        await page.waitForTimeout(250);
      }
    };
    const hold = (dx, dz, up) => page.evaluate(([x, z, h]) => {
      const f = window.__FLIGHT__;
      const at = window.__SHOT_AT__ ?? { x: f.ship.x, z: f.ship.z };
      f.ship = { ...f.ship, x: at.x + x, z: at.z + z, yaw: 0, pitch: 0, roll: 0, speed: 0, vy: 0 };
      const y = f.groundUnder();
      if (Number.isFinite(y)) f.ship = { ...f.ship, y: y + h };
    }, [dx, dz, up]);
    await hold(0, 0, 60);
    await streamed(240000);
    // The thing to look at: the nearest of whatever the kit stands most of
    // (a wood's trees before its rocks), read off the pools' own instances.
    const subject = await page.evaluate((forced) => {
      const f = window.__FLIGHT__;
      const low = /Rock|Plant|Fern|Grass|Clover|Bush|Flower/;
      const pools = [];
      f.scene.traverse((o) => {
        if (!o.name?.startsWith('kit:')) return;
        let n = 0;
        const spots = [];
        for (const m of o.children) {
          if (!m.isInstancedMesh || !/:0$/.test(m.name)) continue;
          n += m.count;
          for (let i = 0; i < m.count; i++) spots.push([m.instanceMatrix.array[i * 16 + 12], m.instanceMatrix.array[i * 16 + 14]]);
        }
        if (n) pools.push({ name: o.name.slice(4), n, spots, tree: !low.test(o.name) });
      });
      const trees = pools.filter((q) => q.tree);
      const from = trees.length ? trees : pools;
      let best = null;
      for (const q of from) for (const [x, z] of q.spots) {
        const d = Math.hypot(x - f.ship.x, z - f.ship.z);
        // (not under the ship: a little way off, with its neighbours round it)
        if (d > 120 && (!best || d < best.d)) best = { x, z, d, name: q.name };
      }
      // (--at x,z: the same place as another run's, so a before and an after share a pose)
      if (forced) best = { x: forced[0], z: forced[1], d: Math.hypot(forced[0] - f.ship.x, forced[1] - f.ship.z), name: 'given' };
      window.__SHOT_AT__ = best ? { x: best.x, z: best.z } : null;
      return best && { name: best.name, x: best.x, z: best.z, d: Math.round(best.d), pools: pools.map((q) => `${q.name}:${q.n}`) };
    }, at);
    await hold(0, 190, 38);
    await streamed(240000);
    await hold(0, 190, 38);
    await frames(Number(flag('settle', 12000)));
    const read = () => page.evaluate(() => {
      const f = window.__FLIGHT__;
      const s = f.stats?.() ?? {};
      // what the scene hands the renderer: the meshes shown and their triangles, instances counted
      let meshes = 0, triangles = 0;
      const kit = {};
      f.scene.traverseVisible((o) => {
        if (!o.isMesh || !o.geometry) return;
        const n = o.isInstancedMesh ? o.count : 1;
        if (!n) return;
        const t = ((o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3) * n;
        meshes++;
        triangles += t;
        const pool = o.parent?.name?.startsWith('kit:') ? o.parent.name.slice(4) : null;
        if (pool) (kit[pool] ??= [0, 0, 0])[o.userData.level ?? 0] = Math.max((kit[pool] ?? [])[o.userData.level ?? 0] ?? 0, n);
      });
      return { ground: { leaves: s.leaves, clutter: s.clutter, pending: s.pending }, kit, scene: { meshes, triangles: Math.round(triangles) } };
    });
    await page.screenshot({ path: join(out, `${name}-flight.png`) });
    const flight = { subject, ...(await read()) };
    // down by the ship's own landing, a little short of the subject, then out of it on foot
    await hold(0, 70, 15);
    await wait(() => {
      const f = window.__FLIGHT__;
      if (f.landing.phase !== 'fly') return true;
      f.landing.land();
      return f.landing.phase === 'land';
    });
    await wait(() => window.__FLIGHT__.landing.phase === 'down');
    await page.evaluate(() => window.__FLIGHT__.landing.out());
    await frames(3000);
    await page.evaluate(() => {
      const at = window.__SHOT_AT__;
      const l = window.__FLIGHT__.landing;
      if (at) (l.walker?.teleport ?? l.teleport)?.call(l.walker?.teleport ? l.walker : l, at.x, at.z + 26);
    });
    await streamed(120000);
    await frames(6000);
    await page.screenshot({ path: join(out, `${name}-foot.png`) });
    const foot = await read();
    report.push({ world, quality, flight, foot, errors });
    console.log(`ok   ${name} ${JSON.stringify({ flight, foot })}`);
    if (errors.length) { failed++; console.log(`FAIL ${name} page errors: ${errors.join(' | ')}`); }
  } catch (e) {
    failed++;
    await page.screenshot({ path: join(out, `${name}-failed.png`) }).catch(() => {});
    console.log(`FAIL ${name} ${e.message.split('\n')[0]} ${errors.join(' | ')}`);
  }
  await page.close();
}
await writeFile(join(out, `${label}-${quality}.json`), JSON.stringify(report, null, 2));
await browser.close();
process.exit(failed);
