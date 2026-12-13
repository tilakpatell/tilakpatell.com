import { describe, expect, it } from 'vitest';
import { AHEAD, DELAY, MIN_GAP, NOMINAL, WARP, emptyFollow, emptyRide, fitDelay, follow, hermite, hermiteVel, pushPose, rideAt, rideTime, snapAt, spanOf, stepRide, velocityOf } from './ride';

// a ship flying a circle at `speed`, turning left at `rate` radians a
// second, as ship.js flies it: along the nose
const along = (t, speed = 300, rate = 1.2) => {
  const r = speed / rate;
  const heading = rate * t;
  return { x: r * (Math.cos(heading) - 1), y: 0, z: -r * Math.sin(heading), heading, pitch: 0, bank: 0.4, speed, vy: 0, shield: 90, hidden: false, boost: false };
};

describe('a pose’s velocity', () => {
  it('runs along the nose, level by the pitch, and vy up', () => {
    const v = velocityOf({ heading: 0, pitch: 0, speed: 10, vy: 2 });
    expect(v[0]).toBeCloseTo(0, 12);
    expect(v[1]).toBe(2);
    expect(v[2]).toBeCloseTo(-10, 12);
    const l = velocityOf({ heading: Math.PI / 2, pitch: Math.PI / 3, speed: 10, vy: 0 });
    expect(l[0]).toBeCloseTo(-5, 9);
  });
  it('matches the circle the tests fly', () => {
    const dt = 1e-4;
    const a = along(1);
    const b = along(1 + dt);
    const v = velocityOf(a);
    expect((b.x - a.x) / dt).toBeCloseTo(v[0], 1);
    expect((b.z - a.z) / dt).toBeCloseTo(v[2], 1);
  });
});

describe('the pilot’s clock', () => {
  it('times two poses by the way between them at their speeds, not by when they came', () => {
    const a = along(0);
    const b = along(0.1);
    // (came 30 ms apart, a relay late with the first: still a tenth of a second flown)
    expect(spanOf(a, b, 30)).toBeCloseTo(100, 0);
  });
  it('takes the gap between arrivals for a ship barely moving, held to its bounds', () => {
    const still = { ...along(0), speed: 0 };
    expect(spanOf(still, still, 130)).toBe(130);
    expect(spanOf(still, still, 5)).toBe(MIN_GAP);
    expect(spanOf(still, still, 5000)).toBe(4 * NOMINAL);
  });
  it('eases how far behind it draws toward what the poses say, by no more than WARP of the time', () => {
    let b = emptyRide();
    b = pushPose(b, along(0), 1000);
    b = pushPose(b, along(0.1), 1180); // (80 ms late on the pilot's clock)
    b = pushPose(b, along(0.2), 1200);
    b = stepRide(b, 0);
    expect(b.back).toBe(Math.min(...b.lags) + fitDelay(b.gaps, b.lags));
    b = { ...b, lags: b.lags.map((l) => l + 60) }; // (every pose now 60 ms later: the network slowed)
    const was = b.back;
    b = stepRide(b, 0.1);
    expect(b.back - was).toBeCloseTo(WARP * 100, 9);
  });
});

describe('the Hermite between two poses', () => {
  it('starts and ends on them, with their velocities', () => {
    const [p0, v0, p1, v1, T] = [3, -2, 7, 5, 0.1];
    expect(hermite(p0, v0, p1, v1, T, 0)).toBeCloseTo(p0, 12);
    expect(hermite(p0, v0, p1, v1, T, 1)).toBeCloseTo(p1, 12);
    expect(hermiteVel(p0, v0, p1, v1, T, 0)).toBeCloseTo(v0, 9);
    expect(hermiteVel(p0, v0, p1, v1, T, 1)).toBeCloseTo(v1, 9);
  });
  it('is a straight line for a steady ship', () => {
    for (const s of [0.1, 0.5, 0.9]) expect(hermite(0, 10, 1, 10, 0.1, s)).toBeCloseTo(s, 12);
  });
});

describe('the delay', () => {
  it('holds between its least and its most', () => {
    expect(fitDelay([], [])).toBeGreaterThanOrEqual(DELAY.least);
    expect(fitDelay([100, 100, 100], [0, 0, 0])).toBe(DELAY.least);
    expect(fitDelay([100, 100, 100], [0, 300, 20, 250])).toBe(DELAY.most);
    const d = fitDelay([100, 100, 100], [0, 20, 10, 35, 5]);
    expect(d).toBeGreaterThan(DELAY.least);
    expect(d).toBeLessThan(DELAY.most);
  });
});

