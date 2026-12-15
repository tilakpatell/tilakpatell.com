import { describe, expect, it } from 'vitest';
import { FEEL, createSpeedFeel, feltBy, levelsAt } from './speedFeel';

// each map's own drive: the universe map's (ship.js: cruise 3.3, boost 12,
// the pulse drive 300, super speed three times it) and a galaxy system's
// (space.js's PULSE 120, the same overdrive)
const UNIVERSE = { cruise: 3.3, boost: 12, top: 900 };
const GALAXY = { cruise: 3.3, boost: 12, top: 360 };
const DT = 1 / 60;

// a feel flown along `speeds` (one a frame), the boost held where `held` says
function fly(speeds, { map = UNIVERSE, held = () => true, reduced = false } = {}) {
  const feel = createSpeedFeel();
  return speeds.map((speed, i) => ({ speed, ...structuredClone(feel.step({ ...map, speed, pressing: held(i), dt: DT, reduced })) }));
}
const hold = (speed, n) => Array(n).fill(speed);

describe('how fast feels: the levels', () => {
  it('reads the boost from cruise to the boost, and super speed past it to the top', () => {
    expect(levelsAt({ ...UNIVERSE, speed: UNIVERSE.cruise })).toEqual({ rush: 0, warp: 0 });
    expect(levelsAt({ ...UNIVERSE, speed: 12 })).toEqual({ rush: 1, warp: 0 });
    expect(levelsAt({ ...UNIVERSE, speed: 900 }).warp).toBeCloseTo(1, 9);
    expect(levelsAt({ ...UNIVERSE, speed: 5000 }).warp).toBe(1);
    // (by the log of the speed: halfway is the boost and the top's geometric middle)
    expect(levelsAt({ ...UNIVERSE, speed: Math.sqrt(12 * 900) }).warp).toBeCloseTo(0.5, 9);
    // (backing up is no boost)
    expect(levelsAt({ ...UNIVERSE, speed: -1.5 })).toEqual({ rush: 0, warp: 0 });
  });
  it('reads the same on either map for the same share of its own drive', () => {
    for (const k of [0.25, 0.5, 0.9]) {
      const at = (m) => levelsAt({ ...m, speed: m.boost * (m.top / m.boost) ** k }).warp;
      expect(at(GALAXY)).toBeCloseTo(at(UNIVERSE), 9);
    }
  });
});

describe('how fast feels: speeding up', () => {
  it('goes on growing past the boost into super speed, which the old streak never did', () => {
    const at = (speed) => fly(hold(speed, 240)).at(-1);
    const boost = at(12);
    const pulse = at(300);
    const top = at(900);
    expect(pulse.blur).toBeGreaterThan(boost.blur);
    expect(top.blur).toBeGreaterThan(pulse.blur);
    expect(top.blur).toBeLessThanOrEqual(0.25);
    expect(top.lines.stretch).toBeLessThanOrEqual(0.16);
    expect(boost.lines.stretch).toBe(0);
    expect(top.lines.stretch).toBeGreaterThan(pulse.lines.stretch);
    expect(top.blur).toBeLessThanOrEqual(1);
  });
  it('draws no streaks at the boost, and leaves the sky be (the Starlight shift was taken out)', () => {
    const boost = fly(hold(12, 240)).at(-1);
    expect(boost).not.toHaveProperty('streaks');
    expect(boost).not.toHaveProperty('beta');
    expect(FEEL).not.toHaveProperty('beta');
  });
  it('does not pulse the picture on each tap of boost at a steady speed', () => {
    const speeds = hold(12, 120);
    const tapping = fly(speeds, { held: (i) => i % 8 < 4 });
    const held = fly(speeds);
    for (const [i, look] of tapping.entries()) {
      expect(look.pace).toBe(held[i].pace);
      expect(look.blur).toBe(held[i].blur);
      expect(look.lines).toEqual(held[i].lines);
      expect(look.surge ?? 0).toBe(0);
      expect(look.rumble ?? 0).toBe(0);
    }
  });
  it('lights the boost once as it’s pressed, and again only after a let-go', () => {
    const speeds = hold(12, 40);
    const held = (i) => i < 15 || i >= 25;
    const lit = fly(speeds, { held }).map((f, i) => (f.lit ? i : -1)).filter((i) => i >= 0);
    expect(lit).toEqual([0, 25]);
  });
  it('keeps the lens and bloom steady all the way up through the boost and super speed', () => {
    const speeds = [...hold(3.3, 30), ...hold(12, 90), ...hold(900, 120)];
    for (const look of fly(speeds)) {
      expect(look.fov ?? 0).toBe(0);
      expect(look.flash ?? 0).toBe(0);
    }
  });
  it('doesn’t light under the cruise’s 0.7, as the scenes never did', () => {
    expect(fly([1]).at(0).lit).toBe(false);
  });
  it('builds the lines smoothly, without steps or a second hit on crossing into super speed', () => {
    const f = fly(Array.from({ length: 180 }, (_, i) => Math.min(900, 12 + i * 10)));
    for (let i = 1; i < f.length; i++) {
      expect(f[i].lines.stretch).toBeGreaterThanOrEqual(f[i - 1].lines.stretch);
      expect(f[i].lines.stretch - f[i - 1].lines.stretch).toBeLessThan(0.01);
    }
  });
});

