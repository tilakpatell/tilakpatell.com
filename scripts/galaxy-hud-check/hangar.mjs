/* global window, document */
// The Shipyard in the galaxy, in a browser (pages/Galaxy.jsx, GalaxyView.jsx, universe/shipyard/useShipyardPage.js;
// scripts/galaxy-hud-check.mjs runs it as `hangar`): at 1440x900 an X-wing at Tatooine, with credits earned in the wallet, and
//   door: the Shipyard's button is in the corner beside the flight settings', and meets nothing there
//   keys: H opens the yard (the map behind it holds still), Escape closes it; H does nothing with the galaxy map open or a jump
//     under way; the flight settings and the yard are never open together; a jump that begins with the yard open shuts it and
//     goes on (and buff time and a pickup's age stand still while it's open), the doors (the button, the panel's link) are gone while it's on and back after, and Escape closes the yard there
//   paint: the yard offers the paint alone (a ship flies as it came); a paint staged and applied goes on the ship in flight
//     (__galaxyDebug.state.loadout), is kept under the universe map's own storage key, and says so (the page's note); the
//     ship's numbers are as they were
// Shots are in OUT/hangar-*.png.
import { check, out } from '../galaxy-map-check/lib.mjs';
import { open, settle } from './lib.mjs';

const VIEW = { width: 1440, height: 900 };
const box = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el || !el.checkVisibility()) return null;
    const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  }, sel);
const meet = (a, b) => a && b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
const yardOpen = (page) => page.evaluate(() => Boolean(document.querySelector('.yard-panel')));
// (the shipyard's list: back to its front door if a category's open, then into one)
const openSlot = async (page, slot) => {
  await page.evaluate(() => document.querySelector('.yl-back')?.click());
  await page.locator(`.yl-cat[data-slot="${slot}"]`).click();
};
const press = async (page, key) => {
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press(key);
  await settle(page, 600);
};

