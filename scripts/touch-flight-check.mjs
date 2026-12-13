/* global window, document, getComputedStyle, innerWidth, innerHeight, requestAnimationFrame, PointerEvent */
// A browser check of flying by touch on a tablet (universe/controls.js's
// steerInput: the touch stick feeding the Throttle's Set it, the slide rocker's
// strafe; the HUD kit's FlightHud drawing the rocker, its row in the grid,
// the bar's mark and the SET readout). Real touch events (the DevTools
// protocol's), so the stick and the rocker get a touch pointer, at a tablet's
// 1024 × 768 and 744 × 1133 upright, and one run in the galaxy at 1024:
//   at Roll (A and D as it comes) there's no rocker: the quiet grid's three
//     rows and its --thumbs-h as they were
//   at Strafe the rocker is there, its halves a finger's (44 px or more), in
//     a row of its own the grid grows by, over nothing, the jump button and
//     the prompt line clear of the grid
//   at Set it the stick's up nudges the speed set: the readout says SET while
//     the thumb moves it, the bar and its mark 8 px or taller, and once the
//     thumb lifts the readout goes and the speed holds
//   the rocker's ▶ held slides the ship right and ◀ left, its nose held
//   at Hold W the stick's up is the throttle while held, and let go the ship
//     coasts down, the readout never SET
// With the dev server up (npx vite --port 5173):
//   node scripts/touch-flight-check.mjs   (ONLY=1024,744,galaxy: some of it)
// PORT=5175 for a dev server on another port; OUT=dir for the pictures.
import { chromium } from 'playwright-core';

const out = process.env.OUT ?? null;
const PORT = process.env.PORT ?? '5173';
const only = (k) => !process.env.ONLY || process.env.ONLY.split(',').includes(k);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const SIZES = { 1024: { width: 1024, height: 768 }, 744: { width: 744, height: 1133 } };

