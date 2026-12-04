/* global window */
// What the planet flight downloads on a phone, flown and then walked: the
// endless check's `weigh` step (scripts/universe-endless-check.mjs, run only
// when `--only` names it). Walking downloads a crew figure, which the flight
// never did, and WORLD_MB['/fly'] (worlds.js, and the flight module's `mb`)
// was never measured with a walk.
//
// A fresh context at 390 × 844, a phone's (mobile, touch), with the cache
// off, the gate's question answered "always load" (as a visitor who said
// Load) and the ship the universe last flew set, so the walker's figure is
// that ship's lead. Every response's bytes over the wire (CDP's
// Network.loadingFinished encodedDataLength) are added up from the page's
// open: the code (scripts) apart from the files (models, textures, sound,
// data, fonts), since the dev server sends its modules one by one and
// unminified, which a build doesn't. `fly`: the flight opened at the
// planet, its ground in under the ship and nothing in flight for 2 s;
// `walk`: then set down (L, as the endless check's `ground` step does, the
// ship held low and slow and moved on till there's flat ground), out,
// walked about 3 s (5 m at the universe's walk), and again nothing in flight
// for 2 s; then, with `shot`, a picture of the walk.
//
//   MB, mb(bytes) → 'n.n' (MB of a million bytes)
//   createMeter(now?) → { see(method, params), settle(url), bytes() → { all, code, files },
//     came() → [{ url, bytes, code }], inFlight(), open() → [url], quiet(ms) }
//   weighFlight({ browser, base, id, quality, ship, shot }) → { fly, walk ({ all, code, files, open }), brought, waited, errors }
//     | { failed, fly?, errors }

export const MB = 1e6;
export const mb = (bytes) => (Math.round(bytes / (MB / 10)) / 10).toFixed(1);

const EVENTS = ['Network.requestWillBeSent', 'Network.responseReceived', 'Network.loadingFinished', 'Network.loadingFailed'];

// the bytes over the wire, from CDP's network events as they come
// (a dedicated worker's own script is asked for on the page and ends in the
// worker, so the page never hears it end: settle(url) lets go of one, as
// another watcher, Playwright's, sees it finish)
export function createMeter(now = () => Date.now()) {
  const open = new Map(); // requestId → url, while in flight
  const urls = new Map(); // requestId → url, till its bytes come
  const kinds = new Map(); // requestId → resource type
  const came = []; // { url, bytes, code }, in the order each ended
  let last = now();
  const end = (id) => {
    open.delete(id);
    urls.delete(id);
    kinds.delete(id);
    last = now();
  };
  return {
    see(method, e) {
      if (method === 'Network.requestWillBeSent') {
        open.set(e.requestId, e.request?.url ?? '');
        urls.set(e.requestId, e.request?.url ?? '');
        if (e.type) kinds.set(e.requestId, e.type);
        last = now();
      } else if (method === 'Network.responseReceived') {
        if (e.type) kinds.set(e.requestId, e.type);
      } else if (method === 'Network.loadingFinished') {
        came.push({ url: urls.get(e.requestId) ?? '', bytes: Number(e.encodedDataLength) || 0, code: kinds.get(e.requestId) === 'Script' });
        end(e.requestId);
      } else if (method === 'Network.loadingFailed') end(e.requestId);
    },
    settle(url) {
      for (const [id, u] of open)
        if (u === url) {
          open.delete(id);
          last = now();
          return;
        }
    },
    bytes: () => {
      const code = came.reduce((s, c) => s + (c.code ? c.bytes : 0), 0);
      const all = came.reduce((s, c) => s + c.bytes, 0);
      return { all, code, files: all - code };
    },
    came: () => came.map((c) => ({ ...c })),
    inFlight: () => open.size,
    open: () => [...open.values()],
    quiet: (ms) => open.size === 0 && now() - last >= ms,
  };
}

const QUIET = 2000; // ms with nothing in flight
const TRIES = 12; // places to try setting down, 600 m apart
const SETTLE = 120000; // ms, at most, for that

// up to `timeout` ms till `fn` holds in the page
const waitOn = (page, fn, arg, timeout) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 500 })
    .then(() => true)
    .catch(() => false);
