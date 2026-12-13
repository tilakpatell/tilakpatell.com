// The Contact station’s sheets played by scripts/home-do-check.mjs, through their own controls (home/
// contactSheets.jsx): at the dial, three worlds each picked and the fine knob turned (the arrow keys on the
// dial) till its signal locks; at the post room, the channel sent by its link, the new tab it opens shut
// (and nothing fetched from the channel’s site: its requests are stopped).

const KNOB = 260; // fine steps across the whole band, and a few over (contactDial.js’s STEP is 0.004)

export const PLAYS = {
  async dish(page) {
    const read = page.locator('.contact-dish-read');
    for (let n = 0; n < 3; n++) {
      await page.locator('.contact-dish-worlds button:not([data-tuned])').first().click();
      const dial = page.locator('.contact-dish input[type="range"]');
      // (to the band’s foot, then up a fine step at a time)
      await dial.focus();
      await dial.press('Home');
      for (let i = 0; i < KNOB && !/^\S+ MHz\s*Locked/.test(await read.innerText()); i++) await dial.press('ArrowRight');
      await page.waitForTimeout(300);
    }
  },
  async send(page) {
    const ctx = page.context();
    await ctx.route(/^https:\/\/(github\.com|www\.linkedin\.com)\//, (r) => r.abort());
    const opened = ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
    await page.locator('.contact-send a[href^="https://github.com"]').click();
    (await opened)?.close().catch(() => {});
    await page.waitForTimeout(1200);
  },
};
