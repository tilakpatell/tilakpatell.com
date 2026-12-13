/* global window, document */
// Aboard the Death Star, for scripts/cast-world-check.mjs: come aboard as an
// Imperial in free roam, talk an officer of the garrison through his lines,
// leave; come back, talk to the same officer, and he greets you as someone
// he has talked to before (rules/remember.js's GREETS) before his talk.

export const route = '#/deathstar/inside?station=ds1&side=imperial&mode=roam';
export const ready = () => Boolean(window.__deathstar?.g) && !document.querySelector('.ds-cover');

// in front of the officer, facing him, and E pressed: the talk he has for you
async function talkTo(page, id) {
  await page.evaluate((pid) => {
    const ds = window.__deathstar;
    const p = ds.g.crew.byId.get(pid);
    const x = p.x + Math.sin(p.yaw) * 1.1;
    const z = p.z - Math.cos(p.yaw) * 1.1;
    ds.teleport(p.room, x, z, Math.atan2(p.x - x, -(p.z - z)));
  }, id);
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__deathstar.do('use'));
  await page.waitForFunction(() => Boolean(window.__deathstar.g.talk), null, { timeout: 10000 });
  // through to the end: the first line offered each time
  for (let i = 0; i < 6; i++) {
    const open = await page.evaluate(() => Boolean(window.__deathstar.g.talk));
    if (!open) break;
    await page.evaluate(() => window.__deathstar.do('choose', 0));
    await page.waitForTimeout(400);
  }
}

export async function meet(page) {
  const pid = await page.evaluate(() => {
    const g = window.__deathstar.g;
    return g.crew.people.find((p) => p.kind === 'officer' && g.garrison.has(p.id) && !p.tag)?.id ?? null;
  });
  if (!pid) throw new Error('no officer of the garrison aboard');
  await talkTo(page, pid);
  return { id: `deathstar:ds1:imperial:${pid}`, pid };
}

export async function again(page, met) {
  await talkTo(page, met.pid);
  // (the lines it may say, from the dev server's own copy of the rules)
  return page.evaluate(async () => {
    const { GREETS } = await import('/src/components/deathstar/inside/rules/remember.js');
    return { said: window.__deathstar.said().map((s) => s.text), expect: GREETS.map((r) => r.say[0][1]) };
  });
}
