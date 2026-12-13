import { describe, expect, it } from 'vitest';
import { createHunt } from './hunterRules';
import { SHIP } from './ship';
import { HANDLING, STEP, assistOf, catchUp, coastOf, easeRate, fightSteps, gripOf, glance, GLANCE, glanceShip, slide, slideOff, stepsFor, stopOf, STRAFE, strafeStep } from './handling';

const norm = (v) => Math.hypot(v[0], v[1], v[2]);
// a nose turned `a` radians left of −z, level
const nose = (a) => [-Math.sin(a), 0, -Math.cos(a)];

describe('the flight assist', () => {
  it('is all of it unless an input says, and held to 0 … 1', () => {
    expect(assistOf({})).toBe(1);
    expect(assistOf(null)).toBe(1);
    expect(assistOf({ assist: 0.4 })).toBe(0.4);
    expect(assistOf({ assist: -2 })).toBe(0);
    expect(assistOf({ assist: 7 })).toBe(1);
    expect(assistOf({ assist: NaN })).toBe(1);
  });

  it('gets a turn going as quickly as ever, and stops it quicker the more of it there is', () => {
    const dt = 1 / 60;
    const k = 9;
    // getting going: the same at any assist
    expect(easeRate(0, 2, k, 1, dt)).toBeCloseTo(easeRate(0, 2, k, 0, dt), 12);
    // coming to rest: with none, eased as it always was; with all of it, braked as well
    const none = 2 - easeRate(2, 0, k, 0, dt);
    expect(none).toBeCloseTo(2 * (1 - Math.exp(-k * dt)), 12);
    expect(2 - easeRate(2, 0, k, 1, dt)).toBeCloseTo(HANDLING.stop * k * dt, 12);
    // and less of it, a turn carries on further
    const gone = (assist) => {
      let r = 2;
      let a = 0;
      for (let i = 0; i < 120; i++) a += (r = easeRate(r, 0, k, assist, dt)) * dt;
      return a;
    };
    expect(gone(1)).toBeLessThan(gone(0.5));
    expect(gone(0.5)).toBeLessThan(gone(0));
    // never past still, and pushed the other way, braked only as far as still
    expect(easeRate(0.01, 0, k, 1, dt)).toBe(0);
    expect(easeRate(-0.01, 0.5, k, 1, dt)).toBeGreaterThan(0); // (the ease takes it on past still)
    expect(easeRate(2, -2, k, 1, dt)).toBeCloseTo(Math.min(2 - HANDLING.stop * k * dt, easeRate(2, -2, k, 0, dt)), 12); // (whichever takes it further)
    // and its hardest frame is no snap: under a third of the rate at sixty a second
    expect(2 - easeRate(2, -2, k, 1, dt)).toBeLessThan(2 * 0.3);
  });

  it('stops a full turn let go within a few degrees, at any frame rate', () => {
    for (const fps of [120, 60, 30, 20]) {
      const dt = 1 / fps;
      let r = 2;
      let gone = 0;
      for (let t = 0; t < 2; t += dt) {
        r = easeRate(r, 0, 9, 1, dt);
        gone += r * dt;
      }
      expect((gone * 180) / Math.PI, `${fps} fps`).toBeLessThan(5);
    }
  });

  it('coasts further and grips less the less of it there is', () => {
    expect(coastOf(1)).toBe(1);
    expect(coastOf(0)).toBe(HANDLING.coast[0]);
    expect(gripOf(1)).toBe(Infinity);
    expect(gripOf(0)).toBe(HANDLING.grip[0]);
    expect(gripOf(0.5)).toBeLessThan(gripOf(0.9));
  });
});

