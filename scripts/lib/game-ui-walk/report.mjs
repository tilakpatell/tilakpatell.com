// The walk's plan and its report (scripts/game-ui-walk.mjs). Pure, tested (report.test.mjs).
//
//   SURFACES: the surfaces walked, by name (a surface and the place it is on)
//   JOBS: every (surface, hand, size) the walk can run: keys and both pads at 1920 × 1080, touch at a tablet both ways
//   plan({ surfaces, hands }) → the jobs asked for, in order; throws on a name it does not know
//   tally(rows) → { surface: { hand: { ok, finding, absent } } }
//   markdown(rows) → a table a surface: the hand and size, the rule, the verdict, what was found, a note
export const SURFACES = ['esc-map', 'shell-map', 'shell-classic', 'esc-galaxy', 'esc-lock-ground', 'esc-lock-galaxy', 'esc-palette-map'];
// (Esc where the pointer is held is a key's question: keys alone, at the desk)
const ONLY = { 'esc-lock-ground': [['keys', 'desk']], 'esc-lock-galaxy': [['keys', 'desk']], 'esc-palette-map': [['keys', 'desk']] };
const HAND_SIZES = [
  ['keys', 'desk'],
  ['xbox', 'desk'],
  ['dualsense', 'desk'],
  ['touch', 'tabletWide'],
  ['touch', 'tabletTall'],
];
export const JOBS = SURFACES.flatMap((surface) => (ONLY[surface] ?? HAND_SIZES).map(([hand, size]) => ({ surface, hand, size })));

export function plan({ surfaces = SURFACES, hands = null } = {}) {
  for (const s of surfaces) if (!SURFACES.includes(s)) throw new Error(`no surface called ${s} (there are: ${SURFACES.join(', ')})`);
  return JOBS.filter((j) => surfaces.includes(j.surface) && (!hands || hands.includes(j.hand)));
}

export function tally(rows) {
  const out = {};
  for (const r of rows) {
    out[r.surface] ??= {};
    out[r.surface][r.hand] ??= { ok: 0, finding: 0, absent: 0 };
    out[r.surface][r.hand][r.verdict] = (out[r.surface][r.hand][r.verdict] ?? 0) + 1;
  }
  return out;
}

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
export function markdown(rows) {
  const surfaces = [...new Set(rows.map((r) => r.surface))];
  return surfaces
    .map((s) => {
      const mine = rows.filter((r) => r.surface === s);
      const lines = mine.map((r) => `| ${cell(r.hand)} · ${cell(r.size)} | ${cell(r.rule)} | ${cell(r.verdict)} | ${cell(r.value)} | ${cell(r.note)} |`);
      return [`### ${s}`, '', '| hand · size | rule | verdict | what was found | note |', '| --- | --- | --- | --- | --- |', ...lines, ''].join('\n');
    })
    .join('\n');
}
