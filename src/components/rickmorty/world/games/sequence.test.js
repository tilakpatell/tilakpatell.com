import { describe, expect, it } from 'vitest';
import { TUNING, WORDS, hidden, litSets, memoryLength, memoryOrder, newSequence, runningOrder, sequenceNews, sequenceReadout, showLength, showing, stepSequence } from './sequence';

const ITEMS = ['set-ants', 'set-legs', 'set-sneezy', 'set-field', 'set-doors', 'set-bits', 'set-shmlo'];
const ORDER = ['set-sneezy', 'set-ants', 'set-bits', 'set-field', 'set-legs'];
const game = (o = {}) => newSequence({ items: ITEMS, order: ORDER, start: true, ...o });
// the countdown started, then presses, one a step (the stage steps them at no time): the last state and every event
const play = (g, ...ids) => {
  const seen = [];
  for (const id of ids) {
    g = stepSequence(g, id === 'start' ? { start: true } : { use: id }, 0);
    seen.push(...g.events);
  }
  return { g, seen };
};
const LABELS = { 'set-ants': 'Ants in my Eyes Johnson’s Electronics', 'set-sneezy': 'Mr. Sneezy', 'set-legs': 'Baby Legs and Regular Legs' };

describe('the sequence kind: the sets on in the running order, against the clock', () => {
  it('holds the countdown till the place says it’s ready, a start before then only saying so', () => {
    const held = game({ ready: false });
    expect(held).toMatchObject({ phase: 'idle', ready: false });
    // (the start pressed before the place's say-so: still idle, the clock untouched, and it says so)
    const waited = stepSequence(held, { start: true }, 0);
    expect(waited).toMatchObject({ phase: 'idle', ready: false, left: TUNING.s });
    expect(waited.events).toEqual([{ type: 'wait' }]);
    // (a set used then is early, as ever)
    expect(stepSequence(held, { use: 'set-sneezy' }, 0).events).toEqual([{ type: 'early', id: 'set-sneezy' }]);
    // (the say-so alone starts nothing, and is kept)
    const ready = stepSequence(held, { ready: true }, 5);
    expect(ready).toMatchObject({ phase: 'idle', ready: true, left: TUNING.s });
    expect(ready.events).toEqual([]);
    expect(stepSequence(ready, {}, 1)).toMatchObject({ phase: 'idle', ready: true });
    // (then the start runs it)
    const run = stepSequence(ready, { start: true }, 0);
    expect(run).toMatchObject({ phase: 'run' });
    expect(run.events).toEqual([{ type: 'start' }]);
    // (both in one step: it runs)
    expect(stepSequence(held, { ready: true, start: true }, 0)).toMatchObject({ phase: 'run', ready: true });
    // (a fresh game is held again, and a lost one takes nothing)
    expect(game({ ready: false }).ready).toBe(false);
    const lost = { ...held, phase: 'lost' };
    const after = stepSequence(lost, { ready: true, start: true }, 1);
    expect(after).toMatchObject({ phase: 'lost', ready: false });
    expect(after.events).toEqual([]);
  });

  it('waits, the clock still, till the countdown’s started, and a set used first only says to start it', () => {
    const g = game();
    expect(g).toMatchObject({ phase: 'idle', items: ITEMS, order: ORDER, on: 0, start: true, ready: true, left: TUNING.s, len: TUNING.s, last: null, told: false, events: [] });
    expect(stepSequence(g, {}, 5)).toMatchObject({ phase: 'idle', left: TUNING.s });
    const early = stepSequence(g, { use: 'set-sneezy' }, 0);
    expect(early).toMatchObject({ phase: 'idle', on: 0, last: null });
    // (the place says to start the countdown first: a set pressed early isn't a set that does nothing)
    expect(early.events).toEqual([{ type: 'early', id: 'set-sneezy' }]);
    const { g: run, seen } = play(g, 'start');
    expect(run).toMatchObject({ phase: 'run', on: 0 });
    expect(seen).toEqual([{ type: 'start' }]);
    // (started again while it runs: nothing)
    expect(play(run, 'start').seen).toEqual([]);
  });

  it('starts at the first set used, for a place with no start spot, and judges that set', () => {
    const right = play(game({ start: false }), 'set-sneezy');
    expect(right.g).toMatchObject({ phase: 'run', on: 1, last: 'on' });
    expect(right.seen).toEqual([{ type: 'start' }, { type: 'on', id: 'set-sneezy' }]);
    const wrong = play(game({ start: false }), 'set-legs');
    expect(wrong.g).toMatchObject({ phase: 'run', on: 0, last: 'dark' });
    expect(wrong.seen).toEqual([{ type: 'start' }, { type: 'dark', id: 'set-legs' }]);
    // (and a start spot pressed on a place without one: nothing)
    expect(play(game({ start: false }), 'start').g.phase).toBe('idle');
  });

  it('switches the sets on in order, and is won at the last', () => {
    const { g, seen } = play(game(), 'start', ...ORDER);
    expect(g).toMatchObject({ phase: 'won', on: ORDER.length });
    expect(seen).toEqual([{ type: 'start' }, ...ORDER.map((id) => ({ type: 'on', id })), { type: 'won' }]);
    // (no clock that step)
    expect(g.left).toBe(TUNING.s);
  });

  it('turns them all dark at a wrong set, back to the first, and the clock runs on', () => {
    const two = play(game(), 'start', 'set-sneezy', 'set-ants').g;
    const { g, seen } = play(two, 'set-field');
    expect(g).toMatchObject({ phase: 'run', on: 0, last: 'dark' });
    expect(seen).toEqual([{ type: 'dark', id: 'set-field' }]);
    expect(stepSequence(g, {}, 0.05).left).toBeCloseTo(TUNING.s - 0.05, 5);
    // (one of the two not dealt this run is as wrong)
    expect(play(two, 'set-doors').g).toMatchObject({ on: 0, last: 'dark' });
  });

  it('says dark at a wrong set before any is on, at no cost', () => {
    const { g, seen } = play(game(), 'start', 'set-shmlo');
    expect(g).toMatchObject({ phase: 'run', on: 0, last: 'dark', left: TUNING.s });
    expect(seen.at(-1)).toEqual({ type: 'dark', id: 'set-shmlo' });
  });

  it('costs nothing for a set already on, used again', () => {
    const two = play(game(), 'start', 'set-sneezy', 'set-ants').g;
    const { g, seen } = play(two, 'set-sneezy');
    expect(g).toMatchObject({ phase: 'run', on: 2, last: 'again', left: TUNING.s });
    expect(seen).toEqual([]);
  });

  it('ignores a use that isn’t one of the sets, and the clock runs on', () => {
    const run = play(game(), 'start', 'set-sneezy').g;
    const after = stepSequence(run, { use: 'cablebooth' }, 0.05);
    expect(after).toMatchObject({ on: 1, last: 'on' });
    expect(after.events).toEqual([]);
    expect(after.left).toBeCloseTo(TUNING.s - 0.05, 5);
  });

  it('is lost when the clock runs out, once', () => {
    let g = play(game(), 'start').g;
    const seen = [];
    for (let i = 0; i < Math.ceil(TUNING.s / 0.1) + 2; i++) {
      g = stepSequence(g, {}, 0.1);
      seen.push(...g.events);
    }
    expect(g).toMatchObject({ phase: 'lost', left: 0 });
    expect(seen).toEqual([{ type: 'lost', why: 'time' }]);
  });

  it('counts a long frame as a tenth of a second at most', () => {
    const g = stepSequence(play(game(), 'start').g, {}, 5);
    expect(g.left).toBeCloseTo(TUNING.s - 0.1, 5);
  });

  it('changes nothing once it’s over', () => {
    const won = { ...game(), phase: 'won' };
    expect(stepSequence(won, { use: 'set-sneezy' }, 1)).toEqual({ ...won, events: [] });
    const lost = { ...game(), phase: 'lost', left: 0 };
    expect(stepSequence(lost, { start: true }, 1)).toEqual({ ...lost, events: [] });
  });

  it('takes perks and, until the shop decides what they do here, reads none', () => {
    expect(game({ perks: { slow: 2 } })).toEqual(game());
  });

  it('deals a running order of distinct sets by the draw it’s given', () => {
    for (const r of [0, 0.5, 0.999999]) {
      const order = runningOrder(ITEMS, 5, () => r);
      expect(order).toHaveLength(5);
      expect(new Set(order).size).toBe(5);
      for (const id of order) expect(ITEMS).toContain(id);
    }
    expect(runningOrder(ITEMS, 5, () => 0)).not.toEqual(runningOrder(ITEMS, 5, () => 0.999999));
    // (the items it's dealt from left as they were)
    expect(ITEMS).toEqual(['set-ants', 'set-legs', 'set-sneezy', 'set-field', 'set-doors', 'set-bits', 'set-shmlo']);
  });

  it('tells the place what to say: the win till it’s kept, the loss once and not in a fade', () => {
    const won = { ...game(), phase: 'won' };
    expect(sequenceNews(won, { done: false, fading: false })).toBe('done');
    expect(sequenceNews(won, { done: true, fading: false })).toBe(null);
    const lost = { ...game(), phase: 'lost' };
    expect(sequenceNews(lost, { done: false, fading: false })).toBe('caught');
    expect(sequenceNews(lost, { done: false, fading: true })).toBe(null);
    expect(sequenceNews({ ...lost, told: true }, { done: false, fading: false })).toBe(null);
    expect(sequenceNews(game(), { done: false, fading: false })).toBe(null);
  });

  it('reads out the time left and the next set, and the dark after a wrong one', () => {
    const started = play(game(), 'start').g;
    expect(sequenceReadout(started, LABELS)).toEqual({ on: true, vitals: { value: 100, max: 100, low: false }, line: WORDS.next('Mr. Sneezy', 0, 5) });
    const one = play(started, 'set-sneezy').g;
    expect(sequenceReadout(one, LABELS).line).toBe(WORDS.next('Ants in my Eyes Johnson’s Electronics', 1, 5));
    expect(sequenceReadout(play(one, 'set-sneezy').g, LABELS).line).toBe(WORDS.again('Ants in my Eyes Johnson’s Electronics'));
    expect(sequenceReadout(play(one, 'set-legs').g, LABELS).line).toBe(WORDS.dark('Mr. Sneezy'));
    // (a set with no label is named by its id)
    expect(sequenceReadout(play(one, 'set-ants').g, LABELS).line).toBe(WORDS.next('set-bits', 2, 5));
    expect(sequenceReadout({ ...one, left: TUNING.s * 0.2 }, LABELS).vitals).toEqual({ value: 20, max: 100, low: true });
    expect(sequenceReadout(game(), LABELS)).toEqual({ on: false, vitals: null, line: '' });
    expect(sequenceReadout(null)).toEqual({ on: false, vitals: null, line: '' });
    expect(sequenceReadout(undefined)).toEqual({ on: false, vitals: null, line: '' });
  });

  it('lights the sets that are on, and every set once the task’s done', () => {
    expect(litSets(game(), false)).toEqual([]);
    expect(litSets(play(game(), 'start', 'set-sneezy', 'set-ants').g, false)).toEqual(['set-sneezy', 'set-ants']);
    expect(litSets(game(), true)).toEqual(ITEMS);
  });

  it('has its words, one sentence each', () => {
    // (a label of its own may have a stop in it, Mr. Sneezy's: these are the words')
    for (const line of [WORDS.next('Lil’ Bits', 2, 5), WORDS.dark('Lil’ Bits'), WORDS.again('Lil’ Bits')]) {
      expect(line).not.toMatch(/!/);
      expect(line.split(/[.?]\s/)).toHaveLength(1);
    }
  });
});

