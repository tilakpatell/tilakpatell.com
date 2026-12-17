/* global window, document */
// The generated stations (scripts/stations-ux-shots.mjs: the surfaces dock-approach and dock-inside, one visit a
// family): parked by the nearest station's mouth in the family's sector (scripts/lib/dock-walk.mjs's parkAtStation,
// as dock-check.mjs parks), its place card and Market tab, the dock's press by the hands in use, the run in, the lift,
// out on foot; then each spot with an interface stood at (the dock's `put`, facing its prop: a walk across a bay
// drawn in software takes minutes, and the walk itself is dock-check.mjs's to prove) and pressed by the hands: the
// outfitter and its Shipyard, the job board, a stall's counter, a counter haggled, a good bought and the loader taking
// it, a good sold, the exchange, the bartender, the workshop's bench, the type's room, the menu's Leave the station,
// the launch. The other families: a stall, a haggle and the bartender, in their look and voice.
import { parkAtStation } from '../../dock-walk.mjs';
import { FAMILY_SECTOR } from '../plan.mjs';

const ROWS = '.stall-dialog .universe-market-rows li';

export async function run(ctx, family) {
  const { page, hands } = await ctx.openUniverse();
  const until = (fn, arg, ms) => ctx.until(fn, arg, ms);
  const now = () => page.evaluate(() => window.__universeDebug.dock.now());
  const A = 'dock-approach';
  const I = 'dock-inside';

  // ── parked by the station's mouth ──
  const st = await parkAtStation(page, FAMILY_SECTOR[family], (fn, arg, ms) => until(fn, arg, ms));
  const got = /^st-([a-z]+)-/.exec(st.model ?? '')?.[1] ?? null;
  if (got !== family) ctx.note(`${family}: the nearest station in its sector is ${st.name} (${st.model}), of the family ${got}`);
  await until((m) => Boolean(window.__universeDebug.places.drawn?.()[m]), st.model, 120000);
  await ctx.settle(1500);
  await ctx.shot(A, `${family}-parked`, { station: st.name, model: st.model, size: st.size });

  // ── the place card's Market tab ──
  const tab = await page.evaluate(() => {
    const t = [...document.querySelectorAll('[role=tab], .universe-panel button')].find((b) => /market/i.test(b.innerText) && b.getBoundingClientRect().width > 0);
    if (!t) return null;
    t.click();
    return t.innerText.trim();
  });
  if (tab) {
    await ctx.settle(1500);
    await ctx.shot(A, `${family}-market-tab`, { tab });
  } else ctx.absent(A, `${family}-market-tab`, 'no Market tab on the page while parked (the side panel shut, or no tab named so)');

  // ── the press, the run in, the lift, on foot ──
  const j = ctx.journey(`${family}: parked to on foot`);
  j.state('parked');
  await hands.press('board');
  j.input(hands.name('board'));
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'runIn', null, 15000))) throw new Error(`${family}: ${hands.name('board')} by the station did not dock`);
  await ctx.settle(1200);
  await ctx.shot(A, `${family}-run-in`);
  j.state('runIn');
  if (await until(() => ['lift', 'inside'].includes(window.__universeDebug.dock.now().phase), null, 120000 * 2)) {
    if ((await now()).phase === 'lift') {
      j.state('lift');
      j.idle(true);
      await ctx.shot(A, `${family}-lift`);
    } else ctx.absent(A, `${family}-lift`, 'the dock went straight to inside');
  }
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 300000))) throw new Error(`${family}: never out on foot (${(await now()).phase})`);
  j.idle(false);
  await ctx.settle(1500);
  await ctx.shot(A, `${family}-arrived`);
  j.state('inside');
  await ctx.done(j);

  // ── at a spot: stood at it facing its prop, its prompt, then pressed ──
  const spots = async () => (await now()).me?.spots ?? [];
  const standAt = async (s) => {
    const ok = await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [s.x, s.z, Math.atan2(-(s.px - s.x), -(s.pz - s.z))]);
    if (!ok) return false;
    return until((id) => window.__universeDebug.dock.now().info?.spot?.id === id, s.id, 30000);
  };
  const open = async (s, state, what, sel, j = null) => {
    if (!s) {
      ctx.absent(I, state, `the station has no ${what}`);
      return false;
    }
    if (!(await standAt(s))) {
      ctx.absent(I, state, `stood at the ${what} (${s.id}), and it was not found`);
      return false;
    }
    await ctx.settle(800);
    await hands.press('board');
    j?.input(hands.name('board'));
    if (!(await until((q) => Boolean(document.querySelector(q)), sel, 30000))) {
      ctx.absent(I, state, `${hands.name('board')} at the ${what} opened nothing`);
      return false;
    }
    await ctx.settle(900);
    return true;
  };
  const shut = async (sel, state, how = 'back') => {
    await hands.press(how);
    if (!(await until((q) => !document.querySelector(q), sel, 10000))) ctx.lie(state, hands.name(how), 'it stayed open');
    await ctx.settle(600);
  };
  const all = await spots();
  const near = (k) => all.filter((s) => s.kind === k);
  const P = family === 'own' ? 'own-' : `${family}-`;

  // ── a stall, haggled; for the universe's own a good bought, carried, sold ──
  const b = ctx.journey(`${family}: on foot to one good bought`);
  const stall = near('stall').find((s) => s.room === 'concourse') ?? near('stall')[0];
  if (await open(stall, `${P}stall`, 'stall', ROWS, b)) {
    await ctx.shot(I, `${P}stall`, { spot: stall?.id, sign: stall?.sign });
    await ctx.sheet(I, `${P}stall`, '.stall-dialog');
    b.read('the counter');
    // the first row haggled: the hands along to Haggle and pressed, or a tap
    if (ctx.view.touch) await page.tap(`${ROWS} [data-haggle]`).catch(() => null);
    else {
      for (let i = 0; i < 8 && !(await page.evaluate(() => document.activeElement?.dataset?.haggle !== undefined)); i++) await hands.press('next');
      await hands.press('pick');
    }
    if (await until(() => (document.querySelector('.stall-dialog [role="status"]')?.textContent ?? '').length > 0, null, 15000)) await ctx.shot(I, `${P}haggle`);
    else ctx.absent(I, `${P}haggle`, `${hands.name('pick')} on Haggle said nothing`);
    if (family === 'own') {
      const held = () => page.evaluate(() => Number((document.querySelector('.stall-dialog .stall-purse-hold b')?.textContent ?? '').split('/')[0]));
      const before = await held();
      if (ctx.view.touch) await page.tap(`${ROWS} [data-price]`).catch(() => null);
      else {
        for (let i = 0; i < 12 && !(await page.evaluate(() => Boolean(document.activeElement?.closest?.('.universe-market-rows li') && document.activeElement.dataset.price !== undefined))); i++) await hands.press('next');
        await hands.press('pick');
      }
      b.input(hands.name('pick'));
      if (await until((n) => Number((document.querySelector('.stall-dialog .stall-purse-hold b')?.textContent ?? '').split('/')[0]) === n + 1, before, 15000)) {
        b.state('bought');
        await ctx.done(b);
        await shut('.stall-dialog', `${P}stall`);
        if (await until(() => (window.__universeDebug.dock.now().me?.sleds ?? []).length > 0, null, 15000)) {
          await ctx.settle(3000);
          await ctx.shot(I, 'own-bought-loader');
        } else ctx.absent(I, 'own-bought-loader', 'no loader set out for the good bought');
        // sold back at the same counter (a sale is the first button of a row the hold has)
        if (await open(stall, 'own-sold', 'stall', ROWS)) {
          const s = ctx.journey(`${family}: one good sold`);
          const sold = await page.evaluate(() => {
            const li = [...document.querySelectorAll('.stall-dialog .universe-market-rows li')].find((x) => x.querySelector('button:not([disabled])') && !x.querySelector('button')?.hasAttribute('data-price'));
            const btn = li?.querySelector('button:not([disabled])');
            btn?.click();
            return btn?.innerText?.trim() ?? null;
          });
          s.input(sold ?? 'none');
          await ctx.settle(1200);
          if (sold) await ctx.shot(I, 'own-sold', { pressed: sold });
          else ctx.absent(I, 'own-sold', 'no row of the counter offered to buy what the hold had');
          await ctx.done(s);
          await shut('.stall-dialog', 'own-sold');
        }
      } else {
        ctx.absent(I, 'own-bought-loader', `${hands.name('pick')} on Buy put nothing in the hold`);
        ctx.absent(I, 'own-sold', 'nothing was bought to sell');
        await ctx.done(b);
        await shut('.stall-dialog', `${P}stall`);
      }
    } else {
      await ctx.done(b);
      await shut('.stall-dialog', `${P}stall`);
    }
  } else {
    ctx.absent(I, `${P}haggle`, 'no stall opened');
    await ctx.done(b);
  }

  // ── the bartender ──
  const bar = near('bar')[0];
  if (await open(bar, family === 'own' ? 'own-bar-bartender' : `${family}-bartender`, 'bartender', '.stall-dialog[data-spot="bar"]')) {
    await ctx.shot(I, family === 'own' ? 'own-bar-bartender' : `${family}-bartender`);
    await ctx.sheet(I, family === 'own' ? 'own-bar-bartender' : `${family}-bartender`, '.stall-dialog');
    await shut('.stall-dialog', 'bar');
  }
  if (family !== 'own') return;

  // ── the services: the outfitter and its Shipyard, the job board, the exchange's board, the bench ──
  const u = ctx.journey('own: on foot to one service used');
  const yard = near('yard')[0];
  if (yard && (await standAt(yard))) {
    await ctx.settle(800);
    await ctx.shot(I, 'own-lobby-outfitter');
    await hands.press('board');
    u.input(hands.name('board'));
    const H = '.hangar-panel .hangar-body[data-tab="shipyard"], .hud-pause .hangar-body[data-tab="shipyard"]';
    if (await until((q) => Boolean(document.querySelector(q)), H, 30000)) {
      await ctx.settle(1200);
      await ctx.shot(I, 'own-shipyard');
      u.state('shipyard');
      await ctx.done(u);
      await shut(H, 'own-shipyard', 'menu');
    } else {
      ctx.absent(I, 'own-shipyard', `${hands.name('board')} at the outfitter opened no Shipyard`);
      await ctx.done(u);
    }
  } else {
    ctx.absent(I, 'own-lobby-outfitter', yard ? 'no standing at the outfitter' : 'the station has no outfitter');
    ctx.absent(I, 'own-shipyard', 'no outfitter to open it');
    await ctx.done(u);
  }
  for (const [kind, state, sel] of [
    ['jobs', 'own-concourse-job-board', '.stall-dialog[data-spot="jobs"]'],
    ['board', 'own-exchange', ROWS],
    ['bench', 'own-workshop-bench', '.stall-dialog[data-spot="bench"]'],
  ]) {
    if (await open(near(kind)[0], state, kind, sel)) {
      await ctx.shot(I, state);
      await ctx.sheet(I, state, '.stall-dialog');
      await shut('.stall-dialog', state);
    }
  }

  // ── the type's room: stood in, looking along it ──
  const me = (await now()).me;
  const room = me.layout.rooms.find((r) => !['bay', 'lobby', 'concourse', 'exchange', 'bar', 'workshop', 'observation'].includes(r.kind));
  if (room) {
    const r = room.box;
    if (await page.evaluate(([x, z]) => window.__universeDebug.dock.put(x, z, 0), [(r.x0 + r.x1) / 2, r.z1 - 2])) {
      await ctx.settle(1800);
      await ctx.shot(I, 'own-type-room', { kind: room.kind });
    } else ctx.absent(I, 'own-type-room', `no standing in the ${room.kind}`);
  } else ctx.absent(I, 'own-type-room', 'a small station has no room of its type');

  // ── leaving: the menu's Leave the station, then flying ──
  const l = ctx.journey('own: inside back to flying');
  await hands.press('menu');
  l.input(hands.name('menu'));
  await ctx.settle(1500);
  const leave = await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /leave the station/i.test(x.innerText) && x.getBoundingClientRect().width > 0)?.innerText.trim() ?? null);
  if (leave) {
    await ctx.shot(I, 'own-leave-menu');
    await ctx.press('button:has-text("Leave the station")').catch(() => page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /leave the station/i.test(x.innerText))?.click()));
    l.input(leave);
    if (await until(() => window.__universeDebug.dock.now().phase === 'launch', null, 240000)) {
      l.idle(true);
      await ctx.shot(I, 'own-launch');
      await until(() => !window.__universeDebug.dock.now().phase, null, 240000);
      l.idle(false);
      l.state('flying');
    } else ctx.absent(I, 'own-launch', `Leave the station brought no launch (${(await now()).phase})`);
  } else {
    ctx.absent(I, 'own-leave-menu', `${hands.name('menu')} showed no Leave the station`);
    ctx.absent(I, 'own-launch', 'not left');
  }
  await ctx.done(l);
}
