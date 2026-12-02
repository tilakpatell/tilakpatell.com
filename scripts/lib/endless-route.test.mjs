import { describe, expect, it } from 'vitest';
import { SHIP } from '../../src/components/universe/ship';
import { EXTRAS, LANES, MEASURES, NEXT_SPEED, ROUTE, SWEEPS, checklist, checklistLines, missing, nextOf, order, pageOf, prepFor, rowLines, rowOf, runSteps } from './endless-route.mjs';

const nebula = { parallax: { predicted: 140, measured: 133 }, roll: { stars: 30.4, cloud: 29.1 }, inside: 0.82 };
const row = (step, more = {}) => {
  if (pageOf(step) !== 'universe') return { step, ok: true, errors: 0, ...more };
  return { step, ok: true, pops: 0, workMs: 0.6, workBudget: 1.5, errors: 0, map: 'ok', frameMs: 900, within9: 5, nearest: 2000, next: 6.7, ...(step === 'nebula' ? nebula : {}), ...more };
};
const all = () => order().map((s) => row(s));
const leg = (out, name) => out.legs.find((l) => l.leg === name);

describe('the spec’s route', () => {
  it('is the nine legs in the spec’s order, then every thing and event', () => {
    expect(ROUTE.map((r) => r.leg)).toEqual(['arrival', 'rim', 'boundary', 'system', 'nebula', 'gargantuan', 'climb', 'land', 'return']);
    expect(SWEEPS.map((r) => r.leg)).toEqual(['things', 'events']);
    expect(SWEEPS.map((r) => r.steps)).toEqual([['kinds'], ['events']]);
    for (const r of [...ROUTE, ...SWEEPS]) expect(r.steps.length, r.leg).toBeGreaterThan(0);
    expect(order().slice(0, 2)).toEqual(['start', 'arrival']);
    expect(order(['map', 'start'])).toEqual(['start', 'map']);
    expect(new Set(order()).size).toBe(order().length);
    expect(order()).not.toContain('weigh');
    expect(EXTRAS.slice(0, 2)).toEqual(['portal', 'resume']);
  });
  it('passes a clean run, and says which leg failed and why', () => {
    expect(checklist(all()).ok).toBe(true);
    const missingNebula = all().filter((r) => r.step !== 'nebula');
    expect(leg(checklist(missingNebula), 'nebula')).toMatchObject({ ok: false, why: expect.stringContaining('nebula') });
    expect(checklist(missingNebula).ok).toBe(false);
    const popped = all().map((r) => (r.step === 'boundary' ? { ...r, pops: 6 } : r));
    expect(leg(checklist(popped), 'boundary').why).toMatch(/pops/);
    const lost = all().map((r) => (r.step === 'climb' ? { ...r, map: 'FAIL' } : r));
    expect(checklist(lost).ok).toBe(false);
    const sparse = all().map((r) => (r.step === 'system' ? { ...r, nearest: 6500 } : r));
    expect(leg(checklist(sparse), 'system').ok).toBe(false);
    const slow = all().map((r) => (r.step === 'old-rim' ? { ...r, workMs: 2.1 } : r));
    expect(leg(checklist(slow), 'rim').why).toMatch(/workMs 2\.1 \(budget 1\.5\)/);
    const untimed = all().map((r) => (r.step === 'climb' ? { ...r, frameMs: undefined } : r));
    expect(leg(checklist(untimed), 'climb').why).toMatch(/frameMs/);
    const flat = all().map((r) => (r.step === 'nebula' ? { ...r, parallax: { predicted: 140, measured: 60 } } : r));
    expect(leg(checklist(flat), 'nebula').why).toMatch(/parallax/);
    const extra = all().map((r) => (r.step === 'home' ? { ...r, errors: 1 } : r));
    expect(leg(checklist(extra), 'extras')).toMatchObject({ ok: false, why: expect.stringContaining('home') });
  });
  it('tells a step cut by --only from a missing one', () => {
    const only = order().filter((s) => s !== 'nebula');
    const cut = checklist(all().filter((r) => r.step !== 'nebula'), { only });
    expect(leg(cut, 'nebula')).toMatchObject({ ok: null, why: 'not run' });
    expect(cut.ok).toBe(true);
    const short = ['start', 'old-rim', 'boundary'];
    const run = checklist(short.map((s) => row(s)), { only: short });
    expect(run.ok).toBe(true);
    expect(run.legs.filter((l) => l.ok === true).map((l) => l.leg)).toEqual(['arrival', 'rim', 'boundary']);
    expect(leg(run, 'arrival')).toMatchObject({ ok: true, why: expect.stringContaining('arrival not run') });
    expect(leg(run, 'climb')).toMatchObject({ ok: null, why: 'not run' });
    expect(checklist(short.slice(1).map((s) => row(s)), { only: short }).ok).toBe(false); // (start was asked for and has no row)
    expect(checklist([], { only: [] }).ok).toBe(false); // (nothing ran)
  });
  it('judges start’s rows whatever --only names: it runs first in every run, and records them', () => {
    const far = checklist([row('start', { nearest: 7000 }), row('old-rim')], { only: ['old-rim'] });
    expect(leg(far, 'arrival')).toMatchObject({ ok: false, why: 'start: nearest 7000; arrival not run' });
    expect(far.ok).toBe(false);
    expect(leg(checklist([row('start'), row('old-rim')], { only: ['old-rim'] }), 'arrival')).toMatchObject({ ok: true, why: 'arrival not run' });
    expect(leg(checklist([row('old-rim')], { only: ['old-rim'] }), 'arrival')).toMatchObject({ ok: false, why: 'start: no row; arrival not run' });
  });
  it('names start’s own checks not run where --only didn’t name it: its row is lane 2’s alone', () => {
    // (startArrival skipped, `own: false`: no line, crossing, Tempest or phone judged, only the row step('start') read)
    const bare = checklist([row('start', { own: false }), row('old-rim')], { only: ['old-rim'] });
    expect(leg(bare, 'arrival')).toMatchObject({ ok: true, why: 'start’s own checks not run; arrival not run' });
    expect(bare.ok).toBe(true); // (named, as a step --only cut is, and not failed for it)
    expect(checklistLines(bare)[0]).toMatch(/^arrival\s+ok\s+starts at the arrival: start’s own checks not run; arrival not run$/);
    const far = checklist([row('start', { own: false, nearest: 7000 }), row('old-rim')], { only: ['old-rim'] });
    expect(leg(far, 'arrival')).toMatchObject({ ok: false, why: 'start: nearest 7000; start’s own checks not run; arrival not run' });
    // (asked for, its own checks ran: its rows say nothing of it)
    expect(leg(checklist([row('start'), row('start'), row('old-rim')], { only: ['start', 'old-rim'] }), 'arrival')).toMatchObject({ ok: true, why: 'arrival not run' });
  });
  it('judges a step only on what its page can carry', () => {
    expect(['dive', 'ground', 'mini', 'flat', 'terminal'].map(pageOf)).toEqual(['fly', 'fly', 'flat', 'flat', 'terminal']);
    expect(pageOf('back')).toBe('universe');
    const ground = all().map((r) => (r.step === 'ground' ? { step: 'ground', ok: true, errors: 0 } : r));
    expect(leg(checklist(ground), 'land').ok).toBe(true);
    const broke = all().map((r) => (r.step === 'ground' ? { ...r, errors: 2 } : r));
    expect(leg(checklist(broke), 'land').why).toMatch(/ground.*errors/);
    expect(MEASURES.pops.on).toEqual(['universe']);
    expect(MEASURES.errors.on).toEqual(['universe', 'fly', 'flat', 'terminal']);
  });
  it('names a bound for every measure, and the time to the next place at the pulse drive', () => {
    for (const m of ['errors', 'pops', 'workMs', 'map', 'frameMs', 'within9', 'nearest', 'next', 'parallax', 'roll', 'inside']) expect(MEASURES[m], m).toBeDefined();
    expect(MEASURES.takeMs).toBeUndefined(); // (the Expanse's time taking sectors in: 0 on every row, judged by nothing)
    expect(NEXT_SPEED).toBe(SHIP.pulse);
  });
  it('judges every row of a step that recorded more than one, and a step that failed as it ran', () => {
    const twice = [...all(), row('start', { nearest: 7000 })];
    expect(leg(checklist(twice), 'arrival')).toMatchObject({ ok: false, why: expect.stringContaining('nearest') });
    const failed = all().map((r) => (r.step === 'dock' ? { ...r, ok: false } : r));
    expect(leg(checklist(failed), 'extras').why).toMatch(/dock: failed/);
    const nebulaOnly = all().map((r) => (r.step === 'system' ? { ...r, parallax: { predicted: 0, measured: 0 } } : r));
    expect(checklist(nebulaOnly).ok).toBe(true); // (lane 1's measures are the nebula step's alone)
  });
  it('judges the Expanse’s whole update, the median over the frames a row times, against its budget', () => {
    // (the plan's bound, universe/budget.js's expanseMs, on lane 2's workMs)
    const busy = all().map((r) => (r.step === 'old-rim' ? { ...r, workMs: 26.5 } : r));
    expect(leg(checklist(busy), 'rim')).toMatchObject({ ok: false, why: 'old-rim: workMs 26.5 (budget 1.5)' });
    const unworked = all().map((r) => (r.step === 'old-rim' ? { ...r, workMs: undefined } : r));
    expect(leg(checklist(unworked), 'rim').why).toMatch(/workMs none/);
  });
  it('judges the far layer’s pops on every step on the universe’s page, life and events too', () => {
    // (a wormhole's throw is the visitor's; life's teleports are red the same at 4f88ff3b6, and named so)
    expect(MEASURES.pops.skip).toBeUndefined();
    const thrown = all().map((r) => (r.step === 'life' ? { ...r, pops: 117.51 } : r.step === 'events' ? { ...r, pops: 118 } : r));
    expect(checklist(thrown).ok).toBe(false);
    expect(leg(checklist(thrown), 'events').why).toBe('events: pops 118');
    expect(leg(checklist(thrown), 'extras').why).toBe('life: pops 117.51');
    const flown = all().map((r) => (r.step === 'kinds' ? { ...r, pops: 6 } : r));
    expect(leg(checklist(flown), 'things').why).toMatch(/kinds: pops 6/);
  });
});

