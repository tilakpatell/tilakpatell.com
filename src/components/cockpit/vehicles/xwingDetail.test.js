import { describe, expect, it } from 'vitest';
import { SCREEN_GLOW } from './xwingDetail';
import { gradeOf } from '../grade';

describe('the X-wing’s screens', () => {
  it('are lit under where its bloom starts, so only the indicator lamps glow', () => {
    const { threshold, knee } = gradeOf('xwing').bloom;
    expect(SCREEN_GLOW).toBeGreaterThan(0.85);
    expect(SCREEN_GLOW).toBeLessThan(threshold - knee);
    // (drawn past the film: at or over 1 its brightest trace clips)
    expect(SCREEN_GLOW).toBeLessThan(1);
  });
});