// till nothing has been in flight for QUIET ms, up to SETTLE: whether it came
const settle = async (meter) => {
  const t = Date.now();
  while (!meter.quiet(QUIET)) {
    if (Date.now() - t > SETTLE) return false;
    await new Promise((r) => setTimeout(r, 250));
  }
  return true;
};

export async function weighFlight({ browser, base, id, quality = 'low', ship = 'rv', shot = null }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  try {
    await ctx.addInitScript(
      ([q, ship]) => {
        const set = (k, v) => window.localStorage.setItem(k, v);
        set('tp-intro', '1');
        set('tp-quality', q);
        set('tp-sound', 'off');
        set('tp-tour', 'skipped');
        set('tp-worlds', JSON.stringify('load')); // (the gate's Always load: what a visitor who said Load downloads)
        set('tp-universe-ship', JSON.stringify(ship));
      },
      [quality, ship],
    );
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const cdp = await ctx.newCDPSession(page);
    const meter = createMeter();
    for (const m of EVENTS) cdp.on(m, (e) => meter.see(m, e));
    ctx.on('requestfinished', (r) => meter.settle(r.url()));
    ctx.on('requestfailed', (r) => meter.settle(r.url()));
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const waited = {};
    await page.goto(`${base}/?universe=on&quality=${quality}#/fly/${id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    if (!(await waitOn(page, () => Boolean(window.__FLIGHT__?.landing) && Number.isFinite(window.__FLIGHT__.groundUnder()), null, 600000))) return { failed: `the flight never came up over ${id}`, errors };
    waited.fly = await settle(meter);
    const fly = { ...meter.bytes(), open: meter.open() };
    const flown = meter.came().length;
    // set down as the `ground` step does, L where there's flat ground in reach: the ship held as a
    // dive's arrival leaves it (320 m over the ground, level, 110 m/s), and put 600 m on along its
    // way for each try that finds none (at a frame or two a second, flying on is metres a frame)
    let from = null;
    for (let k = 0; k < TRIES && !from; k++) {
      if (k)
        await page.evaluate(() => {
          const f = window.__FLIGHT__;
          f.ship = { x: f.ship.x - Math.sin(f.ship.yaw) * 600, z: f.ship.z - Math.cos(f.ship.yaw) * 600 };
        });
      if (!(await waitOn(page, () => Number.isFinite(window.__FLIGHT__.groundUnder()), null, 120000))) break;
      from = await page.evaluate(() => {
        const f = window.__FLIGHT__;
        f.ship = { y: f.groundUnder() + 320, speed: 110, pitch: 0, roll: 0 };
        return f.landing.land();
      });
    }
    if (!from) return { failed: `nowhere flat to set down in ${TRIES} tries, 600 m apart`, fly, errors };
    if (!(await waitOn(page, () => window.__FLIGHT__.landing.phase === 'down', null, 300000))) return { failed: 'never set down', fly, errors };
    await page.evaluate(() => window.__FLIGHT__.landing.out());
    if (!(await waitOn(page, () => window.__FLIGHT__.landing.phase === 'walk', null, 60000))) return { failed: 'never got out', fly, errors };
    const a = await page.evaluate(() => window.__FLIGHT__.landing.walker.at());
    await page.keyboard.down('w');
    const walked = await waitOn(page, (a) => {
      const b = window.__FLIGHT__.landing.walker.at();
      return Boolean(b) && Math.hypot(b[0] - a[0], b[2] - a[2]) >= 5;
    }, a, 180000);
    await page.keyboard.up('w');
    if (!walked) return { failed: 'W never walked 5 m', fly, errors };
    waited.walk = await settle(meter);
    const walk = { ...meter.bytes(), open: meter.open() };
    if (shot) await page.screenshot({ path: shot, type: 'jpeg', quality: 80 }); // (the walk on a phone, its figure in)
    // (what the walk brought, biggest first: the crew face's code, and the lead's figure where it can be had)
    const brought = meter
      .came()
      .slice(flown)
      .sort((x, y) => y.bytes - x.bytes);
    return { fly, walk, brought, waited, errors };
  } finally {
    await ctx.close();
  }
}
