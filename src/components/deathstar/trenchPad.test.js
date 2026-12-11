import { describe, expect, it } from 'vitest';
import { createTrenchPad } from './trenchPad';
import { newRun, stepRun } from './trench';

describe('the trench controller', () => {
  it('steers and fires while held, but fires a torpedo and switches the computer only on presses', () => {
    const sample = createTrenchPad();
    sample({ lx: 0, ly: 0 }, true);
    const reading = sample({ lx: 0.5, ly: -0.5, rt: true, a: true, x: true }, true);
    expect(reading).toMatchObject({ x: 0.5, y: 0.5, fire: true, torpedo: true, computer: true });
    const g = newRun({ seed: 1 });
    g.pad = reading;
    stepRun(g, 0.1);
    expect(g.tx).toBeGreaterThan(0);
    expect(g.ty).toBeGreaterThan(1.9);
    expect(g.lasers.length).toBeGreaterThan(0);
    expect(sample({ lx: 0.5, ly: -0.5, rt: true, a: true, x: true }, true)).toMatchObject({ fire: true, torpedo: false, computer: false });
  });

  it('keeps controls neutral until released after a panel or loss of focus', () => {
    const sample = createTrenchPad();
    const held = { lx: 0.8, ly: 0, rt: true, a: true, start: true };
    sample(held, false);
    expect(sample(held, true)).toMatchObject({ x: 0, fire: false, torpedo: false, pause: false });
    sample({ lx: 0, ly: 0 }, true);
    expect(sample(held, true)).toMatchObject({ x: 0.8, fire: true, torpedo: true, pause: true });
  });

  it('uses the cross when the left stick is at rest and clears on disconnect', () => {
    const sample = createTrenchPad();
    sample({}, true);
    expect(sample({ left: true, up: true }, true)).toMatchObject({ x: -1, y: 1 });
    expect(sample(null, true)).toMatchObject({ x: 0, y: 0, fire: false });
  });
});
