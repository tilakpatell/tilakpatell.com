import { describe, expect, it } from 'vitest';
import { WARM_MS, warmBudget } from './warmBudget';

describe('how long a town’s page waits for its warm-up', () => {
  it('is alive while the page is, until the budget is spent', () => {
    let t = 1000;
    const alive = warmBudget(() => true, { ms: 8000, now: () => t });
    expect(alive()).toBe(true);
    t = 8999;
    expect(alive()).toBe(true);
    t = 9000;
    expect(alive()).toBe(false);
  });

  it('is over at once when the page has gone', () => {
    let here = true;
    const alive = warmBudget(() => here, { ms: 8000, now: () => 0 });
    expect(alive()).toBe(true);
    here = false;
    expect(alive()).toBe(false);
  });

  it('counts from when it was made, and keeps a few seconds by default', () => {
    let t = 50;
    const alive = warmBudget(() => true, { now: () => t });
    t = 50 + WARM_MS - 1;
    expect(alive()).toBe(true);
    t = 50 + WARM_MS;
    expect(alive()).toBe(false);
    expect(WARM_MS).toBeGreaterThanOrEqual(4000);
    expect(WARM_MS).toBeLessThanOrEqual(12000);
  });
});