describe('a step the check doesn’t know', () => {
  it('is named with the lane whose plan owns it, before the run', () => {
    expect(missing(order())).toEqual([]);
    expect(missing(order().filter((s) => s !== 'nebula'))).toEqual([{ step: 'nebula', lane: '1' }]);
    expect(missing([...order(), 'weigh'], ['weigh', 'wormhole'])).toEqual([{ step: 'wormhole', lane: null }]);
    for (const s of [...order(), 'weigh']) expect(LANES[s], s).toBeDefined();
  });
});

describe('between the route’s steps', () => {
  it('brings its page back into space before a step on it, and the ship back to E:1,0 before life and fights', () => {
    expect(['old-rim', 'boundary', 'system', 'gargantuan', 'climb', 'dive', 'kinds', 'events', 'home', 'act', 'travel', 'dock', 'pick', 'gas', 'map'].map((s) => prepFor(s, { route: true }))).toEqual(Array(15).fill('space'));
    expect(['life', 'fights'].map((s) => prepFor(s, { route: true }))).toEqual(['e10', 'e10']);
    // (the first step, the steps on pages of their own, and the two that go on from the step before)
    for (const s of ['start', 'arrival', 'nebula', 'portal', 'resume', 'mini', 'link', 'flat', 'terminal', 'weigh', 'ground', 'back']) expect(prepFor(s, { route: true }), s).toBe(null);
    expect(prepFor('life')).toBe(null); // (without --route, the script's own order as it was)
  });
});

