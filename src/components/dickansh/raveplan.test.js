import { describe, expect, it } from 'vitest';
import { HEADS, LASERS, PALETTE, PATTERNS, aimAt, aimFor, colourFor, lasersFor, patternFor } from './raveplan';
import { THRONE } from './partywalk';

const at = (o) => ({ beat: 0, bar: 0, phase: 0, section: 'groove', u: 0, hit: 1, ...o });

describe('the moving heads', () => {
  it('stand round the floor, off it', () => {
    expect(HEADS.length).toBeGreaterThanOrEqual(12);
    for (const h of HEADS) expect(Math.abs(h.x) > 9.5 || h.z < 0 || h.z > 16).toBe(true);
  });

  it('change their look every bar in the groove and every beat in the drop', () => {
    const groove = new Set(Array.from({ length: 16 }, (_, bar) => patternFor(at({ bar, beat: bar * 4 }))));
    expect(groove.size).toBeGreaterThan(2);
    const drop = new Set(Array.from({ length: 8 }, (_, b) => patternFor(at({ section: 'drop', beat: b, bar: 0 }))));
    expect(drop.size).toBeGreaterThan(3);
    for (const p of [...groove, ...drop]) expect(PATTERNS).toContain(p);
  });

  it('pull into one cone over the throne through a build, its point rising', () => {
    expect(patternFor(at({ section: 'build' }))).toBe('cross');
    const [az, tilt] = aimAt({ x: -10, y: 0, z: THRONE.z }, [THRONE.x, 10, THRONE.z]);
    expect(az).toBeCloseTo(Math.PI / 2);
    expect(tilt).toBeCloseTo(Math.PI / 4);
    const h = HEADS[0];
    const early = aimFor('cross', h, 0, 0, { u: 0 })[1];
    const late = aimFor('cross', h, 0, 0, { u: 1 })[1];
    expect(late).toBeLessThan(early);
  });

  it('snap somewhere new on the next beat', () => {
    for (const p of ['fan', 'v', 'random']) {
      const a = aimFor(p, HEADS[3], 3, 10, at({}));
      const b = aimFor(p, HEADS[3], 3, 11, at({}));
      expect(a[0] !== b[0] || a[1] !== b[1]).toBe(true);
    }
  });

  it('light one in four at a time in a chase', () => {
    const lit = HEADS.map((h, i) => aimFor('chase', h, i, 5, at({}))[2]).filter(Boolean);
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThan(HEADS.length / 2);
  });
});

describe('the colours', () => {
  it('a pair a bar in the groove, everything changing every beat in the drop', () => {
    expect(colourFor(at({ bar: 0 }), 0)).not.toBe(colourFor(at({ bar: 1 }), 0));
    expect(colourFor(at({ bar: 0 }), 0)).not.toBe(colourFor(at({ bar: 0 }), 1));
    expect(colourFor(at({ section: 'drop', beat: 4 }), 0)).not.toBe(colourFor(at({ section: 'drop', beat: 5 }), 0));
    expect(colourFor(at({ section: 'build', u: 0.9 }), 3)).toBe(0xffffff);
    for (let bar = -3; bar < 20; bar++) expect(PALETTE).toContain(colourFor(at({ bar }), bar));
  });
});

describe('the lasers', () => {
  it('fan out and scan, flick on the beat in the drop, flicker through a build’s end, and are off in a break', () => {
    const L = LASERS[0];
    const groove = lasersFor(at({}), L, 0, 1);
    expect(groove.on).toBe(true);
    expect(groove.dirs).toHaveLength(8);
    for (const d of groove.dirs) expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
    expect(lasersFor(at({ section: 'drop', phase: 0.2, beat: 4.2 }), L, 0, 1).on).toBe(true);
    expect(lasersFor(at({ section: 'drop', phase: 0.8, beat: 4.8 }), L, 0, 1).on).toBe(false);
    const ends = [0, 0.25, 0.5, 0.75].map((f) => lasersFor(at({ section: 'build', u: 0.9, beat: 10 + f }), L, 0, 1));
    expect(ends.every((s) => s.flicker)).toBe(true);
    expect(new Set(ends.map((s) => s.on)).size).toBe(2);
    expect(lasersFor(at({ section: 'break' }), L, 0, 1).on).toBe(false);
  });

  it('narrow through a build', () => {
    const L = LASERS[0];
    const width = (s) => Math.abs(Math.atan2(s.dirs[7].x, s.dirs[7].z) - Math.atan2(s.dirs[0].x, s.dirs[0].z));
    expect(width(lasersFor(at({ section: 'build', u: 0.6 }), L, 0, 0))).toBeLessThan(width(lasersFor(at({ section: 'build', u: 0 }), L, 0, 0)));
  });
});
