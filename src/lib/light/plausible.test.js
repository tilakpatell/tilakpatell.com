import { describe, expect, it } from 'vitest';
import { plausible } from './plausible';

const fill = (n, v) => Array.from({ length: n }, () => v);

describe('whether a surface is one a real surface could be', () => {
  it('passes paint with its chips of bare metal', () => {
    const metal = [...fill(90, 0), ...fill(10, 1)];
    const base = [...fill(90, [0.45, 0.45, 0.47]), ...fill(10, [0.91, 0.92, 0.92])];
    expect(plausible({ metal, base, rough: fill(100, 0.6) }).faults).toEqual([]);
  });
  it('calls a hull of half-metal a half mirror', () => {
    const r = plausible({ metal: fill(100, 0.5), base: fill(100, [0.5, 0.5, 0.5]), rough: fill(100, 0.6) });
    expect(r.faults.map((f) => f.kind)).toEqual(['grey-metal']);
  });
  it('calls dark metal a black mirror, and a smooth hull a mirror, but not its glass', () => {
    expect(plausible({ metal: fill(100, 1), base: fill(100, [0.05, 0.05, 0.05]), rough: fill(100, 0.5) }).faults[0].kind).toBe('dark-metal');
    expect(plausible({ metal: fill(100, 0), base: fill(100, [0.3, 0.3, 0.3]), rough: fill(100, 0.02), name: 'hull' }).faults[0].kind).toBe('mirror-hull');
    expect(plausible({ metal: fill(100, 0), base: fill(100, [0.03, 0.03, 0.03]), rough: fill(100, 0.02), name: 'xwing_glass' }).faults).toEqual([]);
  });
});
