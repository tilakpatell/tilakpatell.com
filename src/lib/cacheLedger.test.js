import { describe, expect, it } from 'vitest';
import { createLedger } from './cacheLedger';

const setup = () => {
  const l = createLedger();
  const gone = [];
  l.register('texture', (url) => gone.push(`texture ${url}`));
  l.register('gltf', (url) => gone.push(`gltf ${url}`));
  return { l, gone };
};

describe('the cache ledger: what a world alone asked for is forgotten when it goes', () => {
  it('forgets the URLs only the dropped world noted', () => {
    const { l, gone } = setup();
    l.front('tatooine');
    l.note('texture', '/sand.webp');
    l.note('gltf', '/hut.glb');
    expect(l.drop('tatooine')).toBe(2);
    expect(gone.sort()).toEqual(['gltf /hut.glb', 'texture /sand.webp']);
    expect(l.size()).toBe(0);
  });
  it('keeps what was loaded with no world in front', () => {
    const { l, gone } = setup();
    l.note('texture', '/logo.webp');
    l.front('hoth');
    l.note('texture', '/logo.webp');
    l.drop('hoth');
    expect(gone).toEqual([]);
  });
  it('keeps what is retained, asked before or after it loads', () => {
    const { l, gone } = setup();
    l.retain('/falcon.glb');
    l.front('map');
    l.note('gltf', '/falcon.glb');
    l.note('gltf', '/crew.glb');
    l.retain('/crew.glb');
    l.drop('map');
    expect(gone).toEqual([]);
  });
  it('keeps what two worlds have asked for, from then on', () => {
    const { l, gone } = setup();
    l.front('map');
    l.note('gltf', '/ship.glb');
    l.drop('map');
    expect(gone).toEqual(['gltf /ship.glb']);
    l.front('tatooine');
    l.note('gltf', '/ship.glb');
    l.drop('tatooine');
    expect(gone).toEqual(['gltf /ship.glb']);
    l.front('map');
    l.note('gltf', '/ship.glb');
    l.drop('map');
    expect(gone).toEqual(['gltf /ship.glb']);
  });
  it('a world dropped is no longer in front: what loads after it is kept', () => {
    const { l, gone } = setup();
    l.front('hoth');
    l.drop('hoth');
    l.note('texture', '/between.webp');
    l.drop('hoth');
    expect(gone).toEqual([]);
  });
  it('a world asking again is noted again; a kind with no forget is left be', () => {
    const { l, gone } = setup();
    l.front('a');
    l.note('placer', '/x.glb');
    l.note('texture', '/t.webp');
    l.drop('a');
    l.front('a');
    l.note('texture', '/t.webp');
    l.drop('a');
    expect(gone).toEqual(['texture /t.webp', 'texture /t.webp']);
  });
});
