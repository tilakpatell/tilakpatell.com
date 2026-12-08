import { describe, expect, it } from 'vitest';
import { mood, tier, work } from './cues';

describe('the HUD’s cues', () => {
  it('grades a score in five tiers, the top one only near perfect', () => {
    expect(tier(100).word).toBe('Perfect');
    expect(tier(95).word).toBe('Perfect');
    expect(tier(94).word).toBe('Great');
    expect(tier(70).word).toBe('Good');
    expect(tier(50).word).toBe('Okay');
    expect(tier(10).word).toBe('Poor');
    expect(tier(10).tone).toBe('bad');
    expect(tier(100).stars).toBe(5);
    expect(tier(0).stars).toBe(0);
  });

  it('turns a guest’s wait into a mood that sours', () => {
    expect(mood(0)).toBe('happy');
    expect(mood(0.5)).toBe('fine');
    expect(mood(0.75)).toBe('cross');
    expect(mood(0.95)).toBe('leaving');
  });

  it('says where a ticket’s dish is: still to make at its station, or made and off to plate', () => {
    expect(work({ at: null, station: 'tawa' })).toEqual({ at: 'tawa', done: false });
    expect(work({ at: 'made', station: 'tawa' })).toEqual({ at: 'plating', done: true });
    expect(work({ at: 'tray', station: 'coffee' })).toEqual({ at: 'plating', done: true });
  });
});
