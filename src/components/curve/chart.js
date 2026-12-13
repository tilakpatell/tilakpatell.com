// The Central Finite Curve's chart (piece 3 of its design), the plan a
// Citadel console shows: the Curve seen from above, its wall the dial's rim,
// the Citadel at the middle, the ten worlds where they stand, you as an
// arrow the way your nose points, and the Gazorpians when they're on you.
// Pure numbers, tested in Node; CurveChart.jsx draws it.
//
// The plan is the Curve's x and z, scaled so the wall is the dial's rim
// (CHART.r) and turned so the way the Citadel faces at the start (-z) is up;
// a place's height is left off, as a chart's is. Anything past the wall is
// held on the rim.
//
// CHART: { r, dot: [least, most] }
// plan([x, y, z], edge) → [x, y] on the dial (y down, as an SVG's)
// clockOf(from, nose, to) → 1…12: which way a place is from you, as a pilot says it (12 dead ahead)
// chartOf(places, where, edge) → { you: { at, turn } | null, places: [{ id, label, at, dot, dist, clock, colour, big }], hunters: [[x, y]] }
// pickNext(ids, current, key) → the id an arrow key moves the console's pick to (round the list)

export const CHART = Object.freeze({ r: 100, dot: [2.4, 6.5] });

const { atan2, hypot, round, PI, min, max, sqrt } = Math;

export function plan(at, edge, r = CHART.r) {
  const x = (at[0] / edge) * r;
  const y = (at[2] / edge) * r;
  const l = hypot(x, y);
  return l > r ? [(x / l) * r, (y / l) * r] : [x, y];
}

// (the angle from up, clockwise, of a way on the plan: the nose's, or a place's from you)
const turnOf = (dx, dz) => atan2(dx, -dz);

export function clockOf(from, nose, to) {
  const a = turnOf(to[0] - from[0], to[2] - from[2]) - turnOf(nose[0], nose[2]);
  const hour = round((((a / (2 * PI)) * 12) % 12 + 12) % 12);
  return hour === 0 ? 12 : hour;
}

// a place's dot: the Citadel the biggest, the worlds by their size, never too small to see or press
const dotOf = (p) => (p.id === 'citadel' ? CHART.dot[1] : min(CHART.dot[1] - 1, max(CHART.dot[0], sqrt(p.r) * 1.2)));

export function chartOf(places, where, edge) {
  const ship = where && Number.isFinite(where.x) ? [where.x, where.y, where.z] : null;
  const nose = where?.nose ?? [0, 0, -1];
  return {
    you: ship ? { at: plan(ship, edge), turn: (turnOf(nose[0], nose[2]) * 180) / PI } : null,
    places: places.map((p) => ({
      id: p.id,
      label: p.label,
      at: plan(p.at, edge),
      dot: dotOf(p),
      dist: ship ? round(hypot(p.at[0] - ship[0], p.at[1] - ship[1], p.at[2] - ship[2])) : null,
      clock: ship ? clockOf(ship, nose, p.at) : null,
      colour: p.swatch ?? null,
      big: Boolean(p.big),
    })),
    hunters: (where?.hunt ?? []).map((at) => plan(at, edge)),
  };
}

export function pickNext(ids, current, key) {
  if (!ids.length) return null;
  const i = ids.indexOf(current);
  if (key === 'Home') return ids[0];
  if (key === 'End') return ids.at(-1);
  const step = key === 'ArrowDown' || key === 'ArrowRight' ? 1 : key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 0;
  if (!step) return current ?? ids[0];
  if (i < 0) return step > 0 ? ids[0] : ids.at(-1);
  return ids[(i + step + ids.length) % ids.length];
}
