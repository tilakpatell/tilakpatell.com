import { describe, expect, it } from 'vitest';
import { SHOCK, createShocks, dodge, hideAlong, react, seen, temperament, unseen, varied } from './population';
import { seeded } from '../seeded';

// a camera at the origin looking down +z, 60° tall, 16:9, 900 px tall
const VIEW = { at: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 }, tan: Math.tan(Math.PI / 6), aspect: 16 / 9, px: 900 };
const P = (x, y, z) => ({ x, y, z });

describe('seen: how big a thing is drawn, and whether it is in view at all', () => {
  it('is drawn smaller the further off it is', () => {
    const near = seen(P(0, 0, 10), 0.5, VIEW);
    const far = seen(P(0, 0, 100), 0.5, VIEW);
    expect(near).toBeGreaterThan(30);
    expect(far).toBeCloseTo(near / 10, 5);
  });

  it('is not drawn at all behind the camera or well off to a side', () => {
    expect(seen(P(0, 0, -20), 0.5, VIEW)).toBe(0);
    expect(seen(P(200, 0, 10), 0.5, VIEW)).toBe(0);
  });

  it('errs on the side of seen: just over the top edge is inside the cone round the corners', () => {
    const tall = VIEW.tan * 10; // (the top edge, 10 out)
    expect(seen(P(0, tall * 1.5, 10), 0.2, VIEW)).toBeGreaterThan(0);
  });

  it('a big thing just off the edge still shows its near side', () => {
    expect(seen(P(VIEW.tan * VIEW.aspect * 30 + 8, 0, 30), 12, VIEW)).toBeGreaterThan(0);
  });

  it('with the camera inside it, it fills the view', () => {
    expect(seen(P(0, 0, 0.5), 2, VIEW)).toBe(Infinity);
  });
});

describe('unseen: where something may come or go unremarked', () => {
  it('out of view or under a couple of pixels; anywhere with no view', () => {
    expect(unseen(P(0, 0, -20), 0.5, VIEW)).toBe(true);
    expect(unseen(P(0, 0, 20), 0.5, VIEW)).toBe(false);
    expect(unseen(P(0, 0, 5000), 0.5, VIEW)).toBe(true);
    expect(unseen(P(0, 0, 20), 0.5, null)).toBe(true);
    expect(unseen(P(0, 0, 400), 0.5, VIEW, { px: 1 })).toBe(false);
  });
});

describe('hideAlong: the nearest point back along a way in that is out of sight', () => {
  it('walks back along the ray until the thing is too small to see', () => {
    const d = hideAlong(P(0, 0, 50), P(0, 0, 1), [30, 900], 0.3, VIEW);
    expect(d).not.toBeNull();
    expect(unseen(P(0, 0, 50 + d), 0.3, VIEW)).toBe(true);
    expect(unseen(P(0, 0, 50 + d - 60), 0.3, VIEW)).toBe(false);
  });

  it('turns off the side of the view at once', () => {
    expect(hideAlong(P(0, 0, 50), P(1, 0, 0), [30, 300], 0.3, VIEW)).toBeLessThanOrEqual(60);
  });

  it('null when no point in reach is hidden; the least with no view', () => {
    expect(hideAlong(P(0, 0, 50), P(0, 0, 1), [30, 60], 3, VIEW)).toBeNull();
    expect(hideAlong(P(0, 0, 50), P(0, 0, 1), [30, 60], 3, null)).toBe(30);
  });
});