describe('the buffer', () => {
  it('keeps the latest few, in order', () => {
    let b = emptyRide();
    for (let i = 0; i < 20; i++) b = pushPose(b, along(i / 10), 1000 + i * 100);
    expect(b.snaps.length).toBe(8);
    expect(b.gaps.length).toBe(8);
    expect(b.snaps.every((s, i, a) => i === 0 || s.t > a[i - 1].t)).toBe(true);
    expect(b.cuts).toBe(0);
  });
  it('starts again at a jump, and counts it', () => {
    let b = emptyRide();
    b = pushPose(b, along(0), 1000);
    b = pushPose(b, along(0.1), 1100);
    b = pushPose(b, { ...along(0.2), x: 5000 }, 1200);
    expect(b.cuts).toBe(1);
    expect(b.snaps.length).toBe(1);
    expect(b.snaps[0].x).toBe(5000);
  });
  it('allows a fast ship its own reach', () => {
    expect(snapAt(4000)).toBeGreaterThan(2000);
    let b = emptyRide();
    const fast = (t) => ({ ...along(t, 4000, 0.3) });
    for (let i = 0; i < 5; i++) b = pushPose(b, fast(i / 10), 1000 + i * 100);
    expect(b.cuts).toBe(0);
  });
});

describe('riding', () => {
  // poses sent every 100 ms, arriving with up to `jitter` ms of lag
  const fly = (jitter, speed = 300, rate = 1.2, seed = 7) => {
    let r = seed;
    const rand = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646;
    let b = emptyRide();
    const arrivals = [];
    for (let i = 0; i < 60; i++) arrivals.push({ i, at: 1000 + i * 100 + rand() * jitter });
    arrivals.sort((a, c) => a.at - c.at);
    return { b, arrivals, push: (buf, a) => pushPose(buf, { ...along(a.i / 10, speed, rate), sent: a.i / 10 }, a.at) };
  };

  it('is nothing with nothing to go on, or gone quiet', () => {
    expect(rideAt(emptyRide(), 0)).toBe(null);
    const b = pushPose(emptyRide(), along(0), 1000);
    expect(rideAt(b, 1000 + 2600)).toBe(null);
  });

  it('stays on the ship’s own path between poses, to well within its size', () => {
    let { b, arrivals, push } = fly(0);
    let worst = 0;
    let k = 0;
    for (let now = 1000; now < 6500; now += 16) {
      while (k < arrivals.length && arrivals[k].at <= now) b = push(b, arrivals[k++]);
      b = stepRide(b, 0.016);
      const r = rideAt(b, now);
      if (!r || r.ahead || now < 1400) continue;
      // (where it truly was at the pilot's time drawn, read off the poses either side by when each was sent)
      const t = rideTime(b, now);
      const i = b.snaps.findIndex((s) => s.t >= t);
      if (i < 1) continue;
      const [a, c] = [b.snaps[i - 1], b.snaps[i]];
      const truth = along(a.sent + ((t - a.t) / (c.t - a.t)) * (c.sent - a.sent));
      worst = Math.max(worst, Math.hypot(r.x - truth.x, r.z - truth.z));
    }
    // a 300-a-second ship turning hard: a linear blend misses by about half a unit here
    expect(worst).toBeLessThan(0.05);
  });

  it('never steps: its velocity is continuous across every pose', () => {
    let { b, arrivals, push } = fly(40, 600, 1.5);
    let k = 0;
    let last = null;
    let worst = 0;
    const dt = 1 / 120;
    for (let now = 1000; now < 6500; now += dt * 1000) {
      while (k < arrivals.length && arrivals[k].at <= now) b = push(b, arrivals[k++]);
      b = stepRide(b, dt);
      const r = rideAt(b, now);
      if (!r || r.ahead) {
        last = null;
        continue;
      }
      if (last) worst = Math.max(worst, Math.hypot(r.vel[0] - last.vel[0], r.vel[1] - last.vel[1], r.vel[2] - last.vel[2]));
      last = r;
    }
    // (600 a second at 1.5 rad/s is 900 a second² of turn: 7.5 a frame at 120 Hz, and the clock's warp on top)
    expect(worst).toBeLessThan(12);
  });

  it('goes on along its way past the newest, for a moment, then holds', () => {
    let b = emptyRide();
    b = pushPose(b, along(0), 1000);
    b = pushPose(b, along(0.1), 1100);
    const at = (ms) => rideAt(b, ms);
    expect(at(1100 + 600).ahead).toBe(true);
    const far = at(1100 + 2000);
    const further = at(1100 + 2400);
    expect(far.x).toBe(further.x);
    const v = velocityOf(b.snaps[1]);
    expect(far.x).toBeCloseTo(b.snaps[1].x + v[0] * AHEAD, 9);
  });

  it('turns the shortest way between two poses', () => {
    let b = emptyRide();
    b = pushPose(b, { ...along(0), heading: 3.1, speed: 0 }, 1000);
    b = pushPose(b, { ...along(0), heading: -3.1, speed: 0 }, 1100);
    b = pushPose(b, { ...along(0), heading: -3.1, speed: 0 }, 1200);
    for (let now = 1100; now <= 1300; now += 10) {
      const r = rideAt(b, now);
      expect(Math.abs(r.heading)).toBeGreaterThan(3.05);
    }
  });
});

