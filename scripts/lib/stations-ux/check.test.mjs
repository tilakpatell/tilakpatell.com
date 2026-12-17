import { describe, expect, it } from 'vitest';
import { BUDGETS, JOURNEYS, PENDING, check, kindOf } from './check.mjs';

const pic = (state, census, more = {}) => ({ surface: state.includes('room') ? 'home-inside' : 'home-approach', state, size: '1920x1080', hands: 'keys', census: { cover: 0.01, words: 5, smallestPx: 13, ...census }, controls: [], ...more });

describe('kindOf', () => {
  it('reads which budget a state is held to, by its name', () => {
    expect(kindOf({ state: 'home-start' })).toBe('start');
    expect(kindOf({ state: 'terminal-parked' })).toBe('parked');
    expect(kindOf({ state: 'terminal-parked-bare' })).toBe(null);
    expect(kindOf({ state: 'resume-room-hall' })).toBe('foot');
    expect(kindOf({ state: 'home-card', sheet: { controls: 3, reached: 3 } })).toBe('sheet');
    expect(kindOf({ state: 'home-way-asked' })).toBe(null);
  });
});

describe('check', () => {
  it('holds the design’s budgets at 1,920 × 1,080 by the keys (comment 7800143205, section 3)', () => {
    expect(BUDGETS.parked).toMatchObject({ cover: 0.05, words: 20, controls: 4 });
    expect(BUDGETS.foot).toMatchObject({ cover: 0.03, words: 12, controls: 3, minPx: 12 });
    expect(JOURNEYS.map((j) => j.id)).toEqual(['parked-to-foot', 'foot-to-page', 'page-to-flying', 'start-to-page']);
  });

  it('passes a state within its budget and fails one over it, with the rule and the numbers', () => {
    const ok = pic('home-parked', { cover: 0.04, words: 18 });
    const over = pic('experience-parked', { cover: 0.188, words: 149 }, { controls: Array.from({ length: 26 }, () => ({})) });
    const r = check({ pictures: [ok, over], journeys: [] }, { pending: [] });
    expect(r.failures.map((f) => f.rule)).toEqual(['parked-cover', 'parked-words', 'parked-controls']);
    expect(r.failures[0]).toMatchObject({ state: 'experience-parked', value: 0.188, most: 0.05 });
  });

  it('holds a rule still pending as pending, not failed, till its piece lands', () => {
    const over = pic('home-room-hall', { cover: 0.184, words: 283 });
    const r = check({ pictures: [over], journeys: [] }, { pending: ['foot-cover', 'foot-words'] });
    expect(r.failures).toEqual([]);
    expect(r.pending.map((f) => f.rule)).toEqual(['foot-cover', 'foot-words']);
  });

  it('says a pending rule that now passes everywhere, for it to come off the list', () => {
    const r = check({ pictures: [pic('home-room-hall', { cover: 0.02, words: 10 })], journeys: [] }, { pending: ['foot-cover'] });
    expect(r.cleared).toEqual(['foot-cover']);
  });

  it('fails a sheet not every control of which the keys reach', () => {
    const r = check({ pictures: [pic('home-todo', {}, { sheet: { by: 'keys', controls: 4, reached: 1 } })], journeys: [] }, { pending: [] });
    expect(r.failures.map((f) => f.rule)).toEqual(['sheet-keys']);
  });

  it('counts a journey’s presses against its budget, by its name', () => {
    const j = { name: 'home: parked to on foot', inputs: 2, keys: ['E', 'E'], secs: 575 };
    const r = check({ pictures: [], journeys: [j] }, { pending: [] });
    expect(r.failures).toEqual([expect.objectContaining({ rule: 'journey-parked-to-foot-presses', value: 2, most: 1 })]);
  });

  it('checks only the pictures at the design’s size and hands', () => {
    const r = check({ pictures: [{ ...pic('home-parked', { cover: 0.5 }), size: '1180x820t', hands: 'touch' }], journeys: [] }, { pending: [] });
    expect(r.failures).toEqual([]);
    expect(r.checked).toBe(0);
  });

  it('holds the start to the owner’s rule: one prompt, Home named, and nothing named at the frame’s edge (7800880413)', () => {
    const label = (text, box) => ({ where: 'universe-label', text, runs: [], box });
    const prompt = (text) => ({ where: 'universe-prompt', text, runs: [{ kbd: true, text: 'E' }], box: [900, 920, 120, 30] });
    const good = pic('home-start', {}, { said: [label('Home', [800, 400, 60, 28]), prompt('E Land · Home')] });
    expect(check({ pictures: [good], journeys: [] }, { pending: [] }).failures).toEqual([]);
    const bad = pic('home-start', {}, { said: [label('Earth', [1890, 300, 54, 28]), label('Contact', [4, 500, 60, 28]), prompt('E Land · Home'), prompt('J Areneris')] });
    expect(check({ pictures: [bad], journeys: [] }, { pending: [] }).failures.map((f) => [f.rule, f.value])).toEqual([
      ['start-edge-names', 2],
      ['start-home-named', 0],
      ['start-prompts', 2],
    ]);
  });

  it('holds the first frame on foot to one prompt and the foot’s budgets (J8), and boarding to a place to stand (J13)', () => {
    expect(kindOf({ state: 'home-arrived' })).toBe('arrived');
    const prompt = (text) => ({ where: 'universe-prompt', text, runs: [{ kbd: true, text: 'E' }], box: [900, 920, 120, 30] });
    const ok = pic('home-arrived', { cover: 0.02, words: 9 }, { said: [prompt('E Board')] });
    expect(check({ pictures: [ok], journeys: [], absent: [] }, { pending: [] }).failures).toEqual([]);
    const two = pic('experience-arrived', { cover: 0.028, words: 42 }, { said: [prompt('E Board'), prompt('R Open the page')] });
    expect(check({ pictures: [two], journeys: [] }, { pending: [] }).failures.map((f) => f.rule)).toEqual(['arrived-prompts', 'arrived-words']);
    const none = { surface: 'home-inside', state: 'projects-by-the-ship', size: '1920x1080', hands: 'keys', why: 'the dock says no place to board from' };
    expect(check({ pictures: [], journeys: [], absent: [none] }, { pending: [] }).failures).toEqual([{ rule: 'foot-board', state: 'projects-by-the-ship', value: 0, most: 1, why: none.why }]);
    // (absent at another size or by other hands is that run's, not the gate's)
    expect(check({ pictures: [], journeys: [], absent: [{ ...none, size: '1180x820t' }] }, { pending: [] }).failures).toEqual([]);
  });

  it('keeps today’s list of what is over, which only shrinks', () => {
    expect(PENDING.length).toBeLessThanOrEqual(12);
    for (const p of PENDING) expect(p).toMatch(/^(start|parked|foot|sheet|journey)-/);
  });
});
