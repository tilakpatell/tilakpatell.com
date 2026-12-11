import { describe, expect, it } from 'vitest';
import { framesOf, heldStill, runsOf, sceneWorld, WARM, warmOf } from './cutscene-film.mjs';

describe('framesOf', () => {
  it('gives a clip its frames on the world’s clock, and the hold its lead-in before them', () => {
    const clip = { id: 'dive-in', seconds: 1 };
    const f = framesOf(clip, 3, 4);
    expect(f.map((x) => [x.name, x.t, x.clock])).toEqual([
      ['00000', 0, 3],
      ['00001', 0.25, 3.25],
      ['00002', 0.5, 3.5],
      ['00003', 0.75, 3.75],
    ]);
    const hold = framesOf({ id: 'dive-hold', seconds: 1 }, 6, 4);
    expect(hold.slice(0, 2).map((x) => [x.name, x.t, x.clock])).toEqual([
      ['pre-00', 0.5, 5.5],
      ['pre-01', 0.75, 5.75],
    ]);
    expect(hold).toHaveLength(6);
  });
});

describe('sceneWorld', () => {
  const world = { url: '/#/a', face: 'a-outside', store: { k: 1 }, acts: ['night'], runtime: false, t0: 4, starts: { x: 1 }, scenes: { inside: { url: '/#/b', runtime: true, face: 'b' } } };

  it('is the table’s own world for no scene, by its face’s id', () => {
    expect(sceneWorld(world, 'a', null)).toMatchObject({ url: '/#/a', id: 'a-outside', acts: ['night'], t0: 4 });
    expect(sceneWorld({ url: '/#/a' }, 'a', null).id).toBe('a');
  });

  it('is what the scene says differs, and nothing of the table’s own world’s setting up', () => {
    expect(sceneWorld(world, 'a', 'inside')).toMatchObject({ url: '/#/b', id: 'b', runtime: true, store: {}, acts: [], t0: 0, starts: {} });
    expect(() => sceneWorld(world, 'a', 'cellar')).toThrow(/no scene/);
  });
});

describe('runsOf', () => {
  it('cuts a clip’s frames into runs of one scene each, in order', () => {
    const todo = [0, 0.5, 1, 1.5, 2].map((t, i) => ({ name: String(i), t }));
    const runs = runsOf(todo, (t) => (t >= 1.5 ? 'inside' : null));
    expect(runs.map((r) => [r.scene, r.frames.map((f) => f.name)])).toEqual([
      [null, ['0', '1', '2']],
      ['inside', ['3', '4']],
    ]);
  });
});

describe('warmOf', () => {
  it('warms a run WARM frames before its first', () => {
    expect(warmOf(14.5, 0, 24)).toBe(WARM);
  });

  it('never from before the world came up', () => {
    // (the first kept frame at 2 s and the world up at 1.8 s: three whole frames fit before the one ahead of it)
    expect(warmOf(2, 1.8, 24)).toBe(3);
    expect(warmOf(2, 1.99, 24)).toBe(0);
    expect(warmOf(2, 2.5, 24)).toBe(0);
  });
});

describe('heldStill', () => {
  const page = (steps) => ({ evaluate: async () => steps });
  it('lets a runtime world’s page be filmed while its governor has never stepped', async () => {
    await expect(heldStill(page([]), { id: 'w', runtime: true })).resolves.toBeUndefined();
  });
  it('refuses it once its governor has stepped, or was never held', async () => {
    await expect(heldStill(page([3]), { id: 'w', runtime: true })).rejects.toThrow(/stepped \(to 3\)/);
    await expect(heldStill(page(null), { id: 'w', runtime: true })).rejects.toThrow(/never held/);
  });
  it('asks nothing of a world of its own', async () => {
    await expect(heldStill({ evaluate: () => { throw new Error('asked'); } }, { id: 'w' })).resolves.toBeUndefined();
  });
});
