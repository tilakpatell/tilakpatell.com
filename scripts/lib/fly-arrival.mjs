// The generated arrivals' check (scripts/fly-arrival-check.mjs): which planets, spots and sizes it
// flies, and what it calls broken in what a run measured. Pure, tested beside; the script measures in
// a browser and hands the numbers here.
//
//   CASES        the five ways in: two crashes (a notched slope, a temperate wood), a calm dive set down,
//                one flown on over the sea (no site), a skim
//   SIZES        the three tablet sizes by touch and the desktop (the names devices and materials use)
//   MATRIX       which case runs at which size (the desktop only the notched crash: see below)
//   runsOf({ cases, sizes }) → [{ case, size }], the matrix narrowed to what was asked (by id; throws on an unknown one)
//   routeOf(c) → the page's hash: '#/fly/<id>?at=<spot>&arrival=<want>' (?arrival= is the dev server's)
//   FURROW_MAX   the share of points on the furrow's triangles the ground may stand over its lift
//   SPRAY_SEEN   the fewest of a skim's spray puffs in the chase's view at its bottom
//   HANDOVER_BY  s past the plan's own moment the hand-over may come
//   IN_FRAME     how far out from the picture's middle (±1 its edges) a wreck at rest may fall
//   judge(run, c, size) → [{ gate, ok, got, want }]: the gates, each with what was read (a crash's
//     `sights`, the flight's sight() at rest, its wreck in frame)
//   seen(sight) → whether a sight() reading has the ship in frame, nothing between
//   summary(ms) → { n, p50, p95, max } of frame times, or null

export const CASES = [
  // Biamiale's worst slope for the furrow, found by a search of 1,500 spots (landed/entry-cutscenes.md)
  { id: 'crash-slope', planet: 'e:1,0:256:2', name: 'Biamiale', at: '35.1124,-93.3909,22.8764', want: 'crash', kind: 'crash' },
  // Biadi, a temperate world with water and woods (its pines stand round the rest)
  { id: 'crash-wood', planet: 'e:1,0:82:0', name: 'Biadi', at: '10,20,0', want: 'crash', kind: 'crash' },
  // Qaiquio, the part 2 smooth arrival's planet: a calm dive set down on its sand
  { id: 'land', planet: 'e:-14,-18:1:0', name: 'Qaiquio', at: '10,20,0', want: 'smooth', kind: 'land' },
  // Biadi's open sea, no islet in reach (its 3,578 points read and refused): a calm dive flies on as it did before 'land'
  { id: 'smooth', planet: 'e:1,0:82:0', name: 'Biadi', at: '-21,-63,90', want: 'smooth', kind: 'smooth' },
  // Biadi again, a spot whose sea has nothing dry within reach: the crash asked skims instead
  { id: 'skim', planet: 'e:1,0:82:0', name: 'Biadi', at: '18,54,90', want: 'crash', kind: 'skim' },
];

export const SIZES = [
  { id: 'tablet', width: 1024, height: 768, touch: true },
  { id: 'tablet-portrait', width: 744, height: 1133, touch: true },
  { id: 'tablet-landscape', width: 1133, height: 744, touch: true },
  { id: 'desktop', width: 1280, height: 800, touch: false },
];

// every case on the three tablets (touch is what the arrival's hand-over is gated on); the desktop
// flies the notched crash alone: the plan and the ground are the same at any size, and the desktop's
// difference is the HUD's, which one case shows
export const MATRIX = {
  'crash-slope': ['tablet', 'tablet-portrait', 'tablet-landscape', 'desktop'],
  'crash-wood': ['tablet', 'tablet-portrait', 'tablet-landscape'],
  land: ['tablet', 'tablet-portrait', 'tablet-landscape'],
  smooth: ['tablet', 'tablet-portrait', 'tablet-landscape'],
  skim: ['tablet', 'tablet-portrait', 'tablet-landscape'],
};

const pick = (all, asked, what) => {
  if (!asked?.length) return all;
  return asked.map((id) => {
    const got = all.find((x) => x.id === id);
    if (!got) throw new Error(`no ${what} '${id}' (${all.map((x) => x.id).join(', ')})`);
    return got;
  });
};

export function runsOf({ cases = [], sizes = [] } = {}) {
  const cs = pick(CASES, cases, 'case');
  const ss = pick(SIZES, sizes, 'size');
  const out = [];
  for (const c of cs) for (const s of ss) if (MATRIX[c.id].includes(s.id)) out.push({ case: c, size: s });
  return out;
}

export const routeOf = (c) => `#/fly/${c.planet}?at=${c.at}&arrival=${c.want}`;

