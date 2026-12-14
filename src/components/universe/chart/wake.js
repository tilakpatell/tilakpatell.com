// The Maw's wake on the nav map (decisions/2026-12-14-the-maws-wake-is-one-name.md):
// what it has torn up in the last day is one part of space, a faint band along
// where it has been and one name, not a mark for each place (the names by
// groups' one name for a part of space; the star chart's "never a pile of
// words"). The places in it are drawn nowhere, as before (charted/gone.js);
// the list and a place's card say they're torn up (NavMap.jsx). The name is a
// label, no button, and a live mark's: it thins only its own name, so no name
// of the core's gives way to it (marks.js's and names.js's LIVE). Pure.
//
// wakeDiscs(wake) → [[x, y, z], …]: the band as discs of the tear's radius
//   (wake.r) along the path, no more than WAKE.step of it apart, so drawn
//   as one shape they are the band, round at both ends, whatever its bends
//   (an outline folds over itself on a tight one); [] for none. wake:
//   where()'s, { path: [[x, y, z], …] oldest first, r } (mawEats.js's path
//   and EAT.tear)
// wakeMark(wake, focus) → its name's mark, where the path comes nearest the
//   chart's focus (so it's on the chart while the band is), or null

import { CHART_WORDS } from '../words';

export const WAKE = Object.freeze({ step: 0.5, color: '#ff9a5c', priority: 20 });
const LEVELS = Object.freeze(['system', 'neighbourhood', 'universe']);

const pathOf = (wake) => (Array.isArray(wake?.path) ? wake.path.filter((p) => Array.isArray(p) && p.length >= 3 && Number.isFinite(p[0]) && Number.isFinite(p[2])) : []);

export function wakeDiscs(wake) {
  const path = pathOf(wake);
  const r = wake?.r;
  if (!path.length || !(r > 0)) return [];
  const most = r * WAKE.step;
  const out = [[path[0][0], path[0][1], path[0][2]]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / most);
    for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n]);
    if (n > 0) out.push([b[0], b[1], b[2]]);
  }
  return out;
}

export function wakeMark(wake, focus) {
  const path = pathOf(wake);
  if (!path.length || !(wake?.r > 0)) return null;
  const f = Array.isArray(focus) ? focus : path[path.length - 1];
  let best = path[0];
  let d = Infinity;
  for (const p of path) {
    const e = (p[0] - f[0]) ** 2 + (p[2] - f[2]) ** 2;
    if (e < d) (d = e), (best = p);
  }
  return { id: 'wake', kind: 'wake', name: CHART_WORDS.wake, at: [best[0], best[1], best[2]], priority: WAKE.priority, color: WAKE.color, levels: LEVELS, shape: 'dot', pickable: false };
}