describe('shocks: what happened somewhere, felt round it for a while', () => {
  it('a blast is feared most at its heart and not at all past its reach', () => {
    const s = createShocks();
    s.add('blast', P(0, 0, 0), { t: 0 });
    const at = (x) => s.fear(P(x, 0, 0), 0.5).fear;
    expect(at(1)).toBeGreaterThan(0.9);
    expect(at(SHOCK.blast.reach * 0.5)).toBeGreaterThan(0.3);
    expect(at(SHOCK.blast.reach * 0.5)).toBeLessThan(at(1));
    expect(at(SHOCK.blast.reach + 1)).toBe(0);
  });

  it('holds, then fades over its life, then is gone', () => {
    const s = createShocks();
    s.add('blast', P(0, 0, 0), { t: 10 });
    const f = (t) => s.fear(P(2, 0, 0), t).fear;
    expect(f(10.5)).toBeCloseTo(f(10.1), 5);
    expect(f(10 + SHOCK.blast.last * 0.8)).toBeLessThan(f(10.5));
    expect(f(10 + SHOCK.blast.last + 0.01)).toBe(0);
    s.step(10 + SHOCK.blast.last + 1);
    expect(s.list.filter((x) => x.kind === 'blast')).toHaveLength(0);
  });

  it('says where the fear comes from and which kind it is', () => {
    const s = createShocks();
    s.add('shots', P(5, 0, 0), { t: 0 });
    const felt = s.fear(P(10, 0, 0), 0.1);
    expect(felt.kind).toBe('shots');
    expect(felt.from).toEqual(P(5, 0, 0));
  });

  it('a stream of shots in one place is one shock, kept fresh, not a pile', () => {
    const s = createShocks();
    for (let i = 0; i < 50; i++) s.add('shots', P(i * 0.2, 0, 0), { t: i * 0.1 });
    expect(s.list.filter((x) => x.kind === 'shots')).toHaveLength(1);
    expect(s.fear(P(9, 0, 0), 4.9 + SHOCK.shots.last * 0.5).fear).toBeGreaterThan(0);
  });

  it('a blast leaves a wreck that draws onlookers once the fear has gone', () => {
    const s = createShocks();
    s.add('blast', P(0, 0, 0), { t: 0 });
    const later = s.fear(P(10, 0, 0), SHOCK.blast.last + 2);
    expect(later.fear).toBeLessThan(0.2);
    expect(later.gawk).toBeGreaterThan(0.3);
  });

  it('a bigger blast reaches further, within bounds', () => {
    const s = createShocks();
    s.add('blast', P(0, 0, 0), { t: 0, size: 6 });
    expect(s.fear(P(SHOCK.blast.reach * 1.3, 0, 0), 0.5).fear).toBeGreaterThan(0);
    const huge = createShocks();
    huge.add('blast', P(0, 0, 0), { t: 0, size: 1e6 });
    expect(huge.fear(P(SHOCK.blast.reach * 3.5, 0, 0), 0.5).fear).toBe(0);
  });

  it('blocks new arrivals near it while it lasts (GTA’s spawn-blocking areas)', () => {
    const s = createShocks();
    s.add('blast', P(0, 0, 0), { t: 0 });
    expect(s.blocked(P(SHOCK.blast.block * 0.5, 0, 0), 1)).toBe(true);
    expect(s.blocked(P(SHOCK.blast.block * 1.5, 0, 0), 1)).toBe(false);
    expect(s.blocked(P(0, 0, 0), SHOCK.blast.last + 1)).toBe(false);
  });

  it('keeps only the newest few', () => {
    const s = createShocks({ most: 4 });
    for (let i = 0; i < 10; i++) s.add('blast', P(i * 500, 0, 0), { t: i });
    expect(s.list).toHaveLength(4);
    expect(s.fear(P(3500, 0, 0), 9).fear).toBe(0); // (the eighth blast would still be going: dropped for the newer)
    expect(s.fear(P(4500, 0, 0), 9).fear).toBeGreaterThan(0);
  });

  it('an unknown kind is nothing', () => {
    const s = createShocks();
    s.add('nonsense', P(0, 0, 0), { t: 0 });
    expect(s.list).toHaveLength(0);
  });
});

describe('temperament and how each one reacts', () => {
  it('a seeded rand gives the same pilot, every number in 0…1, mostly middling nerve', () => {
    expect(temperament(seeded(3))).toEqual(temperament(seeded(3)));
    const rand = seeded(7);
    const all = Array.from({ length: 400 }, () => temperament(rand));
    for (const t of all)
      for (const k of ['nerve', 'curiosity', 'skill']) {
        expect(t[k]).toBeGreaterThanOrEqual(0);
        expect(t[k]).toBeLessThanOrEqual(1);
      }
    const middling = all.filter((t) => t.nerve > 0.25 && t.nerve < 0.75).length;
    expect(middling / all.length).toBeGreaterThan(0.6);
  });

  it('the timid run from what the brave fly through', () => {
    const felt = { fear: 0.45, gawk: 0, from: P(0, 0, 0), kind: 'shots' };
    expect(react({ nerve: 0.05, curiosity: 0.5 }, felt, { civil: true }).mode).toBe('flee');
    expect(react({ nerve: 0.95, curiosity: 0.5 }, felt, { civil: true }).mode).toBe('hold');
  });

  it('a blast close by sends everyone civil running', () => {
    const felt = { fear: 1, gawk: 0, from: P(0, 0, 0), kind: 'blast' };
    const r = react({ nerve: 1, curiosity: 0 }, felt, { civil: true });
    expect(r.mode).toBe('flee');
    expect(r.run).toBeGreaterThan(0.5);
  });

  it('the curious slow to look at a wreck; the incurious fly on', () => {
    const felt = { fear: 0, gawk: 0.8, from: P(0, 0, 0), kind: 'wreck' };
    const nosy = react({ nerve: 0.5, curiosity: 0.95 }, felt, { civil: true });
    expect(nosy.mode).toBe('gawk');
    expect(nosy.slow).toBeGreaterThan(0.2);
    expect(nosy.slow).toBeLessThanOrEqual(0.5);
    expect(react({ nerve: 0.5, curiosity: 0.1 }, felt, { civil: true }).mode).toBe('hold');
  });

  it('the armed hold their course', () => {
    const felt = { fear: 1, gawk: 1, from: P(0, 0, 0), kind: 'blast' };
    expect(react({ nerve: 0, curiosity: 1 }, felt, { civil: false })).toEqual({ mode: 'hold', run: 0, slow: 0 });
  });

  it('nothing felt, nothing done', () => {
    expect(react({ nerve: 0, curiosity: 1 }, { fear: 0, gawk: 0 }, { civil: true })).toEqual({ mode: 'hold', run: 0, slow: 0 });
  });
});

