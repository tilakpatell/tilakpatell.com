/* global window, document, CSS, getComputedStyle */
// The cargo check's newer steps (scripts/cargo-check.mjs runs them): the nav map's rich fields, a mined-out
// moon's workings struck, and the spot both the grades' and the map's steps start from. Out of the check
// itself to keep it under the size a file may be; every helper they use is the check's own, handed in.
//
// createSteps({ open, debug, until, frames, pass, fail, numbers, OUT }) → { gradedSpot(page), navmap(), workings(page) }

import { join } from 'node:path';

export function createSteps({ open, debug, until, frames, pass, fail, numbers, OUT }) {
  // a mined-out moon's workings, salvaged from inside the band round it: where its pieces break loose (at the
  // struck rig's face, cargo/rigs.js, carrying the moon's spin there) and the draws and triangles before and after
  const workings = async (page) => {
    const moon = await debug(page, async () => {
      const d = window.__universeDebug;
      const { moonAt } = await import('/src/components/expanse/shared/gen.js');
      const h = d.market().hold('rv', d.state.core.hold);
      for (const g of h.goods()) h.remove(g.id, g.n);
      const s = d.state.ship;
      let best = null;
      for (const sec of d.expanse.sectors().values())
        for (const sys of sec.systems ?? [])
          for (const p of sys.planets ?? [])
            for (const m of p.moonList ?? []) {
              if (!m.mined) continue;
              const at = moonAt(m, p, d.state.spaceT);
              const dd = Math.hypot(at[0] - s.x, at[1] - s.y, at[2] - s.z);
              if (!best || dd < best.dd) best = { dd, m, p, at };
            }
      if (!best) return null;
      const { m, p, at } = best;
      // (on its sunlit side, in the band, looking past its lit limb along the band)
      const c = p.centre ?? [0, 0, 0];
      const sun = [c[0] - at[0], c[1] - at[1], c[2] - at[2]];
      const sl = Math.hypot(...sun) || 1;
      const u = sun.map((v) => v / sl);
      const side = [u[2], 0, -u[0]];
      const sd = Math.hypot(...side) || 1;
      const w = side.map((v) => v / sd);
      const ship = [0, 1, 2].map((a) => at[a] + (u[a] * 0.75 + w[a] * 0.66) * m.radius * 1.7);
      const look = [0, 1, 2].map((a) => at[a] - w[a] * m.radius * 0.9 - ship[a]);
      d.teleport(ship[0], ship[1], ship[2], Math.atan2(-look[0], -look[2]), 0);
      return { id: m.id, r: m.radius, planet: p.id };
    });
    if (!moon) {
      console.log('skip no mined-out moon loaded round the ship');
      return;
    }
    const got = await until(page, () => window.__universeDebug.thingPlay.near()?.kind === 'workings', null, 60000);
    const mn = await debug(page, () => window.__universeDebug.thingPlay.near());
    await page.waitForTimeout(2000);
    const still = await frames(page);
    await page.screenshot({ path: join(OUT, 'band.png') });
    const ids = await debug(page, () => window.__universeDebug.cargo.debug.drift.pieces.map((p) => p.id));
    // (the press, and the pieces it broke loose read at once: where each is against the ship, the moon's skin
    // and the struck rig, and how fast it goes)
    await page.keyboard.press('e');
    const shed = await debug(
      page,
      async ({ ids, moon }) => {
        const d = window.__universeDebug;
        for (let i = 0; i < 40 && !d.cargo.debug.drift.pieces.some((p) => !ids.includes(p.id)); i++) await new Promise((r) => setTimeout(r, 25));
        const { moonAt } = await import('/src/components/expanse/shared/gen.js');
        const sys = [...d.expanse.sectors().values()]
          .flatMap((sec) => sec.systems ?? [])
          .flatMap((x) => x.planets ?? [])
          .find((p) => p.id === moon.planet);
        const m = sys.moonList.find((x) => x.id === moon.id);
        const t = d.state.spaceT;
        const mc = moonAt(m, sys, t);
        const s = d.state.ship;
        const fresh = d.cargo.debug.drift.pieces.filter((p) => !ids.includes(p.id));
        let rig = null;
        try {
          const { struckAt } = await import('/src/components/universe/cargo/rigs.js');
          rig = struckAt(m, mc, s, t);
        } catch {
          rig = null; // (a checkout without it: main's)
        }
        const len = (v) => Math.hypot(v[0], v[1], v[2]);
        const r1 = (v) => +v.toFixed(2);
        return {
          n: fresh.length,
          ship: fresh.map((p) => r1(len([p.at[0] - s.x, p.at[1] - s.y, p.at[2] - s.z]))),
          skin: fresh.map((p) => r1(len([p.at[0] - mc[0], p.at[1] - mc[1], p.at[2] - mc[2]]) - m.radius)),
          rig: rig
            ? {
                part: rig.part,
                r: r1(rig.r),
                off: fresh.map((p) => r1(len([p.at[0] - rig.at[0], p.at[1] - rig.at[1], p.at[2] - rig.at[2]]))),
                carry: rig.carry.map(r1),
                speed: r1(len(rig.carry)),
              }
            : null,
          v: fresh.map((p) => p.v.map(r1)),
        };
      },
      { ids, moon },
    );
    await page.waitForTimeout(1500);
    const loose = await frames(page);
    await page.screenshot({ path: join(OUT, 'workings.png') });
    numbers.workings = { moon: moon.id, radius: moon.r, still, loose, shed };
    if (got && shed.n > 0) pass(`a mined-out moon (${moon.id}, radius ${Math.round(moon.r)}): “${mn.verb} · ${mn.name}”, ${shed.n} broke loose, ${Math.min(...shed.ship)}–${Math.max(...shed.ship)} off the ship and ${Math.min(...shed.skin)}–${Math.max(...shed.skin)} off the moon's skin`);
    else fail(`the mined-out moon ${moon.id}: near ${JSON.stringify(mn)}, ${JSON.stringify(shed)}`);
    if (shed.rig) {
      if (shed.n > 0 && Math.max(...shed.rig.off) < 0.2 && shed.rig.speed > 0) pass(`they broke loose at the struck ${shed.rig.part}'s face (within ${Math.max(...shed.rig.off)} of it), carrying the moon's spin there, ${shed.rig.speed} a second`);
      else fail(`the workings' pieces against the struck rig: ${JSON.stringify(shed.rig)}`);
    }
    pass(`at the workings: ${still.calls} draws and ${still.triangles} triangles before the press, ${loose.calls} and ${loose.triangles} with its pieces loose`);
  };

  // the nav map's rich fields (cargo/richFields.js, chart/marks.js): before a scan, no mark for the rich field
  // beside the ship; after it, the rich one marked with its name and “· rich”, the lean one never, and nowhere a
  // “· lean”; on a touch screen the mark is a finger's 44 px; at 1280 × 800 its list row picked and its Go set
  // the same course as the readout's, the ship under way to it
  const navmap = async () => {
    numbers.navmap = {};
    for (const [w, h, touch] of [
      [1280, 800, false],
      [1024, 768, true],
      [744, 1133, true],
    ]) {
      const tag = `${w}x${h}`;
      const { ctx, page } = await open({ width: w, height: h }, touch);
      const pick = await gradedSpot(page);
      if (!pick.rich) {
        fail(`${tag}: no spot with a rich and a lean field in a scan's reach: ${JSON.stringify(pick)}`);
        await ctx.close();
        continue;
      }
      const ids = await debug(
        page,
        async (p) => {
          const { canonicalPlace } = await import('/src/components/universe/places/ids.js');
          return {
            rich: canonicalPlace(p.rich.id),
            lean: canonicalPlace(p.lean.id),
          };
        },
        pick,
      );
      await debug(page, (p) => window.__universeDebug.teleport(p.at[0], p.at[1] + p.size * 1.5, p.at[2] + p.size * 1.5, 0, 0), pick);
      await page.waitForTimeout(2500);
      // (the map as it was: open, settled, its marks read and pictured, shut)
      const read = async (name) => {
        await page.keyboard.press('m');
        await until(page, () => document.querySelector('.navmap-chart li[data-id]'), null, 30000);
        // (narrower than a tablet's 820 px the map opens on its list: the chart a tap away)
        if ((await page.locator('.navmap').getAttribute('data-mode')) === 'list') await page.locator('.navmap-modes button', { hasText: 'Chart' }).tap({ force: true });
        await page.waitForTimeout(1500);
        // (pulled out till the chart's range takes in both fields: the map opens close in on the ship)
        const far = await debug(
          page,
          (p) => {
            const s = window.__universeDebug.state.ship;
            return Math.max(...[p.rich, p.lean].map((f) => Math.hypot(f.at[0] - s.x, f.at[2] - s.z)));
          },
          pick,
        );
        for (let i = 0; i < 6 && Number(await page.locator('.navmap-chart').getAttribute('data-range')) < far * 1.6; i++) {
          await page.locator('[aria-label="Zoom out"]').first().click();
          await page.waitForTimeout(700);
        }
        await page.waitForTimeout(1500);
        const out = await page.evaluate((ids) => {
          const li = (id) => document.querySelector(`li[data-id="${CSS.escape(id)}"]`);
          const btn = li(ids.rich)?.querySelector('.navmap-place');
          const before = btn && getComputedStyle(btn, '::before');
          const box = btn?.getBoundingClientRect();
          return {
            rich: li(ids.rich)
              ? {
                  text: li(ids.rich).textContent.trim(),
                  kind: li(ids.rich).dataset.kind,
                  label: btn?.getAttribute('aria-label') ?? null,
                  box: box && [Math.round(box.width), Math.round(box.height)],
                  finger: before && before.content !== 'none' ? [parseFloat(before.width), parseFloat(before.height)] : null,
                }
              : null,
            lean: li(ids.lean) ? li(ids.lean).textContent.trim() : null,
            leanAnywhere: (document.querySelector('.navmap')?.textContent ?? '').includes('· lean'),
          };
        }, ids);
        await page.screenshot({ path: join(OUT, `navmap-${name}-${tag}.png`) });
        // (after the scan, the rich field's mark picked, by a tap on a touch screen: its card and its course, pictured)
        if (name === 'after' && out.rich) {
          const mark = page.locator(`li[data-id="${ids.rich}"] .navmap-place`);
          await (touch ? mark.tap({ force: true }) : mark.click({ force: true })).catch(() => {});
          out.picked = await until(page, (id) => document.querySelector(`li[data-id="${id}"]`)?.dataset.pick === 'true', ids.rich, 10000);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: join(OUT, `navmap-picked-${tag}.png`) });
        }
        return out;
      };
      const before = await read('before');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800);
      await page.keyboard.press('z');
      await until(page, () => document.querySelector('.survey-ore'), null, 30000);
      await page
        .locator('[aria-label="Dismiss survey"]')
        .click()
        .catch(() => {});
      await page.waitForTimeout(800);
      const after = await read('after');
      numbers.navmap[tag] = {
        rich: pick.rich.name,
        lean: pick.lean.name,
        before,
        after,
      };
      const named = `${pick.rich.name} · rich`;
      const marked = after.rich && after.rich.text.includes(named) && after.rich.kind === 'wonder';
      const fit = (!touch || (after.rich?.finger && after.rich.finger[0] >= 44 && after.rich.finger[1] >= 44)) && after.picked;
      if (!before.rich?.text.includes('· rich') && marked && !after.lean?.includes('· lean') && !after.leanAnywhere && fit)
        pass(`${tag}: before the scan no “· rich” on the map; after it ${pick.rich.name} marked “${after.rich.text}”, ${pick.lean.name} (lean) ${after.lean ? `“${after.lean}”, no grade` : 'unmarked'}, no “· lean” anywhere, its mark ${touch ? `${after.rich.finger.join('×')} to a finger, tapped` : 'clicked'} and picked`);
      else fail(`${tag}: the nav map's rich field: ${JSON.stringify(numbers.navmap[tag])}`);
      if (!touch) {
        // the list row: searched for, picked, and Go: under way to the field, as the readout's course takes it
        // (the mark picked above has the panel on its card: back to every place first)
        const back = page.locator('.navmap button', { hasText: 'All places' }).first();
        if (await back.isVisible().catch(() => false)) await back.click();
        await page.locator('.navmap-search input').fill(pick.rich.name);
        const row = page.locator('.navmap-list button', { hasText: named }).first();
        const listed = await row.waitFor({ timeout: 15000 }).then(
          () => true,
          () => false,
        );
        if (listed) await row.click();
        const go = page.locator('.navmap-go');
        const goable = listed && (await go.isEnabled().catch(() => false));
        await page.screenshot({ path: join(OUT, `navmap-course-${tag}.png`) });
        if (goable) await go.click();
        const went =
          goable &&
          (await until(
            page,
            (id) => {
              const st = window.__universeDebug.state;
              const to = st.jump?.id ?? st.auto?.id ?? null;
              return to === id;
            },
            ids.rich,
            15000,
          ));
        const by = went ? await debug(page, () => (window.__universeDebug.state.jump ? 'a jump' : 'the autopilot')) : null;
        numbers.navmap.course = { listed, goable, went, by };
        if (went) pass(`${tag}: its row in the list (“${named}”) picked and Go: under way to it by ${by}, as the readout's course takes it`);
        else fail(`${tag}: the list row's course: ${JSON.stringify(numbers.navmap.course)}`);
      }
      await ctx.close();
    }
  };

  // a spot whose nearest graded fields in the scan's reach take in a rich one and a lean one
  const gradedSpot = (page) =>
    debug(page, async () => {
      const d = window.__universeDebug;
      const { gradeOf } = await import('/src/components/universe/market/yields.js');
      const { ORE_SHOWN } = await import('/src/components/universe/explore/scan.js');
      const reach = d.state.core?.scanReach ?? 10000;
      const fields = [...d.expanse.sectors().values()]
        .flatMap((sec) => sec.extras?.field ?? [])
        .filter((r) => r.kind === 'field')
        .map((r) => ({
          id: r.id,
          name: r.name,
          at: r.at,
          size: r.size,
          grade: gradeOf('field', r.id),
        }));
      const graded = fields.filter((f) => f.grade !== 'common');
      const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      for (const f of graded) {
        const seen = graded
          .filter((g) => far(g.at, f.at) <= reach)
          .sort((a, b) => far(a.at, f.at) - far(b.at, f.at))
          .slice(0, ORE_SHOWN);
        const rich = seen.find((g) => g.grade === 'rich');
        const lean = seen.find((g) => g.grade === 'lean');
        if (rich && lean) return { at: f.at, size: f.size, rich, lean, fields: fields.length };
      }
      return { fields: fields.length, graded: graded.length };
    });

  return { gradedSpot, navmap, workings };
}
