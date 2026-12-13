import { expect, it } from 'vitest';
import { createExitHold } from './exitHold';

const neutral = { index: 0, l3: false, r3: false };
const chord = { ...neutral, l3: true, r3: true };

it('fires once after both sticks have been clicked together for a full second', () => {
  const hold = createExitHold();
  hold(neutral, 0);
  hold({ ...neutral, l3: true }, 200);
  expect([300, 650, 1000, 1299, 1300, 1450].map(t => hold(chord, t))).toEqual([false, false, false, false, true, false]);
});

it('discards a hold across release, disconnect, focus loss, a different pad or a suspended tab', () => {
  for (const interruption of [null, neutral, { ...chord, index: 1 }]) {
    const hold = createExitHold();
    hold(neutral, 0);
    hold(chord, 100);
    hold(chord, 500);
    hold(interruption, 750);
    expect([900, 1100].map(t => hold(chord, t))).toEqual([false, false]);
  }
  const hold = createExitHold();
  hold(neutral, 0);
  hold(chord, 100);
  expect([2000, 2300, 2700, 3000].map(t => hold(chord, t))).toEqual([false, false, false, false]);
});

it('ignores a chord held on entry until both sticks are released', () => {
  const hold = createExitHold();
  expect([0, 400, 800, 1200].map(t => hold(chord, t))).toEqual([false, false, false, false]);
  hold({ ...chord, l3: false }, 1300);
  expect([1400, 1800, 2200, 2400].map(t => hold(chord, t))).toEqual([false, false, false, false]);
  hold(neutral, 2500);
  expect([2600, 3000, 3400, 3600].map(t => hold(chord, t))).toEqual([false, false, false, true]);
});