describe('a running order with no start spot', () => {
  const g = () => newSequence({ items: ['a', 'b', 'c'], order: ['b', 'c'], s: 30, start: false });
  it('shows its meter from the first: the whole clock, and the first to wind', () => {
    expect(sequenceReadout(g(), { b: 'The bee' })).toEqual({ on: true, vitals: { value: 100, max: 100, low: false }, line: WORDS.next('The bee', 0, 2) });
    // (with a start spot, nothing till the countdown's started, as before)
    expect(sequenceReadout(newSequence({ items: ['a', 'b'], order: ['b'], s: 30, start: true })).on).toBe(false);
  });

  it('says it in the place’s own words', () => {
    const words = { next: (l, on, n) => `${on}/${n} wound: ${l}`, dark: (l) => `jammed: ${l}`, again: (l) => `again: ${l}` };
    expect(sequenceReadout(g(), { b: 'The bee' }, words).line).toBe('0/2 wound: The bee');
    const dark = stepSequence(stepSequence(g(), { use: 'b' }), { use: 'a' });
    expect(sequenceReadout(dark, { b: 'The bee' }, words).line).toBe('jammed: The bee');
  });
});

describe('the sequence as a memory game (a replay’s: ../dimensions/stage.js)', () => {
  const items = ['a', 'b', 'c', 'd'];
  const mem = () => newSequence({ items, order: ['c', 'a', 'd'], s: 30, start: true, show: 0.8 });
  const start = (g) => stepSequence(g, { start: true }, 0);
  // (`s` seconds of frames a tenth of a second long, the most a frame counts for)
  const wait = (g, s) => {
    for (let i = 0; i < Math.round(s / 0.1); i++) g = stepSequence(g, {}, 0.1);
    return g;
  };

  it('is as it always was with no show: the next set named, and nothing hidden', () => {
    const g = start(newSequence({ items, order: ['c', 'a'], s: 30, start: true }));
    expect(showing(g)).toBe(null);
    expect(hidden(g)).toBe(false);
    expect(sequenceReadout(g, {}).line).toBe('0 of 2 on air: next, c');
  });

  it('shows its order a set at a time from the start, with the clock still, then hides it', () => {
    let g = start(mem());
    expect(showLength(g)).toBeCloseTo(3 * 0.8 + TUNING.gap);
    expect(showing(g)).toBe('c');
    expect(litSets(g, false)).toEqual(['c']);
    expect(sequenceReadout(g, { c: 'Camera C' }).line).toBe('Watch the order: 1 of 3, Camera C');
    g = wait(g, 0.8);
    expect(showing(g)).toBe('a');
    g = wait(g, 0.8);
    expect(showing(g)).toBe('d');
    expect(g.left).toBe(30); // (no clock while it shows)
    for (let i = 0; i < 20; i++) g = stepSequence(g, {}, 0.1);
    expect(showing(g)).toBe(null);
    expect(hidden(g)).toBe(true);
    expect(litSets(g, false)).toEqual([]);
    expect(g.left).toBeLessThan(30);
    expect(sequenceReadout(g, { c: 'Camera C' }).line).toBe(WORDS.hidden(0, 3));
    expect(sequenceReadout(g, { c: 'Camera C', a: 'Arch A', d: 'Door D' }).line).not.toMatch(/Camera|Arch|Door/);
  });

  it('takes no press while it shows, then plays as ever, a wrong one saying only to start again', () => {
    let g = start(mem());
    g = stepSequence(g, { use: 'c' }, 0);
    expect(g.on).toBe(0);
    expect(g.events).toEqual([{ type: 'watch', id: 'c' }]);
    g = wait(g, showLength(g) + 0.1);
    g = stepSequence(g, { use: 'c' }, 0);
    expect(g.on).toBe(1);
    g = stepSequence(g, { use: 'b' }, 0);
    expect(g.on).toBe(0);
    expect(sequenceReadout(g, {}).line).toBe(WORDS.darkHidden);
    for (const u of ['c', 'a', 'd']) g = stepSequence(g, { use: u }, 0);
    expect(g.phase).toBe('won');
  });

  it('grows a set a win, past the place’s sets (Heist-Con’s four booths too), up to TUNING.most', () => {
    expect(memoryLength({ need: 3, items: 5, wins: 0 })).toBe(3);
    expect(memoryLength({ need: 3, items: 5, wins: 1 })).toBe(4);
    expect(memoryLength({ need: 4, items: 4, wins: 2 })).toBe(6);
    expect(memoryLength({ need: 3, items: 5, wins: 9 })).toBe(TUNING.most);
    // (a place with more sets than the most keeps its own count as the cap)
    expect(memoryLength({ need: 3, items: 10, wins: 20 })).toBe(10);
  });
});

