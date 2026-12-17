/* global window, document, getComputedStyle */
// Six-frame strips of the flight screen’s changes (the combat UI lane’s pictures, #3001 7799756287): for each change,
// the page at 0, 50, 100, 150, 250 and 400 ms after it, and the frame after the last (416 ms), on a clock this script
// steps. The runner’s own hold (scripts/lib/combat-ui/page.mjs) stops the page’s frames but cannot step the CSS
// clock, so this script does: once the change has taken (the map’s data-state written, the voice line said), it holds
// the page’s frames (requestAnimationFrame queued, the scene still), pauses every animation the page has
// (document.getAnimations(): the transitions and keyframes of the HUD’s sheets) and seeks each to the time, then
// shoots. A time is a transition’s own: 0 is the frame its style changed in, one frame (about 16 ms of the page’s
// clock) after the cause, which the strips say. With --reduced the page prefers reduced motion, and every frame of a
// strip must be the same picture: a cut.
//
// The changes (the flight screen, piece 2):
//   fight-begins  a TIE’s bolts on you (hurt): navigation, help, the hold, the view switch and the faces leave
//   fight-ends    the foe gone and the fight’s time out (presence.js’s FIGHT_MS): they come back
//   voice         a crew’s line said in a fight: a caption, not the card (through the comms’ own handle, found
//                 from its element, as the page hands it lines)
//
// Here, against a dev server (software GL: layout and behaviour, never a look or a frame time):
//   node scripts/combat-ui-strips.mjs [--serve] [--port 5183] [--sizes 1920x1080,1180x820t,820x1180t]
//     [--reduced] [--tag after] [--out lab/combat-ui-strips]
// Writes <out>/<change>-<size>[-reduced][-<tag>].webp (the six frames and the one after, in a row, each labelled)
// and strips.json (what the page said at each frame: the map’s state, what is away, the caption, how many animations
// ran). Exit 1 if a change did not take.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { openUniverse } from './lib/flight-open.mjs';
import { sizeOf } from './lib/combat-ui/plan.mjs';

const TIMES = [0, 50, 100, 150, 250, 400, 416];
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const has = (k) => process.argv.includes(`--${k}`);
const port = Number(arg('port', 5183));
const sizes = arg('sizes', '1920x1080,1180x820t,820x1180t').split(',');
const reduced = has('reduced');
const tag = arg('tag', '');
const out = arg('out', 'lab/combat-ui-strips');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const server = has('serve')
  ? await (await import(pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href)).createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' })
  : null;
if (server) await server.listen();
mkdirSync(out, { recursive: true });
const report = { made: new Date().toISOString(), reduced, times: TIMES, strips: [] };
let failed = 0;

// in the page: the hands (the flight surface’s, cut to what a strip needs) and the clock’s hold
const hands = () => {
  const d = window.__universeDebug;
  const frame = (n = 1) => window.__universe().frames(n);
  const map = () => document.querySelector('.universe-map');
  const real = window.requestAnimationFrame.bind(window);
  let queue = null;
  window.requestAnimationFrame = (cb) => (queue ? (queue.push(cb), -queue.length) : real(cb));
  let paused = [];
  const S = (window.__st = { d, frame, map });
  S.until = async (ok, n = 600) => {
    for (let i = 0; i < n; i++) {
      if (ok()) return true;
      await frame();
    }
    return ok();
  };
  S.rest = async () => {
    await window.__universe().pose('far-rim');
    d.state.auto = d.state.pending = null;
    d.state.ship = { ...d.state.ship, speed: 0, heading: d.state.ship.heading + 0.7 };
    if (d.throttleSet) d.throttleSet.set = 0;
    d.hunters.clear();
    d.state.lock = null;
    d.state.shield = 100;
    await frame(60);
  };
  // the comms’ own handle, as the page hands it lines (Universe.jsx’s `comms`), found from its element’s fiber
  S.say = (text) => {
    const el = document.querySelector('.universe-comms');
    const key = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    for (let f = key ? el[key] : null; f; f = f.return) {
      const c = f.memoizedProps?.control;
      if (c?.current?.handle && f.memoizedProps.crew) {
        c.current.handle({ type: 'lines', lines: [['comms', text, null, { name: 'Wing two', color: '#e8a070' }]], urgent: true });
        return true;
      }
    }
    return false;
  };
  // the clock held: the frames queued, every animation paused; seek(t) sets each to t ms of its own time
  S.hold = () => {
    queue ??= [];
    for (const el of document.querySelectorAll('.universe-map, .universe-map *, .universe-comms *, .view-switch, .universe-hint, .universe-prompt')) getComputedStyle(el).opacity; // (the style brought up to date: the transitions made)
    paused = document.getAnimations();
    for (const a of paused) a.pause();
    return paused.length;
  };
  S.seek = (t) => {
    for (const a of paused) a.currentTime = t;
    const m = map();
    const cap = document.querySelector('.universe-caption');
    const card = document.querySelector('.universe-line');
    const navEl = document.querySelector('.universe-hud > span.universe-nav');
    return {
      state: m?.getAttribute('data-state') ?? null,
      away: m?.getAttribute('data-away') ?? null,
      caption: cap && !cap.hidden ? cap.textContent.trim() : null,
      card: Boolean(card && card.getBoundingClientRect().width > 0 && getComputedStyle(card.querySelector('.universe-portrait') ?? card).display !== 'none'),
      navOpacity: navEl ? Number(getComputedStyle(navEl).opacity).toFixed(2) : null,
      running: paused.length,
    };
  };
  S.release = () => {
    for (const a of paused) a.play();
    paused = [];
    const q = queue ?? [];
    queue = null;
    for (const cb of q) real(cb);
  };
};

