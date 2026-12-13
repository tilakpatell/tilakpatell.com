import { describe, expect, it } from 'vitest';
import { ORDNANCE } from './ordnance';
import { SEEKER, WARN_TONE, nearestOf, seekerStep, warnStep } from './incoming';

const steps = (m, sees, s, dt = 1 / 60) => {
  const out = [];
  for (let i = 0; i < Math.round(s / dt); i++) out.push(seekerStep(m, sees, dt));
  return out;
};

describe('an enemy missile’s seeker', () => {
  it('holds to your grace: the same 0.6 s yours has', () => {
    expect(SEEKER.grace).toBe(ORDNANCE.grace);
  });

  it('comes back on you if you’re back in its sight inside the grace', () => {
    const m = { seek: 3, lost: 0 };
    steps(m, false, SEEKER.grace - 0.1);
    expect(seekerStep(m, true, 1 / 60)).toBe('sees');
    expect(m.seek).toBe(3);
    expect(m.lost).toBe(0);
  });

  it('lets go for good past the grace: shaken once, lost after, blind to you though you come back', () => {
    const m = { seek: 3, lost: 0 };
    const said = steps(m, false, SEEKER.grace + 0.1);
    expect(said.filter((k) => k === 'shaken')).toHaveLength(1);
    expect(said.at(-1)).toBe('lost');
    expect(m.seek).toBe(0);
    expect(seekerStep(m, true, 1 / 60)).toBe('lost');
  });
});

describe('the missiles after you', () => {
  it('the nearest, and how far', () => {
    const s = { x: 0, y: 0, z: 0 };
    const list = [{ x: 10, y: 0, z: 0 }, { x: 0, y: 3, z: 4 }, { x: -20, y: 0, z: 0 }];
    const n = nearestOf(list, s);
    expect(n.at).toBe(list[1]);
    expect(n.dist).toBe(5);
    expect(nearestOf([], s)).toBeNull();
    expect(nearestOf(list, null)).toBeNull();
  });
});

describe('the warning’s beat', () => {
  const beeps = (dist, s) => {
    const mem = { next: 0 };
    let n = 0;
    for (let i = 0; i < Math.round(s * 60); i++) if (warnStep(mem, dist, 1 / 60)) n++;
    return n;
  };
  it('quicker as it closes, quiet with none', () => {
    expect(beeps(30, 3)).toBeLessThan(beeps(15, 3));
    expect(beeps(15, 3)).toBeLessThan(beeps(3, 3));
    expect(beeps(3, 1.4)).toBeGreaterThanOrEqual(Math.floor(1.4 / WARN_TONE.quick));
    expect(beeps(null, 3)).toBe(0);
  });
});
