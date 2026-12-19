import { describe, expect, it } from 'vitest';
import { createFlier, seat, steer } from './npcFlight';
import { auditTrack } from './shipMotion';

const M = 0.027; // a metre in map units

// fly a flier after a target path for `secs` at `hz`, its frames as shipMotion's samples
function chase(metres, path, { hz = 60, secs = 10, seatAt = 0 } = {}) {
  const f = createFlier({ metres, metre: M });
  const p0 = path(seatAt);
  const p1 = path(seatAt + 1e-3);
  seat(
    f,
    p0,
    p1.map((x, i) => (x - p0[i]) / 1e-3),
  );
  const samples = [];
  let err = 0;
  for (let i = 1; i <= secs * hz; i++) {
    const t = seatAt + i / hz;
    const p = path(t);
    const q = path(t + 1e-3);
    steer(
      f,
      p,
      q.map((x, j) => (x - p[j]) / 1e-3),
      1 / hz,
    );
    err = Math.max(err, Math.hypot(f.p[0] - p[0], f.p[1] - p[1], f.p[2] - p[2]));
    samples.push({
      t,
      p: [...f.p],
      nose: [...f.nose],
      top: [...f.top],
      s: 1,
      on: true,
    });
  }
  return { f, samples, err, audit: auditTrack(samples, { metres, metre: M }) };
}

describe('npcFlight: a ship flown after its place', () => {
  it('holds a straight line at a steady pace, nose along it, wings level', () => {
    const r = chase(12, (t) => [t * 8, 0, 0]);
    expect(r.err).toBeLessThan(1e-6);
    expect(r.audit.faults).toEqual([]);
    expect(r.f.top[1]).toBeCloseTo(1, 6);
  });

  it('follows a curve it can make, close, and banks into it', () => {
    const R = 20;
    const w = 0.4;
    const r = chase(12, (t) => [R * Math.sin(w * t), 0, R - R * Math.cos(w * t)]);
    expect(r.err).toBeLessThan(0.5);
    expect(r.audit.faults).toEqual([]);
    // leaned in: its top has a share towards the turn's centre
    const centre = [0, 0, R];
    const toC = [centre[0] - r.f.p[0], 0, centre[2] - r.f.p[2]];
    const l = Math.hypot(...toC);
    expect((r.f.top[0] * toC[0] + r.f.top[2] * toC[2]) / l).toBeGreaterThan(0.3);
  });

  it('never makes a step its size forbids, even when its place jumps', () => {
    const r = chase(150, (t) => [t * 5 + (t > 3 ? 4 : 0), t > 5 ? 2 : 0, 0]);
    expect(r.audit.faults).toEqual([]);
  });

  it('a corvette answers far slower than a fighter: the same side-step takes it longer', () => {
    const step = (t) => [t * 5, 0, t > 1 ? 1 : 0];
    const settle = (metres) => {
      const r = chase(metres, step, { secs: 30 });
      return r.samples.findIndex((s) => s.t > 1 && Math.abs(s.p[2] - 1) < 0.05 && Math.abs(s.nose[2]) < 0.01);
    };
    const fighter = settle(12);
    const corvette = settle(150);
    expect(fighter).toBeGreaterThan(0);
    expect(corvette).toBeGreaterThan(fighter * 2);
  });

  it('is the same flight at 60, 144 and with 100 ms frames (no step that depends on the frame)', () => {
    const path = (t) => [20 * Math.sin(0.3 * t), 2 * Math.sin(0.2 * t), 20 - 20 * Math.cos(0.3 * t)];
    const a = chase(30, path, { hz: 60, secs: 12 });
    const b = chase(30, path, { hz: 144, secs: 12 });
    const c = chase(30, path, { hz: 10, secs: 12 });
    const end = (r) => r.samples[r.samples.length - 1].p;
    for (const r of [b, c]) for (let i = 0; i < 3; i++) expect(Math.abs(end(r)[i] - end(a)[i])).toBeLessThan(0.15);
    for (const r of [a, b, c]) expect(r.audit.faults).toEqual([]);
  });

  it('keeps roll continuous when pitching straight over the top', () => {
    const f = createFlier({ metres: 12, metre: M });
    const R = 30;
    const w = 0.25;
    const path = (t) => [R * Math.cos(w * t), R * Math.sin(w * t), 0];
    const p0 = path(0);
    const p1 = path(1e-3);
    seat(
      f,
      p0,
      p1.map((x, i) => (x - p0[i]) / 1e-3),
    );
    let lastTop = [...f.top];
    let worstStep = 0;
    for (let i = 1; i <= 300; i++) {
      const t = i / 60;
      const p = path(t);
      const q = path(t + 1e-3);
      steer(
        f,
        p,
        q.map((x, j) => (x - p[j]) / 1e-3),
        1 / 60,
      );
      const d = Math.max(-1, Math.min(1, lastTop[0] * f.top[0] + lastTop[1] * f.top[1] + lastTop[2] * f.top[2]));
      worstStep = Math.max(worstStep, Math.acos(d));
      lastTop = [...f.top];
    }
    expect(worstStep).toBeLessThan(0.15);
  });

  it('does not flip bank when vertical lift crosses 0 during a lateral turn', () => {
    const f = createFlier({ metres: 12, metre: M });
    seat(f, [0, 0, 0], [0, 0, 8]);
    let prev = null;
    let worstJump = 0;
    for (let i = 1; i <= 40; i++) {
      const y = (i - 20) * 0.05;
      steer(f, [i * 0.1 + 1, y, i * 8 / 60], [2, (i - 20) * 0.15, 8], 1 / 60);
      if (prev !== null) worstJump = Math.max(worstJump, Math.abs(f.bank - prev));
      prev = f.bank;
    }
    expect(worstJump).toBeLessThan(0.15);
  });

  it('clamps tiny and large dt and feed-forward velocity spikes cleanly', () => {
    const f = createFlier({ metres: 12, metre: M });
    seat(f, [0, 0, 0], [0, 0, 5]);
    steer(f, [0, 0, 1], [500, 500, 500], 1e-5);
    expect(f.p.every(Number.isFinite)).toBe(true);
    expect(Math.hypot(f.p[0], f.p[1], f.p[2])).toBeLessThan(0.1);
    steer(f, [10, 0, 50], [0, 0, 5], 10);
    expect(f.p.every(Number.isFinite)).toBe(true);
    expect(f.top.every(Number.isFinite)).toBe(true);
    expect(Math.hypot(f.p[0], f.p[1], f.p[2])).toBeLessThan(5);
  });
});
