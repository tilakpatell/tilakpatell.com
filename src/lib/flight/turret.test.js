import { describe, expect, it } from 'vitest';
import { COLD, MOUNTS, aimOf, blocked, clampAim, dirOf, mountOf, stepAim, stepHeat, turnWant, wellOf, wrap } from './turret';

const ROUND = { yaw: null, pitch: [-0.1, 1.4] };
const RING = { yaw: [-2.6, 2.6], pitch: [-0.25, 1.2] };

describe('wrap', () => {
  it('keeps an angle in (−π, π]', () => {
    for (const a of [-10, -Math.PI, -1, 0, 1, Math.PI, 4, 13]) {
      const w = wrap(a);
      expect(w).toBeGreaterThan(-Math.PI - 1e-12);
      expect(w).toBeLessThanOrEqual(Math.PI + 1e-12);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a), 9);
      expect(Math.sin(w)).toBeCloseTo(Math.sin(a), 9);
    }
    expect(wrap(-Math.PI)).toBe(Math.PI);
  });
});

describe('the arc', () => {
  it('leaves an aim inside it alone', () => {
    const a = { y: 1.2, p: 0.4 };
    expect(clampAim(a, ROUND)).toEqual(a);
    expect(clampAim(a, RING)).toEqual(a);
    expect(blocked(a, RING)).toBe(false);
  });
  it('holds the pitch at its ends', () => {
    expect(clampAim({ y: 0, p: 1.55 }, ROUND).p).toBe(1.4);
    expect(clampAim({ y: 0, p: -0.9 }, ROUND).p).toBe(-0.1);
    expect(blocked({ y: 0, p: -0.9 }, ROUND)).toBe(true);
  });
  it('stops a ring at the nearer end of its gap', () => {
    expect(clampAim({ y: 2.8, p: 0 }, RING).y).toBe(2.6);
    expect(clampAim({ y: -2.8, p: 0 }, RING).y).toBe(-2.6);
    // (just past π is just short of −π: the nearer end is the −2.6 one)
    expect(clampAim({ y: Math.PI + 0.3, p: 0 }, RING).y).toBe(-2.6);
    expect(blocked({ y: Math.PI, p: 0 }, RING)).toBe(true);
  });
  it('turns all the way round when it has no gap', () => {
    expect(clampAim({ y: 3.5, p: 0 }, ROUND).y).toBeCloseTo(3.5 - Math.PI * 2, 12);
    expect(blocked({ y: 3.5, p: 0.2 }, ROUND)).toBe(false);
  });
});

describe('the slew', () => {
  it('moves no more than slew × dt on either axis, and never past', () => {
    let aim = { y: 0, p: 0 };
    const want = { y: 1, p: 0.5 };
    for (let i = 0; i < 200; i++) {
      const next = stepAim(aim, want, ROUND, 3, 1 / 60);
      expect(Math.abs(wrap(next.y - aim.y))).toBeLessThanOrEqual(3 / 60 + 1e-12);
      expect(Math.abs(next.p - aim.p)).toBeLessThanOrEqual(3 / 60 + 1e-12);
      expect(next.y).toBeLessThanOrEqual(1 + 1e-12);
      expect(next.p).toBeLessThanOrEqual(0.5 + 1e-12);
      aim = next;
    }
    expect(aim.y).toBeCloseTo(1, 12);
    expect(aim.p).toBeCloseTo(0.5, 12);
  });
  it('goes the short way round a turret with no gap', () => {
    const next = stepAim({ y: 3, p: 0 }, { y: -3, p: 0 }, ROUND, 1, 0.1);
    // (from 3 to −3 is 0.28 the short way, through π)
    expect(wrap(next.y - 3)).toBeCloseTo(0.1, 9);
  });
  it('never crosses a ring’s gap, going the long way instead', () => {
    const next = stepAim({ y: 2.5, p: 0 }, { y: -2.5, p: 0 }, RING, 1, 0.1);
    expect(next.y).toBeCloseTo(2.4, 9);
    let aim = { y: 2.5, p: 0 };
    for (let i = 0; i < 100; i++) {
      aim = stepAim(aim, { y: -2.5, p: 0 }, RING, 1, 0.1);
      expect(Math.abs(aim.y)).toBeLessThanOrEqual(2.6);
    }
    expect(aim.y).toBeCloseTo(-2.5, 9);
  });
  it('heads for the arc’s nearest when the want is outside it, and stops there', () => {
    let aim = { y: 0, p: 0 };
    for (let i = 0; i < 300; i++) aim = stepAim(aim, { y: Math.PI, p: 1.5 }, RING, 2, 1 / 30);
    expect(aim).toEqual({ y: 2.6, p: 1.2 });
  });
  it('does nothing for no time, or no slew', () => {
    const a = { y: 0.3, p: 0.2 };
    expect(stepAim(a, { y: 1, p: 1 }, ROUND, 3, 0)).toEqual(a);
    expect(stepAim(a, { y: 1, p: 1 }, ROUND, 0, 0.5)).toEqual(a);
  });
});

