/* global window, document */
// Sheet 5 of the game UI audit: on foot aboard your own ship (src/components/universe/FootHint.jsx, the prompt line,
// the gestures, src/components/universe/menu/GroundMenu.jsx on Esc). Driven by scripts/game-ui-shots.mjs; below decks
// as scripts/aboard-check.mjs goes (the dock’s `below`, its `aboard` where the ship flown has no decks of its own),
// waited for till the dock says `inside`.
//
//   run(ctx): the surface’s states, in the plan’s order (scripts/lib/game-ui/plan.mjs, `on-foot`)
import { READY } from './esc-menu.mjs';

const SAID = () => {
  const d = window.__universeDebug;
  const p = document.querySelector('.universe-prompt');
  const m = document.querySelector('.hud-pause[role="dialog"]');
  return { phase: d?.dock?.now?.().phase ?? null, prompt: p && !p.hidden ? p.textContent.trim().slice(0, 80) : null, menu: m ? m.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('aria-label') ?? null : null, hint: [...document.querySelectorAll('.map-key')].length };
};

export async function run(ctx) {
  const page = await ctx.open('#/universe', { store: { 'tp-universe-ship': '"destroyer"' }, wait: READY });
  await ctx.settle(2500);
  const went = await ctx.until(() => {
    const d = window.__universeDebug;
    if (d.dock.now().phase) return true;
    d.dock.want();
    if (!d.dock.below()) d.dock.aboard('destroyer');
    return false;
  }, null, 120000);
  if (!went || !(await ctx.until(() => window.__universeDebug.dock.now().phase === 'inside', null, 420000))) {
    const phase = await page.evaluate(() => window.__universeDebug.dock.now().phase ?? null);
    ['foot-hint', 'ground-menu-world'].forEach((s) => ctx.absent(s, `never out on the deck below (the dock said ${JSON.stringify(phase)})`));
    return ctx.closeAll();
  }
  await ctx.settle(2500);
  await ctx.shot('foot-hint', SAID);
  // the gestures’ line: Z, then each of 1 to 5 noted by what the prompt says
  await page.keyboard.press('z');
  await ctx.settle(800);
  await ctx.shot('foot-gestures', SAID);
  // Esc on foot: the gestures put away first if they are up, then the menu (GroundMenu on a world’s ground; aboard,
  // the flight menu’s own way). Each press waited on: one Esc that opened the menu is not shut by a second
  const menuUp = () => Boolean(document.querySelector('.hud-pause[role="dialog"]'));
  let opened = false;
  for (let i = 0; i < 3 && !opened; i++) {
    await page.keyboard.press('Escape');
    opened = await ctx.until(menuUp, null, 6000);
  }
  if (!opened) {
    ctx.absent('ground-menu-world', 'Esc on the deck, pressed three times 6 s apart, opened no menu');
    return ctx.closeAll();
  }
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.hud-pause [role="tab"]')].map((t) => t.getAttribute('aria-label')));
  ctx.note(`Esc on foot below decks opened a menu with the tabs ${tabs.join(', ')}`);
  for (const [i, t] of tabs.entries()) {
    await page.evaluate((j) => document.querySelectorAll('.hud-pause [role="tab"]')[j]?.click(), i);
    await ctx.until((n) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.getAttribute('aria-label') === n, t, 15000);
    await ctx.settle(1200);
    await ctx.shot(`ground-menu-${String(t).toLowerCase()}`, SAID);
  }
  await ctx.closeAll();
}
