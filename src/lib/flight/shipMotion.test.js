import { describe, expect, it } from 'vitest';
import { auditTrack, limitsFor } from './shipMotion';

// a track sampled at `hz` along a path p(t), nose along `nose(t)` (default: along the velocity)
function track(p, { hz = 60, secs = 4, nose, top, on = () => true, scale = () => 1 } = {}) {
  const out = [];
  for (let i = 0; i <= secs * hz; i++) {
    const t = i / hz;
    const at = p(t);
    const d = 1e-4;
    const b = p(t + d);
    const v = [(b[0] - at[0]) / d, (b[1] - at[1]) / d, (b[2] - at[2]) / d];
    out.push({
      t,
      p: at,
      nose: nose ? nose(t) : v,
      top: top ? top(t) : [0, 1, 0],
      s: scale(t),
      on: on(t),
    });
  }
  return out;
}

describe('limitsFor: what a ship of its size can do', () => {
  it('lets a fighter turn, roll and change speed far quicker than a corvette, and a corvette than a destroyer', () => {
    const f = limitsFor(12);
    const c = limitsFor(150);
    const d = limitsFor(1600);
    for (const k of ['accel', 'turn', 'roll']) {
      expect(f[k]).toBeGreaterThan(c[k] * 3);
      expect(c[k]).toBeGreaterThan(d[k] * 3);
    }
    expect(c.turn).toBeLessThan(0.5);
  });
});

describe('auditTrack: the steps a ship could not make', () => {
  const M = 0.027; // a metre in map units
  it('passes a fighter flying straight at a steady pace', () => {
    const r = auditTrack(
      track((t) => [t * 8, 0, 0]),
      { metres: 12, metre: M },
    );
    expect(r.faults).toEqual([]);
  });

  it('passes a level, banked turn that a fighter can make', () => {
    const R = 6; // map units
    const w = 0.8; // rad/s
    const at = (t) => [R * Math.sin(w * t), 0, R - R * Math.cos(w * t)];
    // banked into the turn: the top leans to the centre as the lift needs
    const bank = 1.2; // radians: most of the turn's pull on its top
    const top = (t) => {
      const inward = [-Math.sin(w * t), 0, Math.cos(w * t)];
      return [inward[0] * Math.sin(bank), Math.cos(bank), inward[2] * Math.sin(bank)];
    };
    const r = auditTrack(track(at, { top }), { metres: 12, metre: M });
    expect(r.faults.filter((f) => f.why !== 'flat')).toEqual([]);
    expect(r.worst.turn).toBeGreaterThan(0.7);
  });

  it('finds a big ship bobbing up and down with its nose held level', () => {
    const L = 150 * M;
    const bob = (t) => [t * 5, Math.sin(1.3 * t) * L * 0.15, 0];
    const r = auditTrack(track(bob, { secs: 8, nose: () => [1, 0, 0] }), {
      metres: 150,
      metre: M,
    });
    expect(r.faults.some((f) => f.why === 'slip')).toBe(true);
  });

  it('finds a jump in place', () => {
    const r = auditTrack(
      track((t) => [t * 8 + (t > 2 ? 3 : 0), 0, 0]),
      { metres: 12, metre: M },
    );
    expect(r.faults.some((f) => f.why === 'jump')).toBe(true);
  });

  it('finds a blink: hidden a moment, then back', () => {
    const r = auditTrack(
      track((t) => [t * 8, 0, 0], { on: (t) => !(t > 1 && t < 1.3) }),
      { metres: 12, metre: M },
    );
    expect(r.faults.some((f) => f.why === 'blink')).toBe(true);
  });

  it('finds a pop in size, but not a steady fade', () => {
    const pop = auditTrack(
      track((t) => [t * 8, 0, 0], { scale: (t) => (t > 2 ? 1.4 : 1) }),
      { metres: 12, metre: M },
    );
    expect(pop.faults.some((f) => f.why === 'pop')).toBe(true);
    const fade = auditTrack(
      track((t) => [t * 8, 0, 0], { scale: (t) => Math.min(1, t / 2) }),
      { metres: 12, metre: M },
    );
    expect(fade.faults.some((f) => f.why === 'pop')).toBe(false);
  });

  it('finds a flat turn: a ship turning hard with its wings level', () => {
    const R = 6;
    const w = 1.2;
    const at = (t) => [R * Math.sin(w * t), 0, R - R * Math.cos(w * t)];
    const r = auditTrack(track(at), { metres: 12, metre: M });
    expect(r.faults.some((f) => f.why === 'flat')).toBe(true);
  });
});
