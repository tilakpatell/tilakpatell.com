import { describe, expect, it } from 'vitest';
import { fireWords } from './fireWords';
import { FOOT_WORDS } from '../../universe/shared/foot';

describe('F’s words on foot', () => {
  it('name the weapon in hand, the way it is used', () => {
    expect(fireWords('portal')).toBe(FOOT_WORDS.fire);
    expect(fireWords('laser')).toBe('Fire the laser pistol');
    expect(fireWords('blaster')).toBe('Fire the DL-44');
    expect(fireWords('saber')).toBe('Swing the lightsaber');
    expect(fireWords('arc')).toBe('Zap with the arc prod');
    expect(fireWords(null)).toBe(FOOT_WORDS.fire);
  });
});
