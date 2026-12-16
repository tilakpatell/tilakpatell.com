/* global window, document */
// A proof run for Astra's new planet engine (src/astra/planet/;
// docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md): one
// world from orbit down to 2 m, the old ground (Astra's march) and the new
// (the engine's meshes) from the same cameras as scripts/astra-cover-proof.mjs's
// flight subjects, at Ultra and at Low, with what each frame costs. Made for
// the owner's desktop:
//
//   node scripts/desktop/proof.mjs script --ref <branch> --script planet-engine-proof --serve none --args "temperate"
//   node scripts/planet-engine-proof.mjs <temperate|ice> [SIZE=3840x2160] [ONLY=from-2km,standing] [LEVELS=ultra,low] [SIDES=old,new] [FRAMES=40] [CLOUDS=1]
//   … CLIP=120 [CLIP_SIZE=1280x720]   (and a flown dive: CLIP frames from 6,000 km to 2 m over the first site,
//                                      heights in equal shares, <world>.dive.<level>.<side>.<nnn>.png, for a clip)
//
// Writes to OUT (the proof job's folder; lab/planet-engine-proof/<world> by
// hand): <world>.<angle>.<level>.<old|new>.png, and result.json: for every
// picture its spot, whether the engine's stream had settled, its frame time
// (median of FRAMES frames: the wall time to a one-pixel read, and a timer
// query's GPU time where the browser has one), draw calls,
// triangles, the engine's chunks, and the bar's measures (#3001, 7774508180:
// luminance's darkest 1%, median, brightest 1%, spread, mean |Laplacian| at
// 1400 px wide). The new side's frame is Astra's frame with the engine's
// ground drawn into it: its extra time over the old side at the same camera
// is the engine's cost there. In software GL a frame's time says nothing of a
// real chip.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { findChromium } from './lib/chromium.mjs';
import { ELEVATE } from '../src/lib/space/astraSwitches.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// the cover proof's flight subjects: the same worlds and sites
const descent = (site, second) => ({
  'from-orbit': { site, orbit: 1.6 },
  'from-60km': { site, km: 60, look: -0.45 },
  'from-10km': { site, km: 10, look: -0.35 },
  'from-2km': { site, km: 2, look: -0.28 },
  'from-100m': { site, km: 0.1, look: -0.2 },
  'from-30m': { site, km: 0.03, look: -0.18 },
  'from-8m': { site, km: 0.008, look: -0.12 },
  'from-2m': { site, km: 0.002, look: -0.08 },
  'standing': { site, km: 0.0017, look: 0.03 },
  'second-place-from-100m': { site: second, km: 0.1, look: -0.2 },
});
export const WORLDS = {
  temperate: { at: 'u1:mw:0:2', shots: descent([-151.2, -27.91], [-34.56, -11.14]) },
  ice: { at: 'u1:mw:0:6', shots: descent([40, 20], [-120, -35]) },
};

export function plan(world, only = [], levels = ['ultra', 'low']) {
  const w = WORLDS[world];
  if (!w) throw new Error(`no such world: ${world} (one of ${Object.keys(WORLDS).join(', ')})`);
  const names = Object.keys(w.shots).filter((n) => !only.length || only.includes(n));
  return levels.flatMap((level) => names.map((name) => ({ name, level, quality: level === 'low' ? 0.5 : 1, ...w.shots[name] })));
}

// the bar's table (7774508180), on any frame: at 1400 px wide, luminance 0…1
export async function barMeasures(png) {
  const { data, info } = await sharp(png).resize(1400).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const lum = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) lum[p] = (0.2126 * data[p * 3] + 0.7152 * data[p * 3 + 1] + 0.0722 * data[p * 3 + 2]) / 255;
  const sorted = Float32Array.from(lum).sort();
  const at = (f) => sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))];
  let lap = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    lap += Math.abs(4 * lum[p] - lum[p - 1] - lum[p + 1] - lum[p - w] - lum[p + w]);
    n++;
  }
  const r = (x) => Math.round(x * 1000) / 1000;
  return { darkest1: r(at(0.01)), median: r(at(0.5)), brightest1: r(at(0.99)), spread: r(at(0.99) - at(0.01)), laplacian: r(lap / n) };
}

