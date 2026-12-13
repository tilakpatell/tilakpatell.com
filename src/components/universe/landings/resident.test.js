import { describe, it, expect } from 'vitest';
import { landingResident } from './resident';

const jerry = { kind: 'figure', at: [5, 3], say: { name: 'Jerry', line: 'Hungry for apples?' } };

describe('landing residents', () => {
  it('remembers a boundary, refuses the next conversation, and resumes after time passes', () => {
    const resident = landingResident('earth', jerry);
    expect(resident.choose('talk', 1)).toEqual({ say: jerry.say });
    resident.choose('challenge', 2);
    expect(resident.welcomes(5)).toBe(false);
    expect(resident.choose('talk', 6)).toEqual({ text: 'Jerry declines to talk.' });
    expect(resident.choose('greet', 8)).toEqual({ text: 'Jerry keeps their distance.' });
    expect(resident.welcomes(50)).toBe(true);
    expect(resident.choose('talk', 50)).toEqual({ say: jerry.say });
  });

  it('includes silent figures and keeps each person and landing distinct', () => {
    const figure = { kind: 'figure', opts: { meshy: 'beth' }, at: [3, 5] };
    const beth = landingResident('earth', figure);
    expect(beth.name).toBe('Beth');
    expect(beth.choose('talk', 1)).toEqual({ text: 'Beth listens quietly.' });
    expect(landingResident('earth', { ...figure, at: [3, 4] }).id).not.toBe(beth.id);
    expect(landingResident('another', figure).id).not.toBe(beth.id);
    expect(landingResident('earth', { kind: 'building', at: [3, 5], door: {} })).toBeNull();
  });
});
