/* global window, document */
// A battle in the galaxy (scripts/combat-ui-shots.mjs): opened straight into a system (flight-open.mjs’s
// openGalaxy), a battle forced as galaxy-hud-check.mjs forces one (window.__galaxyDebug.war.force, then skip), the
// ship put among the other side’s fighters, safe from them. Then: the war’s lines and the cluster in a battle; a
// capital ship’s part picked (its shield generator, its bridge) where the system has one (the galaxy’s
// pieces.targets); pickups’ chips (pickups.give, as galaxy-hud-check’s pickups scenario); the course on the HUD (M,
// a name typed, Enter, M).
import { openGalaxy } from '../../flight-open.mjs';

let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

const said = () => {
  const d = window.__galaxyDebug;
  const g = window.__galaxy?.() ?? {};
  const c = document.querySelector('.hud-cluster');
  return {
    battle: Boolean(d.war.battle),
    lock: d.state.lock?.id ?? null,
    shield: Math.round(d.state.shield ?? 0),
    aim: g.aim ?? null,
    cluster: c ? [...c.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.name.slice(5)) : null,
  };
};

export async function run(ctx) {
  const { view } = ctx;
  const opened = await openGalaxy(ctx.url, { viewport: { width: view.width, height: view.height }, touch: view.touch });
  browser = opened.browser;
  const page = opened.page;
  await ctx.use(page, opened.errors);
  const G = (fn, arg) => page.evaluate(fn, arg);
  const shot = (state) => ctx.shot(state, said);
  await shot('calm');
  await G(() => window.__galaxyOath?.swear('rebel'));
  for (let i = 0; i < 4 && !(await G(() => Boolean(window.__galaxyDebug.war.battle))); i++) {
    await G(() => window.__galaxyDebug.war.force('empire', 'skirmish'));
    await page.waitForFunction(() => Boolean(window.__galaxyDebug.war.battle), null, { timeout: 10000 }).catch(() => {});
  }
  if (!(await G(() => Boolean(window.__galaxyDebug.war.battle)))) {
    for (const s of ['battle', 'capital-part', 'pickups', 'course']) ctx.absent(s, 'no battle began after four forcings');
    return;
  }
  await G(() => window.__galaxyDebug.war.skip(6));
  await G(() => {
    const d = window.__galaxyDebug;
    const b = d.war.battle;
    const them = b.fighters.filter((f) => f.alive && f.team !== b.you.team);
    const c = them.reduce((a, f) => ({ x: a.x + f.pos.x / them.length, y: a.y + f.pos.y / them.length, z: a.z + f.pos.z / them.length }), { x: 0, y: 0, z: 0 });
    d.pin({ x: c.x + 12, y: c.y + 2, z: c.z, heading: Math.PI / 2, pitch: -0.1, bank: 0 });
    d.state.safeUntil = 1e12;
  });
  await page.waitForTimeout(2500);
  await shot('battle');
  // a fighter of theirs picked (T)
  await page.keyboard.press('t');
  await page.waitForTimeout(1200);
  await shot('battle-pick');
  // a capital ship’s part picked, where there is one
  const parts = await G(() => {
    const p = window.__galaxyDebug.pieces;
    return p?.destroyerHere ? (p.targets ?? []).map((t) => t.id ?? null) : null;
  });
  if (parts?.length) {
    for (const [i, id] of parts.slice(0, 2).entries()) {
      await G((id) => (window.__galaxyDebug.state.lock = { id, out: 0, manual: true }), id);
      await page.waitForTimeout(1200);
      await shot(`capital-part-${i === parts.length - 1 ? 'bridge' : 'generator'}`);
    }
  } else ctx.absent('capital-part', 'no capital ship is in the forced skirmish in this system (the galaxy’s pieces.destroyerHere is false)');
  // pickups’ chips
  await G(() => ['rapid', 'bubble', 'overcharge'].forEach((k) => window.__galaxyDebug.pickups.give(k)));
  await page.waitForTimeout(1200);
  await shot('pickups');
  await G(() => window.__galaxyDebug.pickups.clear());
  // the course on the HUD (galaxy-hud-check.mjs’s course step)
  await G(() => {
    const d = window.__galaxyDebug;
    d.war.battle = null;
    d.state.lock = null;
  }).catch(() => {});
  await page.keyboard.press('m');
  await page.waitForTimeout(1500);
  await page.keyboard.type('endo');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  await page.keyboard.press('m');
  await page.waitForTimeout(1500);
  const course = await G(() => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && /^Course/.test(e.textContent.trim()) && e.getBoundingClientRect().width > 0));
  if (course) await shot('course');
  else ctx.absent('course', 'M, a name typed and Enter put no course on the HUD');
}