// a seeded draw, the same sequence each time it's made
const drawn = (seed) => {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
};

describe('a replay’s order', () => {
  const BOOTHS = ['skull', 'booth', 'cars', 'hire'];
  it('is the running order, draw for draw, while it fits the sets (every first run, and replays that fit)', () => {
    for (const seed of [1, 7, 42, 999])
      for (let n = 1; n <= BOOTHS.length; n++) expect(memoryOrder(BOOTHS, n, drawn(seed))).toEqual(runningOrder(BOOTHS, n, drawn(seed)));
  });

  it('past the sets, comes back to them, never one twice running, every one a set', () => {
    for (const seed of [1, 7, 42, 999]) {
      const o = memoryOrder(BOOTHS, TUNING.most, drawn(seed));
      expect(o).toHaveLength(TUNING.most);
      expect(o.slice(0, 4).sort()).toEqual([...BOOTHS].sort());
      for (let i = 1; i < o.length; i++) expect(o[i]).not.toBe(o[i - 1]);
      for (const id of o) expect(BOOTHS).toContain(id);
    }
  });

  it('lets a set already on off free in an order with no repeats, as ever', () => {
    let g = newSequence({ items: BOOTHS, order: ['cars', 'skull', 'hire'], s: 30, start: false });
    for (const u of ['cars', 'skull', 'cars']) g = stepSequence(g, { use: u }, 0);
    expect([g.on, g.last]).toEqual([2, 'again']);
  });

  it('in an order whose sets come again, lets off only the set just used: any other wrong one goes dark', () => {
    const order = ['cars', 'skull', 'hire', 'booth', 'cars', 'hire'];
    let g = newSequence({ items: BOOTHS, order, s: 30, start: false });
    for (const u of ['cars', 'skull', 'hire']) g = stepSequence(g, { use: u }, 0);
    // (the booth just lifted, pressed again: nothing lost)
    g = stepSequence(g, { use: 'hire' }, 0);
    expect([g.on, g.last]).toEqual([3, 'again']);
    // (one lifted before but not the last: wrong, and all dark)
    g = stepSequence(g, { use: 'cars' }, 0);
    expect([g.on, g.last]).toEqual([0, 'dark']);
    // (and the whole order played right is a win, its repeats and all)
    for (const u of order) g = stepSequence(g, { use: u }, 0);
    expect(g.phase).toBe('won');
  });
});
