// The stations' UX gate (scripts/stations-ux-shots.mjs --check): a run's report held to the journey's design (the
// space stations manager, comment 7800143205 on #3001, section 3), at 1,920 × 1,080 by the keys. Pure, tested in
// check.test.mjs.
//
//   BUDGETS: { start, parked, foot }: the most a state of each kind may show (cover a share of the screen; words;
//     controls; the smallest type in px); a sheet's every control reached by Tab
//   JOURNEYS: [{ id, match, presses }]: the most presses a journey of that name may take
//   PENDING: the rules over today, each held as pending till the piece that brings it under lands (the design's
//     section 5); a list that only shrinks, as the stations' measure's does
//   kindOf(picture) → 'start' | 'parked' | 'foot' | 'sheet' | null
//   check(report, { pending }) → { checked, failures, pending, cleared }: a failure is { rule, state, value, most };
//     `cleared`, the pending rules nothing failed on, for the list to lose

export const BUDGETS = Object.freeze({
  start: Object.freeze({ cover: 0.05, controls: 4 }),
  parked: Object.freeze({ cover: 0.05, words: 20, controls: 4 }),
  foot: Object.freeze({ cover: 0.03, words: 12, controls: 3, minPx: 12 }),
});

export const JOURNEYS = Object.freeze([
  { id: 'parked-to-foot', match: /: parked to on foot$/, presses: 1 },
  { id: 'foot-to-page', match: /: R from .* to the page$/, presses: 1 },
  { id: 'page-to-flying', match: /: the page back to flying$/, presses: 1 },
  { id: 'start-to-page', match: /: parked to the page, the way kept$/, presses: 2 },
]);

// over on main at 0a6bf6d60 (sheet 1 of 6, 7799874236): pending, each with the piece that brings it under
export const PENDING = Object.freeze([
  'parked-cover', // arriving: the card asked for (J1 to J5)
  'parked-words', // arriving
  'parked-controls', // arriving
  'foot-cover', // on foot (J8 to J13, J15)
  'foot-words', // on foot
  'foot-controls', // on foot
  'foot-minPx', // on foot
  'sheet-keys', // on foot: every sheet reached by keys (J11)
  'journey-parked-to-foot-presses', // arriving: a press never lost (J14)
]);

export function kindOf(p) {
  if (p.sheet) return 'sheet';
  if (/-start$/.test(p.state)) return 'start';
  if (/-parked$/.test(p.state)) return 'parked';
  if (/-room-/.test(p.state)) return 'foot';
  return null;
}

export function check(report, { pending = PENDING } = {}) {
  const all = [];
  let checked = 0;
  for (const p of report.pictures ?? []) {
    if (p.size !== '1920x1080' || p.hands !== 'keys') continue;
    const kind = kindOf(p);
    if (!kind) continue;
    checked++;
    if (kind === 'sheet') {
      if (p.sheet.reached !== null && p.sheet.reached < p.sheet.controls) all.push({ rule: 'sheet-keys', state: p.state, value: p.sheet.reached, most: p.sheet.controls });
      continue;
    }
    const b = BUDGETS[kind];
    const c = p.census ?? {};
    const has = { cover: c.cover, words: c.words, controls: (p.controls ?? []).length };
    for (const k of ['cover', 'words', 'controls']) if (b[k] !== undefined && has[k] > b[k]) all.push({ rule: `${kind}-${k}`, state: p.state, value: has[k], most: b[k] });
    if (b.minPx !== undefined && c.smallestPx != null && c.smallestPx < b.minPx) all.push({ rule: `${kind}-minPx`, state: p.state, value: c.smallestPx, least: b.minPx, most: b.minPx });
  }
  for (const j of report.journeys ?? []) {
    const r = JOURNEYS.find((x) => x.match.test(j.name));
    if (!r) continue;
    checked++;
    if (j.inputs > r.presses) all.push({ rule: `journey-${r.id}-presses`, state: j.name, value: j.inputs, most: r.presses });
  }
  const held = new Set(pending);
  return {
    checked,
    failures: all.filter((f) => !held.has(f.rule)),
    pending: all.filter((f) => held.has(f.rule)),
    cleared: pending.filter((r) => !all.some((f) => f.rule === r)),
  };
}
