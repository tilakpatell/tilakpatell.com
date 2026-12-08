import { describe, expect, it } from 'vitest';
import { RIFT_PULL, RIFT_TIME, RIFT_WELL, riftCrossed, riftDrift, riftFall, riftFate, riftFeed, riftFlow, riftPhase, riftStretch } from './riftRules';

const LIFE = 20;

describe('the rift’s life, as the look draws it', () => {
  it('is shut before it opens and after its life', () => {
    for (const age of [-1, LIFE + 0.01, NaN]) expect(riftPhase(age, LIFE)).toEqual({ seam: 0, width: 0, flash: 0, open: 0 });
  });

  it('runs a seam of light its length first, then tears it open with a flash', () => {
    const early = riftPhase(RIFT_TIME.open * RIFT_TIME.seam * 0.5, LIFE);
    expect(early.seam).toBeGreaterThan(0.3);
    expect(early.seam).toBeLessThan(1);
    expect(early.width).toBe(0);
    const seamDone = riftPhase(RIFT_TIME.open * RIFT_TIME.seam, LIFE);
    expect(seamDone.seam).toBeCloseTo(1, 6);
    // (the flash peaks as it tears, and is gone well before it is open)
    const torn = riftPhase(RIFT_TIME.open * RIFT_TIME.flash, LIFE);
    expect(torn.flash).toBeCloseTo(1, 6);
    expect(riftPhase(RIFT_TIME.open * 0.9, LIFE).flash).toBe(0);
    expect(riftPhase(0.01, LIFE).flash).toBe(0);
  });

  it('opens wider as it goes, past its size a little and back, and holds there', () => {
    let last = -1;
    let most = 0;
    for (let a = RIFT_TIME.open * RIFT_TIME.seam; a <= RIFT_TIME.open; a += 0.01) {
      const { width } = riftPhase(a, LIFE);
      most = Math.max(most, width);
      if (width < 1) expect(width).toBeGreaterThanOrEqual(last - 1e-9);
      last = width;
    }
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThan(1.12);
    expect(riftPhase(RIFT_TIME.open, LIFE).width).toBeCloseTo(1, 6);
    const held = riftPhase(LIFE / 2, LIFE);
    expect(held.seam).toBe(1);
    expect(held.open).toBe(1);
    expect(held.flash).toBe(0);
    expect(Math.abs(held.width - 1)).toBeLessThan(0.04); // (it breathes, a little)
  });

  it('is open enough to take a ship only once it has torn wide', () => {
    expect(riftPhase(RIFT_TIME.open * 0.5, LIFE).open).toBeLessThan(0.9);
    expect(riftPhase(RIFT_TIME.open, LIFE).open).toBe(1);
  });

  it('closes to a seam and then to nothing within its close, a spark as it goes', () => {
    const start = LIFE - RIFT_TIME.close;
    expect(riftPhase(start, LIFE).width).toBeCloseTo(riftPhase(LIFE / 2, LIFE).width, 1);
    const half = riftPhase(start + RIFT_TIME.close * 0.7, LIFE);
    expect(half.width).toBe(0);
    expect(half.seam).toBeGreaterThan(0);
    expect(half.open).toBeLessThan(0.9);
    let spark = 0;
    for (let a = start; a <= LIFE; a += 0.005) spark = Math.max(spark, riftPhase(a, LIFE).flash);
    expect(spark).toBeGreaterThan(0.3);
    expect(riftPhase(LIFE, LIFE).seam).toBe(0);
  });

  it('closes within a second, so a rift asked to close is gone the next second', () => {
    expect(RIFT_TIME.close).toBeLessThan(1);
    expect(RIFT_TIME.open).toBeLessThan(LIFE / 4);
  });
});

describe('flying into it', () => {
  const at = [0, 0, 0];
  it('takes a ship whose path this frame went through its mouth, however fast', () => {
    expect(riftCrossed([-20, 0, 1], [20, 0, 1], at, 3.2)).toBe(true); // (40 units in a frame: the pulse drive's)
    expect(riftCrossed([-20, 0, 4], [20, 0, 4], at, 3.2)).toBe(false);
    expect(riftCrossed([10, 0, 0], [5, 0, 0], at, 3.2)).toBe(false); // (short of it)
    expect(riftCrossed([1, 0, 0], [1, 0, 0], at, 3.2)).toBe(true); // (still, inside)
  });

  it('reads a leap (a jump, a respawn, a teleport) as where the ship is now, not as a path', () => {
    expect(riftCrossed([-5000, 0, 0], [5000, 0, 0], at, 3.2)).toBe(false);
    expect(riftCrossed([-5000, 0, 0], [1, 0, 0], at, 3.2)).toBe(true);
    expect(riftCrossed(null, [1, 0, 0], at, 3.2)).toBe(true);
  });
});

