import { describe, expect, it } from 'vitest';
import { FEEL, bump, createSpeedFeel, feltBy, levelsAt } from './speedFeel';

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
    for (const k of ['blur', 'fov']) {
      expect(pulse[k]).toBeGreaterThan(boost[k] + 0.05);
      expect(top[k]).toBeGreaterThan(pulse[k]);
    }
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
  it('surges the ship away as the boost lights, dying back while it holds, and rumbles while it burns', () => {
    const f = fly(hold(12, 120));
    // (from nothing, so the camera never steps: all of it a fifth of a second in, then dying back)
    expect(f[0].surge).toBe(0);
    const most = f.reduce((m, x, i) => (x.surge > f[m].surge ? i : m), 0);
    expect(f[most].surge).toBeGreaterThan(0.99);
    expect(most * DT).toBeCloseTo(Math.LN2 / FEEL.surge, 1);
    for (let i = 1; i < f.length; i++) expect(Math.abs(f[i].surge - f[i - 1].surge)).toBeLessThan(0.25);
    // (and setting off from still: a frame in, under the square of its rate's share of the frame, Boost.lean's surge_sets_off_still)
    expect(f[1].surge).toBeLessThanOrEqual(16 * (FEEL.surge * DT) ** 2);
    expect(f[1].surge).toBeLessThan(f[2].surge / 3);
    expect(f[119].surge).toBeLessThan(0.01);
    // (a rumble the boost's own, more as it lights: under a crash's knock, 0.9)
    expect(f[119].rumble).toBeCloseTo(FEEL.rumble.rush, 2);
    expect(Math.max(...f.map((x) => x.rumble))).toBeGreaterThan(FEEL.rumble.rush);
    expect(Math.max(...f.map((x) => x.rumble))).toBeLessThan(0.6);
    // let go, the rumble goes with the boost
    const gone = fly([...hold(12, 60), ...hold(3.3, 240)], { held: (i) => i < 60 }).at(-1);
    expect(gone.rumble).toBeLessThan(0.002);
  });
  it('lights the boost once as it’s pressed, and again only after a let-go', () => {
    const speeds = hold(12, 40);
    const held = (i) => i < 15 || i >= 25;
    const lit = fly(speeds, { held }).map((f, i) => (f.lit ? i : -1)).filter((i) => i >= 0);
    expect(lit).toEqual([0, 25]);
  });
  it('swells the lens and flares the bloom as it lights, from nothing and back to it, never in a frame', () => {
    const f = fly(hold(12, 120));
    const levelsOnly = (x) => FEEL.fov.rush * x.rush ** 1.4 + FEEL.fov.warp * x.warp ** 1.5;
    // (the lens's swell was the scene's kick, 2° the frame it lit)
    expect(f[0]).not.toHaveProperty('kick');
    expect(f[0].flash).toBe(0);
    expect(f[0].fov - levelsOnly(f[0])).toBe(0);
    const most = f.reduce((m, x, i) => (x.flash > f[m].flash ? i : m), 0);
    expect(f[most].flash).toBeCloseTo(FEEL.flash.lit, 2);
    expect(f[most].fov - levelsOnly(f[most])).toBeCloseTo(FEEL.swell.lit, 2);
    expect(most * DT).toBeCloseTo(Math.LN2 / FEEL.surge, 1);
    // (a flash of 0 asks nothing: the bloom's own is 1)
    const flare = (x) => Math.max(1, x.flash);
    for (let i = 1; i < f.length; i++) {
      expect(Math.abs(flare(f[i]) - flare(f[i - 1]))).toBeLessThan(0.15);
      expect(Math.abs(f[i].fov - f[i - 1].fov)).toBeLessThan(0.6);
    }
    expect(f.at(-1).flash).toBe(0);
  });
  it('doesn’t light under the cruise’s 0.7, as the scenes never did', () => {
    expect(fly([1]).at(0).lit).toBe(false);
  });
  it('flashes once going into super speed, swelling from nothing', () => {
    // (the boost not pressed, so its own flash isn't in it)
    const speeds = Array.from({ length: 180 }, (_, i) => Math.min(900, 12 + i * 10));
    const f = fly(speeds, { held: () => false });
    const into = f.map((x, i) => (x.into ? i : -1)).filter((i) => i >= 0);
    expect(into).toHaveLength(1);
    expect(f[into[0]].flash).toBe(0);
    expect(Math.max(...f.map((x) => x.flash))).toBeCloseTo(FEEL.flash.into, 2);
  });
});