describe('how fast feels: slowing down', () => {
  // out of super speed as the drive drops you (900 to the boost in about
  // 0.7 s, ship.js's drop), then easing off the boost to the cruise
  const dropping = [...hold(900, 120), ...Array.from({ length: 42 }, (_, i) => 900 - (i + 1) * 21), ...hold(12, 30), ...Array.from({ length: 30 }, (_, i) => 12 - ((i + 1) * 8.7) / 30), ...hold(3.3, 120)];
  const held = (i) => i < 120;

  it('brakes without a flash, jolt or rebound and lets the lines clear promptly', () => {
    const f = fly(dropping, { held });
    const atBoost = dropping.indexOf(12, 120);
    for (let i = atBoost; i < f.length; i++) {
      expect(f[i].flash ?? 0).toBe(0);
      expect(f[i].jolt ?? 0).toBe(0);
      expect(f[i].fov ?? 0).toBe(0);
      expect(f[i].lines.stretch).toBeLessThanOrEqual(f[i - 1].lines.stretch);
    }
    expect(f[atBoost + 30].warp).toBeLessThan(0.12);
  });
  it('releases the effect with the drive, including after a short tap', () => {
    const f = fly([...hold(900, 12), ...hold(0, 60)], { held: (i) => i < 12 });
    expect(f[12].warp).toBeGreaterThan(0);
    expect(f.at(-1).warp).toBeLessThan(0.01);
    expect(f.at(-1).rush).toBeLessThan(0.01);
  });
  it('eases every part of it frame to frame, with nothing cut', () => {
    const f = fly(dropping, { held });
    for (let i = 1; i < f.length; i++) {
      expect(f[i].fov ?? 0).toBe(0);
      expect(Math.abs(f[i].blur - f[i - 1].blur)).toBeLessThan(0.06);
      expect(Math.abs(f[i].lines.stretch - f[i - 1].lines.stretch)).toBeLessThan(0.02);
    }
    expect(f.at(-1).blur).toBeLessThan(0.01);
    expect(f.at(-1).lines.stretch).toBeLessThan(0.001);
  });
  it('sets off from still and settles still, never turning a corner as the speed does', () => {
    // (the speed as ship.js steps it: the cruise, the boost lit and gaining 6.48 a second, then let go, braking at 10)
    const speeds = [...hold(3.3, 60)];
    for (let v = 3.3; v < 12; ) speeds.push((v = Math.min(12, v + 6.48 * DT)));
    speeds.push(...hold(12, 90));
    for (let v = 12; v > 3.3; ) speeds.push((v = Math.max(3.3, v - 10 * DT)));
    speeds.push(...hold(3.3, 120));
    const f = fly(speeds, { held: (i) => i >= 60 && speeds[i] > 3.3 + 1e-9 && i < speeds.lastIndexOf(12) });
    // The speed’s corners should not turn into a visible step in the view.
    const turn = (k) => Math.max(...f.slice(2).map((x, i) => Math.abs(x[k] - 2 * f[i + 1][k] + f[i][k])));
    expect(turn('blur')).toBeLessThan(0.0004);
    expect(turn('pace')).toBeLessThan(0.05);
  });
});

