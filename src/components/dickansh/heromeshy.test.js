import { describe, expect, it } from 'vitest';
import { meshyPlan } from './heromeshy';
import { FOLK } from '../../lib/three/folk';
import { CLIPS } from '../../lib/three/clipLibrary';

const dais = { x: 0, y: 0.85, z: 11 };
const flagZs = [19.5, 22.9, 26.3, 29.7, 33.1];

describe('meshyPlan', () => {
  it('leaves low to the hand-made bodies', () => {
    expect(meshyPlan({ detail: 'low', dais, flagZs, gate: 38 })).toEqual({ spots: [], flags: [], drums: false });
  });

  it('puts four showmen round him on the dais, facing him, and the rest on the ground', () => {
    const { spots } = meshyPlan({ detail: 'mid', dais, flagZs, gate: 38 });
    const show = spots.filter((s) => s.who === 'showman');
    expect(show).toHaveLength(4);
    for (const s of show) {
      expect(s.y).toBe(dais.y);
      const d = Math.hypot(s.x - dais.x, s.z - dais.z);
      expect(d).toBeGreaterThan(1.2); // (clear of him)
      expect(d).toBeLessThan(2.4); // (on the dais)
      // facing him: a step forward takes them nearer
      expect(Math.hypot(s.x + Math.sin(s.face) * 0.1 - dais.x, s.z + Math.cos(s.face) * 0.1 - dais.z)).toBeLessThan(d);
    }
    // (each on a different dance at any moment)
    expect(new Set(show.map((s) => s.dances[0])).size).toBe(4);
    for (const s of spots.filter((x) => x.who !== 'showman')) expect(s.y).toBeUndefined();
  });

  it('takes the two flag pairs nearest the gate, and the gate’s drummers', () => {
    const plan = meshyPlan({ detail: 'high', dais, flagZs, gate: 38 });
    expect(plan.flags.sort()).toEqual([29.7, 33.1]);
    expect(plan.spots.filter((s) => s.who === 'dancer')).toHaveLength(4);
    expect(plan.drums).toBe(true);
    expect(plan.spots.filter((s) => s.who === 'drummer' && s.dhol)).toHaveLength(2);
  });

  it('asks only for people and clips there are, and stands no two within a stride', () => {
    const { spots } = meshyPlan({ detail: 'mid', dais, flagZs, gate: 38 });
    for (const s of spots) {
      expect(FOLK[s.who]).toBeTruthy();
      for (const d of s.dances) expect(CLIPS[d], d).toBeTruthy();
    }
    for (const a of spots) for (const b of spots) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.9);
  });
});
