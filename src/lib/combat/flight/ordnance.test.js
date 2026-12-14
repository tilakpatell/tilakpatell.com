import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../arms/ship';
import { LOCK_TONE, ORDNANCE, acquireOf, createMissileLock, homingId, stepLauncher, stepMissileLock, toneStep } from './ordnance';

const sightOn = (over = {}) => ({ id: 'h1', off: 0.05, dist: 20, alive: true, need: 1, ...over });
// steps of `dt` for `s` seconds, the same sight each
const hold = (m, sight, s, dt = 1 / 60) => {
  for (let t = 0; t < s - 1e-9; t += dt) stepMissileLock(m, sight, dt);
  return m.state;
};

describe('the missile lock', () => {
  it('acquires inside the cone for its acquire time, filling as it goes, then locks', () => {
    const m = createMissileLock();
    expect(m.state).toBe('none');
    hold(m, sightOn(), 0.5);
    expect(m.state).toBe('acquiring');
    expect(m.fill).toBeCloseTo(0.5, 1);
    hold(m, sightOn(), 0.52);
    expect(m.state).toBe('locked');
    expect(m.fill).toBe(1);
  });

  it('acquires only inside its own cone, narrower than the guns’', () => {
    const m = createMissileLock();
    hold(m, sightOn({ off: ORDNANCE.cone + 0.05 }), 3);
    expect(m.state).toBe('acquiring');
    expect(m.fill).toBe(0);
  });

  it('starts over when the target slips out of the cone before it locks', () => {
    const m = createMissileLock();
    hold(m, sightOn(), 0.8);
    stepMissileLock(m, sightOn({ off: 0.5 }), 1 / 60);
    expect(m.fill).toBe(0);
    hold(m, sightOn(), 0.5);
    expect(m.state).toBe('acquiring');
  });

  it('holds a full lock through the grace, and breaks past it', () => {
    const m = createMissileLock();
    hold(m, sightOn(), 1.05);
    hold(m, sightOn({ off: 0.6 }), ORDNANCE.grace - 0.1);
    expect(m.state).toBe('locked');
    hold(m, sightOn(), 0.1); // (back in: the grace starts again)
    hold(m, sightOn({ off: 0.6 }), ORDNANCE.grace - 0.1);
    expect(m.state).toBe('locked');
    hold(m, sightOn({ off: 0.6 }), 0.2);
    expect(m.state).toBe('acquiring');
    expect(m.fill).toBe(0);
  });

  it('locks again from nothing once a broken lock’s target is back in the cone', () => {
    const m = createMissileLock();
    hold(m, sightOn(), 1.05);
    hold(m, sightOn({ off: 0.6 }), ORDNANCE.grace + 0.1);
    hold(m, sightOn(), 0.5);
    expect(m.state).toBe('acquiring');
    hold(m, sightOn(), 0.55);
    expect(m.state).toBe('locked');
  });

  it('lets go of a dead target, and of nothing to lock (a friend, or the heavy line not in hand)', () => {
    const m = createMissileLock();
    hold(m, sightOn(), 1.05);
    stepMissileLock(m, sightOn({ alive: false }), 1 / 60);
    expect(m.state).toBe('none');
    hold(m, sightOn(), 1.05);
    stepMissileLock(m, null, 1 / 60);
    expect(m).toMatchObject({ state: 'none', id: null, fill: 0 });
    hold(m, sightOn({ need: null }), 1); // (a round that doesn't home: nothing to acquire)
    expect(m.state).toBe('none');
  });

  it('starts over on a new target', () => {
    const m = createMissileLock();
    hold(m, sightOn(), 1.05);
    stepMissileLock(m, sightOn({ id: 'h2' }), 1 / 60);
    expect(m).toMatchObject({ id: 'h2', state: 'acquiring' });
    expect(m.fill).toBeLessThan(0.05);
  });

  it('homes a round on a full lock only: dumb-fire otherwise', () => {
    const m = createMissileLock();
    expect(ORDNANCE.dumb).toBe(true);
    hold(m, sightOn(), 0.5);
    expect(homingId(m, 'h1')).toBeNull();
    hold(m, sightOn(), 0.55);
    expect(homingId(m, 'h1')).toBe('h1');
    expect(homingId(m, 'h2')).toBeNull(); // (the guns moved on: the round doesn't home on the old one)
  });
});

