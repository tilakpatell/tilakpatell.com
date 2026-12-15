/* global window */
// The site's generated worlds handed to Astra's own renderer, at the shot
// rig's cameras: the other half of scripts/orbit-planet-shots.mjs's pictures.
// Astra's build is the one bundled at public/astra/explorer/. For each of
// the rig's three worlds the row is made here as the page makes it, its
// profile worked out by lib/space/astra.js's astraOf, and that profile laid
// over an Astra world of the same kind (whose star and orbit are kept)
// through the build's own handle, window.astra. The camera is the rig's:
// `round` from the star's side, `up` above the equator, `off` radii out.
//
//   node scripts/orbit-planet-astra-side.mjs [--out lab/universe/orbit-planet/astra]
//
// Written as <kind>-<view>-astra.jpg with profiles.json. A site row has no
// Astra address (scripts/astra-seed-compare.mjs), so this is the same
// profile in both, not the same address. Astra's field of view and its
// panel offset are its own: the framing differs from the site's picture.
// Software GL here; an ocean world's frame can pass the screenshot's time.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const { createServer } = await import('vite');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const at = process.argv.indexOf('--out');
const OUT = join(ROOT, at > 0 ? process.argv[at + 1] : 'lab/universe/orbit-planet/astra');
mkdirSync(OUT, { recursive: true });
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const load = (p) => server.ssrLoadModule(p);
const { placeOf } = await load('/src/components/expanse/gen/space.js');
const { UNIVERSE } = await load('/src/components/expanse/gen/seed.js');
const { parseSpaceId } = await load('/src/lib/space/address.js');
const { systemAtNumber } = await load('/src/lib/space/families.js');
const { rowOf } = await load('/src/components/expanse/flight/rows.js');
const { astraOf } = await load('/src/lib/space/astra.js');
const WORLDS = { rocky: 'E:1,0:164:0', giant: 'E:1,0:164:3', ocean: 'E:3,1:14:0' };
const VIEWS = [{ view: 'full', off: 2.6, round: 0.45, up: 0.12 }, { view: 'half', off: 3.2, round: Math.PI / 2, up: 0.06 }];
const profiles = {};
for (const [kind, id] of Object.entries(WORLDS)) {
  const a = parseSpaceId(id);
  const place = placeOf(UNIVERSE, id);
  const row = rowOf(place.row, systemAtNumber(place.sector, a.system));
  const p = astraOf(row);
  profiles[kind] = { id, type: row.type, profile: JSON.parse(JSON.stringify(p)) };
  console.log(kind, id, row.type, JSON.stringify({ seed: p.seed, k: p.k, radiusKm: Math.round(p.radiusKm), temp: Math.round(p.temp), air: +p.air.toFixed(4), cloud: +p.cloud.toFixed(2), ocean: +(p.ocean ?? 0).toFixed(2), regime: p.regime }));
}
writeFileSync(`${OUT}/profiles.json`, JSON.stringify(profiles, null, 1));
const exe = findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e.message).slice(0, 300)));
await page.goto(`${base}/astra/explorer/index.html`);
if (!(await page.waitForFunction(() => window.astra?.ready, null, { timeout: 900000, polling: 1000 }).then(() => true).catch(() => false))) throw new Error('Astra never came up');
// (the picture alone: its panels, chart and labels put away)
await page.addStyleTag({ content: '#hud,#chart,#shade,#veil,#return,#toast,#leave,#backdrop{display:none!important}' });
// an Astra world of each kind to stand the site's profile on (its star, orbit and frame are kept)
const bases = await page.evaluate(() => {
  const out = {};
  for (let s = 0; s < 6; s++) for (let i = 0; i < 9; i++) {
    const o = window.astra.lookup(`u1:mw:${s}:${i}`);
    if (o && !o.rings && out[o.k] === undefined) out[o.k] = o.id;
  }
  return out;
});
console.log('bases', JSON.stringify(bases));
for (const [kind, { profile }] of Object.entries(profiles)) {
  const baseId = bases[profile.k] ?? bases[profile.k === 4 ? 3 : 1];
  for (const v of VIEWS) {
    const info = await page.evaluate(([baseId, p, v, kind]) => {
      const a = window.astra, s = a.state;
      const b = a.lookup(baseId);
      const { regime, condensate, haze, column, jet, stellarLock, redistribution, storage, molarMass, radiusKm, massEarth, gravity, ...rest } = p;
      const o = Object.assign(Object.create(Object.getPrototypeOf(b)), b, rest, { r: radiusKm, m: massEarth, g: gravity, er: radiusKm / 6371, rings: false, moons: [], name: `site ${kind}`,
        world: { regime, condensate, haze, column, jet, stellarLock, redistribution, storage, molarMass } });
      s.jump = null;
      a.nav.reset(o);
      const lightAz = s.a - 1.04; // (viewDefault's own: the star's azimuth in the body's frame, plus 1.04)
      a.nav.reset(o, { a: lightAz + v.round, b: v.up, h: (v.off - 1) * o.r });
      Object.assign(s, { fov: 60, offset: 0, labels: false, orbits: false, rate: 0, graphics: 'Ultra' });
      return { base: b.name, baseK: b.k, r: o.r, h: s.h, a: s.a, b: s.b };
    }, [baseId, profile, v, kind]);
    await page.waitForTimeout(12000);
    const st = await page.evaluate(() => ({ o: window.astra.state.o.name, h: window.astra.state.h, fov: window.astra.state.fov, fps: window.astra.state.fps, jump: Boolean(window.astra.state.jump) }));
    const shot = await page.screenshot({ path: `${OUT}/${kind}-${v.view}-astra.jpg`, type: 'jpeg', quality: 90, timeout: 180000 }).then(() => true).catch(() => false);
    console.log(`${shot ? '' : 'FAIL (no frame in time) '}${kind}-${v.view}`, JSON.stringify(info), JSON.stringify(st));
  }
}
await browser.close();
await server.close();
