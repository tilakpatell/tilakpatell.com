/* global window, document */
// A galaxy port's works at each kind of port, for scripts/materials-check.mjs
// (market/trade.js's galaxyPort and GALAXY_PORT_TYPES, market/works.js's
// worksAt): Tatooine's frontier post is the main run's; here one port of
// every other kind, Hoth (military), Coruscant (industry), Bespin (mining),
// Naboo (farming) and Kamino (research), at the laptop's size and the
// tablet's, each in a context of its own. At each: the autopilot flies to the
// port, the panel opens, and its works run every recipe that kind runs
// (worksAt(type), worked out by the app's own modules), the galaxy's camera
// finite and no label piled in the corner; a picture each. Each step is
// checked with `check`.
//
// checkGalaxyPorts({ browser, base, root, check, until, shot }) (shot(page, name): a picture to the evidence)

export const PORTS = Object.freeze(['hoth', 'coruscant', 'bespin', 'naboo', 'kamino']);
const SIZES = [
  { name: 'laptop', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 },
  { name: 'tablet', viewport: { width: 744, height: 1133 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

// (each port's kind and the recipes its works run, from the app's own modules through Vite)
async function expected(root) {
  const { createServer: vite } = await import('vite');
  const v = await vite({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { GALAXY_PORT_TYPES } = await v.ssrLoadModule('/src/components/universe/market/trade.js');
    const { worksAt } = await v.ssrLoadModule('/src/components/universe/market/works.js');
    return Object.fromEntries(PORTS.map((id) => [id, { type: GALAXY_PORT_TYPES[id], recipes: worksAt(GALAXY_PORT_TYPES[id]).length }]));
  } finally {
    await v.close();
  }
}

async function visit({ browser, base, size, id, want, check, until, shot }) {
  const ctx = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, isMobile: size.isMobile, hasTouch: size.hasTouch });
  await ctx.addInitScript(() => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-quality', 'low');
    localStorage.setItem('tp-universe-ship', '"rv"');
    localStorage.setItem('tp-worlds', '"load"');
    localStorage.setItem('tp-software', '"on"');
    sessionStorage.setItem('tp-galaxy-intro', '1');
    window.__tpKeepFrames = true;
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  const name = `${size.name}, ${id} (${want.type})`;
  try {
    await page.goto(`${base}/?quality=low#/galaxy/${id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const ready = await until(page, () => window.__galaxyDebug?.state?.ship && window.__galaxyDebug.state.space?.goals, null, 600000);
    check(ready, `${name}: the system is up`);
    if (!ready) return;
    const goal = await page.evaluate(() => {
      const d = window.__galaxyDebug;
      return Object.keys(d.state.space.goals).find((k) => !d.state.space.goals[k].into) ?? null;
    });
    check(Boolean(goal), `${name}: a place with a port (${goal})`);
    if (!goal) return;
    // (the autopilot takes it once the arrival's jump is done: asked again till it's taken, or the ship's there)
    await until(page, (g) => window.__galaxyDebug.state.at === g || window.__galaxyDebug.goTo(g), goal, 240000);
    const there = await until(page, (g) => window.__galaxyDebug.state.at === g, goal, 300000);
    check(there, `${name}: the autopilot brought the ship to ${goal}`);
    const chip = page.locator('.galaxy-panel').getByRole('button', { name: /Show the panel/ });
    if (await chip.waitFor({ timeout: 15000 }).then(() => true, () => false)) await chip.click();
    const works = page.locator('.galaxy-panel .universe-market-works');
    const shown = await works.waitFor({ state: 'attached', timeout: 120000 }).then(() => true, () => false);
    const recipes = shown ? await works.locator('li[data-recipe]').count() : 0;
    check(shown && recipes === want.recipes, `${name}: the port’s works run ${recipes} recipes, as ${/^[aeiou]/.test(want.type) ? 'an' : 'a'} ${want.type} station does (${want.recipes})`);
    // (the scene drawn first: its camera somewhere and frames past it, and no place label piled in the corner)
    const drawn = await until(page, () => {
      const d = window.__galaxyDebug;
      const c = d?.camera?.position;
      const f = d?.renderer?.info?.render?.frame ?? 0;
      window.__portsFrame ??= f;
      return Boolean(c) && [c.x, c.y, c.z].every(Number.isFinite) && f - window.__portsFrame > 20;
    }, null, 60000);
    check(drawn, `${name}: the camera is finite and the scene drawn`);
    const piled = await page.evaluate(() => [...document.querySelectorAll('.galaxy-label')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.left < 2 && b.top < 2 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }).length);
    check(piled === 0, `${name}: no label piled at the top-left corner (${piled})`);
    if (shown) {
      await works.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(800);
    }
    await shot(page, `port-${id}-${size.name}`);
    check(!errors.length, `${name}: no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  } finally {
    await ctx.close();
  }
}

export async function checkGalaxyPorts({ browser, base, root, check, until, shot }) {
  const wants = await expected(root);
  for (const size of SIZES) for (const id of PORTS) await visit({ browser, base, size, id, want: wants[id], check, until, shot });
}
