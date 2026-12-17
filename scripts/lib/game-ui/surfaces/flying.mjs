/* global window, document */
// Sheet 4 of the game UI audit: flying when nothing is after you, on the universe map (src/components/universe/
// UniverseMap.jsx’s HUD and its one prompt line, .universe-prompt, whose words scene.js’s placePrompt chooses) and the
// galaxy’s own (src/components/galaxy/). Driven by scripts/game-ui-shots.mjs; the ship is put where a state holds by
// the dev hooks the flight checks use (__universeDebug.teleport, travel, planets), and each state is waited for on the
// page’s word (the prompt’s text and key, the jump’s phase, a mark on the page).
//
//   run(ctx): the surface’s states, in the plan’s order (scripts/lib/game-ui/plan.mjs, `flying`)
import { READY } from './esc-menu.mjs';

// what the flight says of itself, beside each picture
export const SAID = () => {
  const p = document.querySelector('.universe-prompt');
  const d = window.__universeDebug;
  return { prompt: p && !p.hidden ? p.textContent.trim().slice(0, 80) : null, key: p?.dataset.key ?? null, jump: d?.state?.jump?.phase ?? null, speed: Math.round(d?.state?.ship?.speed ?? 0), landable: d?.state?.landable ?? null, skin: document.documentElement.dataset.hudSkin ?? null };
};
const promptIs = (re) => new RegExp(re, 'i').test(document.querySelector('.universe-prompt')?.textContent ?? '');

// the ship put at a planet’s side, as scripts/door-check.mjs puts it (a planet of __universeDebug.planets by id)
const nearPlanet = ([id, k]) => {
  const d = window.__universeDebug;
  const p = d.planets.find((x) => x.id === id);
  if (!p) return false;
  const c = p.group.position;
  d.state.ship = { ...d.state.ship, x: c.x + p.radius * k, y: c.y + p.radius * 0.3, z: c.z + p.radius * 0.25, speed: 0, vy: 0 };
  return true;
};

export async function run(ctx) {
  let page = await ctx.open('#/universe', { wait: READY });
  await ctx.settle(2500);
  await ctx.shot('rest', SAID);

  // a planet near enough to land: the prompt line’s landing
  if (await page.evaluate(nearPlanet, ['earth', 1.25])) {
    if (await ctx.until(promptIs, 'land|go down|set down', 15000)) {
      await ctx.settle(500);
      await ctx.shot('prompt-land', SAID);
    } else ctx.absent('prompt-land', `the ship put by Earth and the prompt line said: ${JSON.stringify((await page.evaluate(SAID)).prompt)}`);
    // the prompt going and coming, as a strip: the ship put out of reach, then back
    if (ctx.want('motion-prompt')) {
      await page.evaluate(nearPlanet, ['earth', 6]);
      await ctx.until(() => !document.querySelector('.universe-prompt')?.textContent.trim(), null, 8000);
      await ctx.settle(500);
      await ctx.strip('motion-prompt', () => page.evaluate(nearPlanet, ['earth', 1.25]), { said: SAID });
    }
  } else ctx.absent('prompt-land', 'no Earth in __universeDebug.planets');

  // the jump: picked through the trips’ travel to a far place by the jump drive, each phase waited for
  await page.evaluate(nearPlanet, ['earth', 6]);
  await ctx.settle(800);
  const went = await page.evaluate(() => {
    const d = window.__universeDebug;
    const far = d.planets.find((p) => p.id === 'mars') ?? d.planets.at(-1);
    return far ? Boolean(d.travel(far.id, 'hyper')) : false;
  });
  if (!went) ctx.absent('prompt-jump', 'travel(<a far planet>, "hyper") was refused (busy, or no planet)');
  else {
    const phases = new Set();
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      const ph = await page.evaluate(() => window.__universeDebug.state.jump?.phase ?? (window.__universeDebug.state.auto ? 'auto' : null));
      if (ph && !phases.has(ph)) {
        phases.add(ph);
        await ctx.shot(`prompt-jump-${ph}`, SAID);
      }
      if (!ph && phases.size) break;
      await page.waitForTimeout(150);
    }
    ctx.note(`the jump’s phases seen, in order (each shot as it was first seen; a phase shorter than a picture is missed): ${[...phases].join(', ') || 'none'}`);
    await ctx.settle(1500);
    await ctx.shot('prompt-jump-arrived', SAID);
  }
  await ctx.closeAll();

  // a first visit: tp-tour unset, the tour’s offer and the player’s brief, as they come
  page = await ctx.open('#/universe', { store: { 'tp-tour': null }, wait: READY });
  await ctx.settle(3000);
  const tour = await page.evaluate(() => [...document.querySelectorAll('[class*="tour"], [class*="brief"], [class*="first"]')].filter((e) => e.getClientRects().length && e.innerText.trim()).map((e) => e.className.split(' ')[0]).slice(0, 6));
  if (tour.length) await ctx.shot('prompt-first-visit', () => ({ ...SAID(), parts: [...document.querySelectorAll('[class*="tour"], [class*="brief"]')].filter((e) => e.getClientRects().length).map((e) => e.className.split(' ')[0]).slice(0, 6) }));
  else ctx.absent('prompt-first-visit', 'with tp-tour unset, nothing of a tour, a brief or a first flight was drawn within 3 s of the map');
  await ctx.closeAll();
}
