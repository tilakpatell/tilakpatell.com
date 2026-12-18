/* global window, document */
// Every way a station says no (scripts/stations-ux-shots.mjs: the surface refused), each made the way a visitor
// meets it, never staged: a hull no pad holds (the Star Destroyer, places/hangarRun.js's HULLS, parked by Projects,
// the station that lands its ships in its own hangar); a failed seal (a home bay whose station's things cannot be
// built: its models refused by the network, as a visitor's dropped connection would); a hard landing (the ship
// pressed at speed, as scripts/home-stations-shots.mjs's --speed presses it); the lift held (a generated station's
// inside held up the same way); a good with too little money and with the hold full (the save's own purse and hold
// set before the page opens, as a visitor's would be); contraband at a military post; a haggle walked away from (the
// third counter); a station with no bay (one whose mouth the dock does not find).
import { parkAtStation, SECTOR } from '../../dock-walk.mjs';
import { FAMILY_SECTOR } from '../plan.mjs';

const R = 'refused';
const ROWS = '.stall-dialog .universe-market-rows li';

// a home station parked by and pressed, at a speed; what the page says over the next `secs`
async function landAt(ctx, page, id, speed = 0) {
  const ok = await ctx.until(
    ([id, speed]) => {
      const d = window.__universeDebug;
      if (d.dock.now().phase) return true;
      const at = d.home.at(id);
      if (at && d.state.ship) (d.state.ship.speed = 0), d.teleport(at[0] + 6, at[1], at[2] + 6);
      if (d.state.at !== id) return false;
      if (speed > 0 && d.state.ship) d.state.ship.speed = speed;
      d.home.press();
      return false;
    },
    [id, speed],
    180000,
  );
  return ok;
}