// one strip: a cause run, then the frames at TIMES, joined in a row
async function strip(page, size, name, cause, note) {
  const took = await page.evaluate(cause);
  if (!took) {
    failed++;
    report.strips.push({ name, size, took: false });
    console.log(`FAIL ${name} ${size}: the change did not take`);
    return;
  }
  const running = await page.evaluate(() => window.__st.hold());
  const frames = [];
  const said = [];
  try {
    for (const t of TIMES) {
      said.push({ t, ...(await page.evaluate((x) => window.__st.seek(x), t)) });
      frames.push(await page.screenshot());
    }
  } finally {
    await page.evaluate(() => window.__st.release());
  }
  const { width, height } = sizeOf(size);
  const w = Math.round(width / 3);
  const h = Math.round((w * height) / width);
  const label = (t) => Buffer.from(`<svg width="${w}" height="28"><rect width="${w}" height="28" fill="#000"/><text x="8" y="20" font-family="sans-serif" font-size="16" fill="#fff">${name} · ${t === 416 ? '400 ms + one frame' : `${t} ms`}${reduced ? ' · reduced' : ''}</text></svg>`);
  const tiles = await Promise.all(frames.map((f) => sharp(f).resize(w, h).toBuffer()));
  const cols = 4;
  const rows = Math.ceil(tiles.length / cols);
  const comp = [];
  tiles.forEach((b, i) => {
    const x = (i % cols) * w;
    const y = Math.floor(i / cols) * (h + 28);
    comp.push({ input: label(TIMES[i]), left: x, top: y }, { input: b, left: x, top: y + 28 });
  });
  const file = join(out, `${name}-${size}${reduced ? '-reduced' : ''}${tag ? `-${tag}` : ''}.webp`);
  await sharp({ create: { width: w * cols, height: rows * (h + 28), channels: 3, background: '#111' } })
    .composite(comp)
    .webp({ quality: 72 })
    .toFile(file);
  const same = frames.every((f) => f.equals(frames[0]));
  report.strips.push({ name, size, took: true, note, running, sameEveryFrame: same, said, file });
  console.log(`${file}: ${running} animations held, every frame the same: ${same}; state ${said[0].state}, nav opacity ${said.map((s) => s.navOpacity).join('/')}`);
}

for (const size of sizes) {
  const view = sizeOf(size);
  const { browser, page } = await openUniverse(`http://127.0.0.1:${port}`, { viewport: { width: view.width, height: view.height }, touch: view.touch, store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  try {
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(hands);
    await page.evaluate(() => window.__st.rest());
    // a fight begins: one hurt from a TIE called on you (the presence’s shot), until the map says fight
    await strip(
      page,
      size,
      'fight-begins',
      async () => {
        const S = window.__st;
        await S.until(() => S.map()?.getAttribute('data-state') === 'calm', 120);
        S.d.hunters.pack('empire', S.d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
        await S.until(() => S.d.hunters.targets.length, 240);
        S.d.hurt(3);
        return S.until(() => S.map()?.getAttribute('data-state') === 'fight', 30);
      },
      'hurt(3) with a TIE called; 0 ms is the frame the map was marked fight',
    );
    // the voice line in a fight: a caption
    await strip(page, size, 'voice', async () => window.__st.say('Two more coming round.') && window.__st.until(() => !document.querySelector('.universe-caption')?.hidden, 60), 'a crew line through the comms’ handle while fight; 0 ms is the frame the caption showed');
    // a fight ends: the foe cleared, the fight’s time (6 s) runs out, until the map leaves fight
    await strip(
      page,
      size,
      'fight-ends',
      async () => {
        const S = window.__st;
        S.d.hunters.clear();
        S.d.state.lock = null;
        S.d.state.shield = 100;
        return S.until(() => !['fight', 'critical'].includes(S.map()?.getAttribute('data-state')), 1200);
      },
      'the hunters cleared; 0 ms is the frame the map left fight (presence.js’s FIGHT_MS after the last shot)',
    );
  } catch (e) {
    failed++;
    console.log(`FAIL ${size}: ${String(e?.message ?? e).slice(0, 300)}`);
  } finally {
    await browser.close();
  }
}
writeFileSync(join(out, `strips${reduced ? '-reduced' : ''}${tag ? `-${tag}` : ''}.json`), JSON.stringify(report, null, 2));
await server?.close();
process.exit(failed ? 1 : 0);
