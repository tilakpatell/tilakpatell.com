/* global window */
// A contact sheet of generated planets as the universe draws them from space:
// each one's look (lib/space/planetLook.js) on the galaxy's body shader
// (components/galaxy/bodies.js's buildBody), lit from the upper left, with
// its clouds and air. The first rows are the same draw as
// scripts/planet-contact-sheet.mjs (its seed and count), so the two sheets
// line up; the last rows are whole systems, each planet beside its moons,
// for judging siblings and moons apart.
//
//   node scripts/planet-look-sheet.mjs [--count 24] [--seed 1] [--systems 4] [--out lab/planets/looks]
//     [--tier high|mid|low] [--mode all|rocks|night|canon|giants|canon-gas|oceans] [--near radii]
//     [--disc px] [--names A,B] [--aim pole,chain] (each tile that many pixels; only the planets of
//     those names, in that order; each aimed at its pole or its chain of ovals) [--moons E:…;E:…] (each
//     planet's moons in a row of their own, in order: siblings past eight) [--orbit 512|1024] (each
//     wearing its own orbit map baked at that width, as the universe draws it from orbit)
//   rocks: `count` rock worlds and rocky moons, half each; night: `count` settled living
//   worlds from their night side; canon: the galaxy's own Endor, Kashyyyk, Dagobah, Tatooine and
//   grey moon, as their looks are, to show them unchanged; giants: `count` gas giants and ringed
//   worlds, each ring drawn; oceans: `count` ocean worlds, each its own sea; canon-gas: Endor's giant, Yavin and Bespin, and a belt's dust disc. --near: the camera that many radii from
//   each one's middle (2: its ground close, for a night side's grain). Each tile is also kept as <out>/<n>.png.
//
// Through a dev server it starts itself (Vite, port 5197) and Chromium's
// software GL; writes <out>/discs.png and <out>/index.json. lab/* is
// git-ignored, so nothing it writes is committed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const COUNT = Number(arg('count', 24));
const SEED = Number(arg('seed', 1));
const SYSTEMS = Number(arg('systems', 4));
const OUT = arg('out', 'lab/planets/looks');
const TIER = arg('tier', 'high');
const MODE = arg('mode', 'all');
const NEAR = Number(arg('near', 0));
const ORBIT = Number(arg('orbit', 0));
const CANON = ['endor', 'kashyyyk', 'dagobah', 'tatooine', 'moon-grey'];
const CANON_GAS = ['endor-giant', 'yavin', 'bespin'];
const PORT = Number(process.env.PORT ?? 5197); // (PORT=…: two sheets at once)
const LANDABLE = new Set(['rock', 'ice', 'desert', 'forest', 'lava', 'ocean']);
const COLS = arg('moons', '') ? 9 : 8;
const DISC = Number(arg('disc', 200));
// (only these planets, by name, from the draw: a close-up's pick)
const AIM = arg('aim', '');
const MOONS = arg('moons', '');
const NAMES = arg('names', '') ? new Set(arg('names', '').split(',')) : null;
const CAPTION = 34;

