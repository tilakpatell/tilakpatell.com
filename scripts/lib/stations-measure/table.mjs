// The stations' measure, its pure part: a size a station states, judged on the one ruler by the scale gate's own
// rule (scripts/scale/rule.mjs's CLASSES and judge: no second rule), ranked worst first, and held to a list of
// known failures that only shrinks. scripts/stations-measure.mjs reads the sizes from the site's own modules.
//
//   PROPOSED → { name: { range, axis, thing, source } }: sizes no class of the gate covers (a corridor, a stair, a
//     railing, a counter, a pad), each with its real-world source; offered to the one-scale lane, held here apart
//   measured(thing) → the thing judged: { ...thing, status: ok | out | unstated, metres, want, off, cls, verdict }
//     thing: { station, thing, where, how, is (a class of CLASSES) | proposed (a key of PROPOSED),
//              size [x, y, z] metres | metres (one figure, on the class's axis), unstated? (what would state it) }
//   worstFirst(rows) → out (furthest first), then unstated, then ok
//   keyOf(row), against(rows, known) → { fresh, healed }: failures not on the list; listed ones that no longer fail
//   fits(ship { width, height, length }, opening { width, height } | { diameter }) → { side, over, goes }
//   toMd(rows) → the table, a row a thing, worst first

import { CLASSES, judge } from '../../scale/rule.mjs';

export const PROPOSED = Object.freeze({
  corridor: { range: [1.12, 6], axis: 'x', thing: 'a corridor’s clear width', source: 'IBC 2021 §1020.2: a corridor at least 44 in (1.12 m) wide; 6 m a wide public concourse' },
  doorWidth: { range: [0.81, 4], axis: 'x', thing: 'a door’s clear width', source: 'ADA 2010 §404.2.3: 32 in (0.815 m) clear at the least; a double leaf to 4 m' },
  riser: { range: [0.1, 0.18], axis: 'y', thing: 'a stair’s rise a step', source: 'IBC 2021 §1011.5.2: risers 4 to 7 in (0.10 to 0.18 m)' },
  going: { range: [0.28, 0.4], axis: 'z', thing: 'a stair’s going a step', source: 'IBC 2021 §1011.5.2: treads at least 11 in (0.28 m)' },
  railing: { range: [0.86, 1.2], axis: 'y', thing: 'a railing or a guard', source: 'IBC 2021 §1014.2 handrails 34 to 38 in (0.86 to 0.97 m); §1015.3 guards at least 42 in (1.07 m)' },
  counter: { range: [0.85, 1.15], axis: 'y', thing: 'a counter or a bar, its top', source: 'ADA 2010 §904.4 sales counters 36 in (0.91 m); a bar 42 in (1.07 m)' },
  desk: { range: [0.68, 0.8], axis: 'y', thing: 'a desk or a table, its top', source: 'ANSI/BIFMA X5.5 desks 28 to 30 in (0.71 to 0.76 m); ADA §902.3 28 to 34 in' },
  console: { range: [0.7, 1.25], axis: 'y', thing: 'a console worked standing or seated, its top', source: 'MIL-STD-1472H §5.7 console work surfaces 0.74 m seated to 1.07 m standing' },
  seat: { range: [0.38, 0.52], axis: 'y', thing: 'a seat, its height', source: 'ANSI/BIFMA X5.1: seat height 16 to 20.5 in (0.41 to 0.52 m)' },
  lowTable: { range: [0.38, 0.6], axis: 'y', thing: 'a coffee or side table, its top', source: 'furniture practice: coffee tables 16 to 18 in, side tables 20 to 24 in (0.41 to 0.61 m)' },
  barStool: { range: [0.6, 0.85], axis: 'y', thing: 'a counter or bar stool, its seat', source: 'ANSI/BIFMA X5.1 practice: counter stools 24 to 26 in, bar stools 29 to 32 in (0.61 to 0.81 m)' },
  ceiling: { range: [2.29, 60], axis: 'y', thing: 'a room’s clear height', source: 'IBC 2021 §1208.2: ceilings at least 7 ft 6 in (2.29 m); 60 m the gate’s largest room' },
  eye: { range: [1.45, 1.8], axis: 'y', thing: 'a walker’s eye height', source: 'ANSUR II (2012): standing eye height, 5th percentile woman 1.45 m to 95th percentile man 1.75 m' },
  walk: { range: [1.1, 1.8], axis: 'x', thing: 'walking speed, m/s', source: 'Bohannon 1997, Age and Ageing 26(1): comfortable gait 1.27 to 1.46 m/s, fastest 1.75 to 2.5' },
  run: { range: [2.5, 7], axis: 'x', thing: 'running speed, m/s', source: 'a jog 2.5 m/s to a hard run 7 m/s (Weyand et al. 2000, J Appl Physiol 89)' },
  letters: { range: [0.016, 1.5], axis: 'y', thing: 'a sign’s letters, their height', source: 'ADA 2010 §703.5.5: at least 5/8 in (16 mm) close to; larger with distance' },
  arch: { range: [2.4, 9], axis: 'y', thing: 'a hall’s arch or cased opening, its height', source: 'one storey to two: the gate’s storey class (2.4 to 4.5 m), doubled; IBC 2021 §1010.1.1 holds a door to 2.03 m at the least' },
  archWidth: { range: [1.5, 9], axis: 'x', thing: 'a hall’s arch, its clear width', source: 'from a corridor’s 1.12 m (IBC §1020.2) with a frame, to two structural bays of 4.5 m (a 9 m span a wide public concourse opens through)' },
  cargoDoor: { range: [2.6, 8], axis: 'y', thing: 'a cargo door’s clear height', source: 'ISO 668: a high-cube container 2.9 m high on its trailer needs about 4.3 m; industrial roll-up doors to 8 m' },
  hangar: { range: [20, 360], axis: 'max', thing: 'a hangar bay, its longest side', source: 'Hangar One, Moffett Field: 345 m long, 60 m high; the gate’s room class stops at 60 m, under a hangar for a 35 m freighter' },
  mouth: { range: [4, 35], axis: 'y', thing: 'a hangar door’s clear height', source: 'the Boeing Everett Factory’s doors, 82 to 106 ft (25 to 32 m) high; a Gulfstream hangar about 9 m' },
  window: { range: [2.4, 4.5], axis: 'y', thing: 'the pitch of a hull’s window rows', source: 'one storey a row: the gate’s storey class (2.4 to 4.5 m)' },
});

