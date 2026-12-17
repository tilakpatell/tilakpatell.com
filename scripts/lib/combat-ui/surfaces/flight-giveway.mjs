/* global window, document, getComputedStyle */
// The flight screen’s give-way in motion (the combat UI’s flight screen, piece 2; the lane’s strips, #3001
// 7799756287), for scripts/combat-ui-shots.mjs --surfaces flight-giveway: three strips on the runner’s stepped clock
// (page.mjs’s step, ctx.strip: 0, 50, 100, 150, 250 and 400 ms after the cause, and 416, the frame after the last),
// then the same three with the page preferring reduced motion, where every frame must be a cut:
//   fight-begins  a TIE called and one hurt (the presence’s shot): navigation, help, the hold, the view switch and
//                 the faces leave; 0 is the frame the map was marked fight
//   voice         a crew’s line said in the fight, through the comms’ own handle (found from its element, as the page
//                 hands it lines): a caption, no card; 0 is the frame the caption showed
//   fight-ends    the foe cleared and the fight’s time run out on the held clock (presence.js’s FIGHT_MS): they come
//                 back; 0 is the frame the map left fight
// What the page said at each picture: the map’s state and what is away, the caption, whether the card’s face shows,
// and the navigation mark’s opacity (a part leaving over 400 ms, coming back over 150).
import { openUniverse } from '../../flight-open.mjs';

const TIMES = [0, 50, 100, 150, 250, 400, 416];
let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

const hands = () => {
  const d = window.__universeDebug;
  const frame = (n = 1) => window.__universe().frames(n);
  const map = () => document.querySelector('.universe-map');
  const S = (window.__gw = { d, frame, map });
  // on the held clock: a frame at a time until `ok`, at most n
  S.stepUntil = async (ok, n = 600) => {
    for (let i = 0; i < n; i++) {
      if (ok()) return true;
      await window.__cu.step(1000 / 60);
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
  S.said = () => {
    const m = map();
    const cap = document.querySelector('.universe-caption');
    const face = document.querySelector('.universe-line .universe-portrait');
    const nav = document.querySelector('.universe-hud > span.universe-nav');
    return {
      state: m?.getAttribute('data-state') ?? null,
      away: m?.getAttribute('data-away') ?? null,
      caption: cap && !cap.hidden ? cap.textContent.trim() : null,
      cardFace: Boolean(face && getComputedStyle(face).display !== 'none' && face.getBoundingClientRect().width > 0),
      navOpacity: nav ? Number(getComputedStyle(nav).opacity).toFixed(2) : null,
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  };
};
const said = () => window.__gw.said();

export async function run(ctx) {
  const { view, quality } = ctx;
  const opened = await openUniverse(ctx.url, { viewport: { width: view.width, height: view.height }, touch: view.touch, quality, store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  browser = opened.browser;
  const page = opened.page;
  await ctx.use(page, opened.errors);
  await page.evaluate(hands);
  const ev = (fn, arg) => page.evaluate(fn, arg);

  for (const reduced of [false, true]) {
    const tag = reduced ? '-reduced' : '';
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await ev(() => window.__gw.rest());
    const calm = await ev(() => window.__gw.stepUntil(() => window.__gw.map()?.getAttribute('data-state') === 'calm', 30));
    if (!calm) {
      ctx.absent(`fight-begins${tag}`, 'the map was not calm at rest');
      continue;
    }
    let ok = true;
    await ctx.strip(
      `fight-begins${tag}`,
      async () => {
        ok = await ev(async () => {
          const S = window.__gw;
          S.d.hunters.pack('empire', S.d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
          await S.stepUntil(() => S.d.hunters.targets.length, 240);
          S.d.hurt(3);
          return S.stepUntil(() => S.map()?.getAttribute('data-state') === 'fight', 30);
        });
      },
      TIMES,
      said,
    );
    if (!ok) ctx.absent(`fight-begins${tag}`, 'hurt(3) with a TIE called did not mark the map fight in 30 frames');

    await ctx.strip(
      `voice${tag}`,
      async () => {
        ok = await ev(async () => window.__gw.say('Two more coming round.') && window.__gw.stepUntil(() => document.querySelector('.universe-caption')?.hidden === false, 60));
      },
      TIMES,
      said,
    );
    if (!ok) ctx.absent(`voice${tag}`, 'a crew line said in the fight showed no caption in 60 frames');

    await ctx.strip(
      `fight-ends${tag}`,
      async () => {
        ok = await ev(async () => {
          const S = window.__gw;
          S.d.hunters.clear();
          S.d.state.lock = null;
          S.d.state.shield = 100;
          return S.stepUntil(() => !['fight', 'critical'].includes(S.map()?.getAttribute('data-state')), 900);
        });
      },
      TIMES,
      said,
    );
    if (!ok) ctx.absent(`fight-ends${tag}`, 'the map did not leave fight in 900 frames of the held clock after the foe was cleared');
  }
}
