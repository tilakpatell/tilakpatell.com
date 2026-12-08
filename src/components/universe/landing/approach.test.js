import { describe, expect, it } from 'vitest';
import { APPROACH, approachEnergy, approachOf, approachStep, pullOf } from './approach';
import { ENTRY, LANDABLE, airTop, entering, velocityOf } from '../entry';
import { SHIP, headingTo, noseOf, parkAt } from '../ship';

const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const posOf = (s) => [s.x, s.y, s.z];
const BIG = LANDABLE.find((p) => p.id === 'middleearth');
const SMALL = LANDABLE.find((p) => p.id === 'pluto');

// a ship parked at a planet as the autopilot leaves it (facing its middle), at `speed`
const parked = (p, speed = 0, over = {}) => {
  const k = parkAt(p.id, [p.at[0] + 40, p.at[2] + 10]);
  return { x: k.x, y: k.y, z: k.z, heading: k.heading, pitch: 0, bank: 0, speed, vy: 0, lift: 0, ...over };
};
// a copy of a planet whose place can be moved, as worldsNow.js moves them
const own = (p) => ({ ...p, at: [...p.at] });

// fly the run at `fps` till it's over or the air takes it as a landing would
// (sceneLanding.js's fandom: entering(...) says 'enter'); every frame's
// reading kept
function fly(run, ship, p, { fps = 60, most = APPROACH.most + 1, move = null } = {}) {
  const frames = [];
  let s = ship;
  for (let t = 0; t < most; t += 1 / fps) {
    if (move) move(p, 1 / fps);
    const r = approachStep(run, s, 1 / fps);
    s = r.ship;
    const d = len(sub(posOf(s), p.at));
    const air = d < airTop(p) ? entering(s, [p]) : null;
    frames.push({ s, d, air, events: r.events, over: r.over, run: { ...run } });
    if (air?.kind === 'enter' || r.over) break;
  }
  return frames;
}