describe('the slide', () => {
  it('is none with all of the assist: the speed goes round with the nose, kept', () => {
    const out = [9, 9, 9];
    const v = slide(null, nose(0), nose(0.3), 5, 1, 1 / 60, out);
    expect(v).toBeCloseTo(5, 12);
    expect(out).toEqual([0, 0, 0]);
  });

  it('keeps the way it was going with none of it, and turns it onto the nose slowly', () => {
    // a quarter turn in one go, none of the assist: almost all of its speed is across the new nose
    const out = [0, 0, 0];
    const v = slide(null, nose(0), nose(Math.PI / 2), 4, 0, 1 / 60, out);
    expect(Math.abs(v)).toBeLessThan(0.5); // (a sixtieth of a second of its grip swung back)
    expect(norm(out)).toBeGreaterThan(3.9);
    // and nothing of its speed is lost in the swing
    expect(Math.hypot(v, norm(out))).toBeCloseTo(4, 9);
  });

  it('carries the old way on through a quick turn with none of it, and comes round onto the nose at its grip', () => {
    const dt = 1 / 60;
    let slip = [0, 0, 0];
    let v = 4;
    let a = 0;
    // a half second turn at 2 radians a second: the ship's still going mostly the old way
    for (let t = 0; t < 0.5 - 1e-9; t += dt) {
      const f0 = nose(a);
      a += 2 * dt;
      const out = [0, 0, 0];
      v = slide(slip, f0, nose(a), v, 0, dt, out);
      slip = out;
    }
    const way = [nose(a)[0] * v + slip[0], 0, nose(a)[2] * v + slip[2]];
    const off = Math.acos(-way[2] / norm(way)); // (from −z, the way it started)
    expect(off).toBeLessThan(0.45); // (the nose is a radian round)
    expect(norm(way)).toBeCloseTo(4, 3);
  });

  it('is the same at any frame rate', () => {
    const run = (fps) => {
      const dt = 1 / fps;
      let slip = [0, 0, 0];
      let v = 4;
      let a = 0;
      for (let i = 0; i < fps; i++) {
        const f0 = nose(a);
        if (i < fps / 2) a += 2 * dt;
        const out = [0, 0, 0];
        v = slide(slip, f0, nose(a), v, 0.5, dt, out);
        slip = out;
      }
      return norm(slip);
    };
    expect(run(20)).toBeCloseTo(run(120), 1);
  });

  it('bounces off a solid it slides into, and leaves one it slides along', () => {
    expect(slideOff([0, -2, 1], [0, 1, 0])).toEqual([0, 0.6000000000000001, 1]);
    expect(slideOff([3, 0, 0], [0, 1, 0])).toEqual([3, 0, 0]);
  });
});

describe('a long frame', () => {
  it('is flown as steps of the runtime’s cap, up to its most', () => {
    expect(stepsFor(1 / 60)).toBe(1);
    expect(stepsFor(0.05)).toBe(1);
    expect(stepsFor(0.06)).toBe(2);
    expect(stepsFor(0.1)).toBe(2);
    expect(stepsFor(0.12)).toBe(3);
    expect(stepsFor(5)).toBe(Math.round(STEP.most / STEP.each));
  });
});

describe('catching up with the wall clock', () => {
  it('gives the ship the wall clock’s time on a slow device, up to its most', () => {
    expect(catchUp(16, 16)).toBe(1);
    expect(catchUp(16, 12)).toBe(1);
    expect(catchUp(50, 100)).toBe(2);
    expect(catchUp(50, 5000)).toBeCloseTo(3, 9);
    expect(catchUp(0, 100)).toBe(1);
    // (a hitstop's slowed frame is slowed as much again: its own share of the wall)
    expect(catchUp(50, 100) * 25).toBe(50);
  });
});

describe('the brake on a turn', () => {
  it('is the assist’s, unless the input says (the autopilot flies unbraked)', () => {
    expect(stopOf({})).toBe(1);
    expect(stopOf({ assist: 0.3 })).toBe(0.3);
    expect(stopOf({ assist: 1, stop: 0 })).toBe(0);
    expect(stopOf({ stop: 9 })).toBe(1);
  });
});

