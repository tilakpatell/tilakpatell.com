import { describe, expect, it, vi } from 'vitest';
import { createNearbyDetails } from './nearbyDetails';

describe('distant scenery and cast', () => {
  it('starts eager work immediately and prioritizes nearby scenery on approach', async () => {
    const near = createNearbyDetails();
    const order = [];
    const put = (name) => () => order.push(name);
    near.add({ at: [10, 0], loadWithin: 50 }, put('closer'));
    near.add({ at: [20, 0], loadWithin: 50 }, put('next'));
    near.add({ at: [500, 0], loadWithin: 50 }, put('distant'));
    near.add({ at: [100, 0] }, put('eager'));
    expect(order).toEqual(['eager']);
    near.update(0, 0);
    expect(order).toEqual(['eager', 'closer']);
    near.update(500, 0);
    expect(order.at(-1)).toBe('distant');
    await Promise.resolve();
    near.update(10, 0);
    near.update(500, 0);
    expect(order).toEqual(['eager', 'closer', 'distant', 'next']);
  });

  it('bounds concurrent work and drops unstarted work on disposal', async () => {
    const near = createNearbyDetails();
    let release;
    const load = vi.fn(() => new Promise((done) => { release = done; }));
    for (let i = 0; i < 4; i++) near.add({ at: [i, 0], loadWithin: 20 }, load);
    near.update(0, 0);
    near.update(0, 0);
    near.update(0, 0);
    expect(load).toHaveBeenCalledTimes(2);
    release();
    await Promise.resolve();
    near.update(0, 0);
    expect(load).toHaveBeenCalledTimes(3);
    near.dispose();
    release();
    await Promise.resolve();
    near.update(0, 0);
    expect(load).toHaveBeenCalledTimes(3);
  });
});
