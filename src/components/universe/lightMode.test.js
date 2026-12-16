import { describe, expect, it } from 'vitest';
import { lightMode, lightPlan } from './lightMode';

describe('the space light the map draws', () => {
  it('is main’s without ?light, and the one from scratch with ?light=scratch', () => {
    expect(lightMode('')).toBe('current');
    expect(lightMode('?quality=ultra')).toBe('current');
    expect(lightMode('?light=scratch&quality=ultra')).toBe('scratch');
    expect(lightMode('?light=nonsense')).toBe('current');
  });
  it('from scratch, takes light only from what is in the scene', () => {
    expect(lightPlan('scratch')).toEqual({ floor: false, hullFill: false, envDiffuse: true, star: true });
    expect(lightPlan('current')).toEqual({ floor: true, hullFill: true, envDiffuse: false, star: false });
  });
});
