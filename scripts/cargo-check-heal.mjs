/* global window, document */
// The cargo check's chips step (scripts/cargo-check.mjs runs it, `--only heal`): a lone rock mined out leaves its
// chips; its rest ended (the debug hook sets the press that mined it out back past EMPTY_FOR, market/store.js),
// they clear within HEAL_EVERY (cargo/heal.js), the rock is mined again, and a picture before, at rest and after. In a file of its
// own to keep the check and its other steps under the size a file may be; every helper it uses is the check's.
//
// createHealStep({ open, debug, until, pass, fail, numbers, OUT }) → chipsHeal()

import { join } from 'node:path';

export function createHealStep({ open, debug, until, pass, fail, numbers, OUT }) {
  return async function chipsHeal() {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    // (the nearest big lone rock with ore left, the ship 4 off its drawn skin, nose on: the picture's pose)
    const rock = await debug(page, async () => {
      const d = window.__universeDebug;
      const { KINDS, THING_KINDS, thingRow } = await import('/src/components/expanse/shared/gen.js');
      const h = d.market().hold('rv', d.state.core.hold);
      for (const g of h.goods()) h.remove(g.id, g.n);
      const s0 = d.state.ship;
      let best = null;
      for (const s of d.expanse.sectors().values()) {
        const th = s.things;
        for (let i = 0; i < (th?.count ?? 0); i++) {
          if (THING_KINDS[th.kind[i]].kind !== 'rock' || th.size[i] <= 6) continue;
          const id = thingRow(s, i).id;
          if (d.market().isEmpty(id)) continue;
          const at = [s.origin[0] + th.at[i * 3], s.origin[1] + th.at[i * 3 + 1], s.origin[2] + th.at[i * 3 + 2]];
          const dd = Math.hypot(at[0] - s0.x, at[1] - s0.y, at[2] - s0.z);
          if (!best || dd < best.dd) best = { id, at, skin: th.size[i] * KINDS.rock.body, dd };
        }
      }
      if (best) d.teleport(best.at[0], best.at[1], best.at[2] + best.skin + 4, 0, 0);
      return best;
    });
    if (!rock) {
      fail('no lone rock with ore left loaded round the start');
      await ctx.close();
      return;
    }
    const prompt = () => debug(page, () => (document.querySelector('.universe-prompt')?.textContent ?? '').replace(/\s+/g, ' ').trim());
    const state = () => debug(page, (r) => { const d = window.__universeDebug; const s = d.state.ship; return { chips: d.cargo.debug.chips(), resting: d.market().isEmpty(r.id), draws: d.cargo.debug.draws(), off: +(Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]) - r.skin).toFixed(2), heading: +s.heading.toFixed(2) }; }, rock);
    const mine = async () => {
      if (!(await until(page, () => /Mine/.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, 30000))) return false;
      await page.keyboard.press('e');
      await page.waitForTimeout(1500);
      return true;
    };
    await until(page, () => /Mine/.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, 30000);
    await page.waitForTimeout(2000);
    const fresh = await state();
    await page.screenshot({ path: join(OUT, 'chips-fresh.jpg'), type: 'jpeg', quality: 82 });
    // (mined out: LONE_CAP presses, things/rules.js; each that breaks something loose chips the rock's face)
    let pressed = 0;
    for (let i = 0; i < 4 && !(await state()).resting; i++) if (await mine()) pressed++;
    await page.waitForTimeout(1500);
    const rested = await state();
    rested.prompt = await prompt();
    await page.screenshot({ path: join(OUT, 'chips-rest.jpg'), type: 'jpeg', quality: 82 });
    // (its rest ended: the press that mined it out set back past EMPTY_FOR; the chips clear at the next look)
    const t0 = Date.now();
    await debug(page, async (id) => {
      const { EMPTY_FOR } = await import('/src/components/universe/market/store.js');
      window.__universeDebug.market().empty(id, Date.now() - EMPTY_FOR - 1000);
    }, rock.id);
    const cleared = await until(page, (id) => !window.__universeDebug.cargo.debug.chips().includes(id), rock.id, 180000);
    const secs = +((Date.now() - t0) / 1000).toFixed(1);
    await page.waitForTimeout(1500);
    const healed = await state();
    healed.prompt = await prompt();
    await page.screenshot({ path: join(OUT, 'chips-healed.jpg'), type: 'jpeg', quality: 82 });
    numbers.heal = { id: rock.id, pressed, fresh, rested, healed, secs };
    if (rested.resting && rested.chips.includes(rock.id)) pass(`${rock.id} mined out in ${pressed} presses: resting, its chips on its face, the ship ${rested.off} off its skin (${rested.draws} cargo draws, the pieces loose with them), the prompt “${rested.prompt}”`);
    else fail(`the rock mined out: ${JSON.stringify(numbers.heal)}`);
    if (cleared && !healed.resting && !healed.chips.includes(rock.id) && /Mine/.test(healed.prompt)) pass(`its rest ended: its chips cleared ${secs} s on, wall time (HEAL_EVERY 3 s of the game's clock, slow in software GL; ${healed.draws} cargo draws), and it’s mined again: “${healed.prompt}”`);
    else fail(`the chips after the rest: ${JSON.stringify(numbers.heal)}`);
    await ctx.close();
  };
}
