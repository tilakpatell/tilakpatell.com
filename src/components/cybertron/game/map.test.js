import { describe, expect, it } from 'vitest';
import { AREAS } from './areas';
import { MAP, drawMap, project, rim } from './map';
import { createSim } from './sim';

// a canvas that takes any call and counts them
const fake = () => {
  const calls = {};
  const said = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, k) => (k === 'calls' ? calls : k === 'said' ? said : (...a) => ((calls[k] = (calls[k] ?? 0) + 1), k === 'fillText' && said.push(a), undefined)),
      set: () => true,
    },
  );
  return ctx;
};

describe('the map’s disc', () => {
  it('puts what is ahead of the camera up, and +x to the left when it looks along +z', () => {
    const out = [0, 0];
    expect(project(out, 0, 50, 0, 0, 0, 1, 100)).toEqual([100, 50]);
    expect(project(out, 30, 0, 0, 0, 0, 1, 100)).toEqual([70, 100]);
    // turned to look along +x: +x is up now
    project(out, 30, 0, 0, 0, Math.PI / 2, 1, 100);
    expect(out[0]).toBeCloseTo(100);
    expect(out[1]).toBeCloseTo(70);
    // and it is him, not the origin, in the middle
    expect(project(out, 15, 25, 15, 25, 1.3, 2, 100)).toEqual([100, 100]);
  });

  it('pulls what is past the rim onto it, the same way out', () => {
    const out = [100, -300];
    expect(rim(out, 100, 90)).toBe(true);
    expect(out).toEqual([100, 10]);
    const near = [120, 100];
    expect(rim(near, 100, 90)).toBe(false);
    expect(near).toEqual([120, 100]);
  });

  it.each(Object.keys(AREAS))('draws %s, and says where it is', (id) => {
    const sim = createSim({ area: id });
    const ctx = fake();
    expect(drawMap(ctx, 240, sim, 0.4, [{ x: sim.player.x + 10, z: sim.player.z }])).toBe(AREAS[id].name);
    expect(ctx.calls.fill).toBeGreaterThan(1);
    expect(ctx.said).toEqual([['N', expect.any(Number), expect.any(Number)]]);
    // (every save has its restore: the disc's clip and the arrow's turn are let go)
    expect(ctx.calls.save).toBe(ctx.calls.restore);
  });

  it('sees further from the truck', () => {
    expect(MAP.vehicle).toBeGreaterThan(MAP.robot);
  });
});