describe('E at a planet: the ship flies in, under its own physics', () => {
  it('glides in at or under the speed a landing allows, and goes in hard over it', () => {
    for (const speed of [0, 1, SHIP.cruise, SHIP.approach, ENTRY.fast]) expect(approachOf(parked(BIG, speed), BIG).mode).toBe('glide');
    for (const speed of [ENTRY.fast + 0.5, SHIP.boost, SHIP.boost * 2]) expect(approachOf(parked(BIG, speed), BIG).mode).toBe('crash');
  });

  it('names the planet it is for, and nothing that has no air to fly into', () => {
    expect(approachOf(parked(BIG), BIG).id).toBe(BIG.id);
    expect(approachOf(null, BIG)).toBeNull();
    expect(approachOf(parked(BIG), null)).toBeNull();
  });

  it('pulls as a planet does: inverse-square out from its ground, APPROACH.gravity there', () => {
    const mu = pullOf(BIG);
    expect(mu / BIG.r ** 2).toBeCloseTo(APPROACH.gravity, 9);
    expect(mu / (2 * BIG.r) ** 2).toBeCloseTo(APPROACH.gravity / 4, 9);
  });

  describe('slowly (at or under ENTRY.fast)', () => {
    for (const p of LANDABLE)
      for (const speed of [0, SHIP.cruise, SHIP.approach])
        it(`brings the ship into ${p.id}’s air for a landing from where it parks, at ${speed}`, () => {
          const s0 = parked(p, speed);
          const run = approachOf(s0, p);
          const frames = fly(run, s0, p);
          const last = frames.at(-1);
          // taken as a landing: at a speed it can land at, coming down through the top
          expect(last.air?.kind).toBe('enter');
          expect(last.air.speed).toBeLessThanOrEqual(ENTRY.fast * 0.8);
          expect(last.air.sink).toBeGreaterThan(ENTRY.sink * 4);
          expect(frames.some((f) => f.events.length)).toBe(false);
          // slowly: seconds, not the 0.6 s of the old zoom
          expect(frames.length / 60).toBeGreaterThan(p.r > 20 ? 2.5 : 0.8);
          expect(frames.length / 60).toBeLessThan(APPROACH.most);
          // and never faster than the glide's cruise on the way
          expect(Math.max(...frames.map((f) => f.s.speed))).toBeLessThanOrEqual(Math.max(speed, APPROACH.cruise) + 0.05);
          // the engines never asked for more than they have against the pull
          expect(Math.max(...frames.map((f) => Math.abs(f.run.asked)))).toBeLessThanOrEqual(APPROACH.thrust);
        });

    it('comes round from facing away, and still gets in', () => {
      const s0 = parked(BIG, SHIP.cruise);
      const away = { ...s0, heading: s0.heading + Math.PI };
      const frames = fly(approachOf(away, BIG), away, BIG);
      expect(frames.at(-1).air?.kind).toBe('enter');
    });

    it('gets in from the edge of being at a planet, flying across it', () => {
      for (const p of [BIG, SMALL]) {
        const d = p.reach + 7.5;
        const s0 = { x: p.at[0] + d, y: p.at[1] + 2, z: p.at[2], heading: headingTo(0, -1), pitch: 0, bank: 0.4, speed: SHIP.approach, vy: 0, lift: 0 };
        const frames = fly(approachOf(s0, p), s0, p);
        expect(frames.at(-1).air?.kind).toBe('enter');
        // the bank let go on the way
        expect(Math.abs(frames.at(-1).s.bank)).toBeLessThan(0.05);
      }
    });

    it('goes on with its planet as it goes round its star', () => {
      const p = own(BIG);
      const s0 = parked(p, 0);
      const move = (q, dt) => {
        q.at[0] += 1.5 * dt;
        q.at[2] -= 0.8 * dt;
      };
      // (the scene carries a ship at a moving place with it: places.carry)
      const frames = [];
      let s = s0;
      const run = approachOf(s0, p);
      for (let i = 0; i < 60 * APPROACH.most; i++) {
        move(p, 1 / 60);
        s = { ...s, x: s.x + 1.5 / 60, z: s.z - 0.8 / 60 };
        const r = approachStep(run, s, 1 / 60);
        s = r.ship;
        const d = len(sub(posOf(s), p.at));
        frames.push(d);
        if (d < airTop(p) && entering(s, [p])?.kind === 'enter') break;
      }
      expect(frames.at(-1)).toBeLessThan(airTop(p));
    });

    it('gives up, never into the ground, should nothing take it in the air', () => {
      const s0 = parked(SMALL, SHIP.cruise);
      const run = approachOf(s0, SMALL);
      let s = s0;
      let r;
      for (let i = 0; i < 60 * (APPROACH.most + 1); i++) {
        r = approachStep(run, s, 1 / 60);
        s = r.ship;
        expect(r.events).toEqual([]);
        if (r.over) break;
      }
      expect(r.over).toBe('late');
      expect(len(sub(posOf(s), SMALL.at))).toBeGreaterThan(SMALL.r + SHIP.radius);
      expect(len(sub(posOf(s), SMALL.at))).toBeLessThan(airTop(SMALL));
    });
  });

  describe('fast (over ENTRY.fast)', () => {
    for (const p of [BIG, SMALL])
      for (const speed of [ENTRY.fast + 1, SHIP.boost])
        it(`crashes into ${p.id} faster than it set off, at ${speed}`, () => {
          const s0 = parked(p, speed);
          const frames = fly(approachOf(s0, p), s0, p);
          const last = frames.at(-1);
          expect(last.over).toBe('ground');
          // never taken as a landing on the way through the air
          expect(frames.some((f) => f.air?.kind === 'enter')).toBe(false);
          expect(frames.some((f) => f.air?.kind === 'hot')).toBe(true);
          // the step's crash, said as ship.js's step says one, into the ground at the speed it hit
          const [e] = last.events;
          expect(e.type).toBe('crash');
          expect(e.id).toBe(p.id);
          expect(e.speed).toBeGreaterThan(SHIP.crash);
          expect(e.speed).toBeGreaterThan(speed * 1.5);
          expect(len(sub(e.at, p.at))).toBeCloseTo(p.r + SHIP.radius, 6);
          expect(len(e.normal)).toBeCloseTo(1, 9);
          // fast: in a couple of seconds
          expect(frames.length / 60).toBeLessThan(p.r > 20 ? 3.5 : 1.5);
        });

    it('comes round and goes in even heading away at the boost', () => {
      const s0 = parked(BIG, SHIP.boost);
      const away = { ...s0, heading: s0.heading + Math.PI };
      const frames = fly(approachOf(away, BIG), away, BIG);
      expect(frames.at(-1).over).toBe('ground');
    });
  });

  describe('the physics', () => {
    it('keeps its energy: ½v² − μ/r changes by just the work the engines did', () => {
      for (const [p, speed] of [
        [BIG, SHIP.boost],
        [SMALL, SHIP.boost],
        [BIG, 0],
        [SMALL, SHIP.approach],
      ]) {
        const s0 = parked(p, speed);
        const run = approachOf(s0, p);
        const e0 = approachEnergy(run, s0);
        const frames = fly(run, s0, p);
        for (const f of frames.slice(0, -1)) {
          const e = approachEnergy(f.run, f.s);
          // (relative to the scale of the energies in play, the pull's at the ground)
          expect(Math.abs(e - f.run.work - e0)).toBeLessThan(1e-4 * (pullOf(p) / p.r));
        }
      }
    });

    it('is the same run at any frame rate', () => {
      const s0 = parked(BIG, SHIP.boost);
      const at = (fps) => {
        const frames = fly(approachOf(s0, BIG), s0, BIG, { fps });
        return { t: frames.length / fps, speed: frames.at(-1).events[0].speed, at: frames.at(-1).events[0].at };
      };
      const slow = at(24);
      const fast = at(144);
      expect(Math.abs(slow.t - fast.t)).toBeLessThan(1 / 24 + 1e-9);
      expect(Math.abs(slow.speed - fast.speed)).toBeLessThan(0.02 * fast.speed);
      expect(len(sub(slow.at, fast.at))).toBeLessThan(0.05 * BIG.r);
    });

    it('flies the ship nose first: what it reads as its way is the way it moves', () => {
      const s0 = parked(SMALL, SHIP.cruise, { heading: 1.1 });
      const run = approachOf(s0, SMALL);
      let s = s0;
      for (let i = 0; i < 40; i++) {
        const before = posOf(s);
        s = approachStep(run, s, 1 / 60).ship;
        const moved = sub(posOf(s), before);
        const v = velocityOf(s);
        // (the step's own way at its end, the frame's move along its middle: within a frame's turn)
        const cos = moved.reduce((a, m, k) => a + m * v[k], 0) / (len(moved) * len(v) || 1);
        expect(cos).toBeGreaterThan(Math.cos(APPROACH.turn / 60 + 0.05));
        const n = noseOf(s);
        const vn = len(v);
        n.forEach((c, k) => expect(c).toBeCloseTo(v[k] / vn, 6));
        expect(s.slip).toEqual([0, 0, 0]);
      }
    });

    it('never steps the run past a stall: a long frame is cut down to APPROACH.stall', () => {
      const s0 = parked(BIG, 0);
      const a = approachOf(s0, BIG);
      const b = approachOf(s0, BIG);
      const one = approachStep(a, s0, 5).ship;
      const two = approachStep(b, s0, APPROACH.stall).ship;
      expect(posOf(one)).toEqual(posOf(two));
      expect(a.t).toBeCloseTo(APPROACH.stall, 9);
    });
  });
});
