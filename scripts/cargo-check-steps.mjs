/* global window, document, CSS, getComputedStyle, requestAnimationFrame */
// The cargo check's newer steps (scripts/cargo-check.mjs runs them): the nav map's rich fields, a mined-out
// moon's workings struck, and the spot both the grades' and the map's steps start from. Out of the check
// itself to keep it under the size a file may be; every helper they use is the check's own, handed in.
//
// createSteps({ open, debug, until, frames, pass, fail, numbers, OUT }) → { gradedSpot(page), navmap(), workings(page), loneRock(), loneScan(), ringDust(page, { before }) }

import { join } from 'node:path';
import sharp from 'sharp';
import { MOVE, atSpeed, parallaxOf } from './cargo-check-dust.mjs';

// (the clock the ring's pictures are taken at, on main and here: 2026-12-13 12:00 UTC)
const PINNED = Date.UTC(2026, 11, 13, 12);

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
    // (the spill a press makes, caught as it is made: where it starts against the ship, the moon's skin and the
    // struck rig at that instant, and the speed it carries; the pieces drift, and the moon goes on round its planet)
    await debug(
      page,
      async (moon) => {
        const d = window.__universeDebug;
        const { moonAt } = await import('/src/components/expanse/shared/gen.js');
        let struckAt = null;
        try {
          ({ struckAt } = await import('/src/components/universe/cargo/rigs.js'));
        } catch {
          struckAt = null; // (a checkout without it: main's)
        }
        const p = [...d.expanse.sectors().values()].flatMap((sec) => sec.systems ?? []).flatMap((x) => x.planets ?? []).find((x) => x.id === moon.planet);
        const m = p.moonList.find((x) => x.id === moon.id);
        const drift = d.cargo.debug.drift;
        const was = drift.spill;
        const len = (v) => Math.hypot(v[0], v[1], v[2]);
        const r2 = (v) => +v.toFixed(2);
        window.__spills = [];
        drift.spill = (o) => {
          const t = d.state.spaceT;
          const mc = moonAt(m, p, t);
          const s = d.state.ship;
          const rig = struckAt ? struckAt(m, mc, s, t) : null;
          window.__spills.push({ ship: r2(len([o.at[0] - s.x, o.at[1] - s.y, o.at[2] - s.z])), skin: r2(len([o.at[0] - mc[0], o.at[1] - mc[1], o.at[2] - mc[2]]) - m.radius), n: o.goods.reduce((a, g) => a + g.n, 0), carry: o.carry ? o.carry.map(r2) : null, rig: rig && { part: rig.part, r: r2(rig.r), off: +len([o.at[0] - rig.at[0], o.at[1] - rig.at[1], o.at[2] - rig.at[2]]).toFixed(3), carry: rig.carry.map(r2), speed: r2(len(rig.carry)) } });
          drift.spill = was;
          return was(o);
        };
      },
      moon,
    );
    await page.keyboard.press('e');
    await until(page, () => window.__spills?.length > 0, null, 15000);
    const spill = (await debug(page, () => window.__spills))[0] ?? null;
    const shed = spill ? { n: spill.n, ship: [spill.ship], skin: [spill.skin], carry: spill.carry, rig: spill.rig } : { n: 0, ship: [0], skin: [0], rig: null };
    await page.waitForTimeout(1500);
    const loose = await frames(page);
    const cargoDraws = await debug(page, () => window.__universeDebug.cargo.debug.draws());
    await page.screenshot({ path: join(OUT, 'workings.png') });
    numbers.workings = { moon: moon.id, radius: moon.r, still, loose, cargoDraws, shed };
    if (got && shed.n > 0) pass(`a mined-out moon (${moon.id}, radius ${Math.round(moon.r)}): “${mn.verb} · ${mn.name}”, ${shed.n} broke loose, ${Math.min(...shed.ship)}–${Math.max(...shed.ship)} off the ship and ${Math.min(...shed.skin)}–${Math.max(...shed.skin)} off the moon's skin`);
    else fail(`the mined-out moon ${moon.id}: near ${JSON.stringify(mn)}, ${JSON.stringify(shed)}`);
    if (shed.rig) {
      const same = shed.carry && shed.carry.every((v, i) => Math.abs(v - shed.rig.carry[i]) < 0.02);
      if (shed.n > 0 && shed.rig.off < 0.05 && shed.rig.speed > 0 && same) pass(`they broke loose at the struck ${shed.rig.part}'s face (${shed.rig.off} off it), carrying the moon's spin there, ${shed.rig.speed} a second`);
      else fail(`the workings' pieces against the struck rig: ${JSON.stringify(shed.rig)}`);
    }
    pass(`at the workings: ${still.calls} draws and ${still.triangles} triangles before the press, ${loose.calls} and ${loose.triangles} with its pieces loose (cargo's own draws ${cargoDraws})`);
    await farEdge(page, moon.id);
  };

  // the band's outer edge of the largest mined moon in the first one's sector (2.1 radii, of 2.2), on the side whose struck face is
  // furthest: a face past the tractor's reach, the spill started within it (cargo/rigs.js's SHED_MOST), and the
  // pieces drawn in and taken aboard
  const farEdge = async (page, done) => {
    const big = await debug(
      page,
      async (done) => {
        const d = window.__universeDebug;
        const { moonAt } = await import('/src/components/expanse/shared/gen.js');
        let struckAt = null;
        try {
          ({ struckAt } = await import('/src/components/universe/cargo/rigs.js'));
        } catch {
          return null; // (a checkout without it: main's)
        }
        const h = d.market().hold('rv', d.state.core.hold);
        for (const g of h.goods()) h.remove(g.id, g.n);
        let best = null;
        for (const sec of d.expanse.sectors().values())
          for (const sys of sec.systems ?? [])
            for (const p of sys.planets ?? [])
              for (const m of p.moonList ?? []) if (m.mined && m.id !== done && m.id.startsWith(done.split(':').slice(0, 2).join(':') + ':') && (!best || m.radius > best.m.radius)) best = { m, p };
        if (!best) return null;
        const { m, p } = best;
        const t = d.state.spaceT;
        const mc = moonAt(m, p, t);
        let pick = null;
        for (let i = 0; i < 48; i++) {
          const y = 1 - (2 * (i + 0.5)) / 48;
          const a = i * 2.39996;
          const r = Math.sqrt(1 - y * y);
          const s = [0, 1, 2].map((k) => mc[k] + [Math.cos(a) * r, y, Math.sin(a) * r][k] * m.radius * 2.1);
          const hit = struckAt(m, mc, s, t);
          const far = Math.hypot(hit.face[0] - s[0], hit.face[1] - s[1], hit.face[2] - s[2]);
          if (!pick || far > pick.far) pick = { dir: [Math.cos(a) * r, y, Math.sin(a) * r], far };
        }
        return { id: m.id, planet: p.id, r: m.radius, dir: pick.dir, far: +pick.far.toFixed(1) };
      },
      done,
    );
    if (!big) {
      console.log('skip the far edge: no second mined-out moon loaded, or no cargo/rigs.js');
      return;
    }
    // (put there, by the moon where it is now, and kept there while the press is made: the moon goes on round)
    await debug(
      page,
      async (big) => {
        const d = window.__universeDebug;
        const { moonAt } = await import('/src/components/expanse/shared/gen.js');
        const p = [...d.expanse.sectors().values()].flatMap((sec) => sec.systems ?? []).flatMap((x) => x.planets ?? []).find((x) => x.id === big.planet);
        const m = p.moonList.find((x) => x.id === big.id);
        const mc = moonAt(m, p, d.state.spaceT);
        const s = [0, 1, 2].map((k) => mc[k] + big.dir[k] * m.radius * 2.1);
        d.teleport(s[0], s[1], s[2], Math.atan2(big.dir[0], big.dir[2]), 0);
        const was = d.cargo.debug.drift.spill;
        window.__farSpill = null;
        d.cargo.debug.drift.spill = (o) => {
          const sh = d.state.ship;
          window.__farSpill = { ship: +Math.hypot(o.at[0] - sh.x, o.at[1] - sh.y, o.at[2] - sh.z).toFixed(2), n: o.goods.reduce((a, g) => a + g.n, 0) };
          d.cargo.debug.drift.spill = was;
          return was(o);
        };
      },
      big,
    );
    const got = await until(page, (id) => window.__universeDebug.thingPlay.near()?.id === `${id}:workings`, big.id, 60000);
    const nearNow = await debug(page, () => window.__universeDebug.thingPlay.near());
    await page.keyboard.press('e');
    await until(page, () => window.__farSpill, null, 15000);
    const spill = await debug(page, () => window.__farSpill);
    const aboard = spill && (await until(page, (n) => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used >= n, spill.n, 60000));
    const used = await debug(page, () => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used);
    await page.screenshot({ path: join(OUT, 'workings-far.png') });
    numbers.workings.far = { ...big, got, near: nearNow, spill, used };
    if (got && spill && spill.ship <= 9.61 && aboard) pass(`from the band's outer edge of ${big.id} (radius ${Math.round(big.r)}, 2.1 radii out), the struck face ${big.far} off the ship: the spill started ${spill.ship} off it, in the tractor's reach, and all ${spill.n} came aboard (hold ${used})`);
    else fail(`the far edge of ${big.id}: ${JSON.stringify(numbers.workings.far)}`);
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
          // (named: its name drawn, not left a light till it's hovered, and inside the chart's frame)
          const chart = document.querySelector('.navmap-chart')?.getBoundingClientRect();
          const name = li(ids.rich)?.querySelector('.navmap-name')?.getBoundingClientRect();
          const inView = Boolean(chart && name && name.width > 0 && name.left >= chart.left && name.right <= chart.right && name.top >= chart.top && name.bottom <= chart.bottom);
          return {
            rich: li(ids.rich)
              ? {
                  text: li(ids.rich).textContent.trim(),
                  kind: li(ids.rich).dataset.kind,
                  label: btn?.getAttribute('aria-label') ?? null,
                  named: li(ids.rich).dataset.quiet !== 'true' && li(ids.rich).getAttribute('aria-hidden') !== 'true' && inView,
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
          out.card = await page.evaluate(() => ({ kind: document.querySelector('.navmap-pick .navmap-kicker')?.textContent.trim() ?? null, title: document.querySelector('.navmap-pick .navmap-place-name')?.textContent.trim() ?? null }));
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
      const marked = after.rich && after.rich.text.includes(named) && after.rich.kind === 'wonder' && after.rich.named && after.card?.kind === 'Rich asteroid field';
      const fit = (!touch || (after.rich?.finger && after.rich.finger[0] >= 44 && after.rich.finger[1] >= 44)) && after.picked;
      if (!before.rich?.text.includes('· rich') && marked && !after.lean?.includes('· lean') && !after.leanAnywhere && fit)
        pass(`${tag}: before the scan no “· rich” on the map; after it ${pick.rich.name} marked “${after.rich.text}”, ${pick.lean.name} (lean) ${after.lean ? `“${after.lean}”, no grade` : 'unmarked'}, no “· lean” anywhere; before any pick its name in view on the chart; its mark ${touch ? `${after.rich.finger.join('×')} to a finger, tapped` : 'clicked'} and picked, its card “${after.card.kind}” · “${after.card.title}”`);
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

  // a lone rock flown at nose-on (catalogue.js's body, nearThings.js's drawnScale: solid as it's drawn, twice its
  // size): the ship stops at its drawn skin, within a ship's half-length, never inside it; a picture from just off it
  const loneRock = async () => {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    const rock = await debug(page, async () => {
      const d = window.__universeDebug;
      const { THING_KINDS, KINDS } = await import('/src/components/expanse/shared/gen.js');
      const s0 = d.state.ship;
      let best = null;
      for (const s of d.expanse.sectors().values()) {
        const th = s.things;
        for (let i = 0; i < (th?.count ?? 0); i++) {
          if (THING_KINDS[th.kind[i]].kind !== 'rock') continue;
          const at = [s.origin[0] + th.at[i * 3], s.origin[1] + th.at[i * 3 + 1], s.origin[2] + th.at[i * 3 + 2]];
          const dd = Math.hypot(at[0] - s0.x, at[1] - s0.y, at[2] - s0.z);
          if (th.size[i] > 6 && (!best || dd < best.dd)) best = { at, size: th.size[i], skin: th.size[i] * KINDS.rock.body, dd };
        }
      }
      return best;
    });
    if (!rock) {
      fail('no lone rock loaded round the start');
      await ctx.close();
      return;
    }
    // (first the picture: the ship whole and at rest 4 off the drawn skin, nose on, E's prompt up)
    await debug(page, (r) => window.__universeDebug.teleport(r.at[0], r.at[1], r.at[2] + r.skin + 4, 0, 0), rock);
    await until(page, () => /Mine/.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, 30000);
    await page.waitForTimeout(2500);
    const posed = await debug(page, () => ({ prompt: (document.querySelector('.universe-prompt')?.textContent ?? '').replace(/\s+/g, ' ').trim(), crash: Boolean(window.__universeDebug.state.crash) }));
    await page.screenshot({ path: join(OUT, 'lone-skin.png') });
    // (heading 0 faces −z: the ship on the rock's +z side, 6 off its drawn skin, nose on; then flown at it till it
    // comes no nearer, the nearest it comes kept frame by frame: software GL runs the game's clock slow)
    await debug(page, (r) => {
      const d = window.__universeDebug;
      d.teleport(r.at[0], r.at[1], r.at[2] + r.skin + 6, 0, 0);
      window.__lone = { least: Infinity, crash: false, fastest: 0 };
      const tick = () => {
        const s = d.state.ship;
        window.__lone.least = Math.min(window.__lone.least, Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]) - r.skin);
        if (!d.state.crash) window.__lone.fastest = Math.max(window.__lone.fastest, s.speed);
        window.__lone.crash ||= Boolean(d.state.crash);
        if (!window.__lone.done) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, rock);
    await page.waitForTimeout(2500);
    await page.keyboard.down('w');
    let last = Infinity;
    for (let i = 0; i < 60; i++) {
      await page.waitForTimeout(1000);
      const gap = await debug(page, (r) => { const s = window.__universeDebug.state.ship; return Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]) - r.skin; }, rock);
      if (i > 3 && Math.abs(last - gap) < 0.01) break;
      last = gap;
    }
    await page.keyboard.up('w');
    await page.waitForTimeout(1500);
    const flown = await debug(page, (r) => {
      const d = window.__universeDebug;
      window.__lone.done = true;
      const s = d.state.ship;
      return { least: +window.__lone.least.toFixed(3), now: +(Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]) - r.skin).toFixed(3), speed: +Math.abs(s.speed).toFixed(2), crash: window.__lone.crash, fastest: +window.__lone.fastest.toFixed(2) };
    }, rock);
    numbers.lone = { size: rock.size, skin: rock.skin, posed, ...flown };
    if (!posed.crash && /Mine/.test(posed.prompt)) pass(`its picture from 4 off the drawn skin: the ship whole and at rest, the prompt “${posed.prompt}”`);
    else fail(`the lone rock's picture: ${JSON.stringify(posed)}`);
    if (flown.least >= -0.13 && flown.least < 3) pass(`a lone rock (${rock.size.toFixed(1)} across, drawn and solid at ${rock.skin.toFixed(1)}), flown at nose-on from 6 off at cruise (${flown.fastest} a second; over SHIP.crash's 2.4 a contact is a crash, on main too): it came no nearer than ${flown.least} to its drawn skin (within the ship's half-length, 0.13), ${flown.crash ? 'crashing there' : 'bumping there'}`);
    else fail(`the lone rock flown at: ${JSON.stringify(numbers.lone)}`);
    await ctx.close();
  };

  // the scan finds the lone rocks (explore/scan.js's loneOre, cargo/richFields.js's createHeldOre): at Mk I by a rich
  // lone rock, Z: the readout names it “· rich” with its course and never says “· lean”; the course parks it
  // inside E's reach; its gold mark is on the nav map (by touch 44 px). And a pulse's own time in the page, at Mk
  // I's reach and at the whole sector's (Mk III and up)
  const loneScan = async () => {
    numbers.loneScan = {};
    for (const [w, h, touch] of [
      [1280, 800, false],
      [1024, 768, true],
      [744, 1133, true],
    ]) {
      const tag = `${w}x${h}`;
      const { ctx, page } = await open({ width: w, height: h }, touch, { mk: 1 });
      // (a rich lone rock with no other rich one nearer it, the ship put 2,000 off it)
      const pick = await debug(page, async () => {
        const d = window.__universeDebug;
        const { THING_KINDS, thingRow } = await import('/src/components/expanse/shared/gen.js');
        const { gradeOf } = await import('/src/components/universe/market/yields.js');
        const s0 = d.state.ship;
        const rocks = [];
        for (const s of d.expanse.sectors().values()) {
          const th = s.things;
          for (let i = 0; i < (th?.count ?? 0); i++) {
            if (THING_KINDS[th.kind[i]].kind !== 'rock') continue;
            const at = [s.origin[0] + th.at[i * 3], s.origin[1] + th.at[i * 3 + 1], s.origin[2] + th.at[i * 3 + 2]];
            if (Math.hypot(at[0] - s0.x, at[2] - s0.z) > 40000) continue;
            const row = thingRow(s, i);
            rocks.push({ id: row.id, name: row.name, at, size: th.size[i], rich: gradeOf('field', row.id) === 'rich' });
          }
        }
        const rich = rocks.filter((r) => r.rich).sort((a, b) => Math.hypot(a.at[0] - s0.x, a.at[2] - s0.z) - Math.hypot(b.at[0] - s0.x, b.at[2] - s0.z));
        const r = rich[0];
        if (!r) return null;
        const at = [r.at[0] + 2000, r.at[1], r.at[2]];
        d.teleport(at[0], at[1], at[2], Math.PI / 2, 0);
        return { ...r, from: at };
      });
      if (!pick) {
        fail(`${tag}: no rich lone rock loaded`);
        await ctx.close();
        continue;
      }
      await page.waitForTimeout(2500);
      await page.keyboard.press('z');
      const read = await until(page, () => document.querySelector('.survey-ore'), null, 30000);
      const line = await page.locator('.survey-ore').innerText().catch(() => '');
      const courses = await page.locator('.survey-ore-course').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
      await page.screenshot({ path: join(OUT, `lone-scan-${tag}.png`) });
      // (the nearest rich lone rock to the ship: named “· rich”, its course offered)
      const named = `${pick.name} · rich`;
      const course = page.locator(`[aria-label="Set course to ${pick.name}, rich ore"]`);
      const offered = (await course.count()) === 1;
      numbers.loneScan[tag] = { rock: pick.id, size: +pick.size.toFixed(1), line, courses };
      if (read && line.includes(named) && !line.includes('· lean') && offered) pass(`${tag}: at Mk I the scan names the rich lone rock “${named}” with its course, no “· lean”: “${line}”`);
      else fail(`${tag}: the scan's lone rock: ${JSON.stringify(numbers.loneScan[tag])}`);
      if (!offered) {
        await ctx.close();
        continue;
      }
      // its mark on the nav map, after the scan and before its course (parked at it, its name gives way to the
      // ship's own): named “· rich”, gold, a finger's 44 px by touch
      await page.keyboard.press('m');
      await until(page, () => document.querySelector('.navmap-chart li[data-id]'), null, 30000);
      if ((await page.locator('.navmap').getAttribute('data-mode')) === 'list') await page.locator('.navmap-modes button', { hasText: 'Chart' }).tap({ force: true });
      await page.waitForTimeout(2500);
      const mark = await page.evaluate((id) => {
        const li = document.querySelector(`li[data-id="${CSS.escape(id)}"]`);
        const btn = li?.querySelector('.navmap-place');
        const before = btn && getComputedStyle(btn, '::before');
        return li ? { text: li.textContent.trim(), ore: li.dataset.ore === 'true', named: li.dataset.quiet !== 'true', finger: before && before.content !== 'none' ? [parseFloat(before.width), parseFloat(before.height)] : null } : null;
      }, pick.id);
      await page.screenshot({ path: join(OUT, `lone-map-${tag}.png`) });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800);
      numbers.loneScan[tag].mark = mark;
      const fit = !touch || (mark?.finger && mark.finger[0] >= 44 && mark.finger[1] >= 44);
      if (mark && mark.text.includes(named) && mark.ore && mark.named && fit) pass(`${tag}: its mark on the nav map “${mark.text}”, gold and named${touch ? `, ${mark.finger.join('×')} to a finger` : ''}`);
      else fail(`${tag}: the lone rock's mark: ${JSON.stringify(mark)}`);
      // the course, and where it parks: inside E's reach (its prompt up, the rock near)
      if (touch) await course.tap();
      else await course.click();
      await until(page, () => { const st = window.__universeDebug.state; return Boolean(st.auto || st.jump); }, null, 15000);
      const came = await until(page, (id) => { const d = window.__universeDebug; return !d.state.auto && !d.state.jump && d.thingPlay.near()?.id === id; }, pick.id, 240000);
      // (the jump's overlay, .hyperspace-canvas, fades out a few seconds after the ship is out: the picture waits for it)
      const clear = await until(page, () => ![...document.querySelectorAll('.hyperspace-canvas')].some((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.01), null, 30000);
      await page.waitForTimeout(1000);
      // (the ship at rest, uncrashed, in reach; the hull's radius and the chase camera off the solid's skin)
      const park = await debug(page, async (r) => {
        const d = window.__universeDebug;
        const { SHIP } = await import('/src/components/universe/ship.js');
        const s = d.state.ship;
        const cam = d.camera.getWorldPosition(new d.THREE.Vector3());
        let group = d.state.model?.group ?? null;
        while (group?.parent && group.parent !== d.scene) group = group.parent;
        if (group) group.worldToLocal(cam);
        const skin = r.size * 2;
        return { off: +Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]).toFixed(1), reach: +(r.size * 2.3 + 22).toFixed(1), skin: +skin.toFixed(1), hull: SHIP.radius, camera: +(Math.hypot(cam.x - r.at[0], cam.y - r.at[1], cam.z - r.at[2]) - skin).toFixed(2), crash: Boolean(d.state.crash), speed: +Math.abs(s.speed).toFixed(2), near: d.thingPlay.near()?.id ?? null, prompt: (document.querySelector('.universe-prompt')?.textContent ?? '').replace(/\s+/g, ' ').trim() };
      }, pick);
      await page.screenshot({ path: join(OUT, `lone-arrived-${tag}.png`) });
      numbers.loneScan[tag].park = { ...park, clear };
      if (came && clear && !park.crash && park.speed === 0 && park.near === pick.id && park.off < park.reach && park.off - park.skin > park.hull && park.camera > 0 && park.prompt.includes(`Mine · ${pick.name}`)) pass(`${tag}: its course parked ${park.off} off its middle, inside E's reach (${park.reach}), ${(park.off - park.skin).toFixed(1)} off its skin (the hull's radius ${park.hull}), at rest and uncrashed, the camera ${park.camera} off the skin, the jump's veil gone: “${park.prompt}”`);
      else fail(`${tag}: the lone rock's park: ${JSON.stringify(numbers.loneScan[tag].park)}`);
      // a pulse's own time, in this page: at Mk I's reach and at the whole sector's
      if (tag === '1280x800') {
        const timing = await debug(page, async () => {
          const d = window.__universeDebug;
          const { sweep } = await import('/src/components/universe/explore/scan.js');
          const { createRecord } = await import('/src/components/universe/explore/record.js');
          const s = d.state.ship;
          const at = [s.x, s.y, s.z];
          const time = (reach) => {
            const runs = [];
            for (let k = 0; k < 12; k++) {
              const record = createRecord();
              const t0 = performance.now();
              sweep({ sectors: [...d.expanse.sectors().values()], at, reach, t: d.state.spaceT, record });
              runs.push(performance.now() - t0);
            }
            runs.sort((a, b) => a - b);
            return { median: +runs[6].toFixed(2), worst: +runs[11].toFixed(2) };
          };
          return { mk1: time(10000), whole: time(Infinity) };
        });
        numbers.loneScan.pulseMs = timing;
        if (timing.whole.median < 2) pass(`a pulse's own time in the page: ${timing.mk1.median} ms at Mk I's reach, ${timing.whole.median} ms at the whole sector's (worst ${timing.whole.worst})`);
        else fail(`a pulse's time: ${JSON.stringify(timing)}`);
      }
      await ctx.close();
    }
  };

  // a spot whose nearest graded fields in the scan's reach take in a rich one and a lean one
  // the band's dust in the ring's volume (cargo/rigs.js's ringFrame and inRing, cargo/draw.js's dust): the ship
  // in the ring of the nearest mined-out moon, every lit mote inside it; then over it, out of the ring's dust
  // reach but still in the band, none; the draws and triangles at both. On main (--before) the same two poses,
  // laid by hand from the moon's spin (no ringFrame there), for the draws and triangles before.
  const ringDust = async (page, { before = false, tag = '' } = {}) => {
    const pose = async (over, heading = null) =>
      debug(
        page,
        async ({ over, heading }) => {
          const d = window.__universeDebug;
          const { moonAt, workingsOf } = await import('/src/components/expanse/shared/gen.js');
          const { spinAngle, spinOf, spinQuat } = await import('/src/lib/space/spin.js');
          const h = d.market().hold('rv', d.state.core.hold);
          for (const g of h.goods()) h.remove(g.id, g.n);
          let best = null;
          for (const sec of d.expanse.sectors().values())
            for (const sys of sec.systems ?? [])
              for (const p of sys.planets ?? [])
                for (const m of p.moonList ?? []) {
                  if (!m.mined) continue;
                  if (!best || m.radius > best.m.radius) best = { m, p }; // (the largest loaded: its ring wider than the dust's reach)
                }
          if (!best) return null;
          const { m, p } = best;
          // (the ring's frame, as the scene turns it: the axis and one way in its plane, by the moon's spin)
          const t = d.state.spaceT; // (the clock pinned: pin() below, so the moon, its ring and the ship's pose are the same on main and here)
          const spin = spinOf(m.id, { kind: 'moon' });
          const q = spinQuat(spin, spinAngle(spin, t), [0, 1, 0]);
          const turn = (v) => {
            const [x, y, z, w] = q;
            const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
            return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
          };
          const w = workingsOf(m);
          const n0 = w.ring.axis;
          const c = Math.abs(n0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
          const raw = [c[1] * n0[2] - c[2] * n0[1], c[2] * n0[0] - c[0] * n0[2], c[0] * n0[1] - c[1] * n0[0]];
          const l = Math.hypot(...raw);
          const n = turn(n0);
          // (round the ring to where, flying level along it, the ship's heading is `heading`, if one's asked: the map
          // turns with it, state.yaw; else where the ring's own frame starts)
          const u0 = turn(raw.map((v) => v / l));
          const v0 = [n[1] * u0[2] - n[2] * u0[1], n[2] * u0[0] - n[0] * u0[2], n[0] * u0[1] - n[1] * u0[0]];
          const headingAt = (uu) => {
            const al = [n[1] * uu[2] - n[2] * uu[1], n[2] * uu[0] - n[0] * uu[2], n[0] * uu[1] - n[1] * uu[0]];
            const lk = [0, 1, 2].map((k) => al[k] * 0.95 + uu[k] * 0.3);
            return Math.atan2(-lk[0], -lk[2]);
          };
          let u = u0;
          if (heading != null) {
            let best = Infinity;
            for (let a = 0; a < 360; a++) {
              const th = (a * Math.PI) / 180;
              const uu = [0, 1, 2].map((k) => u0[k] * Math.cos(th) + v0[k] * Math.sin(th));
              const e = Math.abs(Math.atan2(Math.sin(headingAt(uu) - heading), Math.cos(headingAt(uu) - heading)));
              if (e < best) (best = e), (u = uu);
            }
          }
          const at = moonAt(m, p, t);
          window.__ringPose = { t, at, reach: Math.min(56, Math.max(6, m.radius * 1.2)) / 2 };
          const rho = ((w.ring.inner + w.ring.outer) / 2) * m.radius;
          // (over the ring: past its thickness and the dust's reach of it, cargo/draw.js's box, by 10; in the band still)
          const reach = Math.min(56, Math.max(6, m.radius * 1.2)) / 2;
          const up = over ? Math.min(Math.sqrt((2.1 * m.radius) ** 2 - rho * rho), 0.054 * m.radius + reach + 10) : 0;
          const ship = [0, 1, 2].map((k) => at[k] + u[k] * rho + n[k] * up);
          // (in it, flying round it level with its plane, a little out, as a player flies through it, the dust ahead; over it, down and in toward the moon)
          const along = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
          const raw2 = [0, 1, 2].map((k) => (over ? along[k] * 0.8 - u[k] * 0.6 - n[k] * 0.5 : along[k] * 0.95 + u[k] * 0.3));
          const ll = Math.hypot(...raw2);
          const look = raw2.map((v) => v / ll);
          d.teleport(ship[0], ship[1], ship[2], Math.atan2(-look[0], -look[2]), Math.asin(look[1]));
          return { id: m.id, r: Math.round(m.radius), up: Math.round(up), heading: +Math.atan2(-look[0], -look[2]).toFixed(2) };
        },
        { over, heading },
      );
    // (the shared clock pinned, so main's pictures and these are of the same moment: the moon, its ring and the
    // camera where they were; the scene's clock is the page's Date.now, scene.js's spaceTime)
    const pin = async () => {
      await debug(page, async (T) => {
        const { spaceTime } = await import('/src/components/expanse/shared/gen.js');
        window.__pinnedT = spaceTime(T);
        Date.now = () => T;
      }, PINNED);
      await until(page, () => window.__universeDebug.state.spaceT === window.__pinnedT, null, 30000);
    };
    // (whether the dust can be seen: the picture with it and again with its points shrunk to nothing, the pixels
    // that changed counted; then the same picture with each lit mote on the screen circled, from its own place)
    const seen = async (name) => {
      const name2 = `ring-${name}${tag}${before ? '-before' : ''}`;
      // (each lit mote's place on the screen, in pixels)
      const spots = await debug(page, () => {
        const d = window.__universeDebug;
        const dust = d.scene.getObjectByName('cargo-dust');
        if (!dust?.visible) return [];
        const pos = dust.geometry.attributes.position;
        const col = dust.geometry.attributes.color;
        const out = [];
        for (let i = 0; i < pos.count; i++) {
          if (col.getX(i) + col.getY(i) + col.getZ(i) <= 0) continue;
          const v = new d.THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(dust.matrixWorld).project(d.camera);
          if (v.z >= 1 || Math.abs(v.x) >= 1 || Math.abs(v.y) >= 1) continue;
          out.push([Math.round(((v.x + 1) / 2) * window.innerWidth), Math.round(((1 - v.y) / 2) * window.innerHeight)]);
        }
        return out;
      });
      const grab = async () => sharp(await page.screenshot()).raw().toBuffer({ resolveWithObject: true });
      const dustSize = (k) => debug(page, (k) => {
        const m = window.__universeDebug.scene.getObjectByName('cargo-dust').material;
        // (the dust's own shader hides it by its uniform; main's points by their size)
        if (m.uniforms?.uOn) return void (m.uniforms.uOn.value = k === null ? 1 : 0);
        m.userData.was ??= m.size;
        m.size = k === null ? m.userData.was : k;
      }, k);
      // (shown, hidden, shown again: what a mote changes at its own place, against what changes there anyway)
      const a = await grab();
      await dustSize(0.0001);
      await frames(page, 3);
      const b = await grab();
      await dustSize(null);
      await frames(page, 3);
      const c = await grab();
      const W = a.info.width;
      const H = a.info.height;
      const ch = a.info.channels;
      const at = (img, x, y) => {
        let most = 0;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const px = Math.min(W - 1, Math.max(0, x + dx));
            const py = Math.min(H - 1, Math.max(0, y + dy));
            const i = (py * W + px) * ch;
            most = Math.max(most, ...[0, 1, 2].map((k) => Math.abs(a.data[i + k] - img.data[i + k])));
          }
        return most;
      };
      const per = spots.map(([x, y]) => ({ dust: at(b, x, y), noise: at(c, x, y) }));
      const plain = per.filter((p) => p.dust >= 24 && p.noise < 12).length; // (a step of 24 in 255 at a mote's own place, where nothing else moved)
      const faint = per.filter((p) => p.dust >= 8 && p.dust < 24 && p.noise < 8).length;
      await debug(page, (spots) => {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('style', 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999');
        svg.id = 'ring-marks';
        for (const [x, y] of spots) {
          const c = document.createElementNS(ns, 'circle');
          for (const [k, v] of Object.entries({ cx: x, cy: y, r: 7, fill: 'none', stroke: '#33e0ff', 'stroke-width': 1.5 })) c.setAttribute(k, String(v));
          svg.appendChild(c);
        }
        document.body.appendChild(svg);
      }, spots);
      await page.screenshot({ path: join(OUT, `${name2}-marked.jpg`), type: 'jpeg', quality: 82 });
      await debug(page, () => document.getElementById('ring-marks')?.remove());
      const steps = per.map((p) => p.dust).sort((x, y) => x - y);
      return { onScreen: spots.length, plain, faint, median: steps[Math.floor(steps.length / 2)] ?? 0, most: steps.at(-1) ?? 0 };
    };
    const shot = async (name) => {
      const f = await frames(page);
      await page.screenshot({ path: join(OUT, `ring-${name}${tag}${before ? '-before' : ''}.jpg`), type: 'jpeg', quality: 82 });
      return f;
    };
    const look = () =>
      debug(page, async () => {
        const d = window.__universeDebug;
        const { inRing, ringCoords } = await import('/src/components/universe/cargo/rigs.js');
        const s = d.state.ship;
        const dust = d.cargo.debug.dust?.() ?? null;
        const ring = dust?.ring;
        return { band: d.thingPlay.band()?.id ?? null, shown: dust?.shown ?? null, lit: dust?.lit.length ?? null, out: ring ? dust.lit.filter((p) => !inRing(ring, p, 1e-3)).length : null, ship: ring ? inRing(ring, [s.x, s.y, s.z], window.__ringPose.reach) : null, reach: +window.__ringPose.reach.toFixed(1), at: ring ? Object.fromEntries(Object.entries(ringCoords(ring, [s.x, s.y, s.z])).map(([k, v]) => [k, +v.toFixed(1)])) : null, onScreen: dust ? dust.lit.map((p) => new d.THREE.Vector3(...p).applyMatrix4(d.scene.getObjectByName('cargo-dust').matrixWorld).project(d.camera)).filter((v) => v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1).length : null, dt: +(d.state.spaceT - window.__ringPose.t).toFixed(2), moved: +Math.hypot(...ring.centre.map((v, k) => v - window.__ringPose.at[k])).toFixed(1), ringIs: ring && { inner: +ring.inner.toFixed(1), outer: +ring.outer.toFixed(1), half: +ring.half.toFixed(2) } };
      });
    await pin();
    const moon = await pose(false);
    if (!moon) {
      console.log('skip no mined-out moon loaded round the ship');
      return;
    }
    await page.waitForTimeout(250);
    const seenIn = before ? null : await look();
    const inside = await shot('in');
    const visible = await seen('in');
    // (whether it reads as dust: by parallax, two frames 2 apart along the ring; then a plain frame at speed)
    const reads = await parallaxOf(page, { debug, frames, sharp, step: 2, out: join(OUT, `ring-parallax${tag}${before ? '-before' : ''}.jpg`) });
    await pose(false);
    await page.waitForTimeout(400);
    const speed = await atSpeed(page, { path: join(OUT, `ring-speed${tag}${before ? '-before' : ''}.jpg`) });
    // (and again round the ring where the heading is about 1.2 rad, the map turned with it: the trail must still run
    // back along each mote's motion, the map's turn in it)
    const turned = await pose(false, 1.2);
    await page.waitForTimeout(400);
    const readsTurned = await parallaxOf(page, { debug, frames, sharp, step: 2, out: join(OUT, `ring-parallax-turned${tag}${before ? '-before' : ''}.jpg`) });
    await pose(false, 1.2);
    await page.waitForTimeout(400);
    const speedTurned = await atSpeed(page, { path: join(OUT, `ring-speed-turned${tag}${before ? '-before' : ''}.jpg`), seconds: 3 }); // (3 s: on longer the ship flies straight out of the curving ring)
    const points = await debug(page, () => {
      const gl = window.__universeDebug.renderer.getContext();
      return { range: Array.from(gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)), ratio: window.__universeDebug.renderer.getPixelRatio() };
    });
    const high = await pose(true);
    await page.waitForTimeout(250);
    const seenOver = before ? null : await look();
    const over = await shot('over');
    numbers[`${before ? 'ringBefore' : 'ring'}${tag}`] = { moon, up: high.up, inside, over, seenIn, seenOver, visible, reads, speed, turned, readsTurned, speedTurned, points };
    const saw = `${visible.onScreen} lit motes on the screen (circled): ${visible.plain} plain to see (a step of 24 or more in 255 at the mote, where nothing else moved), ${visible.faint} faint (8 to 23), the step at a mote ${visible.median} on the median, ${visible.most} at most`;
    const need = tag ? 4 : 6;
    const read = reads && `flown 2 along the ring, its turn held (a point at infinity moved ${reads.stars} px): ${reads.near} lit motes within a quarter of the screen's height of the hull and not behind it, ${reads.moved} of them moved ${MOVE} px or more (the least ${reads.least}); ${need} wanted; the plain frame at speed ${speed}`;
    if (before) console.log(`note on main, ${read}`);
    if (before) return console.log(`ok   on main, in ${moon.id}'s ring: ${inside.calls} draws, ${inside.triangles} triangles, ${inside.ms} ms a frame, ${saw}; over it: ${over.calls}, ${over.triangles}, ${over.ms} ms`);
    console.log(`note in the ring, ${saw}`);
    // (the trail, at the turned heading: within 15° of the way back along each counted mote's motion; the largest point
    // the shader can make, MOTE.px's 16 by the pixel ratio and the trail's two caps, against the chip's limit)
    const most = (16 + 2 * 28) * points.ratio;
    const trailLine = readsTurned && `at heading ${turned.heading} rad, ${readsTurned.moved} counted motes moved ${MOVE} px or more, their trails at most ${readsTurned.trailOff}° off the way back along their motion (${readsTurned.trails} read); a point at most ${most} px against the chip's ${points.range.join('–')}`;
    if (readsTurned && readsTurned.trails > 0 && readsTurned.trailOff <= 15 && most < points.range[1]) pass(`the dust's trail follows its motion with the map turned${tag}: ${trailLine}`);
    else fail(`the dust's trail with the map turned${tag}: ${trailLine ?? JSON.stringify(readsTurned)}`);
    if (reads && reads.moved >= need && reads.stars < 1) pass(`the dust reads as dust${tag}: ${read}`);
    else fail(`the dust doesn't read as dust${tag}: ${read}`);
        if (seenIn.band && seenIn.ship && seenIn.shown && seenIn.lit > 50 && seenIn.out === 0) pass(`in ${moon.id}'s ring (radius ${moon.r}; the ship ${Math.abs(seenIn.at.h)} off its middle, the clock pinned (${seenIn.dt} s on); the dust's reach ${seenIn.reach}): ${seenIn.lit} motes lit, every one inside the ring, ${seenIn.onScreen} on the screen; ${inside.calls} draws, ${inside.triangles} triangles, ${inside.ms} ms a frame`);
    else fail(`the dust in the ring: ${JSON.stringify(seenIn)}`);
    if (seenOver.band && !seenOver.shown) pass(`${high.up} over the ring, in the band still: no dust; ${over.calls} draws, ${over.triangles} triangles, ${over.ms} ms a frame`);
    else fail(`the dust over the ring: ${JSON.stringify(seenOver)}`);
  };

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

  return { gradedSpot, navmap, workings, loneRock, loneScan, ringDust };
}