async function main() {
  const world = process.argv[2] ?? 'temperate';
  const W0 = WORLDS[world];
  const levels = (process.env.LEVELS ?? 'ultra,low').split(',');
  const rows = plan(world, (process.env.ONLY ?? '').split(',').filter(Boolean), levels);
  const [W, H] = (process.env.SIZE ?? '3840x2160').split('x').map(Number);
  const FRAMES = Number(process.env.FRAMES ?? 40);
  const OUT = process.env.OUT ?? join(ROOT, 'lab/planet-engine-proof', world);
  mkdirSync(OUT, { recursive: true });
  const HOST_AT = `lab/planet-engine-proof/host-${process.pid}`;
  const HOST = join(ROOT, HOST_AT);
  rmSync(HOST, { recursive: true, force: true });
  mkdirSync(HOST, { recursive: true });
  cpSync(join(ROOT, 'src/astra'), join(HOST, 'src'), { recursive: true, filter: (f) => !f.includes(`${sep}tests`) && !f.endsWith('.test.js') });
  cpSync(join(ROOT, 'scripts/planet-engine/host.js'), join(HOST, 'host.js'));
  cpSync(join(ROOT, 'scripts/planet-engine/engine.js'), join(HOST, 'engine.js'));
  writeFileSync(join(HOST, 'index.html'), readFileSync(join(ROOT, 'scripts/planet-engine/index.html'), 'utf8'));
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  const exe = process.env.CHROME ?? findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const result = { world, at: W0.at, size: [W, H], elevate: ELEVATE, pictures: [], broken: [] };
  for (const side of (process.env.SIDES ?? 'old,new').split(',')) for (const level of levels) {
    const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    page.on('console', (m) => { if (m.type() === 'error' && /Shader Error|not compiled/.test(m.text())) result.broken.push(`${side}: ${m.text().slice(0, 600)}`); });
    // clouds off on both sides unless CLOUDS=1: the engine's ground is drawn after Astra's frame (slice 2), so
    // it would cover Astra's clouds; the pair compares the ground (slice 4 draws the ground first, the air over it)
    await page.goto(`${base}/${HOST_AT}/index.html?at=${encodeURIComponent(W0.at)}&side=${side}&tier=${level}&elevate=${ELEVATE.join(',')}&clouds=${process.env.CLOUDS === '1' ? 1 : 0}`);
    const up = await page.waitForFunction(() => window.proof?.ready || window.proof?.errors?.length, null, { timeout: 2400000, polling: 1000 }).then(() => true).catch(() => false);
    const failed = await page.evaluate(() => window.proof?.errors ?? ['the page never made window.proof']).catch((e) => [String(e)]);
    if (!up || failed.length) { result.pictures.push({ side, level, error: failed.join('; ') || 'not up', pageErrors: errors.slice(0, 6) }); await page.context().close(); continue; }
    // the dive: the same cameras on both sides, a frame each, after the stream has settled a little
    for (let n = 0; n < Number(process.env.CLIP ?? 0); n++) {
      const t = n / Math.max(1, Number(process.env.CLIP) - 1);
      const km = 6000 * (0.002 / 6000) ** t;
      const shot = { site: Object.values(W0.shots)[0].site, km, look: -0.1 - 0.25 * Math.min(1, Math.log10(1 + km) / 3), quality: level === 'low' ? 0.5 : 1 };
      await page.evaluate((x) => window.proof.place(x), shot);
      let calm = 0;
      for (let k = 0; k < 400 && calm < 3; k++) { await page.waitForTimeout(100); calm = (await page.evaluate(() => window.proof.terrain !== false && window.proof.settled())) ? calm + 1 : 0; }
      const url = await page.evaluate(() => (window.proof.picture ? window.proof.picture() : document.getElementById('host').toDataURL('image/png'))).catch(() => null);
      if (url) {
        const file = `${world}.dive.${level}.${side}.${String(n).padStart(3, '0')}.png`;
        const [cw, ch] = (process.env.CLIP_SIZE ?? '1280x720').split('x').map(Number);
        writeFileSync(join(OUT, file), await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')).resize(cw, ch).png().toBuffer());
      }
    }
    for (const shot of rows.filter((r) => r.level === level)) {
      const file = `${world}.${shot.name}.${level}.${side}.png`;
      const spot = await page.evaluate((s) => window.proof.place(s), shot);
      // settled: Astra's ground ready, and the engine's stream empty for ten checks running
      let calm = 0;
      const t0 = Date.now();
      while (calm < 10 && Date.now() - t0 < 600000) {
        await page.waitForTimeout(250);
        const ok = await page.evaluate(() => window.proof.terrain !== false && window.proof.settled());
        calm = ok ? calm + 1 : 0;
      }
      const settled = calm >= 10;
      const cost = await page.evaluate((n) => window.proof.time(n), FRAMES).catch((e) => ({ error: String(e) }));
      const url = await page.evaluate(() => (window.proof.picture ? window.proof.picture() : document.getElementById('host').toDataURL('image/png'))).catch(() => null);
      const ok = !!url && url.length > 1000;
      let bar = null;
      if (ok) {
        const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
        writeFileSync(join(OUT, file), png);
        bar = await barMeasures(png);
      }
      result.pictures.push({ file, side, angle: shot.name, level, spot, settled, ok, ...cost, bar });
      console.log(file, ok ? 'ok' : 'NOT CAPTURED', settled ? 'settled' : 'NOT SETTLED', JSON.stringify({ ...cost, bar }));
    }
    await page.context().close();
  }
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(result, null, 1)}\n`);
  await browser.close();
  await server.close();
  rmSync(HOST, { recursive: true, force: true });
  if (result.broken.length) { console.error(`a program did not compile:\n${result.broken[0]}`); process.exitCode = 1; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
