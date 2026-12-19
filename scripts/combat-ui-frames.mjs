/* global window, document, Image, requestAnimationFrame */
// The combat UI design's frames (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md): every fight's screen
// as the design draws it, laid over a plate (a real frame of that fight with no HUD on it), and each fight's pair, the
// same fight today beside the design, labelled. Drawn by the preview page scripts/preview/combat-ui/ (frames.mjs says
// what each frame shows); the lane's hand-off is docs/superpowers/HANDOFF-combat-ui.md.
//
//   npx vite --port 5173
//   node scripts/combat-ui-frames.mjs --plates [flight,tour,bright]   PLATES=<dir> SIZES=1920x1080,3840x2160,1180x820t LEVEL=low
//       shoots the plates of the flight's frames from the site itself: the universe map's far rim, one TIE held where
//       a frame wants it, the overlay hidden by one injected style and the sight's marks in the scene taken out. A
//       plate here is software GL at Low; on the owner's RTX 5090 (scripts/desktop/README.md) the same command makes
//       Ultra's. Plates of the other fights come from their own scripts (the hand-off says which) into the same dir.
//   node scripts/combat-ui-frames.mjs --kit2          OUT=<dir>: the kit's second part (kit2.html), its frames
//   node scripts/combat-ui-frames.mjs                 PLATES=<dir> TODAY=<dir> OUT=<dir> FRAMES=<ids> SIZES=… NOTE=<words>
//       renders every frame over its plate (<PLATES>/<frame's plate>-<size>.png, else <frame's plate>.png, else none)
//       to <OUT>/<frame>-<size>.png and .webp, the five ships' skins of `flight-fight`, and for each fight with a
//       picture of today (<TODAY>/<frame>.webp or .png) a pair, <OUT>/pair-<frame>.webp. Fails on a frame over the
//       design's clutter budget (§3.3), by the frame's own count (frames.mjs) and, once #3305 has it, the pictures
//       builder's count of the screen (scripts/lib/hud-census.mjs, owed by #3305).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { FRAMES, SKINS, STAR } from './preview/combat-ui/frames.mjs';

const PORT = process.env.PORT ?? '5173';
const BASE = `http://localhost:${PORT}`;
const PLATES = resolve(process.env.PLATES ?? 'lab/combat-ui/plates');
const TODAY = process.env.TODAY ? resolve(process.env.TODAY) : null;
const OUT = resolve(process.env.OUT ?? 'lab/combat-ui/frames');
const NOTE = process.env.NOTE ?? 'plate: software GL at Low (this container), layout only';
const SIZES = (process.env.SIZES ?? '1920x1080').split(',').filter(Boolean);
const ONLY = process.env.FRAMES?.split(',').filter(Boolean) ?? null;
const exe = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const sizeOf = (s) => ({ touch: s.endsWith('t'), W: Number(s.replace('t', '').split('x')[0]), H: Number(s.replace('t', '').split('x')[1]) });