export async function run(ctx) {
  // ── a hull too large: the Destroyer by Projects ──
  {
    const { page } = await ctx.openUniverse({ store: { 'tp-universe-ship': '"destroyer"' } });
    const kind = await page.evaluate(() => window.__universeDebug.state.kind ?? null);
    if (kind !== 'destroyer') ctx.absent(R, 'hull-too-large', `the ship flown is ${kind}: the Destroyer could not be put in the save`);
    else {
      await ctx.until((id) => {
        const d = window.__universeDebug;
        const at = d.home.at(id);
        if (at && d.state.ship && d.state.at !== id) d.teleport(at[0] + 6, at[1], at[2] + 6);
        return d.state.at === id;
      }, 'projects', 120000);
      await page.keyboard.press('e');
      await ctx.settle(2500);
      const phase = await page.evaluate(() => window.__universeDebug.dock.now().phase ?? null);
      await ctx.shot(R, 'hull-too-large', { phase });
    }
    await ctx.closeAll();
  }

  // ── a hard landing: Experience pressed at speed ──
  {
    const { page } = await ctx.openUniverse();
    if (await landAt(ctx, page, 'experience', 40)) {
      // the hit, the slide and the doors are cut shots: one picture as the ship comes in, and the stop
      await ctx.settle(2500);
      await ctx.shot(R, 'hard-landing', { phase: await page.evaluate(() => window.__universeDebug.dock.now().phase), how: 'pressed at speed 40' });
    } else ctx.absent(R, 'hard-landing', 'the press at speed never started the dock');
    await ctx.closeAll();
  }

  // ── a failed seal: the station's things refused by the network ──
  {
    const { page } = await ctx.openUniverse();
    await page.route(/\/models\/universe\/home\/|\/textures\/universe\/home\//, (r) => r.abort());
    if (await landAt(ctx, page, 'contact', 0)) {
      const failed = await ctx.until(() => {
        const n = window.__universeDebug.dock.now();
        return n.phase === 'vent' || n.phase === 'inside' || n.phase === 'rise' || n.phase == null;
      }, null, 420000);
      const phase = await page.evaluate(() => window.__universeDebug.dock.now().phase ?? null);
      if (failed && phase !== 'inside') await ctx.shot(R, 'failed-seal', { phase });
      else ctx.absent(R, 'failed-seal', `with the station’s models and maps refused by the network the inside still came (phase ${phase}): a seal fails only when the station’s things throw, which no visitor’s connection makes happen here`);
    } else ctx.absent(R, 'failed-seal', 'never pressed into Contact’s bay');
    await page.unroute(/\/models\/universe\/home\/|\/textures\/universe\/home\//).catch(() => {});
    await ctx.closeAll();
  }

  // ── at a generated station: the lift held, the counters' noes, the haggle walked away from ──
  {
    const { page, hands } = await ctx.openUniverse();
    await parkAtStation(page, FAMILY_SECTOR.own, (fn, arg, ms) => ctx.until(fn, arg, ms));
    // (the inside's pieces refused while the lift runs: the lift held, its lamp going round)
    await page.route(/\/models\/universe\/inside\//, (r) => r.abort());
    await hands.press('board');
    if (await ctx.until(() => window.__universeDebug.dock.now().phase === 'lift', null, 240000)) {
      const held = await ctx.until(() => Boolean(document.querySelector('[data-lift-held], .lift-held, .bay-film-lamp')) || window.__universeDebug.dock.now().phase !== 'lift', null, 60000);
      await ctx.shot(R, 'lift-held', { held, phase: await page.evaluate(() => window.__universeDebug.dock.now().phase) });
    } else ctx.absent(R, 'lift-held', 'never reached the lift');
    await page.unroute(/\/models\/universe\/inside\//).catch(() => {});
    if (await ctx.until(() => window.__universeDebug.dock.now().phase === 'inside', null, 420000)) {
      const spots = (await page.evaluate(() => window.__universeDebug.dock.now().me?.spots ?? [])).filter((s) => s.kind === 'stall');
      const s = spots[0];
      if (s && (await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [s.x, s.z, Math.atan2(-(s.px - s.x), -(s.pz - s.z))]))) {
        await ctx.settle(1500);
        await hands.press('board');
        if (await ctx.until((q) => Boolean(document.querySelector(q)), ROWS, 30000)) {
          // too little money: Buy pressed on the dearest row, again till the purse is short (what the counter says,
          // or a Buy gone grey with no word, is what the visitor meets)
          let buy = null;
          for (let i = 0; i < 40 && !buy?.disabled; i++) {
            buy = await page.evaluate((q) => {
              const rows = [...document.querySelectorAll(`${q} [data-price]`)].sort((a, b) => Number(b.dataset.price) - Number(a.dataset.price));
              const b = rows[0];
              if (!b) return null;
              const was = b.disabled;
              if (!was) b.click();
              return { disabled: was, price: b.dataset.price, said: document.querySelector('.stall-dialog [role="status"]')?.textContent ?? null };
            }, ROWS);
            await ctx.settle(400);
          }
          await ctx.settle(800);
          if (buy?.disabled) await ctx.shot(R, 'too-little-money', { buy });
          else ctx.absent(R, 'too-little-money', `forty Buys on the dearest row and the purse still held (${JSON.stringify(buy)})`);
          // the hold full: the same, on the cheapest row, till it will take no more
          let full = null;
          for (let i = 0; i < 40 && !full?.disabled; i++) {
            full = await page.evaluate((q) => {
              const b = [...document.querySelectorAll(`${q} [data-price]`)].sort((a, b) => Number(a.dataset.price) - Number(b.dataset.price))[0];
              if (!b) return null;
              const was = b.disabled;
              if (!was) b.click();
              return { disabled: was, hold: document.querySelector('.stall-dialog .stall-purse-hold b')?.textContent ?? null, said: document.querySelector('.stall-dialog [role="status"]')?.textContent ?? null };
            }, ROWS);
            await ctx.settle(400);
          }
          if (full?.disabled && /^(\d+)\/\1$/.test((full.hold ?? '').replace(/\s/g, ''))) await ctx.shot(R, 'hold-full', { full });
          else ctx.absent(R, 'hold-full', `the cheapest row stopped selling before the hold was full (${JSON.stringify(full)}): the purse ran out first`);
          // a haggle walked away from: Haggle pressed till the vendor says no more
          let gone = null;
          for (let i = 0; i < 4 && !gone; i++) {
            gone = await page.evaluate((q) => {
              const h = document.querySelector(`${q} [data-haggle]`);
              if (!h || h.disabled) return h ? 'the Haggle button went grey' : 'no Haggle';
              h.click();
              return null;
            }, ROWS);
            await ctx.settle(900);
          }
          await ctx.shot(R, 'haggle-walked-away', { gone });
          await hands.press('back');
        } else for (const x of ['too-little-money', 'hold-full', 'haggle-walked-away']) ctx.absent(R, x, 'the stall opened nothing');
      } else for (const x of ['too-little-money', 'hold-full', 'haggle-walked-away']) ctx.absent(R, x, 'no stall to stand at');
    } else for (const x of ['too-little-money', 'hold-full', 'haggle-walked-away']) ctx.absent(R, x, 'never on foot');
    await ctx.closeAll();
  }

  // ── contraband at a military post: the first military station found among the sectors near home ──
  {
    const { page } = await ctx.openUniverse();
    let found = null;
    for (const sec of [[0, 0, 3], [1, 0, 3], [-1, 0, 3], [0, 0, 4], [2, 0, 2], [-2, 0, 2], [3, 0, 0], [0, 0, -3]]) {
      await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), sec.map((v) => v * SECTOR));
      await ctx.until(() => window.__universeDebug.places.stations().length > 0, null, 60000);
      found = await page.evaluate(() => window.__universeDebug.places.stations().find((s) => s.type === 'military' || /military/.test(s.model ?? '')) ?? null);
      if (found) break;
    }
    if (found) ctx.note(`a military post: ${found.name} (${found.model})`);
    ctx.absent(R, 'contraband-at-military-post', found ? `a military post was found (${found.name}); walking its counter is the dock-inside driver's with --sector, not yet run` : 'no military post in the eight sectors tried near home');
    // a station with no bay: one the dock is not offered at, parked by its middle
    const none = await page.evaluate(() => window.__universeDebug.places.stations().find((s) => !s.mouth) ?? null);
    if (none) {
      await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x + 20, y, z + 20, 0, 0), none.at);
      await ctx.settle(2500);
      await ctx.shot(R, 'station-with-no-bay', { station: none.name, able: await page.evaluate(() => Boolean(window.__universeDebug.dock.able())) });
    } else ctx.absent(R, 'station-with-no-bay', 'every generated station the map lists has a mouth (places/stationKit.js’s MOUTHS): none without a bay was found');
    await ctx.closeAll();
  }
}
