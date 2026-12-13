import { describe, expect, it } from 'vitest';
import { BANK_MOST, PITCH_MOST, curveAt, flown, framed } from './flight';
import { cameraAt, shipAt } from './shot';

const close = (a, b, digits = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));

describe('curveAt', () => {
  const points = [
    { t: 0, at: [0, 0, 0], v: [0, 0, -10] },
    { t: 1, at: [-5, 2, -10] },
    { t: 2, at: [-15, 2, -12], v: [-10, 0, 0] },
  ];

  it('passes through each waypoint at its time, at its own velocity where it has one', () => {
    for (const q of points) close(curveAt(points, q.t).p, q.at);
    close(curveAt(points, 0).v, [0, 0, -10]);
    close(curveAt(points, 2).v, [-10, 0, 0]);
  });

  it('runs through a middle waypoint at the slope through its neighbours, with no corner', () => {
    close(curveAt(points, 1).v, [-7.5, 1, -6]);
    const [a, b] = [curveAt(points, 1 - 1e-6).v, curveAt(points, 1 + 1e-6).v];
    close(a, b, 3);
  });

  it('leaves an end with no velocity of its own straight (no pull at the end of the curve)', () => {
    const free = [
      { t: 0, at: [0, 0, 0] },
      { t: 1, at: [10, 0, 0] },
    ];
    close(curveAt(free, 0.5).p, [5, 0, 0]);
    close(curveAt(free, 0.25).v, [10, 0, 0]);
  });
});

