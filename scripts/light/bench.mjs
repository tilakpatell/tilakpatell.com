/* global window */
// The material and light bench: every subject drawn by the reference
// (./trace.mjs) and by each real-time path the site draws it in
// (scripts/preview/light-bench.html, through the dev server, in headless
// Chromium), at the same eye under the same light, then compared in numbers
// (src/lib/light/compare.js) and side by side as pictures.
//
//   node scripts/light/bench.mjs [--quick | --ci | --desktop] [--only xwing,spheres] [--paths universe,galaxy] [--tier low|ultra]
//
// --quick: the spheres and the shadow alone, small (a minute). --ci: the same and the four ships, small, and
// the gate (./gate.mjs) read against what it measures: it exits 1 when a path has drifted. Default: the
// ships at 480 × 270, 64 samples. --desktop: 1,280 × 720, 256 samples, every map at up to 4,096 (the
// owner's desktop: scripts/light-bench.mjs through scripts/desktop/proof.mjs; process.env.OUT).
// Writes into $OUT (or .scratch/light): report.json, report.md, a sheet a case (reference | each path), and
// ref-*.f32, the reference's light, kept so a second run of the paths alone need not trace again.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { BENCH_SUN, FRAMES, partsOf, plateFor, skyMap, stageOf } from '../../src/lib/light/benchScene.js';
import { agree, castOf, edgeOf, errorOf, furnaceOf, glintOf, highlightOf, shadowOf, strayOf } from '../../src/lib/light/compare.js';
import { pictureOf } from './display.mjs';
import { gateOf } from './gate.mjs';
import { loadGlb } from './glbScene.mjs';
import { joinMesh, meshOf, render, sceneOf } from './trace.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (k) => process.argv.includes(k);
const val = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};
const MODE = arg('--desktop') ? 'desktop' : arg('--ci') ? 'ci' : arg('--quick') ? 'quick' : 'full';
const SIZE = { quick: [320, 180, 128], ci: [320, 180, 96], full: [480, 270, 64], desktop: [1280, 720, 256] }[MODE];
const [W, H, SPP] = SIZE;
// (the desktop's maps at up to 4,096: an 8,192 map decoded to float light is a gigabyte a map)
const MAX_TEX = MODE === 'desktop' ? 4096 : 2048;
const OUT = process.env.OUT ?? join(ROOT, '.scratch', 'light');
// (--tier low|mid|high|ultra: the level each path is drawn at, the page's `tier`; high when not given)
const TIER = val('--tier');
mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME ?? ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => existsSync(p));
const PORT = 5193;
let BASE = process.env.BASE ?? null;

// Each ship from its own file, and the paths that draw it (the map of them: docs/architecture/shared.md,
// src/lib/light). The Falcon's own viewer (falcon/index.html) draws another mesh, public/falcon/art/ship.bin,
// and is not here.
export const SHIPS = [
  { name: 'xwing', kind: 'xwing', file: 'public/models/galaxy/hero/xwing.glb', paths: ['universe', 'galaxy', 'stage', 'viewer'] },
  { name: 'tie', kind: 'tie', file: 'public/models/imperial/tie-fighter.glb', paths: ['universe', 'galaxy', 'capital', 'viewer'] },
  { name: 'falcon', kind: 'falcon', file: 'public/models/universe/arrivals/falcon.glb', paths: ['universe', 'galaxy', 'stage', 'viewer'] },
  { name: 'destroyer', kind: 'destroyer', file: 'public/models/imperial/star-destroyer.glb', paths: ['universe', 'galaxy', 'capital', 'viewer'] },
];
const BENCH = [
  { name: 'spheres', subject: 'spheres', view: 'front', paths: ['universe', 'galaxy', 'stage', 'capital', 'viewer'] },
  { name: 'shadow', subject: 'shadow', view: 'three', paths: ['universe', 'galaxy', 'stage', 'capital'] },
  // gloss a material: every named metal and paint polished and worn, the glint each makes of the star's disc
  { name: 'gloss', subject: 'gloss', view: 'front', paths: ['universe', 'galaxy', 'stage', 'capital'] },
  // a shadow's edge seen close, where the disc's soft edge is tens of pixels wide
  // (not the hangar, whose shadow box is the dock's in metres and the bench's subject is one unit long, nor a
  // capital's exterior, which casts none)
  { name: 'edge', subject: 'edge', view: 'three', frame: 'edge', hero: true, paths: ['universe', 'galaxy'] },
  // what a hull mirrors: balls from polished to rough under a known sky and no star, through each path's own
  // way of making its environment (the universe map's sky capture: skyReflect.js and spaceEnvironment.js)
  { name: 'sky', subject: 'sky', view: 'front', lights: ['sky'], paths: ['universe', 'capital'] },
];
// The ships again, for one thing each. shade: from the far side of the star, where the reference is black
// but for a lit sliver, and a rim no light makes shows whole (the livery's). cast: the ship's shadow on a
// plate behind it, by each path that draws a ship of its kind (fleet: the universe map's other ships, which
// cast none yet). hero: the universe path's shadow by the map's own code (lib/three/light/heroShadow.js).
const EXTRA = [
  { name: 'xwing-shade', of: 'xwing', view: 'shade', stray: true, hero: true, lights: ['deep'], paths: ['universe', 'galaxy'] },
  { name: 'falcon-shade', of: 'falcon', view: 'shade', stray: true, hero: true, lights: ['deep'], paths: ['universe', 'galaxy'] },
  { name: 'xwing-cast', of: 'xwing', view: 'three', plate: true, hero: true, lights: ['deep'], paths: ['universe', 'galaxy'] },
  { name: 'tie-cast', of: 'tie', view: 'three', plate: true, hero: true, lights: ['deep'], paths: ['fleet', 'galaxy', 'capital'] },
];

