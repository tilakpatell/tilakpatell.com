/* global window */
// Middle-earth's towns, for scripts/cast-world-check.mjs: into Bree of an
// evening, up to Sam by the Pony (his line); leave; come back, up to him
// again, and he greets you as someone he has met (middleearth/towns/
// remember.js's GREETS) before his round.
export const route = '#/middle-earth/bree';
export const ready = () => Boolean(window.__BREE__?.sim?.h) && window.__RUNTIME__?.status === 'on';

async function sam(page) {
  await page.evaluate(async () => {
    window.__TOWN_SAID__ = [];
    const { CAST } = await import('/src/components/middleearth/towns/bree/layout.js');
    const sam = CAST.find((c) => c.id === 'sam');
    const s = window.__BREE__.sim;
    s.person = null;
    s.h = { ...s.h, x: sam.x + Math.sin(sam.face) * 1.4, z: sam.z + Math.cos(sam.face) * 1.4 };
  });
  await page.waitForFunction(() => (window.__TOWN_SAID__ ?? []).some((l) => l.id === 'sam'), null, { timeout: 120000, polling: 250 });
  return page.evaluate(() => window.__TOWN_SAID__.filter((l) => l.id === 'sam').map((l) => l.line));
}

export async function meet(page) {
  const said = await sam(page);
  await page.waitForTimeout(800);
  return { id: 'middleearth:sam', name: `Sam, who said “${said[0]}”` };
}

export async function again(page) {
  const said = await sam(page);
  return page.evaluate(async (heard) => {
    const { GREETS } = await import('/src/components/middleearth/towns/remember.js');
    return { said: heard, expect: GREETS.map((r) => r.say[0][1]) };
  }, said);
}
