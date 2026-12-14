/* global window, document, requestAnimationFrame */
// The cargo check's steps at a lone rock's drawn face (scripts/cargo-check.mjs runs them, `--only lone` and
// `--only still`): a lone rock or an ice shard is solid at the face it's drawn with (its solid's face(),
// expanse/scene/nearThings.js; ship.js's step), and parked off that face (places/park.js). Both read the face where
// the page draws it, expanse.surface(id, toward): the mesh's own instance, a ray in from the ship to its middle.
// Run on main too (--before): there the solid is the ball, and the park is off it. In a file of its own to keep
// the steps under the size a file may be.
//
// loneRock(): flown at nose-on from 6 off the face, at cruise, till it comes no nearer: where it stops against the
//   face (within the ship's half-length) and how far inside the ball that is
// parkedStill(): parked where a course parks (places.parkAt, at the page's own clock) off the nearest big lone rock
//   and ice shard, left there 10 seconds as each turns: never touching, never crashing, the shield whole, not
//   moved, read every frame (software GL draws two or three a second: at least 10 read); and the pictures, on a
//   1280×800 screen and a 744×1133 tablet
//
// createFaceSteps({ open, debug, until, pass, fail, numbers, OUT, before }) → { loneRock(), parkedStill() }

import { join } from 'node:path';

