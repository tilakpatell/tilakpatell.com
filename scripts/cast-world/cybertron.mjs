/* global window, document */
// Cybertron, for scripts/cast-world-check.mjs: in Iacon, up to Grimlock and E
// (he hands you the gate); leave; come back, up to him again, E, and he greets
// you as someone he has met (game/remember.js's GREETS) before his round.
export const route = '#/cybertron?autoplay';
export const ready = () => Boolean(window.__CY__?.api?.current) && !document.querySelector('.cyw-loading');

async function talk(page) {
  await page.evaluate(() => {
    const { sim } = window.__CY__;
    if (sim.area.id !== 'iacon') window.__CY__.go('iacon');
  });
  await page.waitForFunction(() => window.__CY__.sim.area.id === 'iacon', null, { timeout: 120000 });
  await page.evaluate(() => {
    const { sim, ctl } = window.__CY__;
    const g = sim.area.people.find((p) => p.id === 'grimlock');
    sim.player.x = g.x - 4;
    sim.player.z = g.z;
    sim.talk = null;
    ctl.current.edges.add('use');
  });
  await page.waitForFunction(() => window.__CY__.sim.talk?.id === 'grimlock', null, { timeout: 120000 });
  return page.evaluate(() => window.__CY__.sim.talk.line);
}

export async function meet(page) {
  const line = await talk(page);
  await page.waitForTimeout(800);
  return { id: 'cybertron:grimlock', name: `Grimlock, who said “${line}”` };
}

export async function again(page) {
  const line = await talk(page);
  return page.evaluate(async (said) => {
    const { GREETS } = await import('/src/components/cybertron/game/remember.js');
    return { said: [said], expect: GREETS.map((r) => r.say[0][1]) };
  }, line);
}
