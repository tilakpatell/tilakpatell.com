/* global window */
// The row a step of the endless check records (universe-endless-check.mjs), on the page it ran on: the route's,
// or one of its own. Lane 2's read of the page (the far layer's pops, the Expanse's work a frame, the draw calls
// and triangles, the places within 9,000 and the nearest: the generated ones and the site's own stations, worlds
// and wonders), lane 6b's ship on the nav map's chart (./endless-map.mjs's onChart), and lane 4c's columns beside
// them: the page, the frame's time (the median of FRAMES drawn frames' wall time, each taken either side of the
// scene's frames(1), universe-check's own measure over fewer frames), the Expanse's whole update and its time
// taking sectors in over those frames (the medians of its workMs and takeMs, read after each: `workMs` is the
// median, not lane 2's one frame; `takeMs` null on a tree whose Expanse has none, 4f88ff3b6's), the time to the
// nearest place at the pulse drive (./endless-route.mjs's nextOf) and the Expanse's budget at the run's quality
// (universe/budget.js's expanseMs).
// Lane 2's rule is kept: a pop over 4 px, fewer than three places within 9,000, none within 6,000 or the ship off
// the chart fails the step there and then, unless the row is recorded unjudged (`judge: false`, the runner's own
// row after a step that recorded none); the checklist (./endless-route.mjs) judges every row.
//
// rowsOf({ page, fail, quality, chart = onChart, log = console.log }) → { read(p), record(name, p, more, { judge }), rows }
//   read(p = page) → lane 2's read; record(name, p = page, more = {}, { judge = true } = {}) → it, with `map`,
//   `page`, `frameMs`, `workMs` (the median), `takeMs`, `next` and `workBudget`, printed as a line, and the
//   checklist's row (rowOf, with `more` beside) pushed onto `rows`
import { universeBudget } from '../../src/components/universe/budget.js';
import { onChart } from './endless-map.mjs';
import { nextOf, pageOf, rowOf } from './endless-route.mjs';

export const FRAMES = 10;

const readPage = (p) =>
  p.evaluate(() => {
    const d = window.__universeDebug;
    const ex = d.expanse;
    const s = d.state.ship;
    const here = s ? [s.x, s.y, s.z] : [0, 0, 0];
    // (the places round the ship: the generated ones, and the site's own, its stations, worlds and wonders)
    const around = ex.around(here, 9000);
    const own = [...d.planets.map((p) => p.group.position.toArray()), ...d.wonders.map((w) => w.at)];
    for (const p of own) {
      const dist = Math.hypot(p[0] - here[0], p[1] - here[1], p[2] - here[2]);
      if (dist <= 9000) around.count++;
      around.nearest = Math.min(around.nearest, dist);
    }
    return { at: here.map(Math.round), start: window.__universe().start ?? null, sector: ex.sector(), loaded: ex.loaded().length, built: [...ex.built()], workMs: +ex.workMs().toFixed(2), discs: d.farStars.discs.count(), calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles, around, pops: d.farStars.pops() };
  });

// (a frame drawn is a frame timed: in software GL each is half a second to a second, so ten, not twenty; and the
// Expanse's whole update and its time taking sectors in on each, their medians beside)
const timed = (p) =>
  p.evaluate(async (n) => {
    const u = window.__universe();
    const ex = window.__universeDebug.expanse;
    const t = [];
    const work = [];
    const take = [];
    for (let i = 0; i < n; i++) {
      const a = window.performance.now();
      await u.frames(1);
      t.push(window.performance.now() - a);
      work.push(ex.workMs());
      take.push(ex.takeMs?.() ?? null);
    }
    const median = (v, to) => (v.includes(null) ? null : +v.sort((a, b) => a - b)[Math.floor(n / 2)].toFixed(to));
    return { frameMs: median(t, 1), workMs: median(work, 2), takeMs: median(take, 2) };
  }, FRAMES);

export function rowsOf({ page, fail, quality, chart = onChart, log = console.log }) {
  const rows = [];
  const workBudget = universeBudget({ detail: quality }).expanseMs;
  const read = (p = page) => readPage(p);
  const record = async (name, p = page, more = {}, { judge = true } = {}) => {
    const r = await read(p);
    const seen = await chart(p); // (and the ship on the nav map's chart)
    Object.assign(r, { map: seen.map, page: pageOf(name), ...(await timed(p)), next: nextOf(r.around.nearest), workBudget });
    log(`${name.padEnd(9)} ${JSON.stringify({ ...r, ...more })}`);
    if (judge) {
      if (seen.why) fail(`${name}: ${seen.why}`);
      if (r.pops.px > 4) fail(`${name}: a pop of ${Math.round(r.pops.px)} px`);
      if (r.around.count < 3) fail(`${name}: ${r.around.count} places within 9,000 (want 3)`);
      if (r.around.nearest > 6000) fail(`${name}: the nearest place is ${Math.round(r.around.nearest)} off (want 6,000 or less)`);
    }
    rows.push(rowOf(name, r, { map: r.map, frameMs: r.frameMs, takeMs: r.takeMs, workBudget, ...more }));
    return r;
  };
  return { read, record, rows };
}
