import { describe, expect, it } from 'vitest';
import { GATE_HOLD, createHoldButton, holdOf, holdProgress, holdStep } from './holdButton';

// a clock the test moves by hand
function clock() {
  let t = 0;
  let next = 1;
  const due = new Map();
  return {
    now: () => t,
    setTimeout: (fn, ms) => (due.set(next, { fn, at: t + ms }), next++),
    clearTimeout: (id) => due.delete(id),
    go(ms) {
      t += ms;
      for (const [id, d] of [...due]) if (d.at <= t) (due.delete(id), d.fn());
    },
  };
}

describe('a button held to act, on a clock (a key)', () => {
  it('says hold once it has been held GATE_HOLD, and nothing on its release', () => {
    const c = clock();
    const said = [];
    const b = createHoldButton(GATE_HOLD, (w) => said.push(w), c);
    b.down(c.now());
    c.go(GATE_HOLD * 1000 - 1);
    expect(said).toEqual([]);
    c.go(2);
    expect(said).toEqual(['hold']);
    b.up(c.now());
    expect(said).toEqual(['hold']);
  });

  it('says tap on a release before it, and a key’s repeats are the one press', () => {
    const c = clock();
    const said = [];
    const b = createHoldButton(GATE_HOLD, (w) => said.push(w), c);
    b.down(0);
    b.down(10);
    c.go(100);
    b.up(c.now());
    expect(said).toEqual(['tap']);
  });

  it('takes a late release after a long frame for the hold, and cancel says nothing', () => {
    const c = clock();
    const said = [];
    const b = createHoldButton(GATE_HOLD, (w) => said.push(w), c);
    b.down(0);
    b.up(GATE_HOLD * 1000 + 5); // (its timer never ran: the page was held up)
    expect(said).toEqual(['hold']);
    b.down(c.now());
    b.cancel();
    c.go(5000);
    expect(said).toEqual(['hold']);
  });
});

describe('a button held to act, a frame at a time (a pad)', () => {
  it('says tap on an early release and hold once, as it is reached', () => {
    const mem = { t: 0, held: false };
    expect(holdStep(mem, true, 0.1, GATE_HOLD)).toBe(null);
    expect(holdStep(mem, false, 0.016, GATE_HOLD)).toBe('tap');
    const says = [];
    for (let i = 0; i < 60; i++) says.push(holdStep(mem, true, 0.016, GATE_HOLD));
    expect(says.filter(Boolean)).toEqual(['hold']);
    expect(holdStep(mem, false, 0.016, GATE_HOLD)).toBe(null);
  });
});

describe('how far a hold has come, 0 to 1 (the hold’s ring: the kit draws it)', () => {
  it('a key’s grows on its clock from its press to the hold, then stays 1 till let go', () => {
    const c = clock();
    const b = createHoldButton(GATE_HOLD, () => {}, c);
    expect(b.progress(c.now())).toBe(0);
    b.down(c.now());
    c.go(GATE_HOLD * 500);
    expect(b.progress(c.now())).toBeCloseTo(0.5, 5);
    c.go(GATE_HOLD * 1000);
    expect(b.progress(c.now())).toBe(1);
    b.up(c.now());
    expect(b.progress(c.now())).toBe(0);
  });
  it('a pad’s is its frames’ time over the hold, at most 1', () => {
    const mem = { t: 0, held: false };
    expect(holdProgress(mem, GATE_HOLD)).toBe(0);
    holdStep(mem, true, GATE_HOLD / 4, GATE_HOLD);
    expect(holdProgress(mem, GATE_HOLD)).toBeCloseTo(0.25, 5);
    holdStep(mem, true, GATE_HOLD, GATE_HOLD);
    expect(holdProgress(mem, GATE_HOLD)).toBe(1);
    holdStep(mem, false, 0.016, GATE_HOLD);
    expect(holdProgress(mem, GATE_HOLD)).toBe(0);
  });
  it('the length is the table’s `held`, by the hand: the gate home 0.6 s either hand, the jettison by keys alone', () => {
    expect(holdOf('flight', 'home', 'keys')).toBe(GATE_HOLD);
    expect(holdOf('flight', 'home', 'pad')).toBe(GATE_HOLD);
    expect(holdOf('flight', 'jettison', 'keys')).toBe(GATE_HOLD);
    expect(holdOf('flight', 'jettison', 'pad')).toBeNull();
    expect(holdOf('flight', 'fire', 'keys')).toBeNull();
    expect(holdOf('menu', 'out', 'keys')).toBe(0.5);
    expect(holdOf('foot', 'vent', 'pad')).toBe(0.35);
  });
});
