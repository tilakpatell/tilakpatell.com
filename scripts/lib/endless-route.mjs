// The endless universe's whole route, as data (universe-endless-check.mjs's `--route`, lane 4c's), and the
// spec's checklist judged over the rows its steps record. It imports nothing, so Node tests it alone.
//
// ROUTE: the spec's nine legs in its order ("starts at the arrival, crosses the old rim, crosses a sector
//   boundary, enters a generated system, flies into a nebula, reaches a gargantuan, climbs 50,000 units straight
//   up, lands on a generated planet and returns"), each { leg, says, steps }
// SWEEPS: then every kind of thing once (lane 4a's `kinds`) and every event once (lane 4b's `events`)
// EXTRAS: every other step, run after them, and judged as one more leg, `extras`; `weigh` runs only when named
// LANES: whose plan each step is, named when the check doesn't know one
// PAGE, pageOf(step) → 'universe' | 'fly' | 'flat' | 'terminal': where a step's row is recorded. The dive ends on
//   the flight's page and the walk is there; `mini` and `flat` have 3D off (no scene); `terminal` is its own
// NEXT_SPEED: the pulse drive's speed (ship.js's SHIP.pulse), the time to the next place is measured at
// MEASURES: what a row carries, { on: the pages it's judged on, steps?: the only steps it's judged at, bound, ok }.
//   `workMs`, lane 2's Expanse's whole update a frame (the median over the frames a row times), is judged against
//   universe/budget.js's `expanseMs`, as the plan has it. The far layer's `pops` are judged on every step on the
//   universe's page, `life`'s teleports and `events`' wormhole too
//
// order(only = null) → the route, then the sweeps, then the extras, cut to `only` when given
// checklist(rows, { only = null }) → { legs: [{ leg, says, ok, why }], ok }: a leg none of whose steps `only`
//   names is { ok: null, why: 'not run' }, but `start` is always asked for (the check runs it first, whatever
//   `--only` names); one that ran fails on a step with no row, a row with ok false, or a measure judged on its page
//   out of its bound (a missing one too), and its `why` names the step, the measure and the value; a step `only` cut from a leg that ran is named `<step> not run` and doesn't fail it. Overall ok
//   when a leg ran and every leg that ran is ok. A step with a row marked `own: false` (start's where `--only`
//   doesn't name it: startArrival skipped, its row lane 2's alone) is named `<step>’s own checks not run`, and isn't
//   failed for it either
// missing(known, names = order()) → [{ step, lane }]: names the check has no step for
// prepFor(step, { route }) → 'space' | 'e10' | null: what `--route` does with its own page before a step: back
//   into the universe where a step before parked it or left it ('space'), and the ship back at E:1,0, its 27
//   sectors in, before `life` and `fights`, which read the systems round wherever it is ('e10'); nothing before
//   the first step, a step on a page of its own, or one that goes on from the step before
// rowOf(step, read, { map, frameMs, workBudget, ...more }) → the checklist's row from lane 2's read of the page
// nextOf(nearest) → the seconds to the nearest place at the pulse drive, to 0.1 (null when there's none)
// runSteps(names, deps) → { ran, stopped }: each step in turn, after `before(name)`; a step on the universe's
//   page that recorded no row of its own gets one where the route's page is in the universe (`record(name, page,
//   {}, { judge: false })`: the checklist's to judge, so a run without --route exits on its steps alone), a
//   step on another page a bare row; every row a step left gets its `ok` (whether `failed()` rose while it ran)
//   and its `errors` (the page errors pushed meanwhile). A step that throws fails, and the run goes on, or stops
//   there with `stop`.
//   deps: { steps: { [name]: async () => void }, before, onRoute, record, fail, failed, errors, rows, stop }
// rowLines(rows), checklistLines(out) → the per-step table and the checklist, a line each

export const PAGE = { dive: 'fly', ground: 'fly', weigh: 'fly', mini: 'flat', flat: 'flat', terminal: 'terminal' };
export const pageOf = (step) => PAGE[step] ?? 'universe';
const PAGES = ['universe', 'fly', 'flat', 'terminal'];

