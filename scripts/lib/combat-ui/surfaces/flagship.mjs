/* global window, document */
// Flying the Star Destroyer on the universe map (scripts/combat-ui-shots.mjs): tp-universe-ship "destroyer", at the
// far rim, the other side’s capital ships called now through the roam’s own dev hook
// (__universeDebug.capitalRoam.soon(): universe/capitalRoam.js), and what the HUD shows of that fight from outside.
import { openUniverse } from '../../flight-open.mjs';

let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

const said = () => {
  const d = window.__universeDebug;
  const u = window.__universe();
  return { view: u.view, lock: u.lock, shield: Math.round(d.state.shield), kind: d.state.kind ?? null, roam: d.capitalRoam?.foes?.()?.length ?? null };
};

export async function run(ctx) {
  const { view, quality } = ctx;
  const opened = await openUniverse(ctx.url, { viewport: { width: view.width, height: view.height }, touch: view.touch, quality, store: { 'tp-universe-ship': '"destroyer"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  browser = opened.browser;
  const page = opened.page;
  await ctx.use(page, opened.errors);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(async () => {
    const d = window.__universeDebug;
    await window.__universe().pose('far-rim');
    d.state.auto = d.state.pending = null;
    d.hunters.clear();
    await window.__universe().frames(30);
  });
  await ctx.shot('rest', said);
  const roam = await ev(() => Boolean(window.__universeDebug.capitalRoam));
  if (!roam) {
    ctx.absent('capitals-come', 'the roam is off (reduced motion) or not on this map: __universeDebug.capitalRoam is not there');
    return;
  }
  const came = await ev(async () => {
    const d = window.__universeDebug;
    d.capitalRoam.soon();
    for (let i = 0; i < 900; i++) {
      d.state.shield = 100;
      await window.__universe().frames(1);
      if ((d.capitalRoam.foes?.() ?? []).length) return true;
    }
    return false;
  });
  if (!came) {
    ctx.absent('capitals-come', 'soon() brought no capital ship in 900 frames');
    return;
  }
  await ctx.shot('capitals-come', said);
  // a while on, the fight between them
  await ev(async () => {
    const d = window.__universeDebug;
    for (let i = 0; i < 240; i++) {
      d.state.shield = 100;
      await window.__universe().frames(1);
    }
  });
  await ctx.shot('capital-fight', said);
  // one of theirs picked, by hand
  const picked = await ev(async () => {
    const d = window.__universeDebug;
    const f = d.capitalRoam.foes?.()[0];
    if (!f) return false;
    d.state.lock = { id: f.id, out: 0, manual: true };
    await window.__universe().frames(12);
    return Boolean(document.querySelector('.universe-lock[data-on]'));
  });
  if (picked) await ctx.shot('capital-picked', said);
  else ctx.absent('capital-picked', 'a roaming capital ship’s id written into the pick drew no mark (it may not be pickable)');
}
