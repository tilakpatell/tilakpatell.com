import { describe, expect, it } from 'vitest';
import { lighterUrl } from './lighter';

const LIST = { 'models/c137/rm': ['house', 'shop'], 'games/meshy': ['knight'] };

describe('lighterUrl: the lighter cut at mid and low', () => {
  it('swaps a listed model for its .lo.glb when the device keeps maps at 1,024 or less', () => {
    expect(lighterUrl('/models/c137/rm/house.glb', 1024, LIST)).toBe('/models/c137/rm/house.lo.glb');
    expect(lighterUrl('/games/meshy/knight.glb', 512, LIST)).toBe('/games/meshy/knight.lo.glb');
  });
  it('leaves high and ultra on the plain file', () => {
    expect(lighterUrl('/models/c137/rm/house.glb', 4096, LIST)).toBe('/models/c137/rm/house.glb');
    expect(lighterUrl('/models/c137/rm/house.glb', 8192, LIST)).toBe('/models/c137/rm/house.glb');
  });
  it('leaves a model with no cut, a cut already asked for, and anything else', () => {
    expect(lighterUrl('/models/c137/rm/tower.glb', 1024, LIST)).toBe('/models/c137/rm/tower.glb');
    expect(lighterUrl('/models/c137/rm/house.lo.glb', 1024, LIST)).toBe('/models/c137/rm/house.lo.glb');
    expect(lighterUrl('/models/c137/rm/house.png', 1024, LIST)).toBe('/models/c137/rm/house.png');
    expect(lighterUrl(null, 1024, LIST)).toBe(null);
  });
  it('reads a URL with an origin, a base, a query or a hash', () => {
    expect(lighterUrl('https://example.test/models/c137/rm/shop.glb?v=2', 1024, LIST)).toBe('https://example.test/models/c137/rm/shop.lo.glb?v=2');
    expect(lighterUrl('/site/models/c137/rm/shop.glb', 1024, LIST, '/site/')).toBe('/site/models/c137/rm/shop.lo.glb');
    expect(lighterUrl('models/c137/rm/shop.glb#x', 1024, LIST)).toBe('models/c137/rm/shop.lo.glb#x');
  });
});
