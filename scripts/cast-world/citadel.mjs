/* global window, document */
// The Citadel, for scripts/cast-world-check.mjs: down the lift to Mortytown,
// up to Big Morty on his stool (his line); leave; come back, down to him
// again, and he greets Rick as someone he has met (rickmorty/citadel/
// remember.js's GREETS) before his round.
export const route = '#/c-137/citadel';
export const ready = () => Boolean(window.__CITADEL__?.api) && !document.querySelector('.world-veil');

async function bigMorty(page) {
  await page.evaluate(() => {
    window.__CITADEL_SAID__ = [];
    if (window.__CITADEL__.sim.where !== 'mortytown') window.__CITADEL__.down();
  });
  await page.waitForFunction(() => window.__CITADEL__.sim.where === 'mortytown' && window.__CITADEL__.sim.mode === 'walk', null, { timeout: 600000, polling: 250 });
  await page.evaluate(async () => {
    const { CAST } = await import('/src/components/rickmorty/citadel/mortytown.js');
    const b = CAST.find((c) => c.id === 'bigmorty');
    const s = window.__CITADEL__.sim;
    s.h = { ...s.h, x: b.x + Math.sin(b.face) * 1.4, z: b.z + Math.cos(b.face) * 1.4, face: b.face + Math.PI, vx: 0, vz: 0, speed: 0 };
  });
  await page.waitForFunction(() => (window.__CITADEL_SAID__ ?? []).some((l) => String(l.id).endsWith('bigmorty')), null, { timeout: 120000, polling: 250 });
  return page.evaluate(() => window.__CITADEL_SAID__.filter((l) => String(l.id).endsWith('bigmorty')).map((l) => l.line));
}

export async function meet(page) {
  const said = await bigMorty(page);
  await page.waitForTimeout(800);
  return { id: 'citadel:bigmorty', name: `Big Morty, who said “${said[0]}”` };
}

export async function again(page) {
  const said = await bigMorty(page);
  return page.evaluate(async (heard) => {
    const { GREETS } = await import('/src/components/rickmorty/citadel/remember.js');
    return { said: heard, expect: GREETS.map((r) => r.say[0][1]) };
  }, said);
}
