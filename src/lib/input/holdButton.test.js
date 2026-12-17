import { describe, expect, it } from 'vitest';
import { GATE_HOLD, createHoldButton, holdStep } from './holdButton';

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
