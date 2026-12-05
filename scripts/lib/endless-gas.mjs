/* global window */
// The endless check's `gas` step (universe-endless-check.mjs, lane 5b's), and
// the way into a generated system that it and the planet flight's `dive` find
// a body by. Moved out of the check as they were (lane 6b), so the check stays
// under 800 lines.
//
// bodyFinder({ page, until }) → { intoSystem(k, kind), findBody(kind) }
//   intoSystem: into the k-th nearest generated system of those loaded round
//   the ship (0, the nearest), as the `system` step goes into the nearest,
//   and wait till it's built whole and its orbit maps are in; then what the
//   landing finds there (`nearest(kind)`). Its id, and that find.
//   findBody: up to five systems, nearest first, till one has a body of the
//   kind; the ids tried.
// gasStep({ page, until, fail, inSpace, findBody }): back in the universe,
//   inside a generated system, the nearest giant flown at under power (W held
//   till it's taken). Its air takes the ship down into its clouds with its
//   line (sceneLanding.js's plunge) to its crash, the page stays, and the ship
//   comes back out of hyperspace past its air.
//   until(fn, arg, ms) and fail(what) are the check's, and inSpace(what)
//   brings its page back to the universe in E:1,0.

export function bodyFinder({ page, until }) {
  const intoSystem = async (k, kind) => {
    const id = await page.evaluate((k) => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const all = [];
      for (const sec of d.expanse.sectors().values()) for (const sys of sec.systems) all.push({ sys, dist: Math.hypot(sys.at[0] - s.x, sys.at[1] - s.y, sys.at[2] - s.z) });
      all.sort((a, b) => a.dist - b.dist);
      const sys = all[k]?.sys;
      if (!sys) return null;
      d.teleport(sys.at[0], sys.at[1] + sys.reach * 0.3, sys.at[2] + sys.reach * 0.8, 0, -0.25);
      return sys.id;
    }, k);
    if (!id) return { id: null, found: null };
    const built = await until((id) => window.__universeDebug.expanse.built().has(id) && window.__universeDebug.landing.pending() === 0, id, 300000);
    if (!built) return { id, found: null };
    return { id, found: await page.evaluate((kind) => window.__universeDebug.landing.nearest(kind), kind) };
  };
  const findBody = async (kind) => {
    const tried = [];
    for (let k = 0; k < 5; k++) {
      const { id, found } = await intoSystem(k, kind);
      if (!id) break;
      tried.push(id);
      if (found) return { found, tried };
    }
    return { found: null, tried };
  };
  return { intoSystem, findBody };
}

export async function gasStep({ page, until, fail, inSpace, findBody }) {
  if (!(await inSpace('gas'))) return;
  const { found: id, tried } = await findBody('gas');
  if (!id) return fail(`gas: no giant in ${tried.join(', ') || 'any system loaded'}`);
  if (!(await page.evaluate((id) => window.__universeDebug.landing.diveAt(id), id))) return fail(`gas: ${id} wouldn't take the ship`);
  await page.keyboard.down('w');
  const taken = await until((id) => window.__universeDebug.landing.state().id === id || window.__universeDebug.landing.state().crushed === id, id, 300000);
  await page.keyboard.up('w');
  if (!taken) return fail(`gas: ${id}'s air never took the ship`);
  const crashed = await until((id) => window.__universeDebug.landing.state().crushed === id, id, 300000);
  if (!crashed) return fail(`gas: never went down into ${id} to its crash`);
  // (the crash played, and the ship back: thirty frames on, the page still the universe's, the ship out of the giant's air)
  const back = await until(() => !window.__universeDebug.state.crash, null, 300000);
  if (!back) return fail(`gas: the crash into ${id} never ended`);
  const held = await page.evaluate(
    (id) =>
      new Promise((done) => {
        let n = 0;
        let worst = Infinity;
        const look = () => {
          const d = window.__universeDebug;
          const b = d?.landing.ball(id);
          const s = d?.state.ship;
          if (!window.location.hash.startsWith('#/universe') || !b || !s) return done({ ok: false, n, hash: window.location.hash });
          worst = Math.min(worst, Math.hypot(s.x - b.at[0], s.y - b.at[1], s.z - b.at[2]) / (b.r * 1.2));
          if (++n >= 30) return done({ ok: worst >= 1, n, worst });
          window.requestAnimationFrame(look);
        };
        window.requestAnimationFrame(look);
      }),
    id,
  );
  if (!held.ok) return fail(`gas: ${JSON.stringify(held)}`);
  console.log(`gas       ${id}: turned back, and out of its air for ${held.n} frames (at ${held.worst.toFixed(2)} of its air's top at the nearest)`);
}
