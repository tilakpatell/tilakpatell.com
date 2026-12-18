import { describe, expect, it } from 'vitest';
import { nextHome } from './nextHome';

const SIX = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'].map((id) => ({ id, name: id }));

describe('nextHome', () => {
  it('offers the next station in the owner’s order after the one just left (J13)', () => {
    expect(nextHome(SIX, 'home')).toBe('experience');
    expect(nextHome(SIX, 'experience')).toBe('projects');
    expect(nextHome(SIX, 'terminal')).toBe('home');
  });
  it('offers none after a place that is not one of the six, or none left', () => {
    expect(nextHome(SIX, 'tatooine')).toBeNull();
    expect(nextHome(SIX, null)).toBeNull();
    expect(nextHome([{ id: 'home' }], 'home')).toBeNull();
  });
});