describe('how fast feels: slowing down', () => {
  // out of super speed as the drive drops you (900 to the boost in about
  // 0.7 s, ship.js's drop), then easing off the boost to the cruise
  const dropping = [...hold(900, 120), ...Array.from({ length: 42 }, (_, i) => 900 - (i + 1) * 21), ...hold(12, 30), ...Array.from({ length: 30 }, (_, i) => 12 - ((i + 1) * 8.7) / 30), ...hold(3.3, 120)];
  const held = (i) => i < 120;

  it('drops out once, with a flash and a jolt, and the lens pulls in past where it settles', () => {
    const f = fly(dropping, { held });
    const out = f.map((x, i) => (x.out ? i : -1)).filter((i) => i >= 0);
    expect(out).toHaveLength(1);
    // (each from nothing the frame it drops out, at its most halfway through the lurch)
    const lurch = f.slice(out[0], out[0] + Math.ceil(60 / FEEL.brake) + 1);
    expect(lurch[0].flash).toBe(0);
    expect(lurch[0].jolt).toBe(0);
    expect(Math.max(...lurch.map((x) => x.flash))).toBeCloseTo(FEEL.flash.out, 2);
    expect(Math.max(...lurch.map((x) => x.jolt))).toBeCloseTo(FEEL.jolt.out, 2);
    expect(lurch.at(-1).flash + lurch.at(-1).jolt).toBe(0);
    // (the lurch: the lens under what the levels alone would give it, by all of the dip at its most)
    const levelsOnly = (x) => FEEL.fov.rush * x.rush ** 1.4 + FEEL.fov.warp * x.warp ** 1.5;
    expect(Math.min(...lurch.map((x) => x.fov - levelsOnly(x)))).toBeCloseTo(-FEEL.fov.dip, 2);
    expect(lurch[0].fov - levelsOnly(lurch[0])).toBeCloseTo(0, 3);
  });
  it('lets go slower than it takes hold, so the slow-down shows', () => {
    const f = fly(dropping, { held });
    // still well into the look a quarter of a second after the drive's dropped you to the boost
    const atBoost = dropping.indexOf(12, 120);
    expect(f[atBoost + 15].warp).toBeGreaterThan(0.2);
    // and rising, the same distance takes less time than falling it
    const up = fly(hold(900, 240)).findIndex((x) => x.warp > 0.8);
    const down = f.slice(120).findIndex((x) => x.warp < 0.2);
    expect(down).toBeGreaterThan(up);
  });
  it('eases every part of it frame to frame, with nothing cut', () => {
    const f = fly(dropping, { held });
    for (let i = 1; i < f.length; i++) {
      expect(Math.abs(f[i].fov - f[i - 1].fov)).toBeLessThan(0.6);
      expect(Math.abs(f[i].blur - f[i - 1].blur)).toBeLessThan(0.06);
      expect(Math.abs(f[i].lines.stretch - f[i - 1].lines.stretch)).toBeLessThan(0.02);
    }
    expect(f.at(-1).blur).toBeLessThan(0.01);
    expect(f.at(-1).fov).toBeCloseTo(0, 1);
  });
  it('sets off from still and settles still, never turning a corner as the speed does', () => {
    // (the speed as ship.js steps it: the cruise, the boost lit and gaining 6.48 a second, then let go, braking at 10)
    const speeds = [...hold(3.3, 60)];
    for (let v = 3.3; v < 12; ) speeds.push((v = Math.min(12, v + 6.48 * DT)));
    speeds.push(...hold(12, 90));
    for (let v = 12; v > 3.3; ) speeds.push((v = Math.max(3.3, v - 10 * DT)));
    speeds.push(...hold(3.3, 120));
    const f = fly(speeds, { held: (i) => i >= 60 && speeds[i] > 3.3 + 1e-9 && i < speeds.lastIndexOf(12) });
    // how much each part's change changes from one frame to the next: one ease alone took the speed's
    // corners straight into the picture, the blur's 0.0005 a frame and the lens's 2° kick in a frame
    const turn = (k) => Math.max(...f.slice(2).map((x, i) => Math.abs(x[k] - 2 * f[i + 1][k] + f[i][k])));
    expect(turn('blur')).toBeLessThan(0.0004);
    expect(turn('fov')).toBeLessThan(0.1);
    expect(turn('pace')).toBeLessThan(0.05);
    expect(turn('surge')).toBeLessThan(0.05);
  });
});

