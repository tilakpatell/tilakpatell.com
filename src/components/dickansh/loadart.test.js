import { describe, expect, it } from 'vitest';
import { garland, gopuram, kolam } from './loadart';

const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

describe('the loading screen’s pictures', () => {
  it('stands the gopuram on its foot, narrowing as it rises, its kalasams on the ridge', () => {
    const g = gopuram({ base: 220, height: 330, storeys: 7 });
    expect(g.d.startsWith('M')).toBe(true);
    expect(g.d.endsWith('Z')).toBe(true);
    const n = numbers(g.d);
    const xs = n.filter((_, i) => i % 2 === 0);
    const ys = n.filter((_, i) => i % 2 === 1);
    expect(Math.max(...ys)).toBe(0); // (its foot on the ground)
    expect(Math.min(...xs)).toBeCloseTo(-Math.max(...xs), 0); // (as wide either side)
    expect(g.kalasams).toHaveLength(5);
    const ridge = Math.min(...ys);
    for (const k of g.kalasams) expect(k.y).toBeGreaterThan(ridge - 30);
    expect(g.height).toBeGreaterThan(-ridge);
    // (fewer niches up the tower, as it narrows)
    const rows = new Map();
    for (const c of g.niches) rows.set(c.y, (rows.get(c.y) ?? 0) + 1);
    const counts = [...rows].sort((a, b) => b[0] - a[0]).map(([, c]) => c);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeLessThanOrEqual(counts[i - 1]);
  });

  it('lays the kolam’s dots in a diamond and keeps its strokes inside its circle', () => {
    const k = kolam();
    expect(k.dots.length).toBe(37); // (|r| + |c| ≤ 4 on a 7 × 7 grid: 7 + 2 × (7 + 5 + 3))
    expect(k.strokes).toHaveLength(6);
    for (const d of k.strokes) for (const v of numbers(d)) expect(Math.abs(v)).toBeLessThanOrEqual(104);
  });

  it('hangs the garland’s swags from hook to hook, sagging between', () => {
    const g = garland({ width: 1200, swags: 4, sag: 58, top: 6 });
    expect(g.leaves).toHaveLength(5);
    const swag = g.flowers.filter((m) => m.x > 0 && m.x < 300 && m.r === 8.5);
    const low = Math.max(...swag.map((m) => m.y));
    expect(low).toBeGreaterThan(6 + 50);
    expect(low).toBeLessThanOrEqual(6 + 58);
    for (const m of g.flowers) expect([0, 1]).toContain(m.tone);
  });
});
