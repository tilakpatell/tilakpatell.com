import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/three/renderer', () => ({ precompile: vi.fn(() => Promise.resolve()) }));
const { precompile } = await import('../../../lib/three/renderer');
const { FIELD_FACES, createFields, fieldParts, fieldSize } = await import('./fields');
const { fakeRenderer } = await import('./fixtures/renderer');

describe('the sky’s shapes', () => {
  it('sizes a face by the tier: six tenths of the galaxy’s baked sky’s', () => {
    expect(fieldSize({ level: 'ultra' })).toBe(1216);
    expect(fieldSize({ level: 'high' })).toBe(928);
    expect(fieldSize({ level: 'mid' })).toBe(608);
    expect(fieldSize({ level: 'low' })).toBe(304);
    expect(fieldSize({ small: true, level: 'ultra' })).toBe(304);
    expect(fieldSize()).toBe(608);
  });

  it('makes two cubes of twelve faces, one seed and one drift between them', () => {
    const f = createFields({ size: 16, seed: 7.5, noise: '' });
    const r = fakeRenderer();
    f.all(r, [0.25, 0, -1]);
    expect(r.render).toHaveBeenCalledTimes(FIELD_FACES);
    expect(r.faces.slice(0, 6).every((x, i) => x.target.texture === f.a && x.face === i)).toBe(true);
    expect(r.faces.slice(6).every((x, i) => x.target.texture === f.b && x.face === i)).toBe(true);
    const u = r.scene.children[0].material.uniforms;
    expect(u.uSeed.value).toBe(7.5);
    expect(u.uDrift.value).toEqual([0.25, 0, -1]);
    expect(r.scene.children[0].material.defines.FIELD_B).toBe(1);
    expect(r.target).toBe(r.before);
    f.dispose();
  });

  it('bakes only the octaves it is told each cube holds, every one unless told', () => {
    const r = fakeRenderer();
    const cut = createFields({ size: 16, noise: '', held: { a: 4, b: 3 } });
    cut.all(r);
    const defs = r.render.mock.calls.map(([scene]) => scene.children[0].material.defines);
    expect(new Set(defs.map((d) => `${d.HELD_A},${d.HELD_B},${d.FIELD_B ?? 0}`))).toEqual(new Set(['4,3,0', '4,3,1']));
    cut.dispose();
    const all = createFields({ size: 16, noise: '' });
    const r2 = fakeRenderer();
    all.all(r2);
    expect(r2.render.mock.calls.every(([scene]) => scene.children[0].material.defines.HELD_A === undefined)).toBe(true);
    all.dispose();
  });

  it('draws one face when asked for one, at no drift unless given', () => {
    const f = createFields({ size: 16, noise: '' });
    const r = fakeRenderer();
    f.face(r, 8);
    expect(r.faces).toEqual([{ target: expect.objectContaining({ texture: f.b }), face: 2 }]);
    expect(r.scene.children[0].material.uniforms.uDrift.value).toEqual([0, 0, 0]);
    f.dispose();
  });

  it('makes a face in strips on a cruise: one for the weakest tier, more the bigger the face', () => {
    expect(['low', 'mid', 'high', 'ultra'].map((level) => fieldParts(fieldSize({ level })))).toEqual([1, 2, 4, 7]);
    // (never more of the noise in a frame than a little over the weakest tier's two faces' worth)
    for (const level of ['low', 'mid', 'high', 'ultra']) expect(fieldSize({ level }) ** 2 / fieldParts(fieldSize({ level }))).toBeLessThan(220000);
    const f = createFields({ size: 16, noise: '' });
    const r = fakeRenderer();
    f.face(r, 7, [1, 2, 3], [1, 2]);
    expect(r.faces).toEqual([{ target: expect.objectContaining({ texture: f.b }), face: 1 }]);
    expect(r.strips).toEqual([[0, 8, 16, 8]]);
    f.dispose();
  });

  it('links both shaders ahead, and does nothing once disposed', async () => {
    const f = createFields({ size: 16, noise: '' });
    const r = fakeRenderer();
    await f.prepare(r);
    expect(precompile).toHaveBeenCalledTimes(2);
    f.dispose();
    await f.prepare(r);
    f.all(r);
    expect(precompile).toHaveBeenCalledTimes(2);
    expect(r.render).not.toHaveBeenCalled();
  });
});