export async function hangar() {
  const say = (ok, what) => check(ok, `hangar: ${what}`);
  const { ctx, page, errors } = await open(VIEW);
  try {
    const G = (fn, arg) => page.evaluate(fn, arg);
    // credits to buy with (the wallet is hooked onto the scene's debug object once it's loaded)
    await page.waitForFunction(() => Boolean(window.__galaxyDebug?.economy), null, { timeout: 60000 });
    await G(() => window.__galaxyDebug.economy.earn('killAce', 6));
    const before = await G(() => ({ ...window.__galaxyDebug.state.stats }));

    // the door
    const btn = await box(page, '.universe-hangar-btn');
    const cog = await box(page, '.universe-settings-btn');
    say(Boolean(btn) && Boolean(cog), 'the Shipyard button is in the corner, beside the flight settings’');
    const near = await Promise.all(['.fc-radar', '.fc-ship', '.galaxy-keysbtn', '.universe-online-pill', '.galaxy-mapbtn'].map((s) => box(page, s)));
    say(!meet(btn, cog) && near.every((b) => !meet(btn, b)), 'and meets nothing there');
    say((await G(() => document.querySelector('.universe-hangar-btn')?.getAttribute('aria-keyshortcuts'))) === 'H', 'and says H');
    await page.screenshot({ path: `${out}/hangar-corner.png`, clip: { x: 0, y: 700, width: 480, height: 200 } });

    // H opens it, and the map behind holds still
    await press(page, 'h');
    say(await yardOpen(page), 'H opens the Shipyard');
    const p0 = await G(() => ({ ...window.__galaxy().ship }));
    await settle(page, 700);
    const p1 = await G(() => ({ ...window.__galaxy().ship }));
    say(Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z) < 0.01, 'with the ship held still behind it');
    // and buff time and a pickup's age stand still too: the yard doesn't eat them
    const clocks = () => G(() => ({ left: window.__galaxyDebug.pickups.buffs().find((b) => b.kind === 'rapid')?.left ?? null, age: window.__galaxyDebug.pickups.list[0]?.age ?? null }));
    await G(() => {
      window.__galaxyDebug.pickups.give('rapid');
      window.__galaxyDebug.pickups.drop({ x: 5000, y: 0, z: 5000 }, { ace: true, kind: 'charge' });
    });
    const c0 = await clocks();
    await settle(page, 1500);
    const c1 = await clocks();
    say(c0.left !== null && c1.left === c0.left && c1.age === c0.age, `an effect's time and a pickup's age stand still while the yard's open (${c0.left?.toFixed(2)} → ${c1.left?.toFixed(2)}, ${c0.age?.toFixed(2)} → ${c1.age?.toFixed(2)})`);
    await G(() => window.__galaxyDebug.pickups.clear());
    await page.screenshot({ path: `${out}/hangar-open.png` });

    // the paint alone, and a paint put on
    const cats = await G(() => [...document.querySelectorAll('.yl-cat[data-slot]')].map((e) => e.dataset.slot));
    say(cats.join() === 'paint', `the yard offers the paint alone (${cats.join(', ')})`);
    await G(() => window.__galaxyDebug.economy.earn('warWin', 90));
    await openSlot(page, 'paint');
    await page.locator('.yl-row', { hasText: 'Hutt gold' }).click();
    await settle(page, 400);
    await page.screenshot({ path: `${out}/hangar-staged.png` });
    await page.locator('.yc-apply').click();
    await settle(page, 900);
    say(!(await yardOpen(page)), 'Apply paints it and closes the yard');
    const after = await G(() => ({ stats: { ...window.__galaxyDebug.state.stats }, paint: window.__galaxyDebug.state.loadout?.paint }));
    say(after.paint === 'huttgold', `and the ship flies in it (${after.paint})`);
    say(after.stats.cadence === before.cadence && after.stats.accel === before.accel, 'and its numbers are as they were');
    const kept = await G(() => ({ loadout: JSON.parse(localStorage.getItem('tp-universe-loadout') ?? 'null') }));
    const keptL = kept.loadout?.data ?? kept.loadout;
    say(keptL?.xwing?.paint === 'huttgold', `and it's kept under the universe map's key (${JSON.stringify(keptL?.xwing ?? null)})`);
    const note = await G(() => document.querySelector('.universe-earn, .universe-earn-note, [data-earn]')?.textContent ?? '');
    say(note === '' || /Painted|Bought/.test(note), `and says so (${note || 'the note’s gone already'})`);
    await page.screenshot({ path: `${out}/hangar-painted.png` });

    // H and Escape, and the one-at-a-time rule
    await press(page, 'h');
    say(await yardOpen(page), 'H opens it again');
    await press(page, 'Escape');
    say(!(await yardOpen(page)), 'Escape closes it');
    await page.locator('.universe-settings-btn').click();
    await settle(page, 400);
    say(await G(() => Boolean(document.querySelector('.universe-settings'))), 'the flight settings open');
    await press(page, 'h');
    say((await yardOpen(page)) && !(await G(() => Boolean(document.querySelector('.universe-settings')))), 'H opens the yard and puts the flight settings away');
    await press(page, 'Escape');

    // H does nothing under the galaxy map, nor in a jump
    await press(page, 'm');
    say(await G(() => Boolean(document.querySelector('.holomap'))), 'the galaxy map opens');
    await press(page, 'h');
    say(!(await yardOpen(page)), 'H does nothing with the galaxy map open');
    await press(page, 'm');
    await page.waitForFunction(() => !document.querySelector('.holomap'), null, { timeout: 10000 });
    // a jump that begins with the yard open (a link's or a course's: here the scene's own) shuts the yard and goes on, not stalled behind it
    await page.locator('.universe-hangar-btn').click();
    await settle(page, 500);
    say(await yardOpen(page), 'the corner button opens the yard');
    await G(() => window.__galaxyDebug.startJump('endor'));
    await settle(page, 800);
    say(!(await yardOpen(page)), 'a jump that begins shuts it');
    const went = await page.waitForFunction(() => ['spool', 'tunnel'].includes(window.__galaxy().jump?.phase), null, { timeout: 30000 }).then(() => true, () => false);
    say(went, 'and the jump goes on to its spool, not stalled behind it');
    // the doors are gone while it's on, and H does nothing
    say(!(await box(page, '.universe-hangar-btn')), 'the corner button is gone while a jump is on');
    say(!(await G(() => Boolean(document.querySelector('.galaxy-yard-link')))), 'and the panel’s link');
    await press(page, 'h');
    say(!(await yardOpen(page)), 'H does nothing mid-jump');
    // arrived: the doors are back, and the yard's own Escape works
    await page.waitForFunction(() => !window.__galaxy().jump && window.__galaxy().system === 'endor', null, { timeout: 120000 });
    await settle(page, 1500);
    await page.locator('.universe-hangar-btn').click();
    await settle(page, 500);
    say(await yardOpen(page), 'once there, the corner button opens the yard again');
    await press(page, 'Escape');
    say(!(await yardOpen(page)), 'and Escape closes it');
    say(errors.length === 0, `no page errors${errors.length ? ` (${errors.slice(0, 3).join('; ')})` : ''}`);
  } finally {
    await ctx.close().catch(() => {});
  }
}
