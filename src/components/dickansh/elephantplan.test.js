import { describe, expect, it } from 'vitest';
import { BULK, CARPET_END, DUTY, LANE, LEG, LEGS, STRIDE, elephantAt, footAt, footprint, heroZ, herd, legPose, reach } from './elephantplan';
import { elephantSolids, partyWalk } from './partywalk';

const slow = (u) => ({ phase: 'slowmo', u });
const reveal = (u) => ({ phase: 'reveal', u });
// the baraat's ring round the floor (./heroset.js: x 13.5, z 12.5 round the floor's middle)
const ringGap = (x, z) => {
  let best = Infinity;
  for (let i = 0; i < 720; i++) {
    const a = (i / 720) * Math.PI * 2;
    best = Math.min(best, Math.hypot(x - Math.cos(a) * 13.5, z - (8 + Math.sin(a) * 12.5)));
  }
  return best;
};
// how far a round [x, z, r] is from a solid of the walk's (negative: overlapping)
const gap = ([x, z, r], s) => {
  if (s.round) return Math.hypot(x - s.round[0], z - s.round[1]) - s.round[2] - r;
  const [x0, x1, z0, z1] = s.box;
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) - r;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

describe('the elephants’ walk in, beside the hero', () => {
  it('reads the hero’s place off the carpet as ./heroset.js does', () => {
    expect(heroZ(0)).toBe(24.5);
    expect(heroZ(0.6)).toBeCloseTo(CARPET_END, 9);
    expect(heroZ(1)).toBeCloseTo(CARPET_END, 9);
    expect(heroZ(0.3)).toBeCloseTo((24.5 + CARPET_END) / 2, 9);
  });

  it('waits at the line’s start through the count, then keeps his pace up either side of the carpet', () => {
    for (const e of herd('high')) {
      const wait = elephantAt(e, { phase: 'count', u: 0.5 });
      expect(wait).toMatchObject({ x: e.side * LANE, z: heroZ(0) + e.behind, face: Math.PI, walked: 0, stepping: 0 });
      for (const u of [0, 0.2, 0.45, 0.7, 1]) {
        const p = elephantAt(e, slow(u));
        expect(p.x).toBe(e.side * LANE);
        expect(p.z - heroZ(u)).toBeCloseTo(e.behind, 9);
        expect(p.walked).toBeCloseTo(heroZ(0) - heroZ(u), 9);
      }
    }
  });

  it('walks in a staggered line: one ahead and one behind each side, the two sides out of step', () => {
    const all = herd('high');
    for (const side of [-1, 1]) expect(new Set(all.filter((e) => e.side === side).map((e) => e.behind)).size).toBe(2);
    const fronts = [1, -1].map((side) => Math.min(...all.filter((e) => e.side === side).map((e) => e.behind)));
    expect(fronts[0]).not.toBe(fronts[1]);
    // (no two in the same file close enough to touch)
    for (const side of [-1, 1]) {
      const [a, b] = all.filter((e) => e.side === side).map((e) => e.behind).sort((p, q) => p - q);
      expect(b - a).toBeGreaterThan(BULK.front + BULK.back);
    }
  });

  it('keeps outside the photographers, the flag dancers and the carpet’s lamps, and off the dance floor', () => {
    expect(LANE - BULK.half).toBeGreaterThan(4.4 + 0.6); // (the lamps at ±4.4; the dancers at ±3.3, the cameras at ±3)
    for (const e of herd('high')) expect(heroZ(1) + e.behind - BULK.front).toBeGreaterThan(16.3); // (the floor's edge)
  });

  it('keeps clear of everything at the party in the way, all the way in and to its place', () => {
    const walk = partyWalk('ultra');
    const mine = elephantSolids('ultra');
    const others = walk.solids.filter((s) => !mine.some((m) => same(m, s)) && !(s.y0 > 1));
    for (const e of herd('high'))
      for (const cue of [slow(0), slow(0.3), slow(0.6), slow(1), reveal(0.2), reveal(0.5), reveal(0.8), reveal(1)]) {
        const p = elephantAt(e, cue);
        for (const r of footprint(p)) for (const s of others) expect(gap(r, s), `${JSON.stringify(cue)} ${e.side},${e.behind} by ${JSON.stringify(s)}`).toBeGreaterThan(0);
      }
  });

  it('moves its legs only while it moves: going as he walks, still as he stands', () => {
    const [e] = herd('high');
    expect(elephantAt(e, slow(0.3)).stepping).toBe(1);
    expect(elephantAt(e, slow(0.8)).stepping).toBe(0);
    expect(elephantAt(e, slow(0)).stepping).toBeLessThan(0.1); // (setting off: barely going)
    expect(elephantAt(e, { phase: 'party', u: 1 }).stepping).toBe(0);
  });

  it('plants each foot: through its stance the foot stays put on the ground as the body goes over it', () => {
    const [e] = herd('high');
    for (const leg of LEGS) {
      // (somewhere mid-walk where this foot is down for a while)
      let checked = 0;
      for (let u = 0.15; u < 0.45; u += 0.002) {
        const a = elephantAt(e, slow(u));
        const b = elephantAt(e, slow(u + 0.002));
        const fa = footAt(a.walked / STRIDE, leg, a.stepping);
        const fb = footAt(b.walked / STRIDE, leg, b.stepping);
        if (fa.lift > 0 || fb.lift > 0) continue;
        // (facing −z: a foot d ahead of its hip is at z − d)
        expect(b.z - fb.d - (a.z - fa.d)).toBeCloseTo(0, 6);
        checked++;
      }
      expect(checked).toBeGreaterThan(20);
    }
  });

  it('lifts each foot only through its swing, and moves the diagonal pairs together', () => {
    const [lf, rh, rf] = LEGS;
    expect(footAt(0.1, lf).lift).toBe(0);
    expect(footAt(DUTY + (1 - DUTY) / 2, lf).lift).toBeGreaterThan(0.2);
    expect(Math.abs(lf.off - rh.off)).toBeLessThan(0.15);
    expect(Math.abs(rf.off - lf.off)).toBeCloseTo(0.5, 9);
    expect(footAt(0.3, lf, 0)).toEqual({ d: 0, lift: 0 });
  });
});

