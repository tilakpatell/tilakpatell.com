/* global window, requestAnimationFrame */
// The cargo check's shots step (scripts/cargo-check.mjs runs it, `--only shots`): what a shot against a field's
// rocks costs, now that one through a rock's outer ball is met where the rock is drawn (cargo/rockShape.js). In
// the nearest asteroid field, 30 off a big rock and nose on it, the trigger held 10 s: every call of the cargo's hit
// test timed in the page (cargo.hit, as guns.strike calls it, a bolt a frame), with the narrow raycasts it made
// and the frame's time. Run on main too (--before): there is no narrow test there, so its rays read 0. In a file of
// its own to keep the check under the size a file may be.
//
// createShotsStep({ open, debug, pass, fail, numbers, OUT, before }) → shotsCost()

import { join } from 'node:path';

const HOLD = 10000;

export function createShotsStep({ open, debug, pass, fail, numbers, OUT, before = false }) {
  return async function shotsCost() {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    const spot = await debug(page, async () => {
      const d = window.__universeDebug;
      const { fieldRocks } = await import('/src/components/universe/things/layout.js');
      const s = d.state.ship;
      let best = null;
      for (const sec of d.expanse.sectors().values())
        for (const r of sec.extras?.field ?? []) {
          const dd = Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z);
          if (!best || dd < best.dd) best = { r, dd };
        }
      const row = best.r;
      const rocks = fieldRocks(row, 48).map((q) => ({ at: [row.at[0] + q.x, row.at[1] + q.y, row.at[2] + q.z], r: (q.r * row.size) / 60 }));
      const rock = rocks.sort((a, b) => b.r - a.r)[3];
      // (heading 0 faces −z: on its +z side, nose on)
      d.teleport(rock.at[0], rock.at[1], rock.at[2] + rock.r * 1.5 + 30, 0, 0);
      return { id: row.id, size: +rock.r.toFixed(1) };
    });
    await page.waitForTimeout(3000);
    const read = await debug(
      page,
      async ([hold, before]) => {
        const d = window.__universeDebug;
        const shape = before ? null : await import('/src/components/universe/cargo/rockShape.js');
        const c0 = shape ? { ...shape.counts } : { narrow: 0, triangles: 0 };
        const hit = d.cargo.hit;
        const w = { calls: 0, ms: 0, hits: 0, frames: 0, frameMs: [] };
        d.cargo.hit = (from, to) => {
          const t0 = performance.now();
          const h = hit(from, to);
          w.ms += performance.now() - t0;
          w.calls++;
          if (h) w.hits++;
          return h;
        };
        let last = performance.now();
        let on = true;
        const tick = (t) => {
          w.frames++;
          w.frameMs.push(t - last);
          last = t;
          d.state.fireBtn = true;
          if (on) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        await new Promise((res) => setTimeout(res, hold));
        on = false;
        d.state.fireBtn = false;
        d.cargo.hit = hit;
        const c1 = shape ? shape.counts : c0;
        const sorted = [...w.frameMs].sort((a, b) => a - b);
        return {
          frames: w.frames,
          frameMs: +sorted[Math.floor(sorted.length / 2)].toFixed(1),
          calls: w.calls,
          hits: w.hits,
          hitMsPerFrame: +(w.ms / w.frames).toFixed(4),
          hitMsPerCall: +(w.ms / Math.max(1, w.calls)).toFixed(4),
          rays: c1.narrow - c0.narrow,
          raysPerFrame: +((c1.narrow - c0.narrow) / w.frames).toFixed(2),
          trianglesPerFrame: Math.round((c1.triangles - c0.triangles) / w.frames),
        };
      },
      [HOLD, before],
    );
    await page.screenshot({ path: join(OUT, `shots${before ? '-before' : ''}.png`) });
    numbers[before ? 'shotsBefore' : 'shots'] = { field: spot.id, rock: spot.size, ...read };
    const line = `the trigger held 10 s in ${spot.id}, nose on a rock ${spot.size} across: ${read.frames} frames (median ${read.frameMs} ms), ${read.calls} calls of the hit test, ${read.hits} hits, ${read.hitMsPerFrame} ms a frame in it (${read.hitMsPerCall} ms a call), ${read.rays} narrow raycasts (${read.raysPerFrame} a frame, ${read.trianglesPerFrame} triangles)`;
    if (before) console.log(`note on main, ${line}`);
    else if (read.calls > 0 && read.hits > 0 && read.hitMsPerFrame < 0.3) pass(line);
    else fail(line);
    await ctx.close();
  };
}
