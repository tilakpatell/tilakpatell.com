import { afterEach, describe, expect, it } from 'vitest';
import { fightState, setFightState } from './fightState.js';

// (the store's own test; #3351 adds fightState.test.js with the film's times too)
afterEach(() => setFightState('calm'));

describe('the fight’s state, for the scenes', () => {
  it('starts calm and says what the HUD’s writer set', () => {
    expect(fightState()).toBe('calm');
    setFightState('critical');
    expect(fightState()).toBe('critical');
  });

  it('takes only a state from the closed list', () => {
    setFightState('fight');
    setFightState('panic');
    expect(fightState()).toBe('fight');
  });
});
