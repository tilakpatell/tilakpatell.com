import { afterEach, describe, expect, it } from 'vitest';
import { fightState, setFightState } from './fightState.js';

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

describe('the film’s times, the HUD’s', () => {
  it('draws the vignette in over presence’s ENTER_MS and out over its LEAVE_MS by default', async () => {
    const { ENTER_MS, LEAVE_MS } = await import('./presence.js');
    const { createFilm } = await import('../../lib/feel/film.js');
    const f = createFilm();
    f.hold(0.06);
    expect(f.step(ENTER_MS / 1000).vignette).toBeCloseTo(0.06);
    f.hold(0);
    expect(f.step((LEAVE_MS / 1000) * 0.5).vignette).toBeCloseTo(0.03);
  });
});