describe('its pull', () => {
  const at = [0, 0, 0];
  const r = 4;
  const len = (v) => Math.hypot(...v);
  it('draws a ship near it toward its mouth, harder the nearer, and nothing past its reach', () => {
    const near = riftDrift({ x: 6, y: 0, z: 0 }, at, r, 1, 1);
    const far = riftDrift({ x: 12, y: 0, z: 0 }, at, r, 1, 1);
    expect(near[0]).toBeLessThan(0);
    expect(near[1]).toBe(0);
    expect(len(near)).toBeGreaterThan(len(far));
    expect(riftDrift({ x: r * RIFT_PULL.reach + 0.01, y: 0, z: 0 }, at, r, 1, 1)).toEqual([0, 0, 0]);
  });

  it('is gentle: slower than the cruise, so the boost always gets away', () => {
    for (let d = 0.5; d < r * RIFT_PULL.reach; d += 0.5) expect(len(riftDrift({ x: d, y: 0, z: 0 }, at, r, 1, 1))).toBeLessThanOrEqual(RIFT_PULL.most + 1e-9);
    expect(RIFT_PULL.most).toBeLessThan(3.3);
  });

  it('pulls with how open it is, never past its middle, and not at all while it is shut', () => {
    expect(riftDrift({ x: 6, y: 0, z: 0 }, at, r, 0, 1)).toEqual([0, 0, 0]);
    expect(len(riftDrift({ x: 6, y: 0, z: 0 }, at, r, 0.5, 1))).toBeCloseTo(len(riftDrift({ x: 6, y: 0, z: 0 }, at, r, 1, 1)) / 2, 9);
    const step = riftDrift({ x: 0.01, y: 0, z: 0 }, at, r, 1, 10);
    expect(Math.abs(step[0])).toBeLessThanOrEqual(0.01 + 1e-12);
    expect(riftDrift({ x: 0, y: 0, z: 0 }, at, r, 1, 1)).toEqual([0, 0, 0]);
  });

  it('reaches further for a bigger one (a wormhole’s)', () => {
    expect(len(riftDrift({ x: 30, y: 0, z: 0 }, at, 12, 1, 1))).toBeGreaterThan(0);
    expect(len(riftDrift({ x: 30, y: 0, z: 0 }, at, 4, 1, 1))).toBe(0);
  });
});

