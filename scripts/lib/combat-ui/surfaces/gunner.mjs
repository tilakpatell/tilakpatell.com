/* global window, document */
// The gunner’s seat (scripts/combat-ui-shots.mjs): each station (falcon, xwing, cruiser, rv) through the dev
// preview crew-shots.mjs uses, __universeDebug.gunner(kind, aim, { tail }), its HUD (universe/ride/GunnerHud.jsx)
// read by its own data-state. The trigger is the HUD’s own button event (`tp:gunner`, ride/hudBits.js’s say), as a
// touch on its fire button sends it; a target is a pack of TIEs called round your ship (hunters.pack, as the flight
// checks do). The pilot’s side (data-pilot: the gunner’s line and bracket) needs a second player in the ship, which
// the preview does not seat: it is written absent unless the page shows it.
import { openUniverse } from '../../flight-open.mjs';

let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

// where to look from each station: crew-shots.mjs’s first aim, and one the station cannot reach (its blocked wedge)
const AIM = { falcon: { y: 0, p: 0.12 }, xwing: { y: 0, p: 0.05 }, cruiser: { y: 0, p: -0.5 }, rv: { y: 0, p: 0.08 } };
const BLOCKED = { falcon: { y: 0, p: -1.4 }, xwing: { y: Math.PI, p: 0 }, cruiser: { y: 0, p: 1.4 }, rv: { y: Math.PI, p: 0 } };

const said = () => {
  const h = document.querySelector('.gunner-hud');
  const g = window.__universeDebug.gunner();
  return { hud: h ? Object.fromEntries([...h.attributes].filter((a) => a.name.startsWith('data-')).map((a) => [a.name.slice(5), a.value])) : null, heat: g.heat, target: g.target, behind: g.behind, built: g.built };
};

export async function run(ctx) {
  const { view, quality } = ctx;
  const opened = await openUniverse(ctx.url, { viewport: { width: view.width, height: view.height }, touch: view.touch, quality, store: { 'tp-universe-ship': '"falcon"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  browser = opened.browser;
  const page = opened.page;
  await ctx.use(page, opened.errors);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frame = (n = 1) => ev((n) => window.__universe().frames(n), n);
  const hud = (attr) => ev((a) => document.querySelector('.gunner-hud')?.getAttribute(a) ?? null, attr);
  const fire = (on) => ev((on) => window.dispatchEvent(new CustomEvent('tp:gunner', { detail: { what: 'fire', on } })), on);
  const shotIf = async (state, ok, why) => (ok ? ctx.shot(state, said) : ctx.absent(state, why));
  await ev(async () => {
    await window.__universe().pose('far-rim');
    const d = window.__universeDebug;
    d.state.auto = d.state.pending = null;
    d.state.ship = { ...d.state.ship, speed: 0 };
    d.hunters.clear();
  });
  for (const kind of ['falcon', 'xwing', 'cruiser', 'rv']) {
    // seated in the preview, the station built (crew-shots.mjs’s wait)
    await ev(([k, a]) => window.__universeDebug.gunner(k, a, null), [kind, AIM[kind]]);
    let seated = false;
    for (let t = 0; t < 120 && !seated; t++) {
      const g = await ev(() => window.__universeDebug.gunner());
      seated = g.built === kind && g.ridden;
      if (!seated) await page.waitForTimeout(250);
    }
    if (!seated) {
      for (const s of ['ready', 'target', 'blocked', 'venting', 'hit', 'kill', 'behind']) ctx.absent(`${kind}-${s}`, `the ${kind}’s station was not built in 30 s`);
      continue;
    }
    await frame(20);
    await shotIf(`${kind}-ready`, (await hud('data-state')) === 'ready', `the HUD said ${await hud('data-state')}, not ready`);
    // a target: TIEs round the ship, the station’s aim held on its own
    await ev(async () => {
      const d = window.__universeDebug;
      d.hunters.pack('empire', d.state.ship, { size: 3, ace: false, kinds: ['tie', 'tie', 'tie'], more: 0 });
      for (let i = 0; i < 300 && !d.gunner().target; i++) {
        d.state.shield = 100;
        await window.__universe().frames(1);
      }
    });
    await shotIf(`${kind}-target`, (await hud('data-state')) === 'target', 'no TIE came into the station’s sight in 300 frames');
    // a hit and a kill: the trigger held on the target
    let hit = false;
    let kill = false;
    await fire(true);
    for (let i = 0; i < 400 && !(hit && kill); i++) {
      await ev(() => (window.__universeDebug.state.shield = 100));
      await frame(1);
      if (!hit && (await hud('data-hit')) === 'true') {
        hit = true;
        await fire(false);
        await ctx.shot(`${kind}-hit`, said);
        await fire(true);
      }
      if (!kill && (await hud('data-kill')) === 'true') {
        kill = true;
        await fire(false);
        await ctx.shot(`${kind}-kill`, said);
        await fire(true);
      }
    }
    await fire(false);
    if (!hit) ctx.absent(`${kind}-hit`, 'the trigger held 400 frames on a target put no hit on the HUD');
    if (!kill) ctx.absent(`${kind}-kill`, 'the trigger held 400 frames on a target put no kill on the HUD');
    // venting: the guns held till their heat locks them
    await ev(() => window.__universeDebug.hunters.clear());
    await fire(true);
    let vent = false;
    for (let i = 0; i < 600 && !vent; i++) {
      await frame(1);
      vent = (await hud('data-state')) === 'locked';
    }
    await fire(false);
    await shotIf(`${kind}-venting`, vent, 'the trigger held 600 frames never locked the guns hot');
    await frame(120);
    // blocked: aimed into the station’s own wedge
    await ev(([k, a]) => window.__universeDebug.gunner(k, a, null), [kind, BLOCKED[kind]]);
    await frame(30);
    await shotIf(`${kind}-blocked`, (await hud('data-state')) === 'blocked', `aimed at ${JSON.stringify(BLOCKED[kind])} the HUD said ${await hud('data-state')}: this station turns all the way there`);
    // something closing from behind
    await ev(([k, a]) => window.__universeDebug.gunner(k, a, { tail: true }), [kind, AIM[kind]]);
    let behind = false;
    for (let i = 0; i < 300 && !behind; i++) {
      await frame(1);
      behind = (await hud('data-behind')) === 'true';
    }
    await shotIf(`${kind}-behind`, behind, 'the preview’s tail put nothing behind in 300 frames');
    await ev(() => window.__universeDebug.hunters.clear());
  }
  await ev(() => window.__universeDebug.gunner(null));
  await frame(20);
  // the pilot’s side: the gunner’s line and bracket, shown only with a gunner aboard
  const pilot = await hud('data-pilot');
  if (pilot === 'true') await ctx.shot('pilot-side', said);
  else ctx.absent('pilot-side', 'the pilot’s side shows only with a second player at the guns, which the dev preview does not seat (it seats you as the gunner)');
}