describe('a row from lane 2’s read', () => {
  const read = { pops: { count: 1, px: 2.5 }, workMs: 0.8, around: { count: 6, nearest: 1498.2 }, calls: 81 };
  it('carries the checklist’s measures, and the time to the next place at the pulse drive', () => {
    expect(rowOf('start', read, { map: 'ok', frameMs: 912.4, workBudget: 1.5 })).toEqual({ step: 'start', page: 'universe', pops: 2.5, workMs: 0.8, workBudget: 1.5, map: 'ok', frameMs: 912.4, within9: 6, nearest: 1498.2, next: 5 });
    expect(rowOf('nebula', read, { map: 'ok', frameMs: 1, workBudget: 1, inside: 0.9 }).inside).toBe(0.9);
    expect(nextOf(1498.2)).toBe(5);
    expect(nextOf(4000)).toBe(13.3);
    expect(nextOf(Infinity)).toBe(null);
  });
});

// a run of fake steps: each says what it did through the runner's own helpers
function harness({ onRoute = true, stop = false } = {}) {
  const h = { failed: 0, said: [], rows: [], errors: [], recorded: [], judged: [], before: [] };
  h.deps = {
    rows: h.rows,
    errors: h.errors,
    stop,
    fail: (what) => (h.failed++, h.said.push(what)),
    failed: () => h.failed,
    before: async (name) => h.before.push(name),
    onRoute: async () => onRoute,
    record: async (name, p, more, { judge = true } = {}) => (h.recorded.push(name), h.judged.push(judge), h.rows.push({ step: name, page: 'universe', map: 'ok' })),
  };
  return h;
}