const AXIS_AT = { x: 0, y: 1, z: 2, long: 0, max: 0 };
const toSize = (metres, axis) => {
  const s = [0, 0, 0];
  s[AXIS_AT[axis] ?? 0] = metres;
  return s;
};
const fmt = (n) => (n >= 10 ? Math.round(n).toLocaleString('en-GB') : n >= 1 ? n.toFixed(1) : n.toFixed(2));

function classOf(t) {
  if (t.proposed) {
    const p = PROPOSED[t.proposed];
    if (!p) throw new Error(`no proposed class '${t.proposed}'`);
    return { decl: { is: 'furnishing', unit: 1, range: p.range, axis: p.axis }, axis: p.axis, cls: `${t.proposed} (proposed)` };
  }
  const c = CLASSES[t.is];
  if (!c || t.is === 'hull') throw new Error(`no class '${t.is}' in scripts/scale/rule.mjs`);
  const axis = t.axis ?? c.axis;
  return { decl: { is: t.is, unit: 1, ...(t.range ? { range: t.range } : {}), ...(t.axis ? { axis: t.axis } : {}) }, axis, cls: t.is };
}

export function measured(t) {
  const { decl, axis, cls } = classOf(t);
  const want = decl.range ?? CLASSES[decl.is].range;
  if (t.size == null && (t.metres == null || Number.isNaN(t.metres))) {
    return { ...t, cls, want, status: 'unstated', metres: null, off: null, verdict: `not stated anywhere: ${t.unstated ?? 'no module states it'}` };
  }
  const size = t.size ?? toSize(t.metres, axis);
  const j = judge(decl, { size });
  const times = (n) => (n >= 10 ? Math.round(n).toString() : n.toFixed(2));
  const verdict = j.status === 'ok' ? 'ok' : j.why === 'lying down: not exported Y up' ? 'out, lying down' : j.off < 1 ? `out, ${times(1 / j.off)}× too small` : `out, ${times(j.off)}× too big`;
  return { ...t, cls, want, status: j.status, metres: j.metres, off: j.off, verdict };
}

const RANK = { out: 0, unstated: 1, ok: 2 };
const far = (r) => Math.abs(Math.log(r.off ?? 1));
export const worstFirst = (rows) => [...rows].sort((a, b) => RANK[a.status] - RANK[b.status] || far(b) - far(a) || a.station.localeCompare(b.station) || a.thing.localeCompare(b.thing));

export const keyOf = (r) => `${r.station} · ${r.thing}`;
export function against(rows, known) {
  const failing = new Set(rows.filter((r) => r.status === 'out').map(keyOf));
  return { fresh: [...failing].filter((k) => !known.includes(k)), healed: known.filter((k) => !failing.has(k)) };
}

export function fits(ship, o) {
  if (o.diameter != null) {
    const spare = (o.diameter - ship.length) / 2;
    return { side: spare, over: null, goes: spare >= 0 };
  }
  const side = (o.width - ship.width) / 2;
  const over = o.height - ship.height;
  return { side, over, goes: side >= 0 && over >= 0 };
}

const range = ([lo, hi]) => `${fmt(lo)}–${fmt(hi)} m`;
export function toMd(rows) {
  const head = ['| # | station | thing | where it is stated | metres | class and range | verdict | how measured |', '| --- | --- | --- | --- | --- | --- | --- | --- |'];
  const body = worstFirst(rows).map(
    (r, i) => `| ${i + 1} | ${r.station} | ${r.thing} | \`${r.where}\` | ${r.metres == null ? '—' : fmt(r.metres)} | ${r.cls}, ${range(r.want)} | ${r.verdict} | ${r.how} |`,
  );
  return [...head, ...body].join('\n');
}
