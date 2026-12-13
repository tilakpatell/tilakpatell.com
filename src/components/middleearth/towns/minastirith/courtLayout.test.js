import { describe, expect, it } from 'vitest';
import { ATHELAS, BELL, BENCHES, COLONNADE, COLUMNS, COURT_WALL, DRESS_COLLIDERS, LAMP_POSTS, PLANTERS, STROLLS } from './courtLayout';
import { BEREGOND, COURT_COLLIDERS, COURT_IN, FOUNTAIN, GATE_A, HALL_DOOR, HALL_HOUSE, OVERLOOK, TREE, onCourt } from './layout';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const inHall = (p, m = 0) => p.x >= HALL_HOUSE.x0 - m && p.x <= HALL_HOUSE.x1 + m && p.z >= HALL_HOUSE.z0 - m && p.z <= HALL_HOUSE.z1 + m;

describe('the Citadel’s court, dressed', () => {
  it('puts every column, bench, planter, lamp and clump of kingsfoil on the court', () => {
    for (const p of [...COLUMNS, ...BENCHES, ...PLANTERS, ...LAMP_POSTS, ...ATHELAS, BELL]) expect(onCourt(p.x, p.z)).toBe(true);
    // (the bell's frame stands in the open, a step in from the colonnade, clear of the hall)
    expect(inHall(BELL, 1.5)).toBe(false);
    for (const c of COLUMNS) expect(dist(BELL, c)).toBeGreaterThan(1.6);
  });

  it('leaves the hall’s front, the prow and the seventh gate open', () => {
    const gate = GATE_A[6];
    for (const c of COLUMNS) {
      expect(inHall(c, 1)).toBe(false);
      // (the prow runs east from the court, a strip either side of z 0)
      expect(c.x > 20 && Math.abs(c.z) < 6).toBe(false);
      expect(Math.abs(c.a - gate) > 0.15).toBe(true);
    }
    expect(dist(COLUMNS[0], { x: 0, z: 0 })).toBeCloseTo(COLONNADE.r, 6);
    expect(COLONNADE.outer).toBeLessThanOrEqual(COURT_WALL);
  });

  it('keeps the dressing clear of the tree, the fountain, the hall door, Beregond and the way in', () => {
    const keep = [
      { ...TREE, r: TREE.lawn + 1 },
      { ...FOUNTAIN, r: FOUNTAIN.r + 1 },
      { ...HALL_DOOR, r: 3 },
      { ...BEREGOND, r: 2 },
      { ...COURT_IN, r: 3 },
      { ...OVERLOOK, r: 3 },
    ];
    for (const p of [...BENCHES, ...PLANTERS, ...LAMP_POSTS]) for (const k of keep) expect(dist(p, k)).toBeGreaterThan(k.r);
    for (const p of [...BENCHES, ...PLANTERS, ...LAMP_POSTS]) expect(inHall(p, 1)).toBe(false);
  });

  it('spaces the colonnade’s columns evenly, a walk’s width apart', () => {
    for (let i = 1; i < COLUMNS.length; i++) {
      const d = dist(COLUMNS[i], COLUMNS[i - 1]);
      if (d < 10) expect(d).toBeGreaterThan(2.6);
    }
  });

  it('can reach every lamp and every clump from the court, nothing standing on them', () => {
    const all = [...COURT_COLLIDERS, ...DRESS_COLLIDERS];
    const blocked = (p, own) => all.some((c) => c.id !== own && c.kind === 'circle' && dist(p, c) < c.r + 0.3);
    LAMP_POSTS.forEach((l, i) => {
      // (a step in front of the post, toward the court's middle, is free to stand on)
      const k = 1.2 / Math.hypot(l.x, l.z);
      const front = { x: l.x * (1 - k), z: l.z * (1 - k) };
      expect(onCourt(front.x, front.z)).toBe(true);
      expect(blocked(front, `lamp${i}`)).toBe(false);
    });
    for (const a of ATHELAS) expect(blocked(a, null)).toBe(false);
    expect(new Set(ATHELAS.map((a) => a.id)).size).toBe(ATHELAS.length);
  });

  it('walks the townsfolk round loops that stay on the court and off the tree and the fountain', () => {
    for (const s of STROLLS)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const p = { x: s.x + Math.cos(a) * s.rx, z: s.z + Math.sin(a) * s.rz };
        expect(onCourt(p.x, p.z)).toBe(true);
        expect(dist(p, TREE)).toBeGreaterThan(TREE.lawn);
        expect(dist(p, FOUNTAIN)).toBeGreaterThan(FOUNTAIN.r);
        expect(inHall(p, 1)).toBe(false);
        for (const c of DRESS_COLLIDERS) expect(dist(p, c)).toBeGreaterThan((c.kind === 'circle' ? c.r : Math.hypot(c.w, c.d) / 2) + 0.6);
      }
  });
});
