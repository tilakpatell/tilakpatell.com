import { afterEach, describe, expect, it } from 'vitest';
import { curveReady, markCurveReady, onCurveReady } from './ready';

afterEach(() => markCurveReady(false));

describe('the Curve’s ready signal', () => {
  it('is not ready until the Curve says so, and not after it goes', () => {
    expect(curveReady()).toBe(false);
    markCurveReady(true);
    expect(curveReady()).toBe(true);
    markCurveReady(false);
    expect(curveReady()).toBe(false);
  });
  it('tells a waiting ride once, as it becomes ready', () => {
    const told = [];
    const off = onCurveReady(() => told.push(1));
    markCurveReady(true);
    markCurveReady(true);
    expect(told).toEqual([1]);
    off();
  });
  it('tells at once one that asks when it is already ready', () => {
    markCurveReady(true);
    const told = [];
    onCurveReady(() => told.push(1));
    expect(told).toEqual([1]);
  });
  it('tells none that has stopped waiting', () => {
    const told = [];
    const off = onCurveReady(() => told.push(1));
    off();
    markCurveReady(true);
    expect(told).toEqual([]);
  });
});
