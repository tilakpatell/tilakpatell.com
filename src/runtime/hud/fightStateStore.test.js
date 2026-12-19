import { afterEach, describe, expect, it } from 'vitest';
import { fightState, onFightState, setFightState } from './fightState.js';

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

  it('notifies subscribers only on actual state transitions and unsubscribes cleanly', () => {
    const seen = [];
    const off = onFightState((s) => seen.push(s));
    setFightState('calm');
    setFightState('alert');
    setFightState('alert');
    setFightState('panic');
    setFightState('fight');
    off();
    setFightState('critical');
    expect(seen).toEqual(['alert', 'fight']);
  });
});