export const ROUTE = [
  { leg: 'arrival', says: 'starts at the arrival', steps: ['start', 'arrival'] },
  { leg: 'rim', says: 'crosses the old rim', steps: ['old-rim'] },
  { leg: 'boundary', says: 'crosses a sector boundary', steps: ['boundary'] },
  { leg: 'system', says: 'enters a generated system', steps: ['system'] },
  { leg: 'nebula', says: 'flies into a nebula', steps: ['nebula'] },
  { leg: 'gargantuan', says: 'reaches a gargantuan', steps: ['gargantuan'] },
  { leg: 'climb', says: 'climbs 50,000 units straight up', steps: ['climb'] },
  { leg: 'land', says: 'lands on a generated planet', steps: ['dive', 'ground'] },
  { leg: 'return', says: 'returns', steps: ['back'] },
];
export const SWEEPS = [
  { leg: 'things', says: 'forces every kind of thing … once', steps: ['kinds'] },
  { leg: 'events', says: '… and every event once', steps: ['events'] },
];
export const EXTRAS = ['portal', 'resume', 'home', 'mini', 'act', 'link', 'flat', 'travel', 'dock', 'pick', 'terminal', 'life', 'fights', 'gas', 'map'];
const LEGS = [...ROUTE, ...SWEEPS, { leg: 'extras', says: 'every other step', steps: EXTRAS }];

export const LANES = {
  start: '2', 'old-rim': '2', boundary: '2', system: '2', climb: '2', nebula: '1', gargantuan: '4a', kinds: '4a', act: '4a',
  events: '4b', life: '4b', fights: '4b', arrival: '4b', dive: '5b', ground: '5b', back: '5b', gas: '5b', weigh: '5b',
  link: '3', flat: '3', terminal: '3', travel: '3', dock: '3', pick: '3', map: '6b', portal: '4c', resume: '4c', home: '4c', mini: '4c',
};

export const NEXT_SPEED = 300;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
export const MEASURES = {
  errors: { on: PAGES, bound: '0', ok: (v) => v === 0 },
  pops: { on: ['universe'], bound: '≤ 4 px', ok: (v) => finite(v) && v <= 4 },
  workMs: { on: ['universe'], bound: '≤ its workBudget', ok: (v, r) => finite(v) && finite(r.workBudget) && v <= r.workBudget },
  map: { on: ['universe'], bound: '‘ok’', ok: (v) => v === 'ok' },
  frameMs: { on: ['universe'], bound: 'recorded', ok: finite },
  within9: { on: ['universe'], bound: '≥ 3', ok: (v) => finite(v) && v >= 3 },
  nearest: { on: ['universe'], bound: '≤ 6,000', ok: (v) => finite(v) && v <= 6000 },
  next: { on: ['universe'], bound: 'recorded', ok: finite },
  parallax: { on: ['universe'], steps: ['nebula'], bound: 'predicted ≥ 100 px, measured within max(8, 10 %)', ok: (v) => Boolean(v) && finite(v.predicted) && finite(v.measured) && v.predicted >= 100 && Math.abs(v.measured - v.predicted) <= Math.max(8, 0.1 * v.predicted) },
  roll: { on: ['universe'], steps: ['nebula'], bound: 'the stars 30° within 3°, the cloud the stars’ within 3°', ok: (v) => Boolean(v) && finite(v.stars) && finite(v.cloud) && Math.abs(v.stars - 30) <= 3 && Math.abs(v.cloud - v.stars) <= 3 },
  inside: { on: ['universe'], steps: ['nebula'], bound: '≥ 0.6 of the frame', ok: (v) => finite(v) && v >= 0.6 },
};
const judged = (m, step) => m.on.includes(pageOf(step)) && (!m.steps || m.steps.includes(step));
const shows = (m, step) => !m.steps || m.steps.includes(step);

export function order(only = null) {
  const all = [...ROUTE, ...SWEEPS].flatMap((l) => l.steps).concat(EXTRAS);
  return only ? all.filter((s) => only.includes(s)) : all;
}

const show = (v) => (v === undefined || v === null ? 'none' : typeof v === 'number' ? String(+v.toFixed(2)) : typeof v === 'object' ? JSON.stringify(v) : String(v));
const said = (k, r) => (k === 'workMs' ? `${show(r.workMs)} (budget ${show(r.workBudget)})` : show(r[k]));