describe('how fast feels: held still', () => {
  it('under reduced motion: no picture of it, but the boost still says it lit', () => {
    const f = fly(hold(900, 120), { reduced: true });
    expect(f[0].lit).toBe(true);
    for (const x of f) {
      expect(x.blur + x.fov + x.flash + x.jolt + x.surge + x.rumble + x.lines.stretch).toBe(0);
      // (the chase camera's speed taken as it is)
      expect(x.pace).toBe(12 * FEEL.pace.most);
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
  it('reads the ship’s own speed where it’s given, backing up too, held to so many boosts', () => {
    const feel = createSpeedFeel();
    expect(feel.step({ ...UNIVERSE, speed: 5, along: -1.5, dt: DT }).pace).toBe(1.5);
    const top = fly(hold(900, 240)).at(-1);
    expect(top.pace).toBeCloseTo(12 * FEEL.pace.most, 6);
  });
});

describe('a moment’s curve', () => {
  it('is nothing as it starts and still there, all of it halfway, and gone again', () => {
    expect(bump(1)).toBe(0);
    expect(bump(0.5)).toBe(1);
    expect(bump(0)).toBe(0);
    for (let s = 0; s <= 1; s += 0.01) {
      expect(bump(s)).toBeGreaterThanOrEqual(0);
      expect(bump(s)).toBeLessThanOrEqual(1);
      // (still as it starts: under 16 (1 − s)², Boost.lean's surge_sets_off_still)
      expect(bump(s)).toBeLessThanOrEqual(16 * (1 - s) ** 2 + 1e-12);
    }
  });
});

describe('how fast feels, in a scene', () => {
  it('asks the scene’s flare and shake for the moment, never less than they are', () => {
    const st = { flare: 1, kick: 0, shake: 0.9 };
    feltBy({ flash: 1.5, jolt: 0.3, rumble: 0.1, rush: 0.4, surge: 0.5, boosting: true }, st);
    expect(st).toEqual({ flare: 1.5, kick: 0, shake: 0.9, streak: 0.4, surge: 0.5, boosting: true });
    feltBy({ flash: 0, jolt: 0, rumble: 0, rush: 0, surge: 0, boosting: false }, st);
    expect(st).toEqual({ flare: 1.5, kick: 0, shake: 0.9, streak: 0, surge: 0, boosting: false });
  });
  it('shakes with the boost’s rumble where nothing knocks harder', () => {
    const st = { flare: 1, kick: 0, shake: 0, streak: 0, boosting: false };
    feltBy({ flash: 0, jolt: 0, rumble: 0.15, rush: 1, surge: 0, boosting: true }, st);
    expect(st.shake).toBe(0.15);
  });
  it('says the boost is held as the scenes always did: pressed with the throttle on, and moving', () => {
    expect(fly([12]).at(0).boosting).toBe(true);
    expect(fly([1]).at(0).boosting).toBe(false);
    expect(fly([12], { held: () => false }).at(0).boosting).toBe(false);
  });
});
