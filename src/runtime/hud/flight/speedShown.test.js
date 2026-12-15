// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createSpeedReadout, speedShown, speedText } from './speedShown';

describe('speedShown: the HUD speed, every map', () => {
  it('fills against the top and says the figure', () => {
    expect(speedShown({ v: 30, top: 60, boosting: true })).toEqual({ fill: 25, boost: true, set: -1, nudge: false, n: 300 });
    expect(speedShown({ v: -90, top: 60 }).fill).toBe(50);
    expect(speedShown({ v: 1, top: 0 }).fill).toBe(0);
    expect(speedShown({ v: 10, top: 60, set: 30, nudging: true })).toMatchObject({ set: 25, nudge: true, n: -301 });
    expect(speedText(123)).toBe('SPD 123');
    expect(speedText(-46)).toBe('SET 45');
  });

  it('writes the bar and the figure, only what changed', () => {
    const bar = document.createElement('span');
    const figure = document.createElement('b');
    const write = createSpeedReadout();
    write(bar, figure, { v: 60, top: 60, boosting: true });
    expect(bar.style.getPropertyValue('--v')).toBe('1');
    expect(bar.hasAttribute('data-boost')).toBe(true);
    expect(figure.textContent).toBe('SPD 600');
    figure.textContent = 'kept';
    write(bar, figure, { v: 60, top: 60, boosting: false });
    expect(figure.textContent).toBe('kept');
    expect(bar.hasAttribute('data-boost')).toBe(false);
  });
});
