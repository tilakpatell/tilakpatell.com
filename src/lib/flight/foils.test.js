import { describe, expect, it } from 'vitest';
import { FOILS, FOIL_CALM, FOIL_OPEN_DEG, HINGE, createFoilWant, foilsFor, FOIL_TIME, createFoilMotion, foilAngle, mouthAt, nozzleAt, openOf, travel, turnAbout } from './foils';

const near = (a, b, e = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) <= e);

describe('the X-wing’s wings: their hinges, the angle over time, and what rides on them', () => {
  it('has four wings, each hinged on its root’s inner bottom edge along the fuselage, a mirror of the others', () => {
    expect(FOILS.map((f) => f.id)).toEqual(['upper-port', 'lower-port', 'upper-starboard', 'lower-starboard']);
    for (const f of FOILS) {
      // (the one hinge line, mirrored: every wing's from HINGE)
      expect(Math.abs(f.hinge[0])).toBe(HINGE.x);
      expect(f.hinge[1]).toBe(HINGE.y);
      expect(Math.abs(f.axis[2])).toBe(1);
      expect(f.part).toBe(`foil-${f.id}`);
    }
    expect(FOIL_OPEN_DEG).toBeGreaterThan(10);
    expect(FOIL_OPEN_DEG).toBeLessThan(22);
  });

  it('opens each wing’s tip away from its pair, and keeps its root edge where it is', () => {
    const angle = foilAngle(1);
    for (const f of FOILS) {
      const tip = turnAbout([Math.sign(f.hinge[0]) * 5, f.upper ? 0.05 : -0.05, 3], f, angle);
      // (the upper wings' tips rise, the lower wings' fall)
      if (f.upper) expect(tip[1]).toBeGreaterThan(1);
      else expect(tip[1]).toBeLessThan(-1);
      expect(near(turnAbout(f.hinge, f, angle), f.hinge)).toBe(true);
      expect(near(turnAbout([f.hinge[0], 0, -2], f, angle), [f.hinge[0], 0, -2])).toBe(true);
    }
    // shut, nothing moves
    expect(near(turnAbout([5, 0.3, 1], FOILS[0], foilAngle(0)), [5, 0.3, 1])).toBe(true);
  });

  it('carries each nozzle and gun mouth with its wing, the gas still leaving astern and the bolt still going forward', () => {
    const shut = nozzleAt(0, 0);
    expect(near(shut.at, [1.495, 0.7665, 5.98])).toBe(true);
    const open = nozzleAt(0, 1);
    expect(open.at[1]).toBeGreaterThan(shut.at[1]);
    expect(open.at[2]).toBeCloseTo(5.98, 9);
    expect(near(open.aft, [0, 0, 1])).toBe(true);
    for (let i = 0; i < 4; i++) {
      const s = mouthAt(i, 0);
      const o = mouthAt(i, 1);
      expect(Math.abs(s.at[0])).toBeCloseTo(5.15, 2);
      expect(Math.abs(o.at[1])).toBeGreaterThan(Math.abs(s.at[1]) + 1);
      expect(near(o.dir, [0, 0, -1])).toBe(true);
    }
    // open, the four guns stand evenly round the nose: as far from the axis each, a square's corners
    const r = [0, 1, 2, 3].map((i) => Math.hypot(mouthAt(i, 1).at[0], mouthAt(i, 1).at[1]));
    for (const v of r) expect(v).toBeCloseTo(r[0], 6);
  });

  it('keeps each nozzle and gun mouth on its own side whatever the hinge, and shut, where the file has them', () => {
    const hinges = [HINGE, { x: 0.5, y: 0, z: 3.465 }, { x: 0, y: 0, z: 3.465 }];
    for (const h of hinges) {
      const foils = foilsFor(h);
      expect(foils.map((f) => f.side)).toEqual([1, 1, -1, -1]);
      for (let i = 0; i < 4; i++) {
        // shut, the same place for every hinge
        expect(near(nozzleAt(i, 0, h).at, nozzleAt(i, 0).at)).toBe(true);
        expect(near(mouthAt(i, 0, h).at, mouthAt(i, 0).at)).toBe(true);
        // open, still on its own side, never at the middle
        expect(Math.sign(nozzleAt(i, 1, h).at[0])).toBe(foils[i].side);
        expect(Math.abs(mouthAt(i, 1, h).at[0])).toBeGreaterThan(4);
      }
    }
    // the middle line lifts an upper nozzle higher than the root's hinge does
    expect(nozzleAt(0, 1, hinges[2]).at[1]).toBeGreaterThan(nozzleAt(0, 1).at[1]);
  });

  it('travels in about two seconds: slowly away, evenly through, and a small settle off the stop, never past it', () => {
    expect(FOIL_TIME).toBeGreaterThan(1.5);
    expect(FOIL_TIME).toBeLessThan(2.5);
    const at = (t) => travel(0, 1, t);
    expect(at(0)).toBe(0);
    expect(at(-1)).toBe(0);
    // slow away: the first tenth covers far less than a tenth
    expect(at(FOIL_TIME * 0.1)).toBeLessThan(0.05);
    // even through the middle
    const mid = at(FOIL_TIME * 0.55) - at(FOIL_TIME * 0.45);
    expect(at(FOIL_TIME * 0.65) - at(FOIL_TIME * 0.55)).toBeCloseTo(mid, 6);
    // at the stop, then a small settle back off it, then still
    expect(at(FOIL_TIME)).toBeCloseTo(1, 9);
    let least = 1;
    for (let t = FOIL_TIME; t < FOIL_TIME * 1.5; t += 0.01) {
      expect(at(t)).toBeLessThanOrEqual(1 + 1e-9);
      least = Math.min(least, at(t));
    }
    expect(least).toBeLessThan(0.995);
    expect(least).toBeGreaterThan(0.97);
    expect(at(FOIL_TIME * 2)).toBe(1);
    // shutting settles off the shut stop the other way: the wings never pass through each other
    for (let t = 0; t < FOIL_TIME * 2; t += 0.01) expect(travel(1, 0, t)).toBeGreaterThanOrEqual(0);
    // a quick shut (a jump begun mid-fight) takes a fraction of the time
    expect(travel(1, 0, 0.7, { quick: true })).toBeLessThan(0.05);
  });

  it('follows what it is asked, from wherever it is, and a ship’s wings can be asked how open they are', () => {
    const m = createFoilMotion();
    expect(m.open).toBe(0);
    m.want(1);
    for (let i = 0; i < 60; i++) m.step(1 / 60);
    const half = m.open;
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.8);
    expect(m.moving).toBe(true);
    // turned back mid-way: no jump in where it is
    m.want(0);
    m.step(1 / 60);
    expect(Math.abs(m.open - half)).toBeLessThan(0.02);
    for (let i = 0; i < 400; i++) m.step(1 / 60);
    expect(m.open).toBe(0);
    expect(m.moving).toBe(false);
    // a quick shut from open
    const q = createFoilMotion({ open: 1 });
    q.want(0, { quick: true });
    for (let i = 0; i < 45; i++) q.step(1 / 60);
    expect(q.open).toBeLessThan(0.05);
    // the one question others ask (bolts, engines, hits, breaks, the NPC flight): how open, 0 … 1
    expect(openOf({ userData: { foils: m } })).toBe(0);
    expect(openOf({ userData: { foils: { open: 0.4 } } })).toBe(0.4);
    expect(openOf({})).toBe(0);
    expect(openOf(null)).toBe(0);
    // held where a picture or a cut wants it, at once and still
    m.hold(0.5);
    expect(m.open).toBe(0.5);
    expect(m.moving).toBe(false);
    m.step(1);
    expect(m.open).toBe(0.5);
  });

  it('opens for a fight and shuts after ten quiet seconds, for a jump and to land, and boost changes nothing', () => {
    expect(FOIL_CALM).toBe(10);
    const w = createFoilWant();
    const at = (dt, input) => w.step(dt, input);
    expect(at(0.1, { state: 'calm' })).toEqual({ to: 0, quick: false });
    expect(at(0.1, { state: 'alert' })).toEqual({ to: 1, quick: false });
    for (const state of ['fight', 'critical']) expect(at(0.1, { state }).to).toBe(1);
    // an enemy that comes and goes: calm for less than ten seconds keeps them open, and the count starts again
    expect(at(9, { state: 'calm' }).to).toBe(1);
    expect(at(0.1, { state: 'alert' }).to).toBe(1);
    expect(at(9.5, { state: 'calm' }).to).toBe(1);
    expect(at(0.6, { state: 'calm' }).to).toBe(0);
    // a jump begun in a fight: shut at once and quickly; landing shuts them too
    at(0.1, { state: 'fight' });
    expect(at(0.1, { state: 'fight', jumping: true })).toEqual({ to: 0, quick: true });
    expect(at(0.1, { state: 'fight', jumping: true })).toEqual({ to: 0, quick: true });
    expect(at(0.1, { state: 'alert', landing: true })).toEqual({ to: 0, quick: false });
    // down (the ship lost): as they were
    at(0.1, { state: 'fight' });
    expect(at(0.1, { state: 'down' }).to).toBe(1);
    // boost is not an input at all
    expect(at(0.1, { state: 'alert', boost: true }).to).toBe(1);
  });
});