const { createServer } = await import('vite');
const vite = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, host: '127.0.0.1', watch: null }, logLevel: 'error' }); // (no watcher: nothing changes under a sheet, and proofs/.lake alone would spend every one)
await vite.listen();
let browser;
try {
  const { PLANETS } = await vite.ssrLoadModule('/src/components/expanse/flight/planets.js');
  const { makeSector } = await vite.ssrLoadModule('/src/components/expanse/gen/sector.js');
  const { UNIVERSE } = await vite.ssrLoadModule('/src/components/expanse/gen/seed.js');
  const { seeded } = await vite.ssrLoadModule('/src/lib/seeded.js');
  const { planetRowOf, moonRowOf } = await vite.ssrLoadModule('/src/lib/space/planetLook.js');
  const { moonsOf, ringBandOf } = await vite.ssrLoadModule('/src/components/expanse/gen/systems.js');

  // ── choosing: the contact sheet's draw, then whole systems ──
  const rnd = seeded(SEED);
  const roster = new Set(PLANETS.map((p) => p.id));
  const { varietyOf } = await vite.ssrLoadModule('/src/lib/space/variety.js');
  const want = MODE === 'oceans' ? (p) => p.type === 'ocean' : MODE === 'giants' ? (p) => p.type === 'gas' || p.type === 'ringed' : MODE === 'rocks' ? (p) => p.type === 'rock' : MODE === 'night' ? (p) => (p.type === 'forest' || p.type === 'ocean') && varietyOf(planetRowOf(p)).settled : (p) => LANDABLE.has(p.type);
  const rows = [];
  const seen = new Set();
  for (let tries = 0; !MOONS && MODE !== 'canon' && MODE !== 'canon-gas' && rows.length < COUNT && tries < COUNT * 400; tries++) {
    const sx = Math.floor(rnd() * 61) - 30;
    const sz = Math.floor(rnd() * 61) - 30;
    if ((sx === 0 || sx === 1) && sz === 0) continue;
    const systems = makeSector(UNIVERSE, sx, sz).systems;
    if (!systems.length) continue;
    const s = systems[Math.floor(rnd() * systems.length)];
    const p = s.planets[Math.floor(rnd() * s.planets.length)];
    const id = p.id.toLowerCase();
    if (!want(p) || roster.has(id) || seen.has(id) || (NAMES && !NAMES.has(p.name))) continue;
    seen.add(id);
    // (rocks: every other one a rocky moon of a planet the draw found)
    const m = MODE === 'rocks' && rows.length % 2 && p.moons > 0 ? moonsOf(p).find((x) => x.type === 'rocky') : null;
    if (MODE === 'rocks' && rows.length % 2 && !m) continue;
    // (a giant's ring as the generator bands it, in its radii; its seed as near.js hands it over)
    const band = MODE === 'giants' && p.rings ? ringBandOf(p) : null;
    const ring = band ? { inner: band.inner / p.radius, outer: band.outer / p.radius, seed: Number(BigInt.asUintN(20, BigInt(p.seed ?? 0))) / 1048576 } : null;
    rows.push(m ? { row: moonRowOf(m, p), label: `↳ ${m.name ?? 'moon'} · rocky`, moon: true } : { row: planetRowOf(p), label: `${p.name} · ${p.type}`, night: MODE === 'night', ring });
  }
  if (NAMES) {
    const order = [...NAMES];
    rows.sort((a, b) => order.indexOf(a.label.split(' · ')[0]) - order.indexOf(b.label.split(' · ')[0]));
    rows.forEach((r, i) => (r.at = i));
  }
  // (--moons E:sx,sz:s:p,…: each planet's moons in a row of their own, in order, for siblings past eight)
  if (MOONS)
    for (const pid of MOONS.split(';')) {
      const [, sx, sz] = /^E:(-?\d+),(-?\d+):/i.exec(pid);
      const p = makeSector(UNIVERSE, Number(sx), Number(sz)).systems.flatMap((s) => s.planets).find((x) => x.id === pid);
      const ms = moonsOf(p);
      ms.forEach((m, k) => rows.push({ row: moonRowOf(m, p), label: `${p.name} ${k} · ${m.type}`, moon: true }));
    }
  if (MODE === 'canon') for (const name of CANON) rows.push({ row: null, canon: name, label: `${name} · canon`, moon: name === 'moon-grey' });
  if (MODE === 'canon-gas') {
    for (const name of CANON_GAS) rows.push({ row: null, canon: name, label: `${name} · canon`, moon: false });
    // (a belt's dust: the ring shader at uBand 0, which a ring's own variety must leave as it was)
    rows.push({ row: null, canon: 'bespin', label: 'a belt’s dust', moon: false, ring: { inner: 1.4, outer: 2.6, band: 0, seed: 0.37 } });
  }
  const groups = [];
  const srnd = seeded(SEED + 7);
  for (let tries = 0; MODE === 'all' && groups.length < SYSTEMS && tries < 400; tries++) {
    const sx = Math.floor(srnd() * 61) - 30;
    const sz = Math.floor(srnd() * 61) - 30;
    const systems = makeSector(UNIVERSE, sx, sz).systems.filter((s) => s.planets.length >= 4 && s.planets.some((p) => p.moons > 0));
    if (!systems.length) continue;
    const s = systems[Math.floor(srnd() * systems.length)];
    const group = [];
    for (const p of s.planets) {
      group.push({ row: planetRowOf(p), label: `${p.name} · ${p.type}` });
      for (const m of p.moons > 0 ? moonsOf(p) : []) if (group.length < COLS * 2) group.push({ row: moonRowOf(m, p), label: `↳ ${m.name ?? 'moon'} · ${m.type}`, moon: true });
    }
    groups.push({ name: s.name, items: group.slice(0, COLS * 2) });
  }

  // ── drawing, in the page ──
  browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: DISC, height: DISC } });
  page.on('pageerror', (e) => console.error('page:', e.message));
  await page.goto(`http://127.0.0.1:${PORT}/scripts/fixtures/planet-look-sheet.html`);
  await page.waitForFunction(() => window.__LOOKS__?.ready === true, null, { timeout: 120000 });
  const shot = async (item) => {
    // (giants tilted toward the camera, so their poles show)
    const tilt = MODE === 'giants' || MODE === 'canon-gas' ? 0.45 : 0;
    // (--aim pole,chain: each named planet aimed in turn, the first at its pole, the second at its chain)
    const aim = AIM ? (AIM.split(',')[item.at ?? 0] ?? null) : null;
    await page.evaluate(({ row, moon, night, canon, tier, near, ring, tilt, aim, orbit }) => window.__LOOKS__.show(row, moon, { tier, night, canon, near, ring, tilt, aim, orbit }), { ...item, tier: TIER, near: NEAR, ring: item.ring ?? null, tilt, aim, orbit: ORBIT });
    return page.screenshot({ type: 'png' });
  };

  const out = `${ROOT}${OUT}`;
  mkdirSync(out, { recursive: true });
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const cap = (text, colour = '#ddd') =>
    Buffer.from(`<svg width="${DISC}" height="${CAPTION}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#111"/><text x="6" y="21" font-family="sans-serif" font-size="13" fill="${colour}">${esc(text.slice(0, 30))}</text></svg>`);
  const tiles = [];
  let row = 0;
  const place = async (items) => {
    for (const [i, it] of items.entries()) {
      const left = (i % COLS) * DISC;
      const top = (row + Math.floor(i / COLS)) * (DISC + CAPTION);
      const png = await shot(it);
      writeFileSync(`${out}/${row * COLS + i}.png`, png);
      tiles.push({ input: png, left, top }, { input: cap(it.label, it.moon ? '#9ab' : '#ddd'), left, top: top + DISC });
    }
    row += Math.ceil(items.length / COLS);
  };
  await place(rows);
  for (const g of groups) await place(g.items);
  const sheet = sharp({ create: { width: COLS * DISC, height: row * (DISC + CAPTION), channels: 3, background: '#000' } });
  await sheet.composite(tiles).png().toFile(`${out}/discs.png`);
  writeFileSync(`${out}/index.json`, `${JSON.stringify({ planets: rows.map((r) => r.label), systems: groups.map((g) => ({ name: g.name, items: g.items.map((x) => x.label) })) }, null, 2)}\n`);
  console.log(`${OUT}: ${rows.length} planets, ${groups.length} systems`);
} finally {
  await browser?.close();
  await vite.close();
}