describe('how fast feels: held still', () => {
  it('under reduced motion: no picture of it, but the boost still says it lit', () => {
    const f = fly(hold(900, 120), { reduced: true });
    expect(f[0].lit).toBe(true);
    for (const x of f) {
      expect(x.blur + x.rush + x.warp + x.lines.stretch + x.lines.speed).toBe(0);
      expect(x.pace).toBe(0);
    }
  });
  it('starts again from nothing on reset (a landing, a crash, a pose)', () => {
    const feel = createSpeedFeel();
    for (let i = 0; i < 120; i++) feel.step({ ...UNIVERSE, speed: 900, pressing: true, dt: DT });
    feel.reset();
    expect(feel.look.rush).toBe(0);
    expect(feel.look.warp).toBe(0);
    const after = feel.step({ ...UNIVERSE, speed: 12, pressing: true, dt: DT });
    expect(after.lit).toBe(true);
    // (and the chase camera's speed as it is: a landing or a crash puts the ship where it puts it)
    expect(after.pace).toBe(12);
  });
  it('can be held at least so high, as a dive holds it', () => {
    const feel = createSpeedFeel();
    feel.atLeast(0.8);
    expect(feel.look.rush).toBe(0.8);
    feel.atLeast(0.2);
    expect(feel.look.rush).toBe(0.8);
  });
});

describe('how fast feels: the chase camera’s speed', () => {
  it('eases onto the speed as a level does, from still, and back', () => {
    const speeds = [...hold(3.3, 30), ...hold(12, 90), ...hold(3.3, 120)];
    const f = fly(speeds, { held: () => false });
    // (the first step takes it as it is)
    expect(f[0].pace).toBe(3.3);
    // (the frame the speed leaps, the camera's hardly moved: the square of one ease's share)
    expect(f[30].pace - 3.3).toBeLessThan(8.7 * (FEEL.pace.rate * DT) ** 2 + 1e-9);
    expect(f[119].pace).toBeCloseTo(12, 1);
    expect(f.at(-1).pace).toBeCloseTo(3.3, 1);
    for (const x of f) {
      expect(x.pace).toBeGreaterThanOrEqual(3.3 - 1e-9);
      expect(x.pace).toBeLessThanOrEqual(12 + 1e-9);
    }
  });
  it('reads the ship’s own speed where it’s given, backing up too, capped at boost', () => {
    const feel = createSpeedFeel();
    expect(feel.step({ ...UNIVERSE, speed: 5, along: -1.5, dt: DT }).pace).toBe(1.5);
    const top = fly(hold(900, 240)).at(-1);
    expect(top.pace).toBeCloseTo(12, 6);
  });
});

describe('how fast feels, in a scene', () => {
  it('leaves existing hit and crash effects alone even on ignition and braking', () => {
    for (const st of [{ flare: 1, shake: 0, kick: 0 }, { flare: 1.2, shake: 0.2, kick: 0.6 }]) {
      const before = { ...st };
      for (const look of fly([...hold(900, 90), ...hold(0, 90)])) {
        feltBy(look, st);
        expect(st).toEqual({ ...before, streak: look.rush, boosting: look.boosting });
      }
    }
  });
  it('says the boost is held as the scenes always did: pressed with the throttle on, and moving', () => {
    expect(fly([12]).at(0).boosting).toBe(true);
    expect(fly([1]).at(0).boosting).toBe(false);
    expect(fly([12], { held: () => false }).at(0).boosting).toBe(false);
  });
});