describe('dodge: a veer off the way, away from the trouble, and back once it’s over', () => {
  it('pulls away from where the trouble is, up to its reach', () => {
    const off = P(0, 0, 0);
    for (let i = 0; i < 300; i++) dodge(off, P(10, 0, 0), P(0, 0, 0), 1, 1 / 60, { reach: 20 });
    expect(off.x).toBeGreaterThan(18);
    expect(Math.hypot(off.x, off.y, off.z)).toBeLessThanOrEqual(20.0001);
  });

  it('eases back on to the way once there is nothing to run from', () => {
    const off = P(15, 0, 0);
    for (let i = 0; i < 400; i++) dodge(off, P(10, 0, 0), null, 0, 1 / 60, { reach: 20 });
    expect(Math.hypot(off.x, off.y, off.z)).toBeLessThan(0.5);
  });

  it('never veers into anything solid', () => {
    const off = P(0, 0, 0);
    const planet = { at: [30, 0, 0], r: 12 };
    for (let i = 0; i < 300; i++) dodge(off, P(10, 0, 0), P(0, 0, 0), 1, 1 / 60, { reach: 25, solids: [planet] });
    const gap = Math.hypot(10 + off.x - 30, off.y, off.z);
    expect(gap).toBeGreaterThanOrEqual(12 + 1 - 1e-6);
  });

  it('never sidesteps faster than it is let (a ship can’t veer faster than it flies)', () => {
    const off = P(0, 0, 0);
    let most = 0;
    for (let i = 0; i < 300; i++) {
      const was = { ...off };
      dodge(off, P(10, 0, 0), P(0, 0, 0), 1, 1 / 60, { reach: 20, most: 3 });
      most = Math.max(most, Math.hypot(off.x - was.x, off.y - was.y, off.z - was.z));
    }
    expect(most).toBeLessThanOrEqual(3 / 60 + 1e-9);
    expect(off.x).toBeGreaterThan(10);
  });

  it('trouble right where it is still sends it somewhere (up)', () => {
    const off = P(0, 0, 0);
    dodge(off, P(0, 0, 0), P(0, 0, 0), 1, 0.5, { reach: 10 });
    expect(off.y).toBeGreaterThan(0);
  });
});

describe('varied: a pick that thins out what is already about', () => {
  it('picks by weight with nothing about', () => {
    const rand = seeded(1);
    const n = { a: 0, b: 0 };
    for (let i = 0; i < 4000; i++) n[varied(['a', 'b'], (k) => (k === 'a' ? 3 : 1), {}, rand)]++;
    expect(n.a / n.b).toBeGreaterThan(2.5);
    expect(n.a / n.b).toBeLessThan(3.5);
  });

  it('the more of a kind already about, the less it comes up', () => {
    const rand = seeded(2);
    const n = { a: 0, b: 0 };
    for (let i = 0; i < 4000; i++) n[varied(['a', 'b'], () => 1, { a: 3 }, rand)]++;
    expect(n.b).toBeGreaterThan(n.a * 4);
  });

  it('still picks something when everything is about; one draw a pick', () => {
    let draws = 0;
    const rand = () => (draws++, 0.5);
    expect(['a', 'b']).toContain(varied(['a', 'b'], () => 1, { a: 9, b: 9 }, rand));
    expect(draws).toBe(1);
    expect(varied([], () => 1, {}, rand)).toBeNull();
  });
});
