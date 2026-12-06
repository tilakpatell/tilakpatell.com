import { describe, expect, it } from 'vitest';
import * as pages from './pages';

describe('the Hangar’s face for the crew’s own pages', () => {
  it('lends exactly its three pages', () => {
    expect(Object.keys(pages).sort()).toEqual(['CrewTab', 'PowersTab', 'SkillsTab']);
    for (const page of Object.values(pages)) expect(typeof page).toBe('function');
  });
});