describe('the look', () => {
  it('turns the want right and down for a look right and down', () => {
    const w = turnWant({ y: 0, p: 0 }, 0.1, 0.05, ROUND);
    expect(w.y).toBeCloseTo(-0.1, 12);
    expect(w.p).toBeCloseTo(-0.05, 12);
  });
  it('holds the pitch short of straight up', () => {
    expect(turnWant({ y: 0, p: 1.5 }, 0, -1, ROUND).p).toBeLessThan(Math.PI / 2);
  });
  it('keeps a ring’s want within a turn of its middle', () => {
    let w = { y: 0, p: 0 };
    for (let i = 0; i < 100; i++) w = turnWant(w, -0.3, 0, RING);
    expect(Math.abs(w.y)).toBeLessThanOrEqual(Math.PI + 1e-9);
  });
});

describe('the way it points', () => {
  it('points down −z dead ahead, +y straight up, −x round to the left', () => {
    const ahead = dirOf({ y: 0, p: 0 });
    expect(ahead[0]).toBeCloseTo(0, 12);
    expect(ahead[1]).toBeCloseTo(0, 12);
    expect(ahead[2]).toBeCloseTo(-1, 12);
    expect(dirOf({ y: 0, p: Math.PI / 2 })[1]).toBeCloseTo(1, 12);
    expect(dirOf({ y: Math.PI / 2, p: 0 })[0]).toBeCloseTo(-1, 12);
  });
  it('turns back into the same aim', () => {
    for (const a of [{ y: 0.4, p: 0.2 }, { y: -2.9, p: -0.6 }, { y: 1.7, p: 1.1 }]) {
      const b = aimOf(dirOf(a));
      expect(b.y).toBeCloseTo(a.y, 9);
      expect(b.p).toBeCloseTo(a.p, 9);
    }
  });
});

describe('the heat', () => {
  const gun = { perShot: 0.25, cool: 0.5, vent: 0.4 };
  it('stays between cold and the top', () => {
    let h = COLD;
    for (let i = 0; i < 50; i++) {
      h = stepHeat(h, 3, 0.01, gun);
      expect(h.v).toBeGreaterThanOrEqual(0);
      expect(h.v).toBeLessThanOrEqual(1);
    }
    for (let i = 0; i < 50; i++) h = stepHeat(h, 0, 0.5, gun);
    expect(h.v).toBe(0);
  });
  it('locks at the top and opens only under the vent mark', () => {
    let h = stepHeat(COLD, 4, 0, gun);
    expect(h.locked).toBe(true);
    h = stepHeat(h, 0, 1, gun); // (down to 0.5: still over the mark)
    expect(h.v).toBeCloseTo(0.5, 12);
    expect(h.locked).toBe(true);
    h = stepHeat(h, 0, 0.25, gun);
    expect(h.v).toBeCloseTo(0.375, 12);
    expect(h.locked).toBe(false);
  });
});

describe('the mounts', () => {
  it('locks each gun held down in a few seconds, and vents it in a few more', () => {
    for (const [kind, m] of Object.entries(MOUNTS)) {
      let h = COLD;
      let t = 0;
      let since = 0;
      const dt = 1 / 120;
      // (held down: a shot each time the cadence comes round)
      while (!h.locked && t < 20) {
        since += dt;
        const shots = since >= m.cadence ? 1 : 0;
        if (shots) since -= m.cadence;
        h = stepHeat(h, shots, dt, m.gun);
        t += dt;
      }
      expect(h.locked, kind).toBe(true);
      expect(t, kind).toBeGreaterThan(2);
      expect(t, kind).toBeLessThan(5);
      let vent = 0;
      while (h.locked && vent < 20) {
        h = stepHeat(h, 0, dt, m.gun);
        vent += dt;
      }
      expect(vent, kind).toBeGreaterThan(1);
      expect(vent, kind).toBeLessThan(3);
    }
  });
  it('has one for each ship you fly, each sound', () => {
    for (const kind of ['falcon', 'xwing', 'cruiser', 'rv']) {
      const m = mountOf(kind);
      expect(m).toBeTruthy();
      expect(m.arc.pitch[0]).toBeLessThan(m.arc.pitch[1]);
      if (m.arc.yaw) expect(m.arc.yaw[0]).toBeLessThan(m.arc.yaw[1]);
      expect(m.slew).toBeGreaterThan(0);
      expect(m.cadence).toBeGreaterThan(0.1);
      expect(m.gun.vent).toBeLessThan(1);
      expect(Math.hypot(...m.at)).toBeLessThan(0.15); // (on the hull: the ship is 0.3 across)
    }
    expect(mountOf('tie')).toBe(null);
    // (four of the five: the Star Destroyer has no mount on purpose, its gunner's station not being built)
    expect(mountOf('destroyer')).toBe(null);
    expect(Object.keys(MOUNTS)).toHaveLength(4);
  });
});

describe('a ship’s gun wells', () => {
  it('has the Falcon’s two: the upper the dorsal mount, the lower its mirror below the hull', () => {
    expect(wellOf('falcon', 'dorsal')).toBe(MOUNTS.falcon);
    const v = wellOf('falcon', 'ventral');
    expect(v.at[1]).toBeCloseTo(-MOUNTS.falcon.at[1], 9);
    expect(v.arc.pitch[1]).toBeLessThan(0.2);
    expect(v.arc.pitch[0]).toBeLessThan(-1);
    expect(v.cadence).toBe(MOUNTS.falcon.cadence);
    expect(wellOf('falcon', 'nose')).toBeNull();
    expect(wellOf('xwing', 'dorsal')).toBeNull();
  });
});