describe('a leg reaching for the ground', () => {
  const tip = ({ hip, knee }) => {
    const a = -hip; // (forward of straight down)
    const b = a - knee;
    return [LEG.upper * Math.sin(a) + LEG.lower * Math.sin(b), LEG.upper * Math.cos(a) + LEG.lower * Math.cos(b)];
  };

  it('puts the foot where it’s sent, the knee bent forward', () => {
    for (const [d, h] of [[0, LEG.hip], [0.5, 1.6], [-0.6, LEG.hip - 0.2], [0.3, 1.3]]) {
      const r = reach(d, h);
      const [x, y] = tip(r);
      expect(x).toBeCloseTo(d, 6);
      expect(y).toBeCloseTo(h, 6);
      expect(r.knee).toBeGreaterThan(0);
    }
  });

  it('sets every foot of a stride on the ground, letting the hip down where it must, the knee only a little bent standing', () => {
    for (let p = 0; p < 1; p += 0.02) {
      const { d, lift } = footAt(p, LEGS[0]);
      const pose = legPose(d, lift);
      const [x, y] = tip(pose);
      expect(x).toBeCloseTo(d, 5);
      expect(pose.hipY - y).toBeCloseTo(lift, 5);
      expect(pose.hipY).toBeGreaterThan(LEG.hip - 0.2);
    }
    expect(legPose(0, 0).hipY).toBe(LEG.hip);
    expect(legPose(0, 0).knee).toBeLessThan(0.3);
  });

  it('reaches straight for what’s past its length', () => {
    const r = reach(0, 3);
    expect(r.knee).toBeLessThan(0.05);
    expect(Math.abs(r.hip)).toBeLessThan(0.02);
  });
});

describe('the elephants at the party', () => {
  it('stand two on low, four otherwise, a pair each side', () => {
    expect(herd('low')).toHaveLength(2);
    expect(herd('mid')).toHaveLength(4);
    expect(herd('high').filter((e) => e.side > 0)).toHaveLength(2);
  });

  it('walk from the carpet to their places through the reveal, and stand there facing the floor', () => {
    for (const e of herd('high')) {
      const end = elephantAt(e, reveal(1));
      expect(end.x).toBeCloseTo(e.spot.x, 9);
      expect(end.z).toBeCloseTo(e.spot.z, 9);
      expect(Math.cos(end.face - e.spot.face)).toBeCloseTo(1, 9);
      expect(elephantAt(e, reveal(0))).toMatchObject({ x: e.side * LANE, z: heroZ(1) + e.behind });
      const party = elephantAt(e, { phase: 'party', u: 1 });
      expect(party).toMatchObject({ x: e.spot.x, z: e.spot.z, face: e.spot.face, stepping: 0 });
      expect(elephantAt(e, undefined)).toMatchObject({ x: e.spot.x, z: e.spot.z });
      // (facing the floor: toward −z, a little in toward the middle)
      expect(Math.cos(e.spot.face)).toBeLessThan(-0.9);
      expect(Math.sign(Math.sin(e.spot.face))).toBe(-e.side);
    }
  });

  it('stand clear of the baraat going round the floor, and of each other', () => {
    const all = herd('high');
    for (const e of all) for (const [x, z, r] of footprint(e.spot)) expect(ringGap(x, z) - r).toBeGreaterThan(0.8);
    for (const a of all) for (const b of all) if (a !== b) for (const p of footprint(a.spot)) for (const q of footprint(b.spot)) expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(p[2] + q[2]);
  });
});