async function visit(viewport, controls, route = 'universe') {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await ctx.addInitScript((c) => {
    for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': '"xwing"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-universe-controls': JSON.stringify(c) })) window.localStorage.setItem(k, v);
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
  }, controls);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/status of 403 \(rate limit exceeded\)/.test(m.text()) && errors.push(m.text()));
  const debug = route === 'universe' ? '__universeDebug' : '__galaxyDebug';
  await page.goto(`http://localhost:${PORT}/?quality=low#/${route === 'universe' ? 'universe' : 'galaxy/tatooine'}`, { timeout: 300000 });
  await page.waitForFunction((d) => window[d]?.state?.ship && !window[d].state.jump, debug, { timeout: 300000, polling: 500 });
  await page.waitForFunction(() => !document.body.innerText.includes('Tuning for this screen'), null, { timeout: 200000, polling: 1000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y, id: 1 })) });
  // a thumb on the open map, dragged up by `up` px and held there `ms`, `during` asked while it's held; then lifted
  const drag = async (up, ms, during = null) => {
    const [x, y] = await open(up);
    await touch('touchStart', [[x, y]]);
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', [[x, y - (up * i) / 8]]);
      await page.waitForTimeout(30);
    }
    const end = Date.now() + ms;
    let seen = null;
    while (Date.now() < end) {
      await touch('touchMove', [[x + (Date.now() % 2), y - up]]); // (a thumb is never quite still)
      await page.waitForTimeout(120);
      if (during && !seen) seen = await during();
    }
    await touch('touchEnd', []);
    return seen;
  };
  // (where a thumb lands on the open map: the left of the screen, where the map's own canvas is what's under it, and under
  // it still `up` px higher, not a place's label or a part of the HUD)
  const open = (up) =>
    page.evaluate((u) => {
      const bare = (x, y) => document.elementFromPoint(x, y)?.matches('.universe-map canvas:not(.fc-radar)') ?? false;
      for (let y = innerHeight * 0.3; y < innerHeight * 0.7; y += 16) for (let x = innerWidth * 0.08; x < innerWidth * 0.4; x += 16) if (bare(x, y) && bare(x, y - u) && bare(x + 24, y - u / 2)) return [x, y];
      return [innerWidth * 0.22, innerHeight * 0.32];
    }, up);
  // a finger held on an element's middle `ms`, `sample` read meanwhile, the most of it kept
  const hold = async (sel, ms, sample) => {
    const r = await page.evaluate((q) => {
      const b = document.querySelector(q)?.getBoundingClientRect();
      return b && [b.x + b.width / 2, b.y + b.height / 2];
    }, sel);
    if (!r) return null;
    await touch('touchStart', [r]);
    const end = Date.now() + ms;
    let most = 0;
    while (Date.now() < end) {
      await page.waitForTimeout(100);
      const v = await sample();
      if (Math.abs(v) > Math.abs(most)) most = v;
    }
    await touch('touchEnd', []);
    return most;
  };
  const grid = () =>
    page.evaluate(() => {
      const g = document.querySelector('.universe-thumbs');
      if (!g) return null;
      const box = (el) => {
        const b = el.getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      };
      const page = g.closest('.universe-page') ?? g.parentElement;
      const shown = (el) => el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
      const kids = [...g.children].filter((k) => k.getBoundingClientRect().width > 0 && getComputedStyle(k).opacity !== '0').map((k) => ({ cls: k.className, ...box(k) }));
      return {
        box: box(g),
        rows: getComputedStyle(g).gridTemplateRows.split(' ').length,
        thumbsH: page.style.getPropertyValue('--thumbs-h'),
        rocker: [...g.querySelectorAll('.universe-strafe')].map(box),
        kids,
        jump: [...document.querySelectorAll('.universe-jump, .galaxy-jumpbtn')].filter(shown).map(box),
        prompt: [...document.querySelectorAll('.universe-prompt')].filter(shown).map(box),
      };
    });
  return { ctx, page, errors, debug, drag, hold, grid, touch };
}
const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const readout = (page) =>
  page.evaluate(() => {
    const n = document.querySelector('.fc-speed-n');
    const sub = document.querySelector('.fc-sub');
    const bar = document.querySelector('.fc-speed');
    const mark = bar && getComputedStyle(bar, '::after');
    return {
      text: n?.textContent ?? '',
      shown: Boolean(sub && getComputedStyle(sub).display !== 'none' && n.getBoundingClientRect().width > 0),
      px: n ? parseFloat(getComputedStyle(n).fontSize) : 0,
      rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      nudge: Boolean(bar?.hasAttribute('data-nudge')),
      bar: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
      mark: mark && mark.content !== 'none' ? parseFloat(mark.height) : 0,
      // (the deflectors' box clear of the hold's card over it: the box keeps its height while it says SET)
      clear: (() => {
        const box = n?.closest('.fc-ship')?.getBoundingClientRect();
        const card = [...document.querySelectorAll('.universe-map *')].filter((e) => /^Hold\b/.test(e.textContent.trim()) && !e.contains(n) && e.getBoundingClientRect().height > 20 && e.getBoundingClientRect().height < 90).sort((x, y) => y.getBoundingClientRect().width - x.getBoundingClientRect().width)[0];
        if (!box || !card) return true;
        const c = card.getBoundingClientRect();
        return !(box.left < c.right && c.left < box.right && box.top < c.bottom && c.top < box.bottom);
      })(),
      // (the figure and the bar inside the deflectors' box, not cut off at its edges nor spilling out of it)
      inside: Boolean(
        n &&
          bar &&
          n.closest('.fc-ship') &&
          [n, bar].every((el) => {
            const b = el.getBoundingClientRect();
            const box = n.closest('.fc-ship').getBoundingClientRect();
            return b.left >= box.left - 0.5 && b.right <= box.right + 0.5 && b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5;
          }),
      ),
    };
  });
// (the scene's ship still and on its own, the throttle set at nothing: each leg starts from rest)
const still = (page, d) =>
  page.evaluate((k) => {
    const s = window[k].state;
    s.auto = null;
    s.ship = { ...s.ship, speed: 0, side: 0 };
    window[k].throttleSet.set = 0;
  }, d);
const ship = (page, d) => page.evaluate((k) => ({ speed: window[k].state.ship.speed, side: window[k].state.ship.side || 0, heading: window[k].state.ship.heading, set: window[k].throttleSet.set }), d);

