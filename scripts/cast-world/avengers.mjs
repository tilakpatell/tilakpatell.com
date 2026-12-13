/* global window, document */
// The Avengers’ compound, for scripts/cast-world-check.mjs: on the lawn, up
// to Natasha (her line); leave; come back, up to her again, and she greets
// Spider-Man as someone she has met (avengers/world/remember.js’s GREETS)
// before her round.
export const route = '#/avengers/compound';
export const ready = () => Boolean(window.__HQWORLD__?.api) && Boolean(document.querySelector('.cw-canvas[data-on]'));

async function natasha(page) {
  await page.evaluate(async () => {
    window.__HQ_SAID__ = [];
    window.__HQWORLD__.api.skipIntro?.();
    const { CAST } = await import('/src/components/avengers/world/rules/plan.js');
    const n = CAST.find((c) => c.id === 'natasha');
    const { sim } = window.__HQWORLD__;
    Object.assign(sim.h, { x: n.x + 1.2, z: n.z, y: 0, vx: 0, vz: 0, vy: 0, speed: 0, mode: 'ground', web: null, wall: null });
    sim.talk = null;
  });
  await page.waitForFunction(() => (window.__HQ_SAID__ ?? []).some((l) => l.id === 'natasha'), null, { timeout: 120000, polling: 250 });
  return page.evaluate(() => window.__HQ_SAID__.filter((l) => l.id === 'natasha').map((l) => l.line));
}

export async function meet(page) {
  const said = await natasha(page);
  await page.waitForTimeout(800);
  return { id: 'avengers:natasha', name: `Natasha, who said “${said[0]}”` };
}

export async function again(page) {
  const said = await natasha(page);
  return page.evaluate(async (heard) => {
    const { GREETS } = await import('/src/components/avengers/world/remember.js');
    return { said: heard, expect: GREETS.map((r) => r.say[0][1]) };
  }, said);
}