function faults(step, rows) {
  if (!rows.length) return [`${step}: no row`];
  return rows.flatMap((r) => [
    ...(r.ok === false ? [`${step}: failed`] : []),
    ...Object.entries(MEASURES)
      .filter(([k, m]) => judged(m, step) && !m.ok(r[k], r))
      .map(([k]) => `${step}: ${k} ${said(k, r)}`),
  ]);
}

export function checklist(rows, { only = null } = {}) {
  const asked = (s) => !only || s === 'start' || only.includes(s); // (start runs first in every run, and records its rows)
  const legs = LEGS.map(({ leg, says, steps }) => {
    const run = steps.filter(asked);
    if (!run.length) return { leg, says, ok: null, why: 'not run' };
    const wrong = [...new Set(run.flatMap((s) => faults(s, rows.filter((r) => r.step === s))))];
    const bare = run.filter((s) => rows.some((r) => r.step === s && r.own === false)).map((s) => `${s}’s own checks not run`);
    const cut = steps.filter((s) => !asked(s)).map((s) => `${s} not run`);
    return { leg, says, ok: wrong.length === 0, why: [...wrong, ...bare, ...cut].join('; ') };
  });
  const ran = legs.filter((l) => l.ok !== null);
  return { legs, ok: ran.length > 0 && ran.every((l) => l.ok) };
}

export const missing = (known, names = order()) => names.filter((s) => !known.includes(s)).map((step) => ({ step, lane: LANES[step] ?? null }));

const OWN = ['arrival', 'nebula', 'portal', 'resume', 'mini', 'link', 'flat', 'terminal', 'weigh']; // (pages of their own)
const GOES_ON = ['ground', 'back']; // (on from the step before, wherever it left the page)
export function prepFor(step, { route = false } = {}) {
  if (!route || step === 'start' || OWN.includes(step) || GOES_ON.includes(step)) return null;
  return step === 'life' || step === 'fights' ? 'e10' : 'space';
}

export const nextOf = (nearest) => (finite(nearest) ? +(nearest / NEXT_SPEED).toFixed(1) : null);
export function rowOf(step, read, { map, frameMs, workBudget, ...more }) {
  return { step, page: pageOf(step), pops: read.pops.px, workMs: read.workMs, workBudget, map, frameMs, within9: read.around.count, nearest: read.around.nearest, next: nextOf(read.around.nearest), ...more };
}

const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
export async function runSteps(names, { steps, before, onRoute, record, fail, failed, errors, rows, stop = false }) {
  const ran = [];
  for (const name of names) {
    ran.push(name);
    const f0 = failed();
    const e0 = errors.length;
    const r0 = rows.length;
    let threw = false;
    try {
      await before(name);
      await steps[name]();
    } catch (e) {
      threw = true;
      fail(`${name}: ${firstLine(e)}`);
    }
    if (rows.length === r0) {
      if (pageOf(name) !== 'universe') rows.push({ step: name, page: pageOf(name), map: '—' });
      else if (!threw && (await onRoute().catch(() => false))) await record(name, undefined, {}, { judge: false }).catch((e) => fail(`${name}: its row: ${firstLine(e)}`));
    }
    const ok = failed() === f0;
    for (const r of rows.slice(r0)) Object.assign(r, { ok, errors: errors.length - e0 });
    if (threw && stop) return { ran, stopped: name };
  }
  return { ran, stopped: null };
}

export function rowLines(rows) {
  return rows.map((r) => {
    const cells = Object.entries(MEASURES)
      .filter(([, m]) => shows(m, r.step))
      .map(([k, m]) => `${k} ${!judged(m, r.step) ? '—' : k === 'workMs' ? `${show(r.workMs)}/${show(r.workBudget)}` : show(r[k])}`);
    return [r.step.padEnd(10), pageOf(r.step).padEnd(9), (r.ok === false ? 'FAIL' : 'ok').padEnd(5), ...cells].join(' ');
  });
}

export function checklistLines(out) {
  const state = (ok) => (ok === null ? 'not run' : ok ? 'ok' : 'FAIL');
  return [...out.legs.map((l) => `${l.leg.padEnd(11)} ${state(l.ok).padEnd(8)} ${l.says}${l.ok !== null && l.why ? `: ${l.why}` : ''}`), `checklist ${out.ok ? 'ok' : 'FAIL'}`];
}