// ── the plates: the flight's, from the universe map, the HUD taken off ──
// (everything hidden but the renderer's own canvas, marked as the plate's: the old HUD's radar is a canvas too)
const HIDE = 'body * { visibility: hidden !important; } canvas[data-plate] { visibility: visible !important; }';
const plates = async () => {
  const { openUniverse } = await import('./lib/flight-open.mjs');
  mkdirSync(PLATES, { recursive: true });
  for (const size of SIZES) {
    const { touch, W, H } = sizeOf(size);
    const { browser, page } = await openUniverse(BASE, { viewport: { width: W, height: H }, touch, quality: process.env.LEVEL ?? 'low', store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
    try {
      await page.evaluate(async () => {
        const d = window.__universeDebug;
        const frame = (n = 1) => window.__universe().frames(n);
        await window.__universe().pose('far-rim');
        d.state.auto = d.state.pending = null;
        d.state.ship = { ...d.state.ship, speed: 0, heading: d.state.ship.heading + 0.7 };
        if (d.throttleSet) d.throttleSet.set = 0;
        d.hunters.clear();
        d.state.held = null;
        await frame(60);
        // the sight's own marks are drawn in the scene (sightLayer.js): out of it, so the plate holds no HUD
        const out = [];
        d.scene.traverse((o) => o.name?.startsWith('sight') && out.push(o));
        for (const o of out) o.removeFromParent();
        d.renderer.domElement.dataset.plate = '';
        const ahead = (s, k, side = 0, up = 0) => ({ x: s.x - Math.sin(s.heading) * k + Math.cos(s.heading) * side, y: s.y + up, z: s.z - Math.cos(s.heading) * k - Math.sin(s.heading) * side });
        window.__plate = async (k, side, up, frames = 30) => {
          const h = d.hunters;
          if (k == null) return (await frame(frames), null); // (calm: nothing called, nothing picked)
          if (!h.targets.length) {
            h.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
            for (let i = 0; i < 240 && !h.targets.length; i++) await frame();
            const real = h.update;
            h.update = (dt, ...rest) => real.call(h, 0, ...rest);
          }
          const tie = h.targets[0];
          for (let i = 0; i < frames; i++) {
            if (tie) {
              Object.assign(tie.at, ahead(d.state.ship, k, side, up));
              d.state.lock = { id: tie.id, out: 0, manual: true }; // (picked, so the hidden overlay places its mark)
            }
            await frame();
          }
          // where the pick stands on the screen: the overlay's own mark, laid out though hidden, as a share of it
          const r = document.querySelector('.universe-lock')?.getBoundingClientRect();
          // (and its range as the overlay wrote it: frame.js's distText, in the map's own units)
          const dist = document.querySelector('.universe-lock-dist')?.textContent?.trim() || null;
          return r && r.width ? { pick: [(r.left + r.width / 2) / window.innerWidth, (r.top + r.height / 2) / window.innerHeight], size: r.width, dist } : null;
        };
      });
      await page.addStyleTag({ content: HIDE });
      const shoot = async (name, k, side, up) => {
        const at = await page.evaluate((a) => window.__plate(...a), [k, side, up]);
        await page.screenshot({ path: join(PLATES, `${name}-${size}.png`) });
        if (at) writeFileSync(join(PLATES, `${name}-${size}.json`), `${JSON.stringify(at)}\n`);
        console.log(`plate ${name}-${size}${at ? `  pick at ${at.pick.map((v) => v.toFixed(3)).join(', ')}` : ''}`);
      };
      await shoot('flight-calm', null);
      await shoot('flight-fight', 16, 3, -3);
      await page.keyboard.press('v');
      await page.waitForTimeout(800);
      await shoot('flight-seat', 14, 2.5, 1);
    } finally {
      await browser.close();
    }
  }
};

// ── the bright plates: the galaxy over Tatooine (the audit's fifth picture), the Destroyer flown on the map ──
const brightPlates = async () => {
  const { openGalaxy, openUniverse } = await import('./lib/flight-open.mjs');
  mkdirSync(PLATES, { recursive: true });
  for (const size of SIZES) {
    const { touch, W, H } = sizeOf(size);
    {
      const { browser, page } = await openGalaxy(BASE, { viewport: { width: W, height: H }, touch });
      try {
        await page.evaluate(async () => {
          // (the galaxy draws the sight's marks in its scene as the map does: out of it, so the plate holds no HUD)
          const d = window.__galaxyDebug;
          const out = [];
          d.scene.traverse((o) => o.name?.startsWith('sight') && out.push(o));
          for (const o of out) o.removeFromParent();
          d.renderer.domElement.dataset.plate = '';
          for (let i = 0; i < 20; i++) await new Promise((r) => requestAnimationFrame(() => r()));
        });
        await page.addStyleTag({ content: HIDE });
        await page.waitForTimeout(2000);
        await page.screenshot({ path: join(PLATES, `galaxy-battle-${size}.png`), timeout: 180000 });
        console.log(`plate galaxy-battle-${size}`);
      } finally {
        await browser.close();
      }
    }
    {
      const { browser, page } = await openUniverse(BASE, { viewport: { width: W, height: H }, touch, quality: process.env.LEVEL ?? 'low', store: { 'tp-universe-ship': '"destroyer"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
      try {
        await page.evaluate(async () => {
          const d = window.__universeDebug;
          await window.__universe().pose('far-rim');
          d.state.auto = d.state.pending = null;
          d.state.ship = { ...d.state.ship, speed: 0 };
          d.hunters.clear();
          d.state.held = null;
          const out = [];
          d.scene.traverse((o) => o.name?.startsWith('sight') && out.push(o));
          for (const o of out) o.removeFromParent();
          d.renderer.domElement.dataset.plate = '';
          await window.__universe().frames(60);
        });
        await page.addStyleTag({ content: HIDE });
        await page.screenshot({ path: join(PLATES, `capital-map-${size}.png`), timeout: 180000 });
        console.log(`plate capital-map-${size}`);
      } finally {
        await browser.close();
      }
    }
  }
};

// ── the capital and duel plates: the Destroyer's tour (src/runtime/imperial/), the canvas alone ──
// The helm taken on the bridge (capital-check.mjs's helm step), a battery's seat (its battery step), and the training
// room with the eye where a player's shoulder would be. The fighters are the saber lane's and are not in this plate.
const tourPlates = async () => {
  const { chromium: pw } = await import('playwright-core');
  mkdirSync(PLATES, { recursive: true });
  const quality = process.env.LEVEL ?? 'low';
  const browser = await pw.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  for (const size of SIZES) {
    const { touch, W, H } = sizeOf(size);
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => {
      for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-sound': 'off', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-tour': 'skipped' })) window.localStorage.setItem(k, v);
      window.__tpNoShaderChecks = true;
    });
    const page = await ctx.newPage();
    const open = async (query) => {
      await page.goto(`${BASE}/?quality=${quality}#/deathstar/inside?ship=destroyer&${query}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => (document.querySelector('.imperial-tour[data-ready="true"]') || document.querySelector('.imperial-views button')) && !document.querySelector('.imperial-status'), null, { timeout: 600000, polling: 500 });
    };
    const bare = () =>
      page.evaluate(() => {
        const canvas = document.querySelector('.imperial-tour canvas');
        for (const el of document.body.querySelectorAll('*')) if (el !== canvas && !el.contains(canvas)) el.style.setProperty('visibility', 'hidden', 'important');
      });
    const shoot = async (name) => {
      await page.waitForTimeout(2500);
      await page.screenshot({ path: join(PLATES, `${name}-${size}.png`), timeout: 180000 });
      console.log(`plate ${name}-${size}`);
    };
    try {
      await open('station=command');
      await page.evaluate(() => window.__imperialTour.enter());
      await bare();
      await shoot('capital-helm');
      await open('station=gunnery');
      await page.evaluate(() => window.__imperialTour.enter());
      await page.waitForFunction(() => window.__imperialTour?.room?.()?.id === 'battery', null, { timeout: 300000, polling: 500 }).catch(() => {});
      await page.waitForFunction(() => window.__imperialTour.fight?.battle?.foes?.length > 0, null, { timeout: 120000, polling: 500 }).catch(() => {});
      await bare();
      await shoot('capital-battery');
      await open('view=training');
      await bare();
      await page.evaluate(async () => {
        const cam = window.__imperialTour?.camera?.();
        if (!cam) return;
        cam.position.set(1.1, 1.72, 5.6);
        cam.lookAt(-0.4, 1.35, -1);
        for (let i = 0; i < 6; i++) await new Promise((r) => requestAnimationFrame(() => r()));
      });
      for (const f of ['saber-engaged', 'saber-unblockable', 'saber-behind', 'saber-broken', 'saber-three']) await shoot(f);
    } finally {
      await ctx.close();
    }
  }
  await browser.close();
};

// ── the frames, through the preview page ──
const plateFor = (f, size) => [`${f.plate}-${size}.png`, `${f.plate}-${size.replace('t', '')}.png`, `${f.plate}-${size}.jpg`, `${f.plate}-1920x1080.png`, `${f.plate}.png`, `${f.plate}.webp`, `${f.plate}.jpg`].map((n) => join(PLATES, n)).find(existsSync) ?? null;
const asData = (file) => `data:image/${file.endsWith('.webp') ? 'webp' : file.endsWith('.jpg') ? 'jpeg' : 'png'};base64,${readFileSync(file).toString('base64')}`;

// a PNG made WebP by the browser's own encoder, at the quality that keeps it under 1 MB
const toWebp = async (page, png) =>
  page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    for (const q of [0.9, 0.82, 0.74, 0.66, 0.58, 0.5]) {
      const url = c.toDataURL('image/webp', q);
      if (url.length * 0.75 < 1e6) return url.split(',')[1];
    }
    return c.toDataURL('image/webp', 0.42).split(',')[1];
  }, `data:image/png;base64,${png.toString('base64')}`);

// (in the page: each word's box read off the plate, drawn to a canvas at the view's size)
const brightWords = async () => {
  const img = document.getElementById('plate');
  const c = document.createElement('canvas');
  c.width = window.innerWidth;
  c.height = window.innerHeight;
  const g = c.getContext('2d');
  const s = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight); // (object-fit: cover)
  g.drawImage(img, (c.width - img.naturalWidth * s) / 2, (c.height - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  const out = [];
  for (const w of document.querySelectorAll('#hud .w')) {
    const r = w.getBoundingClientRect();
    if (!r.width || !w.textContent.trim()) continue;
    const d = g.getImageData(Math.max(0, r.left), Math.max(0, r.top), Math.max(1, Math.min(r.width, c.width - r.left)), Math.max(1, Math.min(r.height, c.height - r.top))).data;
    const lum = [];
    for (let i = 0; i < d.length; i += 4) lum.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255);
    lum.sort((a, b) => a - b);
    const p90 = lum[Math.floor(lum.length * 0.9)] ?? 0;
    if (p90 > 0.5) out.push({ text: w.textContent.trim(), p90 });
  }
  return out;
};

const census = existsSync(new URL('./lib/hud-census.mjs', import.meta.url)) ? await import('./lib/hud-census.mjs') : null;

// the frames drawn again at four times, cropped to what must be told apart
const CROPS = {
  'flight-critical': ['.plot'],
  'saber-engaged': ['.guard', '.foe'],
  'saber-unblockable': ['.guard', '.foe'],
  'saber-broken': ['.guard', '.finisher'],
  'saber-three': ['.guard', '.foe'],
};

const render = async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: exe });
  const report = { note: NOTE, census: census ? 'scripts/lib/hud-census.mjs' : 'owed by #3305', frames: [] };
  let over = 0;
  const jobs = [];
  for (const f of FRAMES) if (!ONLY || ONLY.includes(f.id)) for (const size of SIZES) if (size === '1920x1080' || STAR.includes(f.id)) jobs.push({ f, size, skin: null });
  if (!ONLY || ONLY.includes('flight-fight')) for (const skin of Object.keys(SKINS)) jobs.push({ f: FRAMES.find((x) => x.id === 'flight-fight'), size: '1920x1080', skin });
  for (const { f, size, skin } of jobs) {
    const { touch, W, H } = sizeOf(size);
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: false, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const plate = plateFor(f, size);
    // (a plate goes in as a data address, so the page needs nothing but the dev server)
    await page.addInitScript((p) => (window.__plateData = p), plate ? asData(plate) : null);
    const q = new URLSearchParams({ frame: f.id, size: `${W}x${H}`, hand: touch ? 'touch' : 'keys', note: plate ? `${NOTE}${plate.includes('1920x1080') && size !== '1920x1080' ? ' · the 1920 × 1080 plate, scaled' : ''}${f.fight === 'saber' ? ' · the training room on main: the fighters are the saber lane’s and are not in this plate' : ''}` : 'no plate yet' });
    if (skin) q.set('skin', skin);
    // (where the plate's own pick stands, written beside it by --plates: the frame's marks follow it)
    const side = plate && plate.replace(/\.(png|webp|jpg)$/, '.json');
    if (side && existsSync(side)) {
      const at = JSON.parse(readFileSync(side, 'utf8'));
      q.set('pick', at.pick.join(','));
      if (at.dist) q.set('dist', at.dist);
    }
    await page.goto(`${BASE}/scripts/preview/combat-ui/?${q}`);
    await page.waitForSelector('body[data-ready]', { timeout: 30000 });
    const said = await page.evaluate(() => window.__frame);
    const name = `${f.id}${skin ? `-skin-${skin}` : ''}-${size}`;
    const png = await page.screenshot({ path: join(OUT, `${name}.png`) });
    writeFileSync(join(OUT, `${name}.webp`), Buffer.from(await toWebp(page, png), 'base64'));
    const counted = census?.countScreen ? await census.countScreen(page) : null;
    // every word whose plate is bright under it: the brightest tenth of the plate's pixels under its box above half
    const bright = plate ? await page.evaluate(brightWords) : [];
    for (const b of bright) console.log(`  bright under “${b.text}”: the top tenth at ${b.p90.toFixed(2)}`);
    // at four times, where a mark must be told apart (ruled 17 December): the plot hurt, the duel's marks
    if (CROPS[f.id] && !skin && size === '1920x1080') {
      const boxes = (await Promise.all(CROPS[f.id].map((sel) => page.locator(sel).first().boundingBox().catch(() => null)))).filter(Boolean);
      const x0 = Math.min(...boxes.map((b) => b.x));
      const y0 = Math.min(...boxes.map((b) => b.y));
      const box = { x: x0, y: y0, width: Math.max(...boxes.map((b) => b.x + b.width)) - x0, height: Math.max(...boxes.map((b) => b.y + b.height)) - y0 };
      const cw = Math.max(160, box.width + 60);
      const ch = Math.max(140, box.height + 60);
      const big = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 4 });
      const bp = await big.newPage();
      await bp.addInitScript((d) => (window.__plateData = d), plate ? asData(plate) : null);
      await bp.goto(`${BASE}/scripts/preview/combat-ui/?${q}`);
      await bp.waitForSelector('body[data-ready]', { timeout: 120000 });
      const png4 = await bp.screenshot({ clip: { x: box.x + box.width / 2 - cw / 2, y: box.y + box.height / 2 - ch / 2, width: cw, height: ch } });
      writeFileSync(join(OUT, `${f.id}-x4.png`), png4);
      writeFileSync(join(OUT, `${f.id}-x4.webp`), Buffer.from(await toWebp(bp, png4), 'base64'));
      await big.close();
    }
    if (said.over.length) over += 1;
    report.frames.push({ name, plate: plate ? plate.split('/').pop() : null, ...said, counted, bright });
    console.log(`${name}  ${said.over.length ? `OVER ${said.over.join('; ')}` : 'within the budget'}${plate ? '' : '  (no plate)'}`);
    await ctx.close();
  }
  // the pairs: today (the audit's or the pictures builder's frame) beside the design, labelled
  if (TODAY) {
    const page = await browser.newPage({ viewport: { width: 1920 * 2 + 24, height: 1080 + 64 }, deviceScaleFactor: 1 });
    for (const f of FRAMES) {
      const today = [`${f.id}.webp`, `${f.id}.png`].map((n) => join(TODAY, n)).find(existsSync);
      const mine = join(OUT, `${f.id}-1920x1080.png`);
      if (!today || !existsSync(mine)) continue;
      await page.setContent(`<body style="margin:0;background:#0b0d12;font:500 22px system-ui;color:#e9edf3"><div style="display:flex;gap:24px"><figure style="margin:0"><figcaption style="height:64px;line-height:64px;padding-left:12px">Today</figcaption><img src="${asData(today)}" style="width:1920px;height:1080px;object-fit:cover;display:block"></figure><figure style="margin:0"><figcaption style="height:64px;line-height:64px;padding-left:12px">The design · ${f.id}</figcaption><img src="${asData(mine)}" style="width:1920px;height:1080px;display:block"></figure></div></body>`);
      await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
      const png = await page.screenshot();
      writeFileSync(join(OUT, `pair-${f.id}.webp`), Buffer.from(await toWebp(page, png), 'base64'));
      console.log(`pair-${f.id}`);
    }
  }
  writeFileSync(join(OUT, 'combat-ui-frames.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
  if (over) {
    console.error(`${over} frame(s) over the clutter budget`);
    process.exitCode = 1;
  }
};

// ── the kit's second part, drawn by its own code (scripts/preview/combat-ui/kit2.html) ──
//   node scripts/combat-ui-frames.mjs --kit2   OUT=<dir>   names, the rings, the tablets both ways up, the Falcon's scope
const kit2 = async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: exe });
  const shots = [
    ['names', 'part=names&size=1920x1080', 1920, 1080, 'flight-calm'],
    ['rings-pass', 'part=rings&pass=speed,angle,off', 1920, 1080, null],
    ['rings-fail', 'part=rings&pass=speed', 1920, 1080, null],
    ['scope', 'part=scope', 1920, 900, null],
  ];
  for (const fight of ['flight', 'helm', 'duel'])
    for (const [w, h] of [[1180, 820], [820, 1180]]) shots.push([`tablet-${fight}-${w}x${h}`, `part=tablet&fight=${fight}&size=${w}x${h}`, w, h, { flight: 'flight-fight', helm: 'capital-helm', duel: 'saber-engaged' }[fight]]);
  for (const [name, query, w, h, plateName] of shots) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: name.startsWith('tablet') });
    const page = await ctx.newPage();
    const plate = plateName && [`${plateName}-1920x1080.png`].map((n) => join(PLATES, n)).find(existsSync);
    await page.addInitScript((d) => (window.__plateData = d), plate ? asData(plate) : null);
    await page.goto(`${BASE}/scripts/preview/combat-ui/kit2.html?${query}&size=${w}x${h}`);
    await page.waitForSelector('body[data-ready]', { timeout: 60000 });
    const png = await page.screenshot({ path: join(OUT, `kit2-${name}.png`) });
    writeFileSync(join(OUT, `kit2-${name}.webp`), Buffer.from(await toWebp(page, png), 'base64'));
    console.log(`kit2-${name}${plate ? '' : '  (no plate)'}`);
    await ctx.close();
  }
  await browser.close();
};

const which = process.argv[process.argv.indexOf('--plates') + 1] ?? 'flight';
if (process.argv.includes('--kit2')) await kit2();
else if (process.argv.includes('--plates')) {
  if (which.includes('flight')) await plates();
  if (which.includes('tour')) await tourPlates();
  if (which.includes('bright')) await brightPlates();
} else await render();