describe('acquire times', () => {
  it('missiles 0.6 to 1.0 s, torpedoes 1.2 to 1.5 s, the short end on a capital’s part', () => {
    const fighter = { size: 0.6, kind: 'tie' };
    const part = { size: 5, kind: 'capital' };
    for (const id of ['missiles', 'crystal']) {
      const [a, b] = [acquireOf(WEAPONS[id], part), acquireOf(WEAPONS[id], fighter)];
      expect(a).toBe(0.6);
      expect(b).toBeGreaterThan(a);
      expect(b).toBeLessThanOrEqual(1);
    }
    for (const id of ['heavy', 'mk2']) {
      const [a, b] = [acquireOf(WEAPONS[id], part), acquireOf(WEAPONS[id], fighter)];
      expect(a).toBe(1.2);
      expect(b).toBeGreaterThan(a);
      expect(b).toBeLessThanOrEqual(1.5);
    }
  });

  it('none for a round that doesn’t home, nor for the guns’ lines', () => {
    expect(acquireOf(WEAPONS.seismic, { size: 0.6 })).toBeNull();
    expect(acquireOf(WEAPONS.blaster, { size: 0.6 })).toBeNull();
    expect(acquireOf(null, { size: 0.6 })).toBeNull();
  });

  it('every homing ordnance round has its acquire time', () => {
    for (const [id, w] of Object.entries(WEAPONS)) if (w.line === 'ordnance' && w.homing) expect(w.acquire, id).toHaveLength(2);
  });
});

describe('the scenes’ frame (stepLauncher)', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 }; // (nose along −z)
  const tie = (over = {}) => ({ id: 't1', at: { x: 0, y: 0, z: -20 }, size: 0.6, kind: 'tie', ...over });
  const run = (m, w, t, s) => {
    for (let i = 0; i < Math.round(s * 60); i++) stepLauncher(m, ship, w, t, 1 / 60);
    return m.state;
  };

  it('locks a torpedo on a TIE held on the nose, in its long acquire time', () => {
    const m = createMissileLock();
    expect(run(m, WEAPONS.heavy, tie(), 1.3)).toBe('acquiring');
    expect(run(m, WEAPONS.heavy, tie(), 0.15)).toBe('locked');
  });

  it('a TIE off to the side, inside the guns’ cone but not the launcher’s, never locks', () => {
    const m = createMissileLock();
    expect(run(m, WEAPONS.missiles, tie({ at: { x: 6, y: 0, z: -20 } }), 3)).toBe('acquiring'); // (about 17° off)
    expect(m.fill).toBe(0);
  });

  it('nothing for a friend, a round that doesn’t home, or no lock', () => {
    const m = createMissileLock();
    expect(run(m, WEAPONS.missiles, tie({ side: 'friend' }), 2)).toBe('none');
    expect(run(m, WEAPONS.seismic, tie(), 2)).toBe('none');
    expect(run(m, WEAPONS.missiles, null, 2)).toBe('none');
  });
});

describe('the lock’s tone', () => {
  const beeps = (m, sight, s) => {
    const mem = { next: 0 };
    const out = [];
    for (let i = 0; i < Math.round(s * 60); i++) {
      stepMissileLock(m, sight, 1 / 60);
      const t = toneStep(m, mem, 1 / 60);
      if (t.beep) out.push(t.beep);
    }
    return out;
  };

  it('rises as it acquires: higher beeps, closer together', () => {
    const m = createMissileLock();
    const early = beeps(m, sightOn({ need: 4 }), 1);
    const late = beeps(m, sightOn({ need: 4 }), 2.9); // (on from where it was: 1 s to 3.9 s of 4)
    expect(early[0]).toBeLessThan(LOCK_TONE.low + 10); // (a frame in: low)
    expect(late.at(-1)).toBeGreaterThan(early.at(-1));
    expect(late.length / 2.9).toBeGreaterThan(early.length / 1);
  });

  it('holds its note once locked, and is quiet with nothing to lock', () => {
    const m = createMissileLock();
    const mem = { next: 0 };
    for (let i = 0; i < 70; i++) stepMissileLock(m, sightOn(), 1 / 60);
    expect(toneStep(m, mem, 1 / 60)).toMatchObject({ beep: 0, held: true, note: LOCK_TONE.held });
    stepMissileLock(m, null, 1 / 60);
    expect(toneStep(m, mem, 1 / 60)).toMatchObject({ beep: 0, held: false });
  });
});
