import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { radiance, training } from './training';
import { TRAINING } from './rules';

describe('the training room', () => {
  it('bakes its slots, its well and the ring into the radiance', () => {
    const env = radiance(64, 32);
    const at = (x, y) => T.DataUtils.fromHalfFloat(env.image.data[(y * 64 + x) * 4 + 1]);
    expect(at(4, 12)).toBeGreaterThan(3); // a light slot
    expect(at(0, 12)).toBeLessThan(0.1); // the plate between
    expect(at(10, 0)).toBeGreaterThan(2); // the ceiling well
    env.dispose();
  });
  it('builds a walkable room round the emitter, with its door to the corridor', () => {
    const wear = new T.DataTexture(new Uint8Array(4), 1, 1);
    const room = training(() => wear);
    expect(room.spots.map((s) => s.name)).toContain('Emitter ring');
    expect(room.walkable(0, 0)).toBe(true);
    expect(room.walkable(TRAINING.radius, 0)).toBe(false);
    expect(room.walkable(0, TRAINING.door.z - 0.3)).toBe(true);
    expect(room.emitter.radius).toBe(TRAINING.ring);
    for (const s of room.spots) expect(room.walkable(s.position[0], s.position[2])).toBe(true);
    room.dispose();
  });
});
