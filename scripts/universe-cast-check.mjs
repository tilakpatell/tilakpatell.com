/* global window, document */
// The living cast in space (lane C), checked in a browser: a hunter met,
// hit from behind and let go home, a reload, and the same person back in
// the next pack of its faction, its name and epithet on the lock, scorched
// where it was hit, carrying what it learnt (a trait it didn't have) and
// saying a line about last time; then the same in a pocket universe, whose
// people are its own and whose ledger is its own. Headless Chromium on the
// dev server (software WebGL on Linux).
//
//   node scripts/universe-cast-check.mjs [crew=xwing] [pocket word=bright sea]
// BASE set (a dev server already up) it uses that; CHROME is the Chromium to use.

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const out = 'docs/superpowers/evidence/living-cast';
const crew = process.argv[2] ?? 'xwing';
const word = process.argv[3] ?? 'bright sea';
const factionOf = { xwing: 'empire', falcon: 'empire', cruiser: 'federation', rv: 'cartel' };
const kindOf = { empire: 'interceptor', federation: 'gunship', cartel: 'lowrider' };
mkdirSync(out, { recursive: true });

let server = null;
let base = process.env.BASE;
if (!base) {
  const { createServer } = await import('vite');
  server = await createServer({ server: { host: '127.0.0.1', port: 5295, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await server.listen();
  base = 'http://127.0.0.1:5295';
}
const args = process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? chromium.executablePath(), args });
const errors = [];
const problems = [];
const check = (ok, what) => {
  console.log(ok ? 'ok  ' : 'FAIL', what);
  if (!ok) problems.push(what);
};
const faction = factionOf[crew];
const kind = kindOf[faction];

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((s) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-sound', 'off');
    window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
  }, crew);
  const page = await ctx.newPage();
  let phase = 'start';
  page.on('pageerror', (e) => errors.push(`[${phase}] ${String(e)}`));
  page.on('console', (m) => m.type() === 'error' && !/GPU stall|swiftshader|WebGL/i.test(m.text()) && errors.push(`[${phase}] ${m.text()}`));
  const dbg = (fn, arg) => page.evaluate(fn, arg);
  let loads = 0;
  const open = async (hash) => {
    // (a page load each time, never a hash change in the page that's up: `n` makes the address new)
    loads += 1;
    phase = `load ${loads}`;
    await page.goto(`${base}/?quality=low&n=${loads}#${hash}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.cast, null, { timeout: 240000 });
    await page.waitForTimeout(1500);
    await dbg(() => {
      const d = window.__universeDebug;
      d.state.auto = null;
      d.state.shield = 100;
      d.state.ship = { ...d.state.ship, x: 0, y: 40, z: 320, heading: 0, pitch: 0, bank: 0, speed: 8, vy: 0 };
      d.events.clear();
    });
    phase = `page ${loads}`;
  };
  // the scene's clock, waited on (software WebGL is slow)
  const until = async (fn, arg, secs = 120) => {
    for (let i = 0; i < secs * 2; i++) {
      const r = await dbg(fn, arg);
      if (r) return r;
      await page.waitForTimeout(500);
    }
    return null;
  };

  // one meeting: a hunter of `faction` hit from behind and let go home
  const meet = async () => {
    const met = await dbg(([f, k]) => {
      const d = window.__universeDebug;
      d.hunters.pack(f, d.state.ship, { size: 1, ace: false, kinds: [k] });
      const h = d.hunters.live.at(-1);
      // your hits, as the guns' land (hunterShot): from behind, close enough to tell
      d.hunters.damage(h.id, Math.ceil(h.hp * 0.6));
      d.cast.space.hit(h.id, { d: 10, behind: true });
      h.pack.lost = 99; // (it has lost you: the pack breaks off and flies for home, hunterRules.js)
      return { id: h.id, cast: h.cast?.id ?? null, name: h.target.name ?? null };
    }, [faction, kind]);
    // home: where it was flying, to be gone (hunterRules.js's LEAVE.at)
    await until((id) => {
      const d = window.__universeDebug;
      d.state.shield = 100;
      const h = d.hunters.live.find((x) => x.id === id);
      if (h?.alive && h.home) Object.assign(h.pos, h.home);
      return !h?.alive;
    }, met.id);
    const r = await dbg((id) => window.__universeDebug.cast.ledger.get(id), met.cast);
    return { met, r };
  };
  // after a reload: the next pack of its faction
  const again = async (id) => {
    await page.waitForTimeout(500);
    return dbg(([f, who]) => {
      const d = window.__universeDebug;
      d.hunters.clear();
      d.hunters.pack(f, d.state.ship, { size: 3, ace: false });
      const h = d.hunters.live.find((x) => x.cast?.id === who);
      if (!h) return null;
      return { name: h.target.name, back: h.cast.back, counter: h.cast.counter ?? null, traits: h.type.traits ?? [], scorched: Boolean(h.view?.scorched), note: d.state.note?.text ?? null, record: d.cast.ledger.get(who) };
    }, [faction, id]);
  };
  const comms = () => until(() => document.querySelector('.universe-said')?.textContent ?? null, null, 30);

  for (const [where, hash] of [['home', '/universe'], ['pocket', `/universe?seed=${encodeURIComponent(word)}`]]) {
    await open(hash);
    const u = await dbg(() => window.__universeDebug.cast.ledger.universe);
    check(u === (where === 'home' ? 'tilakverse' : word), `${where}: the ledger is ${u}`);
    const { met, r } = await meet();
    console.log(`${where} met:`, JSON.stringify({ id: met.cast, name: met.name, status: r?.status, due: r?.due, marks: r?.marks, tally: r?.tally }));
    check(Boolean(met.cast && met.name), `${where}: the hunter is somebody (${met.name})`);
    check(r?.status === 'gone' && r?.due?.why === 'revenge', `${where}: it got home, with cause`);
    check(r?.marks?.includes('scar'), `${where}: marked by what hit it`);
    // a reload, with nothing flushed by hand: the page's leaving saves it
    await open(hash);
    const b = await again(met.cast);
    console.log(`${where} back:`, JSON.stringify(b && { name: b.name, counter: b.counter, traits: b.traits, scorched: b.scorched, note: b.note, met: b.record?.tally?.met }));
    check(Boolean(b?.back), `${where}: the same person is back in the next pack`);
    check(Boolean(b?.name && / the /.test(b.name)), `${where}: its name and epithet on the lock (${b?.name})`);
    check(b?.counter === 'holdoff' && b.traits.includes('holdoff'), `${where}: beaten on its tail, it keeps its distance now`);
    check(Boolean(b?.scorched), `${where}: scorched where it was hit`);
    const said = await comms();
    console.log(`${where} said:`, said);
    check(Boolean(said && /tail|distance/i.test(said)), `${where}: a line about last time`);
    await page.screenshot({ path: `${out}/lane-c-back-${where}.jpg`, type: 'jpeg', quality: 70, timeout: 90000 });
    if (where === 'home') {
      const home = met.cast;
      // the pocket's first look: nobody from home
      await open(`/universe?seed=${encodeURIComponent(word)}`);
      const none = await dbg((id) => window.__universeDebug.cast.ledger.get(id), home);
      check(none === null, 'pocket: the home universe’s hunter is not in the pocket’s ledger');
    }
  }
} finally {
  await browser.close();
  await server?.close();
}
for (const e of errors) console.log('error:', e);
check(errors.length === 0, `no errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
console.log(problems.length ? `\n${problems.length} problem(s)` : '\neverything green');
process.exit(problems.length ? 1 : 0);