describe('meeting a solid', () => {
  const n = [0, 0, 1]; // (its face, the way out of it: +z)
  const at = (deg) => [Math.cos((deg * Math.PI) / 180), 0, -Math.sin((deg * Math.PI) / 180)]; // (a nose `deg` into the face)

  it('glances off slantwise: the nose turned along the face and a little out, at the speed along it', () => {
    const g = glance(at(30), n, 3);
    expect(g.to[0]).toBeGreaterThan(0.99);
    expect(g.to[2]).toBeCloseTo(Math.sin(GLANCE.out), 9);
    expect(g.speed).toBeCloseTo(3 * Math.cos(Math.PI / 6) * (1 - GLANCE.scrape), 9);
  });

  it('bounces back off it steeper, as it always did', () => {
    const g = glance(at(80), n, 3);
    expect(g.to).toBe(null);
    expect(g.speed).toBeLessThan(0);
    expect(glance(at(90), n, 3).speed).toBeCloseTo(3 * (1 - GLANCE.back), 9);
  });

  it('pressed against it, works the nose round along it at its rate, and dead on, not at all', () => {
    const g = glance(at(75), n, 2, { pressed: true, dt: 0.1 });
    expect(g.turn).toBeCloseTo(GLANCE.press * 0.1, 9);
    expect(g.speed).toBe(2);
    expect(g.to[0]).toBeGreaterThan(0.99);
    expect(glance([0, 0, -1], n, 2, { pressed: true, dt: 0.1 }).to).toBe(null);
  });

  it('steeper but too soft to bounce, is pressed against it from the first', () => {
    const g = glance(at(75), n, 1, { dt: 0.1 }); // (closing at under GLANCE.soft)
    expect(g.speed).toBe(1);
    expect(g.turn).toBeCloseTo(GLANCE.press * 0.1, 9);
  });

  it('leaves alone a nose already going away from it', () => {
    expect(glance(at(-20), n, 3)).toEqual({ to: null, turn: 0, speed: 3 });
  });
});

describe('a ship met on a face (rocks, hulls)', () => {
  // flying down −z at 3, met on a face out toward +z, rolled `deg` off it about y
  const ship = (deg, o = {}) => ({ x: 0, y: 0, z: 0, heading: (deg * Math.PI) / 180, pitch: 0, bank: 0, speed: 3, slip: [0, 0, 0], ...o });
  const n = [0, 0, 1];

  it('glances off slantwise: the nose along the face, the speed along it, and how fast it closed', () => {
    const { ship: s, into } = glanceShip(ship(60), n); // (60° round from −z: 30° into the face)
    expect(into).toBeCloseTo(3 * Math.sin(Math.PI / 6), 9);
    expect(s.speed).toBeCloseTo(3 * Math.cos(Math.PI / 6) * (1 - GLANCE.scrape), 9);
    // (its nose now along the face and a breath out from it)
    const f = [-Math.sin(s.heading) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.heading) * Math.cos(s.pitch)];
    expect(f[2]).toBeCloseTo(Math.sin(GLANCE.out), 6);
  });

  it('pressed, turns the nose round along it at the press’s rate, and costs it nothing', () => {
    const before = ship(10);
    const { ship: s } = glanceShip(before, n, { pressed: true, dt: 0.1 });
    expect(s.speed).toBe(3);
    expect(Math.abs(s.heading - before.heading)).toBeCloseTo(GLANCE.press * 0.1, 6);
  });

  it('leaves a ship going away from it as it is', () => {
    const away = ship(180);
    expect(glanceShip(away, n)).toEqual({ ship: away, into: -3 });
  });
});

describe('a frame of no time', () => {
  it('leaves the slide and the speed numbers, with all of the assist or less', () => {
    for (const assist of [1, 0.5, 0]) {
      const out = [0, 0, 0];
      const v = slide([0, 0, 0], nose(0), nose(0), 2, assist, 0, out);
      expect(v).toBe(2);
      expect(out.every(Number.isFinite)).toBe(true);
    }
  });
});

describe('the strafe', () => {
  it('eases toward what’s asked, braked back to still when let go, and is a number whatever it’s given', () => {
    let v = 0;
    for (let i = 0; i < 120; i++) v = strafeStep(v, 1, 1.3, 1, 1 / 60);
    expect(v).toBeGreaterThan(1.25);
    for (let i = 0; i < 60; i++) v = strafeStep(v, 0, 1.3, 1, 1 / 60);
    expect(v).toBe(0);
    expect(strafeStep(0.5, NaN, 1.3, 1, 1 / 60)).toBeLessThan(0.5);
    expect(strafeStep(NaN, 1, 1.3, 1, 0)).toBe(0);
    expect(strafeStep(0.5, 1, 1.3, 1, 0)).toBe(0.5);
    expect(STRAFE.share).toBeGreaterThan(0);
  });
});

