/* global window */
// Dead Man's Tide, for scripts/cast-world-check.mjs: set sail, straight to the
// Flying Dutchman's chapter, and let her put the Pearl on the bottom (her
// record: the one that sank you); leave; come back, her chapter again, and the
// callout as she rises remembers it (tide/remember.js's ARRIVALS).
export const route = '#/caribbean';
// (the check draws in software: past the games' hardware gate, as “play anyway” is, GpuGate.jsx)
export const before = () => window.sessionStorage.setItem('tp-gl-anyway', 'true');
export const enter = async (page) => {
  await page.locator('.dt-go').first().click({ timeout: 600000 });
};
export const ready = () => Boolean(window.__TIDE__) && window.__TIDE__.status === 'sail';

// the Dutchman's chapter (rules.js's beginChapter, the page's own copy of the rules)
const cursed = (page) =>
  page.evaluate(async () => {
    const { beginChapter } = await import('/src/components/caribbean/tide/rules.js');
    window.__TIDE_SAID__ = [];
    return beginChapter(window.__TIDE__, 3);
  });

export async function meet(page) {
  await cursed(page);
  // one ball and she's down: the Dutchman's to fire
  await page.evaluate(() => {
    window.__TIDE__.p.hp = 1;
  });
  await page.waitForFunction(() => window.__TIDE__.p.sunk > 0, null, { timeout: 600000, polling: 500 });
  await page.waitForTimeout(1500);
  return { id: 'caribbean:dutchman', name: 'the Flying Dutchman, who sank the Pearl' };
}

export async function again(page) {
  await cursed(page);
  await page.waitForTimeout(5000);
  return page.evaluate(async () => {
    const { ARRIVALS } = await import('/src/components/caribbean/tide/remember.js');
    return { said: [...(window.__TIDE_SAID__ ?? [])], expect: ARRIVALS.map((r) => r.say[0][1]) };
  });
}
