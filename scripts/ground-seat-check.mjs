#!/usr/bin/env node
/* global window */
// Nothing floats on a generated planet, checked in a browser (the owner, 2026-12-15: “in the
// generated worlds there should be no random floating or phase through things”). Each planet is
// opened straight in (dev only), flown a little, and every placed thing the scene draws (the
// clutter's pools, the kits' trees, the wonders, the landmarks: each instance of every mesh under
// the ground's root) is read: its lowest point against the ground drawn under the middle of its
// footprint. A base more than `--over` metres over the ground there is a float. The landed ship,
// the walker and the sky are left out.
//
//   node scripts/ground-seat-check.mjs [--url http://127.0.0.1:5173] [--planets e:1,0:0:1,e:1,0:0:6]
//     [--quality low] [--over 0.5] [--near 1500] [--settle 20] [--out .scratch/ground-seat]
// Needs the dev server (npx vite --port 5173 --host 127.0.0.1).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const url = arg('url', 'http://127.0.0.1:5173');
// (a forest, a lava world, an ice world, a desert whose touch was floating, an ocean, a desert, a rock)
const planets = arg('planets', 'e:1,0:0:1,e:1,0:0:2,e:1,0:0:3,e:1,0:1:0,e:1,0:1:1,e:1,0:0:6,e:2,0:1:0').split(/,(?=e:)/);
const quality = arg('quality', 'low');
const over = Number(arg('over', 0.5));
// (metres round the ship: the ground drawn finest, where a thing is seen whole; past it the leaves are
// coarser than the field the wonders stand on, and a few metres either way are not seen a kilometre off)
const near = Number(arg('near', 1500));
const settleS = Number(arg('settle', 20)); // s the flight is left to stream its ground in before it is read
const out = arg('out', '.scratch/ground-seat');
mkdirSync(out, { recursive: true });

const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const report = [];
let floats = 0;
for (const planet of planets) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => {
    window.localStorage.setItem('tp-intro', '1');
    for (const [k, v] of Object.entries({ 'tp-tour': 'skipped', 'tp-sound': 'off', 'tp-worlds': 'load', 'tp-start': 'universe', 'tp-universe-ship': 'falcon' })) window.localStorage.setItem(k, JSON.stringify(v));
  });
  await page.goto(`${url}/?quality=${quality}#/fly/${planet}?arrival=smooth`, { waitUntil: 'commit', timeout: 600000 });
  try {
    // planet flight: the flight's dev hook, up and drawing
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000, polling: 500 });
  } catch {
    report.push({ planet, error: 'the flight never came up' });
    await page.close();
    continue;
  }
  await page.waitForTimeout(settleS * 1000);
  await page.screenshot({ path: join(out, `${planet.replace(/[:,]/g, '_')}.png`) });
  const r = await page.evaluate(([limit, reach]) => {
    // planet flight: its scene, its ground and its origin, from the dev hook
    const f = window.__FLIGHT__;
    const THREE = f.scene.constructor; // (only for the class's own module: matrices are read by hand)
    void THREE;
    const at = f.origin();
    const found = [];
    let read = 0;
    // (a thing's parts are one: by the name less its last part, and the instance)
    const things = new Map();
    const thingOf = (name) => (/^wonder-/.test(name) ? name.replace(/-[a-z]+$/, '') : name.replace(/:[^:]+$/, ''));
    const box = (g) => (g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox));
    const skip = /walker|ship|sky|water|cloud|fx|occurr|life|shared|wisp|rain|snow|dust|tuft|grass/i;
    const named = (o) => {
      for (let p = o; p; p = p.parent) if (p.name && skip.test(p.name)) return false;
      return true;
    };
    f.scene.updateMatrixWorld(true);
    f.scene.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position || !named(o)) return;
      const b = box(o.geometry);
      if (!Number.isFinite(b.min.y)) return;
      const count = o.isInstancedMesh ? o.count : 1;
      const m = new o.matrixWorld.constructor();
      for (let i = 0; i < count; i++) {
        if (o.isInstancedMesh) {
          o.getMatrixAt(i, m);
          m.premultiply(o.matrixWorld);
        } else m.copy(o.matrixWorld);
        const e = m.elements;
        // (the lowest of the box's eight corners, and the middle of its footprint)
        let low = Infinity;
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) low = Math.min(low, e[1] * x + e[5] * y + e[9] * z + e[13]);
        const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
        const wx = e[0] * cx + e[4] * b.min.y + e[8] * cz + e[12] + at[0];
        const wz = e[2] * cx + e[6] * b.min.y + e[10] * cz + e[14] + at[2];
        const name = o.name || o.parent?.name || '?';
        const key = `${o.parent?.uuid}|${thingOf(name)}|${o.isInstancedMesh ? i : o.uuid}`;
        const t = things.get(key);
        if (!t) things.set(key, { name: thingOf(name), low, wx, wz });
        else if (low < t.low) Object.assign(t, { low, wx, wz });
      }
    });
    const ship = f.ship;
    for (const t of things.values()) {
      if (ship && Math.hypot(t.wx - ship.x, t.wz - ship.z) > reach) continue;
      const g = f.heightAt(t.wx, t.wz);
      read++;
      if (!Number.isFinite(g)) continue;
      const gap = t.low + at[1] - g;
      if (gap > limit) found.push({ name: t.name, gap: Math.round(gap * 10) / 10, at: [Math.round(t.wx), Math.round(t.wz)] });
    }
    return { read, found: found.sort((a, b) => b.gap - a.gap) };
  }, [over, near]);
  const kinds = {};
  for (const x of r.found) kinds[x.name] = (kinds[x.name] ?? 0) + 1;
  floats += r.found.length;
  report.push({ planet, read: r.read, floating: r.found.length, kinds, worst: r.found.slice(0, 8) });
  console.log(`${planet}: ${r.read} placed things within ${near} m read, ${r.found.length} over the ground by more than ${over} m`, JSON.stringify(kinds));
  await page.close();
}
await browser.close();
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1));
process.exit(floats === 0 ? 0 : 1);