// (main before the furrow's nine across: 415 of 954 points on this slope, 44 %; after: 8 of 8,400,
// 0.1 %. One per cent gates the strip's cross-section with room for a leaf's own folds.)
export const FURROW_MAX = 0.01;
// (a skim's spray, seen: puffs at least a tenth opaque inside the chase's view at the skim's bottom. The
// 14 m skim threw 54 to 60 and showed none in view; the 5 m skim showed 26 to 35 of 60 on the three
// tablets, at mid and low (2026-12-14). Ten is a wake, not a stray puff at the frame's edge.)
export const SPRAY_SEEN = 10;
export const HANDOVER_BY = 1;
export const IN_FRAME = 0.9;

// whether a reading of the flight's sight() has the ship in the picture, in front, and nothing
// the ground holds (the ground, a rock, a tree) between it and the camera
export const seen = (s) => Boolean(s) && Math.abs(s.ndc[0]) <= IN_FRAME && Math.abs(s.ndc[1]) <= IN_FRAME && s.ndc[2] < 1 && s.clear;

export function judge(run, c, size) {
  const gates = [];
  const gate = (name, ok, got, want) => gates.push({ gate: name, ok: Boolean(ok), got, want });
  const a = run.arrival;
  gate('readied', a && a.given == null && a.kind === c.kind, a ? `${a.kind}${a.given ? `, given up: ${a.given}` : ''}` : 'none', c.kind);
  gate('no holes', run.holes.max === 0 && run.holes.samples > 0, `${run.holes.max} at most in ${run.holes.samples} samples`, 0);
  // the hand-over by the plan's own moment: a crash's rest (still), a smooth arrival's end (T), a
  // skim's stick handed over at its bottom (still: `takeAt`, when the thumbs showed while it arrived)
  const due = a ? (c.kind === 'smooth' ? a.T : a.still) : null;
  // (a crash's and a set-down's: parked, 'down', at their `still`)
  const parks = c.kind === 'crash' || c.kind === 'land';
  const into = c.kind === 'smooth' ? 'fly' : parks ? 'down' : null;
  if (c.kind === 'skim') {
    gate('spray seen', (run.spray?.seen ?? 0) >= SPRAY_SEEN, run.spray ? `${run.spray.seen} of ${run.spray.live} puffs in view` : 'none read', `≥ ${SPRAY_SEEN}`);
    gate('stick back', run.takeAt != null && due != null && run.takeAt <= due + HANDOVER_BY, run.takeAt == null ? 'never' : `${run.takeAt.toFixed(2)} s`, `by ${due == null ? '?' : (due + HANDOVER_BY).toFixed(2)} s`);
  } else {
    const ok = run.handover && due != null && run.handover.t <= due + HANDOVER_BY && run.handover.phase === into;
    gate('handed over', ok, run.handover ? `${run.handover.phase} at ${run.handover.t.toFixed(2)} s` : 'never', `${into} by ${due == null ? '?' : (due + HANDOVER_BY).toFixed(2)} s`);
  }
  if (size.touch) {
    if (parks) gate('wreck buttons', run.buttons?.getOut, run.buttons?.getOut ? 'Get out shown' : 'none', 'Get out at rest');
    else gate('thumbs back', run.buttons?.thumbs, run.buttons?.thumbs ? 'shown' : 'hidden', 'the stick');
  }
  if (c.kind === 'crash') {
    const f = run.furrow;
    const share = f && f.all ? f.over / f.all : null;
    gate('furrow over the ground', share != null && share <= FURROW_MAX, f ? `${f.over} of ${f.all} (${(100 * (share ?? 0)).toFixed(2)} %)` : 'none', `≤ ${FURROW_MAX * 100} %`);
  }
  if (parks) {
    // the wreck seen at rest, a second after the hand-over and five on (the arrival's camera or the chase)
    const sights = run.sights ?? [];
    const say = (s) => (s ? `${s.chase ? 'chase' : 'arrival’s camera'}${s.clear ? '' : ' blocked'} at ${s.ndc.slice(0, 2).map((v) => v.toFixed(2)).join(', ')}, ${s.boom.toFixed(1)} m` : 'none');
    gate('ship in frame at rest', sights.length > 0 && sights.every(seen), sights.length ? sights.map(say).join('; ') : 'none', `in ±${IN_FRAME}, nothing between`);
  }
  gate('no page error', run.errors.length === 0, run.errors.length ? run.errors[0] : 'none', 'none');
  return gates;
}

export function summary(ms) {
  const s = ms.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const at = (q) => s[Math.min(s.length - 1, Math.floor(q * s.length))];
  return { n: s.length, p50: +at(0.5).toFixed(1), p95: +at(0.95).toFixed(1), max: +s[s.length - 1].toFixed(1) };
}