describe('flown', () => {
  it('begins and ends on exactly the poses pinned there, sampled every step and at each waypoint', () => {
    const start = { t: 0, at: [0, 5, 0], v: [0, 0, -12], heading: 0, bank: 0, pitch: -0.1, throttle: 0.9 };
    const end = { t: 2, at: [-20, 5, -10], v: [0, 0, 0], heading: 0.4, bank: 0, pitch: 0.04, throttle: 0.4 };
    const keys = flown([start, { t: 1.25, at: [-8, 5, -12] }, end], { step: 0.1 });
    expect(keys[0]).toEqual({ t: 0, at: [0, 5, 0], heading: 0, bank: 0, pitch: -0.1, throttle: 0.9 });
    const last = keys.at(-1);
    expect([last.t, last.heading, last.bank, last.pitch, last.throttle]).toEqual([2, 0.4, 0, 0.04, 0.4]);
    close(last.at, end.at);
    expect(keys.map((k) => k.t)).toContain(1.25);
    expect(keys.length).toBe(22);
    expect(keys.slice(1).every((k) => k.ease === 'linear')).toBe(true);
    // and the shot reads it back on the curve between the keys
    close(shipAt({ seconds: 2, ship: keys }, 1.25).at, [-8, 5, -12]);
  });

  it('points the nose along the way, up as it climbs, and leans into a left turn', () => {
    const keys = flown([
      { t: 0, at: [0, 0, 0], v: [0, 0, -15] },
      { t: 1, at: [-10, 3, -10] },
      { t: 2, at: [-20, 6, 0], v: [0, 3, 15] },
    ]);
    const mid = keys.find((k) => k.t === 1);
    expect(mid.heading).toBeGreaterThan(1.2);
    expect(mid.heading).toBeLessThan(1.8);
    expect(mid.pitch).toBeGreaterThan(0.1);
    expect(mid.bank).toBeGreaterThan(0.2);
    expect(Math.max(...keys.map((k) => Math.abs(k.bank)))).toBeLessThanOrEqual(BANK_MOST);
    expect(Math.max(...keys.map((k) => Math.abs(k.pitch)))).toBeLessThanOrEqual(PITCH_MOST);
    // the turn runs on past a half turn without the nose flipping round: the heading keeps climbing
    expect(keys.at(-1).heading).toBeGreaterThan(Math.PI - 0.3);
    for (let i = 1; i < keys.length; i++) expect(keys[i].heading).toBeGreaterThanOrEqual(keys[i - 1].heading - 1e-9);
  });

  it('leans the other way into a right turn', () => {
    const keys = flown([
      { t: 0, at: [0, 0, 0], v: [0, 0, -15] },
      { t: 1, at: [10, 0, -10] },
    ]);
    expect(keys.find((k) => k.t === 0.5).bank).toBeLessThan(-0.1);
  });

  it('rolls smoothly where the curve’s pieces meet, however fast it flies', () => {
    // (fast, and turning one way then the other across a waypoint: the turn’s rate jumps there)
    const keys = flown([
      { t: 0, at: [0, 200, 500], v: [5, -40, -90] },
      { t: 1.25, at: [12, 150, 380] },
      { t: 2.75, at: [8, 90, 240] },
      { t: 4, at: [20, 40, 120], v: [8, -30, -80] },
    ]);
    for (let i = 1; i < keys.length; i++) expect(Math.abs(keys[i].bank - keys[i - 1].bank) / (keys[i].t - keys[i - 1].t)).toBeLessThan(1.5);
  });

  it('eases one pin into the next where they are close, not jumping halfway between them', () => {
    const keys = flown(
      [
        { t: 0, at: [0, 5, 0], v: [0, 0, -20], pitch: -0.4, bank: 0.3 },
        { t: 0.25, at: [0, 4, -5], pitch: 0.1, bank: -0.1 },
        { t: 0.5, at: [0, 4, -10], v: [0, 0, -20], pitch: -0.05, bank: 0.2 },
      ],
      { step: 1 / 48, pin: 0.35 },
    );
    for (let i = 1; i < keys.length; i++) {
      const dt = keys[i].t - keys[i - 1].t;
      expect(Math.abs(keys[i].pitch - keys[i - 1].pitch) / dt).toBeLessThan(4);
      expect(Math.abs(keys[i].bank - keys[i - 1].bank) / dt).toBeLessThan(3.5);
    }
    expect(keys.find((k) => Math.abs(k.t - 0.25) < 1e-6).pitch).toBeCloseTo(0.1, 6);
  });

  it('keeps its nose and holds level when it hardly moves, as a hovering ship does', () => {
    const keys = flown([
      { t: 0, at: [0, 5, 0], v: [0, 0, 0], heading: 0.4, bank: 0, pitch: 0, throttle: 0.4 },
      { t: 2, at: [0.3, 5.2, 0.3] },
      { t: 4, at: [0, 5, 0], v: [0, 0, 0], heading: 0.4, bank: 0, pitch: 0, throttle: 0.4 },
    ]);
    for (const k of keys) {
      expect(Math.abs(k.heading - 0.4)).toBeLessThan(0.05);
      expect(Math.abs(k.pitch)).toBeLessThan(0.05);
    }
  });
});

describe('framed', () => {
  it('passes the camera and where it looks through each waypoint, its lens eased between', () => {
    const points = [
      { t: 0, at: [0, 10, 20], look: [0, 0, 0], fov: 40, v: [0, 0, -5], lookV: [0, 0, 0] },
      { t: 1, at: [2, 9, 14], look: [-2, 0, -4], fov: 45 },
      { t: 3, at: [5, 8, 0], look: [-4, 0, -20], fov: 45, v: [0, 0, 0], lookV: [0, 0, 0] },
    ];
    const keys = framed(points, { step: 0.25 });
    const clip = { seconds: 3, camera: keys };
    for (const q of points) {
      close(cameraAt(clip, q.t).at, q.at);
      close(cameraAt(clip, q.t).look, q.look);
      expect(cameraAt(clip, q.t).fov).toBeCloseTo(q.fov, 6);
    }
    expect(keys.length).toBe(13);
    expect(keys[0].ease).toBeUndefined();
    expect(keys.slice(1).every((k) => k.ease === 'linear')).toBe(true);
  });
});
