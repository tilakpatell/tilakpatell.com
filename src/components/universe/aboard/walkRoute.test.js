import { describe, expect, it } from 'vitest';
import { routeDock } from './walkRoute';

const dock = {
  phase: 'runIn',
  who: 'dock',
  hides() {
    return false;
  },
  info() {
    return this.who;
  },
  page: () => 'page',
};
const aboardAt = (on) => ({
  get phase() {
    return on ? 'inside' : null;
  },
  who: 'aboard',
  hides: () => on,
  info() {
    return this.who;
  },
});

describe('the dock’s calls, routed (routeDock)', () => {
  it('reads the station’s dock while you are not aboard', () => {
    const d = routeDock(dock, aboardAt(false));
    expect(d.phase).toBe('runIn');
    expect(d.hides()).toBe(false);
    expect(d.info()).toBe('dock');
  });
  it('reads the walk aboard while you are aboard, each call bound to the one it came from', () => {
    const d = routeDock(dock, aboardAt(true));
    expect(d.phase).toBe('inside');
    expect(d.hides()).toBe(true);
    expect(d.info()).toBe('aboard');
  });
  it('sends what the walk aboard has not got to the dock, aboard or not', () => {
    expect(routeDock(dock, aboardAt(true)).page()).toBe('page');
  });
});
