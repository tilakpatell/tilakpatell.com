import { describe, expect, it } from 'vitest';
import { BAKED, FOLDER, bakeTourRoom } from './roomBake';

describe('the tour’s rooms and their bake', () => {
  it('asks for the six exported rooms in their folder, at the tour’s level', async () => {
    const asked = [];
    const bake = async (o) => (asked.push(o), { size: 1024 });
    let drawn = 0;
    for (const id of BAKED) await bakeTourRoom(id, {}, 'low', { bake, invalidate: () => drawn++ });
    expect(asked.map((o) => [o.room, o.folder, o.level])).toEqual(BAKED.map((id) => [id, FOLDER, 'low']));
    expect(drawn).toBe(6);
  });

  it('leaves the rooms it does not bake, and a room whose bake failed, as they are', async () => {
    let asked = 0, drawn = 0;
    const bake = async () => (asked++, null);
    expect(await bakeTourRoom('training', {}, 'high', { bake })).toBeNull();
    expect(await bakeTourRoom('deck', {}, 'high', { bake })).toBeNull();
    expect(asked).toBe(0);
    expect(await bakeTourRoom('hangar', {}, 'high', { bake, invalidate: () => drawn++ })).toBeNull();
    expect(await bakeTourRoom('hangar', {}, 'high', { bake: async () => { throw new Error('x'); } })).toBeNull();
    expect(drawn).toBe(0);
  });
});