describe('the camera over it', () => {
  it('fades a step into nothing, and never shows the step itself', () => {
    let f = emptyFollow();
    const at = (x) => ({ x, y: 0, z: 0, vel: [10, 0, 0] });
    let out = follow(f, at(0), 1 / 60);
    f = out.f;
    out = follow(f, at(10 / 60), 1 / 60);
    f = out.f;
    expect(out.at[0]).toBeCloseTo(10 / 60, 9);
    // a correction of 2 units: shown hardly moved past its own way, then eases in
    out = follow(f, at(20 / 60 + 2), 1 / 60);
    f = out.f;
    expect(Math.abs(out.at[0] - 20 / 60)).toBeLessThan(2 * 0.7);
    let x = out.at[0];
    for (let i = 3; i < 60; i++) {
      out = follow(f, at(i * (10 / 60) + 2), 1 / 60);
      f = out.f;
      expect(out.at[0]).toBeGreaterThan(x); // (always on its way, never back)
      x = out.at[0];
    }
    expect(out.at[0]).toBeCloseTo(59 * (10 / 60) + 2, 3);
  });
  it('cuts at a jump rather than flying through space', () => {
    let f = follow(emptyFollow(), { x: 0, y: 0, z: 0, vel: [0, 0, 0] }, 1 / 60).f;
    const out = follow(f, { x: 9000, y: 0, z: 0, vel: [0, 0, 0] }, 1 / 60);
    expect(out.at[0]).toBe(9000);
  });
});

describe('what the gunner feels', () => {
  // the camera's jolt: the second difference of where it is, frame to frame, in units a second²
  it('is within a few times the ship’s own turn, poses jittering by 40 ms', () => {
    const [speed, rate, jitter] = [600, 1.5, 40];
    let r = 11;
    const rand = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646;
    const arrivals = Array.from({ length: 80 }, (_, i) => ({ i, at: 1000 + i * 100 + rand() * jitter })).sort((a, c) => a.at - c.at);
    let b = emptyRide();
    let f = emptyFollow();
    let k = 0;
    const seen = [];
    let worst = 0;
    const dt = 1 / 120;
    for (let now = 1500; now < 8500; now += dt * 1000) {
      while (k < arrivals.length && arrivals[k].at <= now) b = pushPose(b, along(arrivals[k].i / 10, speed, rate), arrivals[k++].at);
      b = stepRide(b, dt);
      const a = rideAt(b, now);
      if (!a) continue;
      const o = follow(f, a, dt);
      f = o.f;
      seen.push(o.at);
      if (seen.length >= 3) {
        const [p, q, c] = seen.slice(-3);
        worst = Math.max(worst, Math.hypot(c[0] - 2 * q[0] + p[0], c[2] - 2 * q[2] + p[2]) / dt / dt);
      }
    }
    // (the ship turns at 900 a second²; protocol.js's linear sample jolts at about 45,000 on the same run)
    expect(worst).toBeLessThan(3 * speed * rate);
  });
});
