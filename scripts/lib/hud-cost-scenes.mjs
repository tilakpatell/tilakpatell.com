/* global window, document */
// The fights scripts/combat-ui-cost.mjs measures, each opened with what the other checks already do: the map
// (flight-open.mjs's opener), its dogfight (combat-shots.mjs's hands), a missile on you (incoming-check.mjs's
// missile boat), the gunner's seat (crew-shots.mjs), the Star Destroyer's helm in a battle and a battery
// (capital-check.mjs) and the galaxy's forced battle (galaxy-hud-check.mjs). Each opener gives back the page, its
// context, its errors and where its renderer and scene are (as source, run in the page).
import { instrument } from './hud-cost-page.mjs';
import { renderedNames } from './hud-cost.mjs';

export const SCENES = ['rest', 'dogfight-4', 'dogfight-8', 'shields-low', 'missile', 'gunner', 'helm', 'battery', 'galaxy'];

export function scenes({ browser, screen, quality, base }) {
  const context = async (store = {}) => {
    const ctx = await browser.newContext({ viewport: screen, screen });
    ctx.setDefaultTimeout(600000);
    await ctx.addInitScript({ content: `window.__hudCostNames = ${renderedNames.toString()};\n(${instrument.toString()})();` });
    await ctx.addInitScript(
      ({ q, store }) => {
        const all = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"', 'tp-sound': 'off', 'tp-quality': q, 'tp-software': '"on"', 'tp-worlds': '"load"', 'tp-3d': 'on', ...store };
        for (const [k, v] of Object.entries(all)) window.localStorage.setItem(k, v);
        window.sessionStorage.setItem('tp-gl-anyway', 'true');
        window.sessionStorage.setItem('tp-galaxy-intro', '1');
        window.__tpKeepFrames = true;
        window.__tpNoShaderChecks = true;
      },
      { q: quality, store },
    );
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 200)));
    return { ctx, page, errors };
  };

  // ── the universe map ──
  const universe = async (store) => {
    const s = await context(store);
    const { page } = s;
    await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
    await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
    await page.evaluate(async () => {
      await window.__universe().pose('far-rim');
      window.__universeDebug.hunters.clear();
    });
    await page.waitForTimeout(1500);
    return { ...s, renderer: '() => window.__universeDebug.renderer', scene: '() => window.__universeDebug.scene' };
  };
  // the fight held as it is flown: throttle open, trigger held, under way, never shot down (combat-shots.mjs's hands)
  const hold = (page, { fire = true, shieldFloor = 8, shield = null } = {}) =>
    page.evaluate(
      ({ fire, shieldFloor, shield }) => {
        const tick = () => {
          const d = window.__universeDebug;
          const k = d?.state?.keys;
          if (k && !window.__hudCostDone) {
            k.up = true;
            k.fire = fire;
            if (d.state.ship && d.state.ship.speed < 2) d.state.ship = { ...d.state.ship, speed: 2.6 };
            if (shield != null) d.state.shield = shield;
            else if (d.state.shield < shieldFloor) d.state.shield = shieldFloor;
          }
          if (!window.__hudCostDone) window.requestAnimationFrame(tick);
        };
        tick();
      },
      { fire, shieldFloor, shield },
    );
  const pack = (page, size, kinds = null) =>
    page.evaluate(
      ({ size, kinds }) => {
        const d = window.__universeDebug;
        d.state.auto = d.state.pending = null;
        if (d.throttleSet) d.throttleSet.set = 0.8;
        d.hunters.pack('empire', d.state.ship, { size, ace: false, kinds: kinds ?? Array.from({ length: size }, (_, i) => (i % 2 ? 'interceptor' : 'tie')), skill: 'regular', more: 0 });
        return d.hunters.targets.length;
      },
      { size, kinds },
    );
  const fight = async (size, opts) => {
    const s = await universe();
    await pack(s.page, size);
    await hold(s.page, opts);
    await s.page.waitForTimeout(3000);
    return s;
  };

  // ── the Star Destroyer's tour ──
  const tour = async (station) => {
    const s = await context();
    const { page } = s;
    await page.goto(`${base}/?quality=${quality}#/deathstar/inside?ship=destroyer&station=${station}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
    await page.waitForFunction(() => (document.querySelector('.imperial-tour[data-ready="true"]') || document.querySelector('.imperial-views button')) && !document.querySelector('.imperial-status'), null, { timeout: 600000, polling: 250 });
    await page.evaluate(() => window.__imperialTour.enter());
    return { ...s, renderer: '() => window.__imperialTour.renderer', scene: '() => null' };
  };

  return {
    // (a caller's scenes open their pages with this: the bench's hands in, the site's saves set)
    context,
    rest: () => universe(),
    'dogfight-4': () => fight(4),
    'dogfight-8': () => fight(8),
    'shields-low': () => fight(4, { shield: 18 }),
    missile: async () => {
      const s = await universe();
      await pack(s.page, 1, ['missileboat']);
      await hold(s.page, { fire: false, shield: 100 });
      const ok = await s.page.waitForFunction(() => window.__universeDebug.hunters.incoming?.length > 0, null, { timeout: 900000, polling: 500 }).then(
        () => true,
        () => false,
      );
      if (!ok) s.skipped = 'no missile came';
      return s;
    },
    // the Falcon's gun seat, four hunters about
    gunner: async () => {
      const s = await universe({ 'tp-universe-ship': '"falcon"' });
      await s.page.evaluate(() => window.__universeDebug.gunner('falcon'));
      const ok = await s.page.waitForFunction(() => window.__universeDebug.gunner()?.ridden, null, { timeout: 120000, polling: 250 }).then(
        () => true,
        () => false,
      );
      if (!ok) s.skipped = 'the gun seat never took';
      await pack(s.page, 4);
      await s.page.waitForTimeout(3000);
      return s;
    },
    // the helm taken in a battle, a target picked, the heavy attacks counting down
    helm: async () => {
      const s = await tour('command');
      const ok = await s.page.waitForFunction(() => window.__imperialTour.fight?.battle?.foes.length > 0 && document.querySelector('[aria-label="Heavy attacks"] button'), null, { timeout: 180000, polling: 250 }).then(
        () => true,
        () => false,
      );
      if (!ok) s.skipped = 'no battle at the helm';
      await s.page.evaluate(() => {
        const t = window.__imperialTour;
        t.target?.();
        t.attack?.('broadside'); // (an attack ordered, so its seconds count down at the helm)
      });
      await s.page.keyboard.down('KeyW'); // (and the engines up: a ship in a fight is under way)
      await s.page.waitForTimeout(2000);
      return s;
    },
    // a starboard battery manned, firing
    battery: async () => {
      const s = await tour('gunnery');
      await s.page.waitForFunction(() => window.__imperialTour.room?.()?.id === 'battery' && !document.querySelector('.imperial-status'), null, { timeout: 300000, polling: 250 });
      await s.page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0, null, { timeout: 180000, polling: 250 }).catch(() => {});
      await s.page.keyboard.down('Space');
      await s.page.waitForTimeout(2000);
      return s;
    },
    // the galaxy's battle, forced and sworn to the Rebellion
    galaxy: async () => {
      const s = await context();
      const { page } = s;
      await page.goto(`${base}/?quality=${quality}#/galaxy/tatooine`, { timeout: 300000 });
      await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump, null, { timeout: 600000, polling: 500 });
      await page.waitForFunction(() => !document.body.innerText.includes('Tuning for this screen'), null, { timeout: 200000, polling: 1000 }).catch(() => {});
      await page.waitForTimeout(3000);
      await page.evaluate(() => window.__galaxyOath?.swear('rebel'));
      for (let i = 0; i < 4 && !(await page.evaluate(() => Boolean(window.__galaxyDebug.war.battle))); i++) {
        await page.evaluate(() => window.__galaxyDebug.war.force('empire', 'skirmish'));
        await page.waitForFunction(() => Boolean(window.__galaxyDebug.war.battle), null, { timeout: 10000 }).catch(() => {});
      }
      if (!(await page.evaluate(() => Boolean(window.__galaxyDebug.war.battle)))) s.skipped = 'no battle came';
      await page.evaluate(() => window.__galaxyDebug.war.skip(6));
      await page.waitForTimeout(3000);
      return { ...s, renderer: '() => window.__galaxyDebug.renderer', scene: '() => window.__galaxyDebug.scene' };
    },
  };
}