describe('the runner', () => {
  it('runs each step after its preparation, and gives every row the step’s ok and errors', async () => {
    const h = harness();
    const steps = {
      start: async () => h.rows.push({ step: 'start', page: 'universe' }, { step: 'start', page: 'universe' }),
      kinds: async () => {},
      events: async () => (h.errors.push('boom'), h.deps.fail('events: never came')),
      dive: async () => {},
    };
    const out = await runSteps(['start', 'kinds', 'events', 'dive'], { ...h.deps, steps });
    expect(out).toEqual({ ran: ['start', 'kinds', 'events', 'dive'], stopped: null });
    expect(h.before).toEqual(['start', 'kinds', 'events', 'dive']);
    expect(h.recorded).toEqual(['kinds', 'events']); // (start recorded its own, and dive's page is the flight's)
    // (its own rows judged by the checklist alone: lane 2's on-the-spot rule is step()'s, so a run without --route exits as it did)
    expect(h.judged).toEqual([false, false]);
    expect(h.rows.map((r) => [r.step, r.ok, r.errors])).toEqual([['start', true, 0], ['start', true, 0], ['kinds', true, 0], ['events', false, 1], ['dive', true, 0]]);
    expect(h.rows.at(-1)).toMatchObject({ page: 'fly', map: '—' });
  });
  it('records nothing for a step on a page of its own that left none, so the checklist says so', async () => {
    const h = harness({ onRoute: false });
    await runSteps(['portal', 'mini'], { ...h.deps, steps: { portal: async () => h.deps.fail('portal: never came'), mini: async () => {} } });
    expect(h.recorded).toEqual([]);
    expect(h.rows).toEqual([{ step: 'mini', page: 'flat', map: '—', ok: true, errors: 0 }]);
    expect(leg(checklist(h.rows, { only: ['portal', 'mini'] }), 'extras').why).toMatch(/portal: no row/);
  });
  it('fails a step that throws, and goes on, or stops there when asked', async () => {
    const steps = { life: async () => Promise.reject(new Error('held is undefined\n  at life')), fights: async () => {} };
    const h = harness();
    expect(await runSteps(['life', 'fights'], { ...h.deps, steps })).toEqual({ ran: ['life', 'fights'], stopped: null });
    expect(h.said).toEqual(['life: held is undefined']);
    expect(h.recorded).toEqual(['fights']); // (nothing read off a page a step threw on)
    const s = harness({ stop: true });
    expect(await runSteps(['life', 'fights'], { ...s.deps, steps })).toEqual({ ran: ['life'], stopped: 'life' });
  });
  it('fails a preparation that throws as the step’s own', async () => {
    const h = harness();
    h.deps.before = async () => Promise.reject(new Error('the map never came back up'));
    await runSteps(['old-rim'], { ...h.deps, steps: { 'old-rim': async () => h.said.push('ran') } });
    expect(h.said).toEqual(['old-rim: the map never came back up']);
  });
});

describe('the tables', () => {
  it('prints every row, with — where its page carries no measure', () => {
    const lines = rowLines([row('start'), row('ground'), row('nebula')]);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^start\s+universe\s+ok\s+errors 0 pops 0 workMs 0\.6\/1\.5 map ok .*nearest 2000 .*next 6\.7/);
    expect(lines[0]).not.toMatch(/parallax/);
    expect(lines[1]).toMatch(/^ground\s+fly\s+ok\s+errors 0 pops — /);
    expect(lines[2]).toMatch(/parallax \{"predicted":140,"measured":133\} roll .* inside 0\.82/);
    expect(rowLines([{ ...row('climb'), ok: false, frameMs: undefined }])[0]).toMatch(/FAIL .*frameMs none/);
    expect(rowLines([row('life', { pops: 117.51 })])[0]).toMatch(/^life\s+universe\s+ok\s+errors 0 pops 117\.51 workMs/);
  });
  it('prints the checklist leg by leg, in the spec’s words, then whether it passed', () => {
    const lines = checklistLines(checklist(['start', 'old-rim'].map((s) => row(s)), { only: ['start', 'old-rim'] }));
    expect(lines[0]).toMatch(/^arrival\s+ok\s+starts at the arrival: arrival not run$/);
    expect(lines[1]).toMatch(/^rim\s+ok\s+crosses the old rim$/);
    expect(lines[2]).toMatch(/^boundary\s+not run\s+crosses a sector boundary$/);
    expect(lines.at(-1)).toBe('checklist ok');
    expect(checklistLines(checklist([], { only: [] })).at(-1)).toBe('checklist FAIL');
  });
});
