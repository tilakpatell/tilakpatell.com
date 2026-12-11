import { describe, expect, it } from 'vitest';
import { createCurvePad } from './pad';

describe('Curve controller ownership', () => {
  it('takes a new press only once and maps the Curve actions', () => {
    const sample = createCurvePad();
    sample({ index: 0 }, false);
    const now = { index: 0, x: true, up: true, down: true, start: true };
    expect(sample(now, false).presses).toEqual({ land: true, picker: true, home: true, menu: true });
    expect(sample(now, false).presses).toEqual({});
  });

  it('suppresses held buttons and sticks across a panel until released', () => {
    const sample = createCurvePad();
    sample({ index: 0 }, false);
    const held = { index: 0, x: true, a: true, lx: 0.8, ry: 0.5 };
    expect(sample(held, true).pad).toBeNull();
    expect(sample(held, false).pad).toMatchObject({ x: false, a: false, lx: 0, ry: 0 });
    sample({ index: 0 }, false);
    expect(sample(held, false).presses.land).toBe(true);
    expect(sample(null, false).pad).toBeNull();
  });

  it('suppresses a partially pulled trigger until it returns to rest', () => {
    const sample = createCurvePad();
    sample({ index: 0, ltv: 0.4 }, true);
    expect(sample({ index: 0, ltv: 0.4 }, false).pad.ltv).toBe(0);
    sample({ index: 0, ltv: 0 }, false);
    expect(sample({ index: 0, ltv: 0.4 }, false).pad.ltv).toBe(0.4);
  });

  it('allows a fresh Start press to close the menu without flying', () => {
    const sample = createCurvePad();
    sample({ index: 0 }, false);
    sample({ index: 0, start: true }, false);
    sample({ index: 0 }, true, true);
    const s = sample({ index: 0, start: true, x: true }, true, true);
    expect(s.presses).toEqual({ menu: true });
    expect(s.pad).toBeNull();
  });
});
