import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { LEVELS, OUT, SETS, SIZES, credits, modelCredits, sizesFor } from './astra-rocks.mjs';

describe('Astra’s scanned stones', () => {
  it('names every stone once, with its scan and its title', () => {
    const uids = new Set();
    for (const [kind, s] of Object.entries(SETS)) {
      expect(kind).toMatch(/^[a-z][a-z-]+$/);
      expect(s.licence).toMatch(/^CC (BY|0)/);
      expect(new Set(s.stones.map((st) => st.slug)).size).toBe(s.stones.length);
      for (const st of s.stones) {
        expect(st.uid).toMatch(/^[0-9a-f]{32}$/);
        expect(uids.has(st.uid), st.uid).toBe(false);
        uids.add(st.uid);
        expect(st.title.length).toBeGreaterThan(4);
      }
    }
  });
  it('keeps fewer triangles further off and maps no larger than the scan’s', () => {
    expect(Object.keys(LEVELS)).toEqual(['near', 'mid', 'far']);
    expect(LEVELS.near).toBeGreaterThan(LEVELS.mid);
    expect(LEVELS.mid).toBeGreaterThan(LEVELS.far);
    expect(sizesFor(8192)).toEqual(SIZES);
    expect(sizesFor(1536)).toEqual([1024]);
    expect(sizesFor(512)).toEqual([1024]);
  });
  it('credits each stone, and the packed set holds every stone it names', () => {
    const rows = credits().split('\n');
    const all = Object.values(SETS).flatMap((s) => s.stones);
    expect(rows.length).toBe(2 + all.length);
    const site = modelCredits();
    expect(Object.keys(site).length).toBe(all.length);
    for (const [kind, s] of Object.entries(SETS)) {
      const index = JSON.parse(readFileSync(`${OUT}/${kind}/index.json`, 'utf8'));
      for (const st of s.stones) {
        expect(index.stones[st.slug]?.source).toBe(st.uid);
        expect(existsSync(`${OUT}/${kind}/${st.slug}.near.glb`)).toBe(true);
        expect(site[`astra-rocks-${kind}-${st.slug}`].file).toBe(`/astra/rocks/${kind}/${st.slug}.near.glb`);
      }
    }
  });
});

it('is credited on its assets page with the table the script writes', () => {
  expect(readFileSync('docs/assets/astra-rocks.md', 'utf8')).toContain(credits());
});

it('drops a scan’s ground ring, the upward faces of its lowest tenth, and keeps the stone', async () => {
  const { isSkirt } = await import('./astra-rocks.mjs');
  expect(isSkirt([0.01, 0.02, 0.03], 0.95, 0, 1)).toBe(true);
  expect(isSkirt([0.01, 0.02, 0.03], -0.9, 0, 1)).toBe(false);
  expect(isSkirt([0.05, 0.12, 0.08], 0.95, 0, 1)).toBe(false);
  expect(isSkirt([0.5, 0.6, 0.55], 0.95, 0, 1)).toBe(false);
});
