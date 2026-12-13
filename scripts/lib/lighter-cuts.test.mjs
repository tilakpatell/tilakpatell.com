import { describe, expect, it } from 'vitest';
import { GENERATOR, LO_MAX, hasOwnCut, isCandidate, listModule } from './lighter-cuts.mjs';

describe('lighter cuts: which models get one', () => {
  it('takes a plain model, never a cut or Battlefront', () => {
    expect(isCandidate('models/c137/rm/house.glb')).toBe(true);
    expect(isCandidate('games/meshy/knight.glb')).toBe(true);
    for (const r of ['models/a/x.lo.glb', 'models/a/x.hq.glb', 'models/a/x.ultra.glb', 'models/galaxy/surface/a.lod1.glb', 'models/a/x-hq.glb', 'models/a/x-ultra.glb', 'models/a/x-xl.glb', 'models/battlefront/x.glb', 'models/dickansh/x.glb', 'models/guests/rick.glb', 'models/bf2017/x.glb', 'models/a/x.png']) expect(isCandidate(r)).toBe(false);
  });
  it('leaves a model that has a cut of its own', () => {
    const on = (set) => (r) => set.includes(r);
    expect(hasOwnCut('models/a/x.glb', on(['models/a/x.lo.glb']))).toBe(true);
    expect(hasOwnCut('models/galaxy/surface/a.glb', on(['models/galaxy/surface/a.lod1.glb']))).toBe(true);
    expect(hasOwnCut('models/universe/stations/own-haven.glb', on(['models/universe/stations/own-havenlo.glb']))).toBe(true);
    expect(hasOwnCut('models/a/x.glb', on([]))).toBe(false);
  });
  it('a cut is 1,024 texels a side, the mid level’s cap', () => {
    expect(LO_MAX).toBe(1024);
    expect(GENERATOR).toMatch(/lighter-cuts/);
  });
  it('writes the list sorted, by folder, as a module', () => {
    const src = listModule(['models/b/y.glb', 'models/a/x.glb', 'models/a/w.glb']);
    expect(src).toContain("'models/a': ['w', 'x']");
    expect(src).toContain("'models/b': ['y']");
    expect(src.indexOf("'models/a'")).toBeLessThan(src.indexOf("'models/b'"));
    expect(src).toMatch(/export const LIGHTER = /);
  });
});
