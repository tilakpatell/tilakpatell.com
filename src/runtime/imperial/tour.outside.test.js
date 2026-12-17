import { afterEach, describe, expect, it } from 'vitest';
import { outsideFor } from './capital/space';
import { STANDING, outsideNow, setOutside } from './outsideState';
import { outsideTurner } from './tour';

afterEach(() => setOutside(null));

describe('the tour turns the outside its opener gave', () => {
  const pose = { at: [0, 0, 0], yaw: 0.4, pitch: 0.1 };

  it('an outside set before the tour is made is the one turned by the helm', () => {
    setOutside({ sun: [1, 0, 0], world: { dir: [0, -1, 0], radius: 0.2 } });
    const given = outsideNow();
    const turn = outsideTurner();
    setOutside(turn(pose));
    expect(outsideNow()).toEqual(outsideFor(pose, given));
    // (and read once: the next step turns the opener's still, not the last step's)
    expect(turn(pose)).toEqual(outsideFor(pose, given));
  });

  it('with nobody saying, the tour alone is unchanged: its standing orbit', () => {
    expect(outsideTurner()(pose)).toEqual(outsideFor(pose, STANDING));
  });
});