describe('the rift as a black hole: what it takes of everything else near it', () => {
  const R = 4;
  const mouth = [100, 20, -50];
  const axis = [0, 0, 1]; // (facing you, down +z)
  const len3 = (v) => Math.hypot(v[0], v[1], v[2]);
  const dist = (p) => Math.hypot(p[0] - mouth[0], p[1] - mouth[1], p[2] - mouth[2]);
  // a thing let go at p with velocity v, flown at 60 a second: how near it came, how far it got, when it was swallowed
  const fly = (p, v, { secs = 12, heavy = 1, open = 1 } = {}) => {
    let at = [...p];
    let vel = [...v];
    let most = dist(p);
    for (let i = 0; i < secs * 60; i++) {
      vel = riftFall(vel, at, mouth, axis, R, open, 1 / 60, heavy);
      at = at.map((x, k) => x + vel[k] / 60);
      most = Math.max(most, dist(at));
      if (dist(at) < RIFT_WELL.gulp * R) return { gone: (i + 1) / 60, most };
    }
    return { gone: null, most };
  };

  it('has no pull past its reach, or while it is shut', () => {
    expect(riftFlow([mouth[0] + RIFT_WELL.reach * R + 1, mouth[1], mouth[2]], mouth, axis, R, 1)).toBeNull();
    expect(riftFlow([mouth[0] + 10, mouth[1], mouth[2]], mouth, axis, R, 0)).toBeNull();
    expect(riftFall([1, 2, 3], [mouth[0] + 1000, 0, 0], mouth, axis, R, 1, 0.1)).toEqual([1, 2, 3]);
  });

  it('draws in, faster the nearer, no faster than its most', () => {
    const far = riftFlow([mouth[0] + 28, mouth[1], mouth[2]], mouth, axis, R, 1);
    const near = riftFlow([mouth[0] + 4, mouth[1], mouth[2]], mouth, axis, R, 1);
    expect(far[0]).toBeLessThan(0); // (in, toward the mouth)
    expect(-near[0]).toBeGreaterThan(-far[0] * 3);
    expect(-riftFlow([mouth[0] + 0.01, mouth[1], mouth[2]], mouth, axis, R, 1)[0]).toBeCloseTo(RIFT_WELL.most, 6);
  });

  it('whirls round the way the mouth faces, and not along it', () => {
    const f = riftFlow([mouth[0] + 10, mouth[1], mouth[2]], mouth, axis, R, 1);
    expect(Math.abs(f[1])).toBeGreaterThan(Math.abs(f[0])); // (round it, more than in)
    expect(f[2]).toBeCloseTo(0, 9);
    const straight = riftFlow([mouth[0], mouth[1], mouth[2] + 10], mouth, axis, R, 1);
    expect(Math.hypot(straight[0], straight[1])).toBeCloseTo(0, 9);
  });

  it('swallows a rock let go at rest well out, in a few seconds, never throwing it further out', () => {
    const { gone, most } = fly([mouth[0] + 0.8 * RIFT_WELL.reach * R, mouth[1] + 3, mouth[2] - 4], [0, 0, 0]);
    expect(gone).toBeGreaterThan(1.5);
    expect(gone).toBeLessThan(6);
    expect(most).toBeLessThan(0.8 * RIFT_WELL.reach * R + 5.1);
  });

  it('takes one crossing its mouth fast too, on a curve', () => {
    const { gone } = fly([mouth[0] + 20, mouth[1], mouth[2]], [0, 12, 0]);
    expect(gone).not.toBeNull();
    expect(gone).toBeLessThan(8);
  });

  it('takes a heavy moonlet slower', () => {
    const p = [mouth[0] + 24, mouth[1], mouth[2]];
    expect(fly(p, [0, 0, 0], { heavy: 3 }).gone).toBeGreaterThan(fly(p, [0, 0, 0]).gone);
  });

  it('draws a thing out along its fall only past a cruise, and three times at most', () => {
    expect(riftStretch(5)).toBe(0);
    expect(riftStretch(12)).toBe(0);
    expect(riftStretch(24)).toBeCloseTo(1, 9);
    expect(riftStretch(400)).toBe(3);
  });

  it('tears a ship apart or swallows it whole, by the throw', () => {
    expect(riftFate(() => 0)).toBe('torn');
    expect(riftFate(() => 0.99)).toBe('whole');
  });

  it('brings rocks, a moonlet and a ship of its own, inside its reach and clear of its lip, across your view', () => {
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const eye = [mouth[0], mouth[1], mouth[2] + 60];
    const reach = RIFT_WELL.reach * R;
    const f = riftFeed(mouth, eye, R, rand);
    expect(f.rocks.length).toBeGreaterThan(8);
    for (const rock of [...f.rocks, f.moon]) {
      expect(dist(rock.at)).toBeLessThan(reach);
      expect(dist(rock.at)).toBeGreaterThan(RIFT_WELL.lip * R);
      // (more across the view than along it: seen round the mouth, not hidden behind it)
      expect(Math.hypot(rock.at[0] - mouth[0], rock.at[1] - mouth[1])).toBeGreaterThan(Math.abs(rock.at[2] - mouth[2]));
    }
    for (const rock of f.rocks) expect(len3(rock.vel)).toBeGreaterThan(0);
    expect(f.ship).toHaveLength(3);
    expect(f.ship[2]).toEqual(mouth);
    expect(dist(f.ship[0])).toBeLessThan(reach);
    expect(dist(f.ship[0])).toBeGreaterThan(reach * 0.5);
  });

  it('swallows every rock it brings', () => {
    let s = 11;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const f = riftFeed(mouth, [mouth[0] + 30, mouth[1] + 10, mouth[2] + 50], R, rand);
    const axisTo = (() => {
      const e = [30, 10, 50];
      const l = Math.hypot(...e);
      return e.map((v) => v / l);
    })();
    for (const rock of f.rocks) {
      let at = [...rock.at];
      let vel = [...rock.vel];
      let gone = false;
      for (let i = 0; i < 12 * 60 && !gone; i++) {
        vel = riftFall(vel, at, mouth, axisTo, R, 1, 1 / 60);
        at = at.map((x, k) => x + vel[k] / 60);
        gone = dist(at) < RIFT_WELL.gulp * R + rock.size * 0.5;
      }
      expect(gone).toBe(true);
    }
  });
});