export function createFaceSteps({ open, debug, until, pass, fail, numbers, OUT, before = false }) {
  const tag = before ? '-before' : '';
  // (the nearest big lone thing of a kind to the ship, with its row's id: what places and surface() know it by)
  const find = (page, kind) =>
    debug(
      page,
      async (kind) => {
        const d = window.__universeDebug;
        const { KINDS, THING_KINDS, thingRow } = await import('/src/components/expanse/shared/gen.js');
        const s0 = d.state.ship;
        let best = null;
        for (const s of d.expanse.sectors().values()) {
          const th = s.things;
          for (let i = 0; i < (th?.count ?? 0); i++) {
            if (THING_KINDS[th.kind[i]].kind !== kind || th.size[i] <= 6) continue;
            const at = [s.origin[0] + th.at[i * 3], s.origin[1] + th.at[i * 3 + 1], s.origin[2] + th.at[i * 3 + 2]];
            const dd = Math.hypot(at[0] - s0.x, at[1] - s0.y, at[2] - s0.z);
            if (!best || dd < best.dd) best = { id: thingRow(s, i).id, kind, at, size: th.size[i], skin: th.size[i] * KINDS[kind].body, dd };
          }
        }
        return best;
      },
      kind,
    );
  // (where the ship is against it: off its middle, off its ball, and off its drawn face the way the ship is)
  const against = (page, r) =>
    debug(
      page,
      (r) => {
        const d = window.__universeDebug;
        const s = d.state.ship;
        const off = Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]);
        const f = d.expanse.surface(r.id, [s.x, s.y, s.z]);
        const face = f ? Math.hypot(f.at[0] - r.at[0], f.at[1] - r.at[1], f.at[2] - r.at[2]) : null;
        return { off, ball: off - r.skin, face: face === null ? null : off - face };
      },
      r,
    );

  const loneRock = async () => {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    const rock = await find(page, 'rock');
    if (!rock) {
      fail('no lone rock loaded round the start');
      await ctx.close();
      return;
    }
    // (heading 0 faces −z: the ship on the rock's +z side, nose on, 6 off its drawn face that way; then flown at it
    // till it comes no nearer, the nearest it comes kept frame by frame: software GL runs the game's clock slow)
    await debug(page, (r) => window.__universeDebug.teleport(r.at[0], r.at[1], r.at[2] + r.skin + 6, 0, 0), rock);
    await until(page, (r) => { const s = window.__universeDebug.state.ship; return Boolean(window.__universeDebug.expanse.surface(r.id, [s.x, s.y, s.z])); }, rock, 30000);
    const was = await against(page, rock);
    await debug(page, ([r, by]) => window.__universeDebug.teleport(r.at[0], r.at[1], r.at[2] + r.skin + 6 - by, 0, 0), [rock, was.face ?? 0]);
    await debug(page, (r) => {
      const d = window.__universeDebug;
      window.__lone = { least: Infinity, crash: false, fastest: 0 };
      const tick = () => {
        const s = d.state.ship;
        const f = d.expanse.surface(r.id, [s.x, s.y, s.z]);
        if (f) window.__lone.least = Math.min(window.__lone.least, Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]) - Math.hypot(f.at[0] - r.at[0], f.at[1] - r.at[1], f.at[2] - r.at[2]));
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
      const { off } = await against(page, rock);
      if (i > 3 && Math.abs(last - off) < 0.01) break;
      last = off;
    }
    await page.keyboard.up('w');
    await page.waitForTimeout(1500);
    const now = await against(page, rock);
    const flown = await debug(page, () => {
      window.__lone.done = true;
      return { least: +window.__lone.least.toFixed(3), crash: window.__lone.crash, fastest: +window.__lone.fastest.toFixed(2) };
    });
    await page.screenshot({ path: join(OUT, `lone-face${tag}.png`) });
    numbers[before ? 'loneBefore' : 'lone'] = { size: rock.size, skin: rock.skin, ...flown, face: +now.face.toFixed(3), ball: +now.ball.toFixed(3) };
    const line = `a lone rock (${rock.size.toFixed(1)} across, its ball ${rock.skin.toFixed(1)}), flown at nose-on from 6 off its drawn face at cruise (${flown.fastest} a second; over SHIP.crash's 2.4 a contact is a crash): it stopped ${now.face.toFixed(2)} off the face (the nearest ${flown.least}), ${(-now.ball).toFixed(1)} inside its ball, ${flown.crash ? 'crashing there' : 'bumping there'}`;
    if (before) console.log(`note on main, ${line}`);
    else if (flown.least >= -0.13 && now.face < 3 && !flown.crash) pass(line);
    else fail(`the lone rock flown at: ${JSON.stringify(numbers.lone)}`);
    await ctx.close();
  };

  // (parked as a course parks it, at the page's clock now; then left be, every frame read: touching, crashed, shield)
  const parkThere = (page, r) =>
    debug(
      page,
      (r) => {
        const d = window.__universeDebug;
        const s = d.state.ship;
        const t = d.state.spaceT;
        const p = d.places.parkAt(r.id, [s.x, s.z], t, t);
        if (!p) return null;
        d.teleport(p.x, p.y, p.z, p.heading, 0);
        return { x: p.x, y: p.y, z: p.z };
      },
      r,
    );
  const watch = (page) =>
    debug(page, () => {
      const d = window.__universeDebug;
      const s0 = d.state.ship;
      window.__still = { touched: 0, crash: false, shield: d.state.shield, low: d.state.shield, moved: 0, frames: 0, from: [s0.x, s0.y, s0.z] };
      const tick = () => {
        const w = window.__still;
        const s = d.state.ship;
        w.frames++;
        if (s.touch) w.touched++;
        w.crash ||= Boolean(d.state.crash);
        w.low = Math.min(w.low, d.state.shield);
        w.moved = Math.max(w.moved, Math.hypot(s.x - w.from[0], s.y - w.from[1], s.z - w.from[2]));
        if (!w.done) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  const parkedStill = async () => {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    const seen = {};
    for (const kind of ['rock', 'ice']) {
      const thing = await find(page, kind);
      if (!thing) {
        fail(`no lone ${kind} loaded round the start`);
        continue;
      }
      // (near it first, so it's drawn and surface() can read it; then at the park)
      await debug(page, (r) => window.__universeDebug.teleport(r.at[0], r.at[1], r.at[2] + r.skin + 30, 0, 0), thing);
      await page.waitForTimeout(2000);
      const park = await parkThere(page, thing);
      const drawn = await until(page, (r) => { const s = window.__universeDebug.state.ship; return Boolean(window.__universeDebug.expanse.surface(r.id, [s.x, s.y, s.z])); }, thing, 30000);
      await page.waitForTimeout(500);
      const at = await against(page, thing);
      if (!drawn || at.face === null) {
        fail(`the lone ${kind} ${thing.id} never drawn at its park: ${JSON.stringify({ park, at })}`);
        continue;
      }
      await watch(page);
      await page.waitForTimeout(10000);
      const still = await debug(page, () => {
        const w = window.__still;
        w.done = true;
        return { frames: w.frames, touched: w.touched, crash: w.crash, shield: +w.shield.toFixed(2), low: +w.low.toFixed(2), moved: +w.moved.toFixed(4), prompt: (document.querySelector('.universe-prompt')?.textContent ?? '').replace(/\s+/g, ' ').trim() };
      });
      const end = await against(page, thing);
      await page.screenshot({ path: join(OUT, `park-face-${kind}${tag}.jpg`), type: 'jpeg', quality: 82 });
      seen[kind] = { id: thing.id, ball: +thing.skin.toFixed(1), park, face: +at.face.toFixed(2), offBall: +at.ball.toFixed(2), faceAfter: +end.face.toFixed(2), ...still };
      const line = `parked as a course parks off a lone ${kind} (${thing.id}, its ball ${seen[kind].ball}): ${seen[kind].face} off its drawn face, ${seen[kind].offBall} off its ball; left 10 s (${still.frames} frames): touching it in ${still.touched}, ${still.crash ? 'crashed' : 'no crash'}, the shield ${still.shield} at its least ${still.low}, moved ${still.moved}, ${seen[kind].faceAfter} off the face after; “${still.prompt}”`;
      if (before) console.log(`note on main, ${line}`);
      else if (still.frames >= 10 && !still.touched && !still.crash && still.low >= still.shield && still.moved < 1e-3 && at.face > 0.15 && /Mine/.test(still.prompt)) pass(line);
      else fail(line);
    }
    numbers[before ? 'stillBefore' : 'still'] = seen;
    await ctx.close();
    // (on a tablet, by touch: the park's view of the lone rock)
    const tab = await open({ width: 744, height: 1133 }, true);
    const rock = await find(tab.page, 'rock');
    if (rock) {
      await debug(tab.page, (r) => window.__universeDebug.teleport(r.at[0], r.at[1], r.at[2] + r.skin + 30, 0, 0), rock);
      await tab.page.waitForTimeout(2000);
      await parkThere(tab.page, rock);
      await until(tab.page, () => /Mine/.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, 30000);
      await tab.page.waitForTimeout(2500);
      await tab.page.screenshot({ path: join(OUT, `park-face-rock-tablet${tag}.jpg`), type: 'jpeg', quality: 82 });
    }
    await tab.ctx.close();
  };

  return { loneRock, parkedStill };
}