describe('the fight on the ship’s clock (fightSteps)', () => {
  it('is one step of the frame’s own time when the device keeps up: the same number', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.05]) expect(fightSteps(dt, 1)).toEqual({ n: 1, each: dt });
  });

  it('is the wall clock’s time on a slow frame, in steps no longer than the ship’s', () => {
    // (15 a second: the runtime's 50 ms frame, 66.7 ms on the wall clock)
    const k = catchUp(50, 1000 / 15);
    const s = fightSteps(0.05, k);
    expect(s.n).toBe(2);
    expect(s.n * s.each).toBeCloseTo(1 / 15, 9);
    expect(s.each).toBeLessThanOrEqual(STEP.each);
  });

  it('is never more than STEP.most in a frame, at most three steps: a stall doesn’t spiral', () => {
    const s = fightSteps(0.05, catchUp(50, 5000));
    expect(s.n).toBe(3);
    expect(s.n * s.each).toBeCloseTo(STEP.most, 9);
  });

  it('is nothing for a frame of no time or no number, and a frame’s own for a share that’s no number', () => {
    expect(fightSteps(0, 2)).toEqual({ n: 1, each: 0 });
    expect(fightSteps(Number.NaN, 2)).toEqual({ n: 1, each: 0 });
    expect(fightSteps(-1, 2)).toEqual({ n: 1, each: 0 });
    expect(fightSteps(0.02, Number.NaN)).toEqual({ n: 1, each: 0.02 });
    expect(fightSteps(0.02, Infinity)).toEqual({ n: 1, each: 0.02 });
  });

  it('writes into the record it’s handed', () => {
    const out = { n: 0, each: 0 };
    expect(fightSteps(0.05, 2, out)).toBe(out);
    expect(out.n).toBe(2);
  });
});

describe('a pack of hunters on the ship’s clock, against the wall clock (scripts/fight-clock.mjs)', () => {
  const seeded = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // per wall second at `fps`, the runtime's frame held to 50 ms: the hunters' way flown and their shots, the fight on the frame's time or in fightSteps's
  const perWall = (fps, ship) => {
    let way = 0;
    let shots = 0;
    for (const seed of [11, 23, 37, 41]) {
      const hunt = createHunt({ rand: seeded(seed) });
      let s = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: SHIP.cruise, vy: 0 };
      hunt.pack('empire', s, { size: 4, ace: false });
      const ms = Math.min(50, 1000 / fps);
      const k = catchUp(ms, 1000 / fps);
      const st = { n: 1, each: 0 };
      for (let t = 0; t < 30; t += 1 / fps) {
        s = { ...s, z: s.z - s.speed * (ms / 1000) * k };
        if (ship) fightSteps(ms / 1000, k, st);
        else (st.n = 1), (st.each = ms / 1000);
        for (let i = 0; i < st.n; i++) {
          const was = hunt.live.map((h) => [h, h.pos.x, h.pos.y, h.pos.z]);
          for (const e of hunt.update(st.each, s)) if (e.type === 'shot') shots += 1;
          for (const [h, x, y, z] of was) way += Math.hypot(h.pos.x - x, h.pos.y - y, h.pos.z - z) / was.length;
        }
      }
    }
    return { way, shots };
  };

  it('flies and fires as much a wall second at 15 a second as at 60, where on the frame’s time it fell behind', () => {
    const full = perWall(60, true);
    const slow = perWall(15, true);
    const before = perWall(15, false);
    expect(slow.way / full.way).toBeGreaterThan(0.97);
    expect(slow.way / full.way).toBeLessThan(1.03);
    expect(slow.shots / full.shots).toBeGreaterThan(0.9);
    expect(slow.shots / full.shots).toBeLessThan(1.1);
    expect(before.way / full.way).toBeLessThan(0.85);
  });
});