function cases() {
  const only = val('--only')?.split(',');
  const paths = val('--paths')?.split(',');
  const ship = (s) => ({ ...s, subject: `/${s.file.replace(/^public\//, '')}`, view: 'three' });
  const list = [...BENCH, ...(MODE === 'quick' ? [] : [...SHIPS.map(ship), ...EXTRA.map((e) => ({ ...ship(SHIPS.find((s) => s.name === e.of)), ...e }))])];
  const out = [];
  for (const c of list) {
    if (only && !only.includes(c.name)) continue;
    for (const light of c.lights ?? (c.file ? ['deep', 'planet'] : ['deep'])) out.push({ ...c, light, paths: paths ? c.paths.filter((p) => paths.includes(p)) : c.paths });
  }
  return out;
}

// ── the dev server ──
async function serve() {
  if (BASE) return null;
  // (no file watching: the bench edits nothing, and proofs/.lake's Mathlib would take every watcher the machine has)
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1', watch: null } });
  await server.listen();
  BASE = `http://127.0.0.1:${PORT}`;
  return { kill: () => server.close() };
}

async function realtime(browser, c, path, { furnace = false } = {}) {
  const ss = 2; // (drawn at twice the size and averaged down: the reference's samples cover each pixel)
  const page = await browser.newPage({ viewport: { width: W * ss, height: H * ss } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  try {
    const qs = new URLSearchParams({ subject: c.subject, path, view: c.view, light: c.light, w: W * ss, h: H * ss, ...(c.kind ? { kind: c.kind } : {}), ...(c.frame ? { frame: c.frame } : {}), ...(c.plate ? { plate: 1 } : {}), ...(c.hero ? { shadow: 'hero' } : {}), ...(furnace ? { furnace: 1 } : {}), ...(TIER ? { tier: TIER } : {}) });
    await page.goto(`${BASE}/scripts/preview/light-bench.html?${qs}`);
    await page.waitForFunction(() => window.__bench || window.__benchError, null, { timeout: 900000 }).catch((e) => {
      throw new Error(`${c.name}/${path}: ${errors[0] ?? e.message}`);
    });
    const got = await page.evaluate(() => window.__bench);
    if (!got) throw new Error(`${c.name}/${path}: ${await page.evaluate(() => window.__benchError)}`);
    const f = new Float32Array(Buffer.from(got.rgba, 'base64').buffer.slice(0));
    const rgb = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) {
      let s = 0;
      for (let dy = 0; dy < ss; dy++) for (let dx = 0; dx < ss; dx++) s += f[((y * ss + dy) * W * ss + x * ss + dx) * 4 + k];
      rgb[(y * W + x) * 3 + k] = s / (ss * ss);
    }
    return { width: W, height: H, rgb, info: { ...got.info, errors } };
  } finally {
    await page.close();
  }
}

async function reference(c) {
  const cache = join(OUT, `ref-${c.name}-${c.light}-${W}x${H}-${SPP}.f32`);
  if (existsSync(cache) && !arg('--fresh')) {
    const buf = readFileSync(cache);
    const all = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    if (all.length === W * H * 5) return { width: W, height: H, rgb: all.slice(0, W * H * 3), alpha: all.slice(W * H * 3, W * H * 4), ship: all.slice(W * H * 4) };
  }
  const ship = c.file ? await loadGlb(join(ROOT, c.file), { maxTex: MAX_TEX }) : null;
  const mesh = ship ? (c.plate ? joinMesh(ship, meshOf([plateFor(ship.box)])) : ship) : meshOf(partsOf(c.subject));
  const stage = stageOf({ box: mesh.box, view: c.view, light: c.light, aspect: W / H, frame: FRAMES[c.frame] });
  const t = Date.now();
  const img = await render(sceneOf({ mesh, stage, env: stage.sky ? skyMap(512, 256) : null }), { width: W, height: H, spp: SPP });
  // (where the ship covers the plate, for a cast shadow's measure: the ship alone, a few samples)
  if (c.plate) img.ship = (await render(sceneOf({ mesh: ship, stage }), { width: W, height: H, spp: 4 })).alpha;
  console.log(`  reference ${c.name}/${c.light}: ${((Date.now() - t) / 1000).toFixed(1)} s, ${mesh.tris} triangles`);
  const all = new Float32Array(W * H * 5);
  all.set(img.rgb, 0);
  all.set(img.alpha, W * H * 3);
  if (img.ship) all.set(img.ship, W * H * 4);
  writeFileSync(cache, Buffer.from(all.buffer));
  return img;
}

// where a sphere of the bench falls on the picture (the stage's pinhole, as both renderers draw it)
function project(stage, at, r) {
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const norm = (v) => v.map((x) => x / Math.hypot(...v));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const p = at.map((v, i) => (v - stage.centre[i]) * stage.scale);
  const f = norm(sub(stage.target, stage.eye));
  const rt = norm(cross(f, stage.up));
  const up = cross(rt, f);
  const d = sub(p, stage.eye);
  const z = dot(d, f);
  const foc = H / 2 / Math.tan((stage.fov * Math.PI) / 360);
  return { cx: W / 2 + (dot(d, rt) / z) * foc - 0.5, cy: H / 2 - (dot(d, up) / z) * foc - 0.5, r: (r * stage.scale * foc) / z };
}

async function sheet(name, tiles) {
  const label = (t) => Buffer.from(`<svg width="${W}" height="22"><rect width="100%" height="100%" fill="#000"/><text x="6" y="16" font-family="sans-serif" font-size="14" fill="#ddd">${t}</text></svg>`);
  const parts = [];
  tiles.forEach((t, i) => {
    parts.push({ input: label(t.label), left: i * W, top: 0 });
    parts.push({ input: t.png, left: i * W, top: 22 });
  });
  await sharp({ create: { width: W * tiles.length, height: H + 22, channels: 3, background: '#000' } }).composite(parts).png().toFile(join(OUT, `${name}.png`));
}

const pngOf = (img, tone) => sharp(pictureOf(img, tone), { raw: { width: img.width, height: img.height, channels: 3 } }).png().toBuffer();
const round = (v, k = 3) => (Array.isArray(v) ? v.map((x) => round(x, k)) : typeof v === 'number' ? +v.toFixed(k) : v);

export async function main() {
  const vite = await serve();
  process.on('exit', () => vite?.kill());
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const report = { mode: MODE, size: [W, H], spp: SPP, at: new Date().toISOString(), cases: [] };
  try {
    for (const c of cases()) {
      console.log(`${c.name} (${c.light})`);
      const ref = await reference(c);
      const stage = c.file ? null : stageOf({ box: meshOf(partsOf(c.subject)).box, view: c.view, light: c.light, aspect: W / H, frame: FRAMES[c.frame] });
      const row = { name: c.name, light: c.light, paths: {} };
      const tiles = [{ label: 'reference (film, EXPOSURE)', png: await pngOf(ref, { tone: 'film', exposure: 0.84 / (BENCH_SUN / Math.PI) }) }];
      const drawn = {};
      const spheres = c.subject === 'spheres' ? partsOf('spheres').map((p) => ({ name: p.name, ...project(stage, p.at, p.size) })) : [];
      const refHi = spheres.map((s) => highlightOf(ref, s));
      const balls = c.subject === 'gloss' || c.subject === 'sky' ? partsOf(c.subject).map((p) => ({ name: p.name, ...project(stage, p.at, p.size) })) : [];
      const refGlint = balls.map((b) => glintOf(ref, b));
      // (the plate a cast shadow falls on: what the reference sees that is not the ship)
      const plate = c.plate ? ref.alpha.map((a, i) => (a > 0.5 && ref.ship[i] < 0.02 ? 1 : 0)) : null;
      for (const path of c.paths) {
        let rt;
        try {
          rt = await realtime(browser, c, path);
        } catch (e) {
          row.paths[path] = { error: String(e.message ?? e) };
          console.log(`  ${path}: ${e.message}`);
          continue;
        }
        drawn[path] = rt;
        const r = { ...errorOf(ref, rt), tone: rt.info.tone, exposure: rt.info.exposure, notes: rt.info.notes, errors: rt.info.errors.slice(0, 3) };
        if (spheres.length) {
          r.highlights = spheres.map((s, i) => {
            const a = refHi[i];
            const b = highlightOf(rt, s);
            return { name: s.name, shift: Math.hypot(b.x - a.x, b.y - a.y) / s.r, width: a.width > 0 ? b.width / a.width : null, peak: a.peak > 0 ? b.peak / a.peak : null };
          });
          const furnace = await realtime(browser, c, path, { furnace: true });
          r.furnace = furnaceOf(furnace, spheres.filter((s) => s.name.startsWith('metal')).map((s) => ({ ...s, r: s.r * 0.85 })));
        }
        if (c.subject === 'gloss') {
          r.glints = balls.map((b, i) => {
            const g = glintOf(rt, b);
            const a = highlightOf(ref, b);
            const h = highlightOf(rt, b);
            return { name: b.name, energy: g.energy / refGlint[i].energy, peak: g.peak / refGlint[i].peak, shift: Math.hypot(h.x - a.x, h.y - a.y) / b.r };
          });
        }
        // (a ball's light against the reference's, mirror to rough: where a path's reflection goes wrong)
        if (c.subject === 'sky') r.balls = balls.map((b, i) => ({ name: b.name, energy: glintOf(rt, b).energy / refGlint[i].energy }));
        if (c.subject === 'edge') {
          const a = edgeOf(ref);
          const b = edgeOf(rt);
          r.edge = { refWidth: a.width, width: b.width, refAt: a.at, at: b.at, refDark: a.dark, dark: b.dark };
        }
        if (c.stray) r.stray = strayOf(ref, rt, { white: BENCH_SUN / Math.PI });
        if (plate) r.cast = castOf(ref, rt, plate);
        if (c.subject === 'shadow') {
          const plate = project(stage, [0, 0, 0], 0.3);
          const a = shadowOf(ref, plate);
          const b = shadowOf(rt, plate);
          r.shadow = { refDark: a.dark, dark: b.dark, refPenumbra: a.penumbra, penumbra: b.penumbra };
        }
        row.paths[path] = round(r);
        tiles.push({ label: `${path} (${rt.info.tone})`, png: await pngOf(rt, { tone: rt.info.tone, exposure: rt.info.exposure }) });
        console.log(`  ${path}: energy ${r.energy.toFixed(2)}, lit ${r.lit.toFixed(2)}, shade ${r.shade.toFixed(2)}, error ${r.channel.map((x) => x.toFixed(2)).join('/')}`);
      }
      // two paths drawing the same ship under the same light
      const names = Object.keys(drawn);
      row.agree = {};
      for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
        const e = agree(drawn[names[i]], drawn[names[j]], { mask: ref.alpha });
        row.agree[`${names[i]}~${names[j]}`] = round({ energy: e.energy, channel: e.channel });
      }
      await sheet(`${c.name}-${c.light}`, tiles);
      report.cases.push(row);
    }
  } finally {
    await browser.close();
    vite?.kill();
  }
  const gate = gateOf(report, { whole: MODE === 'ci' && !val('--only') && !val('--paths') });
  report.gate = gate;
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  writeFileSync(join(OUT, 'report.md'), gate.markdown);
  console.log(gate.markdown);
  if (MODE === 'ci' && gate.failed.length) {
    console.error(`light bench: ${gate.failed.length} drifted past the gate`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
