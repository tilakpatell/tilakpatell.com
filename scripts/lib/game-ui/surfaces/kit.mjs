/* global window */
// Sheet 6 of the game UI audit: the sheet's kit (src/runtime/hud/menu/), drawn by its own code on its preview page
// (scripts/preview/game-ui-kit/index.html), never reachable by a visitor. Every view in two skins (`xwing`, its edge
// ticked; `falcon`, stencilled), by the hand of the run: keys; a controller once by each family (letters, shapes,
// places on a diamond); a tablet by touch. Each picture is held to §3.11's line for a cover or a sheet at a side, read
// off the page (window.__kit.count); a line over its budget is noted.
//
//   run(ctx): the surface's states, in the plan's order (scripts/lib/game-ui/plan.mjs, `kit`)
//   budget(view, count, touch) → the lines over budget, [] when it holds (pure)

export const VIEWS = ['parts', 'sheet', 'dialog', 'settings', 'ship'];
export const SKINS = ['xwing', 'falcon'];
const FAMILIES = { keys: ['keys'], pad: ['letters', 'shapes', 'diamond'], touch: ['touch'] };

export function budget(view, c, touch) {
  const over = [];
  const most = (what, v, n) => v > n && over.push(`${what} ${v} > ${n}`);
  if (view === 'settings' || view === 'ship') {
    most('panels', c.panels, 0);
    most('tabs', c.tabs, 7);
    most('legend', c.legend, 4);
  }
  if (view === 'sheet' || view === 'dialog') most('panels', c.panels, 1);
  if (view === 'sheet' && c.sheetShare != null) most('sheet share', c.sheetShare, 0.334);
  if (view !== 'parts') {
    most('sizes', c.sizes, 3);
    most('colour roles', c.colours, 4);
  }
  if (touch) {
    if (c.leastHit != null && c.leastHit < 44) over.push(`least hit ${c.leastHit} < 44`);
    if (view !== 'parts') most('controls on the picture', c.onPicture, 8);
    most('legend by touch', c.legend, 0);
  }
  return over;
}

export async function run(ctx) {
  const families = FAMILIES[ctx.hands] ?? ['keys'];
  const { width, height } = ctx.view;
  for (const view of VIEWS)
    for (const skin of SKINS)
      for (const hand of families) {
        const state = `${view}-${skin}${families.length > 1 ? `-${hand}` : ''}`;
        if (!ctx.want(state)) continue;
        await ctx.open(`/scripts/preview/game-ui-kit/index.html?view=${view}&skin=${skin}&hand=${hand}&size=${width}x${height}`, { wait: () => Boolean(window.__kit) });
        const count = await ctx.page().evaluate(() => window.__kit.count);
        const over = budget(view, count, hand === 'touch');
        if (over.length) ctx.note(`${state}: over §3.11: ${over.join('; ')}`);
        await ctx.shot(state, () => window.__kit);
        await ctx.closeAll();
      }
}
