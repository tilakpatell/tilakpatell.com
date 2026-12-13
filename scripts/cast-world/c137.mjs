/* global window, document */
// Dimension C-137, for scripts/cast-world-check.mjs: through the portal to
// the Gromflomite base, beside a guard, and caught (his record: the one who
// caught Morty); leave; come back, beside the same guard, and he spots and
// catches Morty again, saying so (rickmorty/world/remember.js's CALLBACKS).
export const route = '#/c-137';
export const ready = () => Boolean(window.__C137__?.goto) && window.__C137__.ready?.();
const PLACE = 'gromflomites';

// beside a guard of the base (who: one of them, else the first), until one catches him
async function caught(page, who) {
  await page.evaluate(() => document.querySelector('.rm-world')?.scrollIntoView({ block: 'start' }));
  await page.evaluate(
    async ([place, who]) => {
      window.__C137_SAID__ = [];
      const { destinationById } = await import('/src/components/rickmorty/world/dimensions/destinations.js');
      const g = destinationById(place).people.find((p) => p.id === (who ?? 'guard-a'));
      window.__C137__.goto(place, g.x + 1.4, g.z, -Math.PI / 2);
    },
    [PLACE, who],
  );
  await page.waitForFunction(() => window.__C137__.ready(), null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => (window.__C137_SAID__ ?? []).some((s) => s.name === 'caught'), null, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(800);
  return page.evaluate(() => window.__C137_SAID__);
}

export async function meet(page) {
  const said = await caught(page, null);
  const by = said.find((s) => s.name === 'caught');
  return { id: `c137:${by.area}:${by.who}`, who: by.who, name: `${by.who}, who said “${by.text}”` };
}

export async function again(page, met) {
  const said = await caught(page, met.who);
  return page.evaluate(async (heard) => {
    const { CALLBACKS } = await import('/src/components/rickmorty/world/remember.js');
    return { said: heard.map((s) => s.text), expect: CALLBACKS.filter((r) => r.concept !== 'bark').map((r) => r.say[0][1]) };
  }, said);
}
