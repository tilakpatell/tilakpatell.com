/* global window */
// The cargo check's park step (scripts/cargo-check.mjs runs it, `--only park`): parked where a ship parks off a
// lone rock and an ice shard (ship.js's PARK_GAP.near off its solid, nose on), at 48 moments of the shared
// clock (each turns the thing its own way, expanse/scene/nearThings.js), the camera must be outside the thing as
// it's drawn: a ray from the camera to its middle crosses the drawn surface an odd number of times. With a lump
// standing past the solid, the camera sat inside it and saw the sky through the rock (nearThings.js's
// withinSolid). Runs on main too (--before), to count the moments that fail there. Pictures at 4 and 18 off, and
// on a 744×1133 tablet at the park. In a file of its own to keep the check under the size a file may be.
//
// createParkStep({ open, debug, until, pass, fail, numbers, OUT }) → parkView({ before })

import { join } from 'node:path';

const MOMENTS = 48;
const T0 = Date.UTC(2026, 11, 13, 12);

export function createParkStep({ open, debug, pass, fail, numbers, OUT }) {
  // (the nearest big lone thing of a kind to the start, the drawn mesh's instance found by its place)
  const find = (page, kind) =>
    debug(
      page,
      async (kind) => {
        const d = window.__universeDebug;
        const { KINDS, THING_KINDS } = await import('/src/components/expanse/shared/gen.js');
        const s0 = d.state.ship;
        let best = null;
        for (const s of d.expanse.sectors().values()) {
          const th = s.things;
          for (let i = 0; i < (th?.count ?? 0); i++) {
            if (THING_KINDS[th.kind[i]].kind !== kind || th.size[i] <= 6) continue;
            const at = [s.origin[0] + th.at[i * 3], s.origin[1] + th.at[i * 3 + 1], s.origin[2] + th.at[i * 3 + 2]];
            const dd = Math.hypot(at[0] - s0.x, at[1] - s0.y, at[2] - s0.z);
            if (!best || dd < best.dd) best = { at, skin: th.size[i] * KINDS[kind].body, dd };
          }
        }
        return best;
      },
      kind,
    );
  // (the camera inside or outside the drawn thing: the instance at its place, its geometry both sides, a ray from
  // the camera to its middle; an even count of crossings is inside)
  const inside = (page, kind, thing) =>
    debug(
      page,
      ([kind, thing]) => {
        const d = window.__universeDebug;
        const T = d.THREE;
        const mesh = d.scene.getObjectByName(`things:${kind}`);
        if (!mesh?.count) return null;
        mesh.updateMatrixWorld(true);
        const root = mesh.parent;
        const want = root.localToWorld(new T.Vector3(...thing.at));
        const m4 = new T.Matrix4();
        let world = null;
        for (let i = 0; i < mesh.count && !world; i++) {
          mesh.getMatrixAt(i, m4);
          const w = new T.Matrix4().multiplyMatrices(mesh.matrixWorld, m4);
          if (new T.Vector3().setFromMatrixPosition(w).distanceTo(want) < 0.5) world = w;
        }
        if (!world) return null;
        const probe = new T.Mesh(mesh.geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
        probe.matrixAutoUpdate = false;
        probe.matrix.copy(world);
        probe.matrixWorld.copy(world);
        const cam = d.camera.getWorldPosition(new T.Vector3());
        const ray = new T.Raycaster(cam, want.clone().sub(cam).normalize(), 0, cam.distanceTo(want));
        const hits = ray.intersectObject(probe, false);
        probe.material.dispose();
        return { inside: hits.length % 2 === 0, near: hits.length ? +hits[0].distance.toFixed(2) : null };
      },
      [kind, thing],
    );
  const pose = (page, thing, off) => debug(page, ([t, off]) => window.__universeDebug.teleport(t.at[0], t.at[1], t.at[2] + t.skin + off, 0, 0), [thing, off]);
  const pin = (page, ms) => debug(page, (ms) => (Date.now = () => ms), ms);

  return async function parkView({ before = false } = {}) {
    const tag = before ? '-before' : '';
    const { ctx, page } = await open({ width: 1280, height: 800 });
    const gap = await debug(page, async () => (await import('/src/components/universe/ship.js')).PARK_GAP.near);
    const seen = {};
    for (const kind of ['rock', 'ice']) {
      const thing = await find(page, kind);
      if (!thing) {
        fail(`no lone ${kind} loaded round the start`);
        continue;
      }
      await pose(page, thing, gap);
      const per = [];
      for (let k = 0; k < MOMENTS; k++) {
        await pin(page, T0 + k * 1013 * 1000);
        await page.waitForTimeout(1200);
        per.push(await inside(page, kind, thing));
      }
      const into = per.filter((r) => r?.inside).length;
      const unread = per.filter((r) => !r).length;
      seen[kind] = { skin: +thing.skin.toFixed(1), gap, into, unread, nearest: Math.min(...per.filter(Boolean).map((r) => r.near ?? Infinity)), per: per.map((r) => r && (r.inside ? 'in' : r.near)) };
      // (the pictures: at the first moment, 18 off and at the park)
      await pin(page, T0);
      for (const off of [18, gap]) {
        await pose(page, thing, off);
        await page.waitForTimeout(2500);
        await page.screenshot({ path: join(OUT, `park-${kind}-${off}${tag}.jpg`), type: 'jpeg', quality: 82 });
      }
      const line = `parked ${gap} off a lone ${kind}'s solid (radius ${seen[kind].skin}), at ${MOMENTS} moments: the camera inside the drawn ${kind} at ${into}${unread ? ` (${unread} unread)` : ''}, the drawn surface at least ${seen[kind].nearest} off the camera`;
      console.log(`note ${kind} ${JSON.stringify(seen[kind].per)}`);
      if (before) console.log(`note on main, ${line}`);
      else if (into === 0 && unread === 0) pass(line);
      else fail(line);
    }
    numbers[before ? 'parkBefore' : 'park'] = seen;
    await ctx.close();
    // (on a tablet, by touch: the park's view of the lone rock)
    const tab = await open({ width: 744, height: 1133 }, true);
    const rock = await find(tab.page, 'rock');
    if (rock) {
      await pin(tab.page, T0);
      await pose(tab.page, rock, gap);
      await tab.page.waitForTimeout(3000);
      await tab.page.screenshot({ path: join(OUT, `park-rock-tablet${tag}.jpg`), type: 'jpeg', quality: 82 });
    }
    await tab.ctx.close();
  };
}