// the touch HUD on one map at one size: Roll, then Strafe with Set it, then Strafe with Hold W
async function run(name, viewport, route = 'universe') {
  const shot = async (page, what) => out && (await page.screenshot({ path: `${out}/touch-flight-${name}-${what}.png` }));
  // at Roll: no rocker, the grid as it was
  if (route === 'universe') {
    const v = await visit(viewport, { ad: 'roll', throttle: 'hold' }, route);
    await v.drag(40, 200); // (the first drag tucks the sheet away upright, which shows the grid)
    await v.page.waitForTimeout(1500);
    const g = await v.grid();
    ok(g && g.rocker.length === 0 && g.rows === 3, `${name}: at Roll there's no rocker, and the quiet grid has its three rows (${g?.rows})`);
    ok(g && g.thumbsH === `${Math.round(g.box.h)}px` && Math.round(g.box.h) === 52 + 52 + 76 + 16, `${name}: --thumbs-h as it was (${g?.thumbsH})`);
    // (out of a fight the Target button and the powers are faded, but keep their cells: none lies over another)
    const cells = await v.page.evaluate(() => {
      const b = document.querySelector('.universe-target');
      if (!b) return null;
      const me = b.getBoundingClientRect();
      const over = [...document.querySelectorAll('.universe-thumbs > *, .universe-thumbs .hud-power')].filter((el) => {
        const o = el.getBoundingClientRect();
        return el !== b && o.width > 0 && me.x < o.right && o.x < me.right && me.y < o.bottom && o.y < me.bottom;
      });
      return { planet: Boolean(document.querySelector('.universe-thumbs .hud-power[data-slot="planet"]')), over: over.map((el) => el.className + (el.dataset.slot ? `[${el.dataset.slot}]` : '')) };
    });
    ok(cells && cells.over.length === 0, `${name}: at Roll the Target button's cell is its own, the planet power's tile${cells?.planet ? '' : ' (none)'} beside it (${cells?.over.join(', ') || 'clear'})`);
    await shot(v.page, 'roll');
    ok(v.errors.length === 0, `${name}: no page errors at Roll (${v.errors.slice(0, 2).join(' | ') || 'none'})`);
    await v.ctx.close();
  }

  // at Strafe, with the Throttle at Set it
  const v = await visit(viewport, { ad: 'strafe', throttle: 'set' }, route);
  const { page, debug } = v;
  await v.drag(40, 200);
  await page.waitForTimeout(1500);
  if (process.env.DEBUG) console.log('--   after the first drag', JSON.stringify(await page.evaluate((k) => ({ drag: window[k].state.drag, stick: window[k].state.stick }), debug)));
  const g = await v.grid();
  ok(g && g.rocker.length === 2 && g.rocker.every((b) => b.w >= 44 && b.h >= 44), `${name}: at Strafe the rocker’s there, its halves a finger’s (${g?.rocker.map((b) => `${Math.round(b.w)}×${Math.round(b.h)}`).join(', ')})`);
  ok(g && g.rows === 4 && g.thumbsH === `${Math.round(g.box.h)}px` && Math.round(g.box.h) === 52 * 3 + 76 + 24, `${name}: in a row of its own the grid grows by, --thumbs-h measuring it (${g?.rows} rows, ${g?.thumbsH})`);
  const rocker = g?.kids.find((k) => /universe-strafes/.test(k.cls));
  const under = rocker ? g.kids.filter((k) => k !== rocker && meets(k, rocker)).map((k) => k.cls) : ['no rocker'];
  ok(under.length === 0, `${name}: the rocker lies over nothing in the grid (${under.join(', ') || 'clear'})`);
  const over = g ? [...g.jump, ...g.prompt].filter((b) => meets(b, g.box)) : [];
  ok(g && over.length === 0, `${name}: the jump button and the prompt line are clear of the grid (${g?.jump.length} jump, ${g?.prompt.length} prompt)`);
  // the stick's up at Set it: SET while it moves the set, the speed held once the thumb lifts
  await still(page, debug);
  await page.waitForTimeout(500);
  let during = null;
  let shown = false;
  await v.drag(140, 2400, async () => {
    const r = await readout(page);
    if (!(r.nudge && r.shown && r.text.startsWith('SET'))) return null;
    during ??= r;
    // (two figures: the thumb still on the stick, the readout at its widest yet)
    if (!shown && Number(r.text.slice(4)) >= 10) {
      shown = true;
      during = r;
      await shot(page, 'set');
    }
    return null;
  });
  if (process.env.DEBUG) console.log('--  ', JSON.stringify(await page.evaluate((k) => ({ stick: window[k].state.stick, set: window[k].throttleSet, speed: window[k].state.ship.speed, frozen: window[k].state.frozen, at: document.elementFromPoint(100, 300)?.className }), debug)), JSON.stringify(await v.grid().then((g) => g && g.box)));
  ok(Boolean(during), `${name}: at Set it, the readout says the speed set while the thumb moves it (${during?.text ?? 'never SET'})`);
  ok(during && during.px >= 0.7 * during.rem, `${name}: in the readout’s type, at least 0.7 rem (${during?.px} px)`);
  ok(during && during.inside && shown, `${name}: its two figures and the bar inside the deflectors’ box, not cut off (${during?.text}, inside: ${during?.inside})`);
  ok(during && during.clear, `${name}: the deflectors’ box runs into nothing over it while it says SET (the hold’s card: ${during?.clear ? 'clear' : 'overlapped'})`);
  ok(during && during.bar >= 8 && during.mark >= 8, `${name}: the bar and its mark 8 px or taller by touch (${during?.bar}, ${during?.mark})`);
  await page.waitForTimeout(500);
  const after = await readout(page);
  ok(!after.nudge && !(after.shown && after.text.startsWith('SET')), `${name}: once the thumb lifts, the SET readout goes (${after.text}, shown: ${after.shown})`);
  const a = await ship(page, debug);
  await page.waitForTimeout(3000);
  const b = await ship(page, debug);
  ok(a.set > 0.3 && Math.abs(b.set - a.set) < 1e-9, `${name}: the speed set holds with the thumb lifted (${a.set.toFixed(2)} → ${b.set.toFixed(2)})`);
  ok(b.speed > 0 && b.speed >= a.speed * 0.95, `${name}: and the ship holds its speed, not coasting (${a.speed.toFixed(2)} → ${b.speed.toFixed(2)})`);
  // the rocker: ▶ held slides it right, ◀ left, the nose held
  const h0 = (await ship(page, debug)).heading;
  const right = await v.hold('.universe-strafe:last-child', 1500, async () => (await ship(page, debug)).side);
  await page.waitForTimeout(800);
  const left = await v.hold('.universe-strafe:first-child', 1500, async () => (await ship(page, debug)).side);
  const h1 = (await ship(page, debug)).heading;
  ok(right > 0.5 && left < -0.5, `${name}: ▶ held slides it right and ◀ left (side ${right?.toFixed(2)}, ${left?.toFixed(2)})`);
  ok(Math.abs(h1 - h0) < 0.05, `${name}: its nose held while it slides (${(h1 - h0).toFixed(3)} rad)`);
  await shot(page, 'strafe');
  // the Target button (lane 2, slice 4): three TIEs held still and marked on you, as a fight's runs mark them (two
  // ahead, in the guns' cone, one close behind): the button a finger's and over nothing; a tap the next target round
  // the nose; held, what's on you, the nearest after you, the one behind
  await still(page, debug); // (the ship at rest, or it flies on past the three placed by it)
  const placed = await page.evaluate(async (k) => {
    const d = window[k];
    const h = d.hunters;
    h.clear();
    h.pack('empire', d.state.ship, { size: 3, ace: false, kinds: ['tie', 'tie', 'tie'], more: 0 }); // (the kinds given are the pack)
    // (in, then still: a pack comes in from out of sight, and only then is one the guns can see)
    for (let i = 0; i < 240 && h.targets.length < 3; i++) await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
    if (!h.update.stopped) {
      const real = h.update;
      const still = (dt, ...rest) => real.call(h, 0, ...rest);
      still.stopped = true;
      h.update = still;
    }
    const get = Object.getOwnPropertyDescriptor(h, 'targets')?.get;
    if (get && !h.onYouMarked) {
      Object.defineProperty(h, 'targets', { configurable: true, get: () => { const t = get.call(h); for (const x of t) x.threat = 1; return t; } });
      h.onYouMarked = true;
    }
    const s = d.state.ship;
    const [a, b, c] = h.targets;
    if (!c) return null;
    const put = (t, ahead, side) => Object.assign(t.at, { x: s.x - Math.sin(s.heading) * ahead + Math.cos(s.heading) * side, y: s.y, z: s.z - Math.cos(s.heading) * ahead - Math.sin(s.heading) * side });
    put(a, 20, -3);
    put(b, 22, 4);
    put(c, -6, 0); // (behind, the nearest)
    d.state.lock = null;
    return { ahead: [a.id, b.id], behind: c.id };
  }, debug);
  ok(Boolean(placed), `${name}: three TIEs on you, two ahead and one behind (${placed ? 'placed' : 'none'})`);
  await page.waitForTimeout(1500);
  const tb = await page.evaluate(() => {
    const b = document.querySelector('.universe-target');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const box = (el) => {
      const q = el.getBoundingClientRect();
      return { x: q.x, y: q.y, w: q.width, h: q.height };
    };
    const me = { x: r.x, y: r.y, w: r.width, h: r.height };
    // (the powers' tiles counted faded too: they keep their cells, and the planet power's shows while a world's in range)
    const others = [...document.querySelectorAll('.universe-thumbs > *, .universe-thumbs .hud-power, .fc-ship')].filter((el) => el !== b && el.getBoundingClientRect().width > 0 && (el.matches('.hud-power') || getComputedStyle(el).opacity !== '0'));
    return { me, shown: getComputedStyle(b).opacity !== '0' && r.width > 0, over: others.filter((el) => { const o = box(el); return me.x < o.x + o.w && o.x < me.x + me.w && me.y < o.y + o.h && o.y < me.y + me.h; }).map((el) => el.className) };
  });
  ok(tb && tb.shown && tb.me.w >= 44 && tb.me.h >= 44, `${name}: the Target button is there in the fight, a finger's (${tb ? `${Math.round(tb.me.w)}×${Math.round(tb.me.h)}` : 'none'})`);
  ok(tb && tb.over.length === 0, `${name}: and over nothing, the rocker, the powers' tiles and the shields' box included (${tb?.over.join(', ') || 'clear'})`);
  const press = async (ms) => {
    const at = await page.evaluate(() => {
      const r = document.querySelector('.universe-target').getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    });
    await v.touch('touchStart', [at]);
    await page.waitForTimeout(ms);
    await v.touch('touchEnd', []);
    await page.waitForTimeout(800);
    return page.evaluate((k) => window[k].state.lock?.id ?? null, debug);
  };
  // (a tap, the button's own down and up at once: this machine's page draws a frame in 0.4 s or so, and a finger's
  // down and up come to it a frame or more apart, past the hold's 0.35 s; the hold below is a finger's, held)
  const tap = async () => {
    await page.evaluate(() => {
      const b = document.querySelector('.universe-target');
      const r = b.getBoundingClientRect();
      const at = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
      b.setPointerCapture = () => {}; // (no such pointer for the browser to capture: the button's own, all the same)
      b.dispatchEvent(new PointerEvent('pointerdown', at));
      b.dispatchEvent(new PointerEvent('pointerup', at));
      delete b.setPointerCapture;
    });
    await page.waitForTimeout(800);
    return page.evaluate((k) => window[k].state.lock?.id ?? null, debug);
  };
  if (tb && placed) {
    const first = await page.evaluate((k) => window[k].state.lock?.id ?? null, debug);
    const tapped = await tap();
    ok(placed.ahead.includes(tapped) && tapped !== first, `${name}: a tap of Target, the next target round the nose (${first ?? '-'} → ${tapped ?? '-'})`);
    const held = await press(800);
    ok(held === placed.behind, `${name}: Target held, what's on you: the nearest after you, behind (${held ?? '-'}, wanted ${placed.behind})`);
    await shot(page, 'target');
  }
  ok(v.errors.length === 0, `${name}: no page errors at Strafe (${v.errors.slice(0, 2).join(' | ') || 'none'})`);
  await v.ctx.close();

  // at Hold W: the stick's up the throttle while held, let go the ship coasts down, never SET
  if (route === 'universe') {
    const w = await visit(viewport, { ad: 'strafe', throttle: 'hold' }, route);
    await w.drag(40, 200);
    await still(w.page, w.debug);
    await w.page.waitForTimeout(500);
    let top = 0;
    let sawSet = false;
    await w.drag(140, 2500, async () => {
      top = Math.max(top, (await ship(w.page, w.debug)).speed);
      sawSet = sawSet || (await readout(w.page)).nudge;
      return null;
    });
    const c = await ship(w.page, w.debug);
    await w.page.waitForTimeout(3000);
    const d = await ship(w.page, w.debug);
    ok(top > 1, `${name}: at Hold W, the stick’s up is the throttle while it’s held (up to ${top.toFixed(2)})`);
    ok(d.speed < top * 0.5, `${name}: and let go, the ship coasts down (${top.toFixed(2)} at most, ${c.speed.toFixed(2)} as the thumb lifts, ${d.speed.toFixed(2)} three seconds on)`);
    ok(!sawSet && c.set === 0, `${name}: and the readout never says SET (set ${c.set})`);
    await w.ctx.close();
  }
}

try {
  for (const k of ['1024', '744']) if (only(k)) await run(k, SIZES[k]);
  if (only('galaxy')) await run('galaxy-1024', SIZES[1024], 'galaxy');
} catch (e) {
  failed++;
  console.log('FAIL', e.message);
} finally {
  await browser.close();
}
process.exit(failed);
