// The stations' UX gate (scripts/stations-ux-shots.mjs --check): a run's report held to the journey's design (the
// space stations manager, comment 7800143205 on #3001, section 3), at 1,920 × 1,080 by the keys. Pure, tested in
// check.test.mjs.
//
//   BUDGETS: { start, parked, foot }: the most a state of each kind may show (cover a share of the screen; words;
//     controls; the smallest type in px); a sheet's every control reached by Tab
//   JOURNEYS: [{ id, match, presses }]: the most presses a journey of that name may take
//   PENDING: the rules over today, each held as pending till the piece that brings it under lands (the design's
//     section 5); a list that only shrinks, as the stations' measure's does
//   the start: Home named, one prompt, no name at the frame's edge (EDGE), the owner's rule “Nothing is drawn to be found”
//   the first frame on foot (`<id>-arrived`, J8): the foot's budgets and one prompt; by the ship (J13): a place to stand,
//     so `<id>-by-the-ship` written absent fails `foot-board`
//   kindOf(picture) → 'start' | 'parked' | 'foot' | 'arrived' | 'sheet' | null
//   check(report, { pending }) → { checked, failures, pending, cleared }: a failure is { rule, state, value, most };
//     `cleared`, the pending rules nothing failed on, for the list to lose

export const BUDGETS = Object.freeze({
  start: Object.freeze({ cover: 0.05, controls: 4 }),
  parked: Object.freeze({ cover: 0.05, words: 20, controls: 4 }),
  foot: Object.freeze({ cover: 0.03, words: 12, controls: 3, minPx: 12 }),
  // the first frame on foot (J8): the foot's budgets, and one prompt at most
  arrived: Object.freeze({ cover: 0.03, words: 12, controls: 3, minPx: 12 }),
});

// a name this close to the frame's edge (a share of its side) is one the rule gives no reason to show
export const EDGE = 0.04;

export const JOURNEYS = Object.freeze([
  { id: 'parked-to-foot', match: /: parked to on foot$/, presses: 1 },
  { id: 'foot-to-page', match: /: R from .* to the page$/, presses: 1 },
  { id: 'page-to-flying', match: /: the page back to flying$/, presses: 1 },
  { id: 'start-to-page', match: /: parked to the page, the way kept$/, presses: 2 },
]);

// over on main at 0a6bf6d60 (sheet 1 of 6, 7799874236): pending, each with the piece that brings it under
export const PENDING = Object.freeze([
  'start-home-named', // arriving: Home near and named (the design, corrected: 7800880413)
  'start-prompts', // arriving: one prompt
  'start-controls', // arriving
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
  if (/-arrived$/.test(p.state)) return 'arrived';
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
    // the start, held to the owner's rule “Nothing is drawn to be found” (aim.js's nameShows; the manager's
    // correction, 7800880413): Home near and named, one prompt, and no name at the frame's edge, where only a
    // name the rule would not give stands (on approach, picked or aimed at, a name is near the middle)
    if (kind === 'start') {
      const [w, h] = (p.size.match(/^(\d+)x(\d+)/) ?? [0, 1920, 1080]).slice(1).map(Number);
      const names = (p.said ?? []).filter((x) => x.where === 'universe-label');
      const edge = names.filter(({ box: [x, y, bw, bh] }) => x < w * EDGE || y < h * EDGE || x + bw > w * (1 - EDGE) || y + bh > h * (1 - EDGE));
      if (edge.length) all.push({ rule: 'start-edge-names', state: p.state, value: edge.length, most: 0, names: edge.map((x) => x.text) });
      if (!names.some((x) => /^home\b/i.test(x.text))) all.push({ rule: 'start-home-named', state: p.state, value: 0, most: 1 });
      const prompts = (p.said ?? []).filter((x) => x.runs?.some((r) => r.kbd) && !/^(hud-pause|view-switch)/.test(x.where)).length;
      if (prompts > 1) all.push({ rule: 'start-prompts', state: p.state, value: prompts, most: 1 });
    }
    if (kind === 'arrived') {
      const prompts = (p.said ?? []).filter((x) => x.runs?.some((r) => r.kbd) && !/^(hud-pause|view-switch)/.test(x.where)).length;
      if (prompts > 1) all.push({ rule: 'arrived-prompts', state: p.state, value: prompts, most: 1 });
    }
    const b = BUDGETS[kind];
    const c = p.census ?? {};
    const has = { cover: c.cover, words: c.words, controls: (p.controls ?? []).length };
    for (const k of ['cover', 'words', 'controls']) if (b[k] !== undefined && has[k] > b[k]) all.push({ rule: `${kind}-${k}`, state: p.state, value: has[k], most: b[k] });
    if (b.minPx !== undefined && c.smallestPx != null && c.smallestPx < b.minPx) all.push({ rule: `${kind}-minPx`, state: p.state, value: c.smallestPx, least: b.minPx, most: b.minPx });
  }
  // (J13: a home station says where to board from; a run that could not stand there says so as an absence)
  for (const a of report.absent ?? []) {
    if (a.size !== '1920x1080' || a.hands !== 'keys' || !/-by-the-ship$/.test(a.state)) continue;
    checked++;
    all.push({ rule: 'foot-board', state: a.state, value: 0, most: 1, why: a.why });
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
