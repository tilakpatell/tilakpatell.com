/* global window, document */
// The capital ship’s stations (scripts/combat-ui-shots.mjs): the Star Destroyer’s tour opened by its own address
// at a station (`#/deathstar/inside?ship=destroyer&station=…`), driven by its dev hook (window.__imperialTour) as
// capital-check.mjs drives it: the helm with a battle on, its target and the ground target; a battery’s seat laying
// and firing; the fighter launched and flown; systems knocked out; the plans (M); walking with the Force meter; the
// one prompt. Each in both looks of the tour’s HUD, the default (data-hud="thin") and `&hud=boxed`
// (runtime/imperial/Interior.jsx’s hudLook). What the page says is read as states and counts, never its words.
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from '../../chromium.mjs';

let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

const said = () => {
  const t = window.__imperialTour;
  const ship = t?.watch?.ship?.();
  const shown = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 0).length;
  return {
    room: t?.room?.()?.id ?? null,
    station: t?.watch?.station ?? null,
    helm: Boolean(t?.helm?.()),
    target: ship?.target ?? null,
    bay: ship?.bay?.phase ?? null,
    out: ship ? Object.keys(ship.systems).filter((id) => ship.systems[id].out) : null,
    look: document.querySelector('[data-hud]')?.getAttribute('data-hud') ?? null,
    prompts: shown('.hud-prompt'),
    attacks: shown('[aria-label="Heavy attacks"] button'),
    notes: shown('.hud-foot [role=status]'),
  };
};

export async function run(ctx) {
  const { view, quality } = ctx;
  const screen = { width: view.width, height: view.height };
  browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
  const c = await browser.newContext({ viewport: screen, screen, ...(view.touch ? { deviceScaleFactor: 1, hasTouch: true, isMobile: true } : {}) });
  c.setDefaultNavigationTimeout(300000);
  await c.addInitScript(() => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-sound', 'off');
    set('tp-worlds', JSON.stringify('load'));
    set('tp-software', JSON.stringify('on'));
    set('tp-tour', 'skipped');
    window.__tpNoShaderChecks = true;
    window.__tpKeepFrames = true;
  });
  const page = await c.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  let installed = false;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const open = async (query, look) => {
    await page.goto(`${ctx.url}/?quality=${quality}#/deathstar/inside?ship=destroyer&${query}${look === 'boxed' ? '&hud=boxed' : ''}`, { waitUntil: 'domcontentloaded' });
    const ok = await page.waitForFunction(() => (document.querySelector('.imperial-tour[data-ready="true"]') || document.querySelector('.imperial-views button')) && !document.querySelector('.imperial-status'), null, { timeout: 300000, polling: 250 }).then(() => true, () => false);
    // (a new page each address: the reader put in again)
    await ctx.use(page, errors);
    installed = true;
    return ok;
  };
  const room = (id) => page.waitForFunction((want) => window.__imperialTour?.room?.()?.id === want && !document.querySelector('.imperial-status'), id, { timeout: 300000, polling: 250 }).then(() => true, () => false);
  const run = (s) => ev((s) => new Promise((done) => {
    const w = window.__imperialTour.watch;
    const until = w.now + s;
    const tick = () => (w.now >= until ? done() : setTimeout(tick, 100));
    tick();
  }), s);
  const foes = () => page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0, null, { timeout: 120000, polling: 250 }).then(() => true, () => false);
  const shot = (state) => ctx.shot(state, said);
  const shotIf = async (state, ok, why) => (ok ? shot(state) : ctx.absent(state, why));

  for (const look of ['thin', 'boxed']) {
    const s = (name) => `${look}-${name}`;
    // the one prompt, at the command station; then the helm taken with a battle on, its target, the ground target
    if (!(await open('station=command', look))) {
      ctx.absent(s('helm'), 'the bridge never finished loading');
      continue;
    }
    const prompt = await ev(() => Boolean(document.querySelector('.hud-prompt')));
    await shotIf(s('prompt-at-station'), prompt, 'no prompt on the page at the command station');
    await ev(() => window.__imperialTour.enter());
    await page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0 && document.querySelector('[aria-label="Heavy attacks"] button'), null, { timeout: 120000, polling: 250 }).catch(() => {});
    await shot(s('helm-battle'));
    await ev(() => {
      const t = window.__imperialTour;
      t.watch.stand('command');
      t.target();
    });
    await run(1);
    await shotIf(s('helm-target'), await ev(() => Boolean(window.__imperialTour.watch.ship().target)), 'the command station’s target() picked nothing');
    await ev(() => window.__imperialTour.ground());
    await run(1);
    await shot(s('helm-ground-target'));
    // the plans: M once, M again (the deck plan and the ship’s plan, whichever the tour opens first)
    for (const [i, name] of ['plan-m', 'plan-m-again'].entries()) {
      const before = await ev(() => document.body.querySelectorAll('*').length);
      await page.keyboard.press('KeyM');
      await page.waitForTimeout(900);
      const after = await ev(() => document.body.querySelectorAll('*').length);
      await shotIf(s(name), after !== before || i === 1, 'M changed nothing on the page at the helm');
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);

    // a battery’s seat: laying the gun and its lead mark, then firing (heat, reload)
    if (await open('station=gunnery', look)) {
      await ev(() => window.__imperialTour.enter());
      if (await room('battery')) {
        await foes();
        await run(3);
        await shot(s('battery-laying'));
        await ev(() => window.__imperialTour.key('Space', true));
        await run(4);
        await shot(s('battery-firing-heat'));
        await run(5);
        await shot(s('battery-reload'));
        await ev(() => window.__imperialTour.key('Space', false));
      } else ctx.absent(s('battery'), 'the battery’s view never loaded');
    } else ctx.absent(s('battery'), 'the gunnery room never loaded');

    // the fighter launched and flown (the sortie)
    if (await open('station=hangar', look)) {
      await ev(() => window.__imperialTour.enter());
      if (await room('sortie')) {
        await run(2.2);
        await shot(s('sortie-launch'));
        const away = await page.waitForFunction(() => window.__imperialTour.watch.fighter, null, { timeout: 300000, polling: 200 }).then(() => true, () => false);
        if (away) {
          await run(3);
          await shot(s('sortie-flying'));
        } else ctx.absent(s('sortie-flying'), 'the fighter never left the bay');
      } else ctx.absent(s('sortie'), 'the fighter’s view never loaded');
    } else ctx.absent(s('sortie'), 'the hangar never loaded');

    // systems knocked out: the notes, from a battery’s seat (capital-check.mjs’s damage step)
    if (await open('view=battery', look)) {
      await room('battery');
      await foes();
      await ev(() => {
        const h = window.__imperialTour.watch.holder;
        h.hurt('shields', 1000);
        h.hurt('engines', 1000);
      });
      await run(2);
      await shot(s('systems-out'));
    } else ctx.absent(s('systems-out'), 'a battery’s seat never loaded');

    // walking the ship, with the Force meter
    // (the tour opens walking in its first room when no station or view is asked)
    if (await open('room=bridge', look)) {
      await run(1);
      const meter = await ev(() => [...document.querySelectorAll('[class*="force"], [aria-label*="Force"]')].some((e) => e.getBoundingClientRect().width > 0));
      await shot(s(meter ? 'walking-force-meter' : 'walking'));
      if (!meter) ctx.absent(s('walking-force-meter'), 'walking the bridge, no element named for the Force is on the page (it may show only once a power is used)');
    } else ctx.absent(s('walking'), 'the tour’s walk never loaded');
  }
  if (!installed) throw new Error('the tour never opened');
}
