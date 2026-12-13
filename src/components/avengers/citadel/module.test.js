import { describe, expect, it } from 'vitest';
import { WORLD_MB } from '../../worlds/worlds';
import citadel, { cutFor, placeName } from './module';

describe('the Citadel’s module', () => {
  it('is a node world with its route’s download', () => {
    expect(citadel).toMatchObject({ id: 'mv-citadel', shading: 'nodes', mb: WORLD_MB['/avengers/citadel'] });
    expect(typeof citadel.create).toBe('function');
  });

  it('loads the top cuts on High and Ultra, the plain on Mid, the light on Low (the owner’s word)', () => {
    expect(cutFor('ultra')).toBe('high');
    expect(cutFor('high')).toBe('high');
    expect(cutFor('mid')).toBe('mid');
    expect(cutFor('low')).toBe('low');
  });

  it('names where you are along the way in', () => {
    expect(placeName(0, 0)).toBe('The shelf');
    expect(placeName(0, -60)).toBe('The causeway');
    expect(placeName(0, -200)).toBe('The hall');
  });
});
