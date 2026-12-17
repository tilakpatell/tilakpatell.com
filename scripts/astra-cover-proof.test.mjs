import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SUBJECTS, plan } from './astra-cover-proof.mjs';
import { ELEVATIONS } from '../src/astra/elevate.js';
import { ELEVATE } from '../src/lib/space/astraSwitches.js';

describe('the cover proof’s plan', () => {
  it('gives every subject five angles or more, an orbit, a flight height, an eye height and a second place', () => {
    for (const [name, s] of Object.entries(SUBJECTS)) {
      const shots = Object.values(s.shots);
      expect(shots.length, name).toBeGreaterThanOrEqual(5);
      expect(shots.some((x) => x.orbit), name).toBe(true);
      expect(shots.some((x) => x.km >= 1), name).toBe(true);
      expect(shots.some((x) => x.km < 0.002), name).toBe(true);
      expect(new Set(shots.map((x) => x.site.join())).size, name).toBeGreaterThanOrEqual(2);
    }
  });
  it('draws every angle on Ultra and one on Low (or each of its lows), and names only switches Astra has', () => {
    for (const [name, s] of Object.entries(SUBJECTS)) {
      const rows = plan(name);
      expect(rows.filter((r) => r.level === 'ultra').map((r) => r.name)).toEqual(Object.keys(s.shots));
      expect(rows.filter((r) => r.level === 'low').map((r) => r.name)).toEqual(s.lows ?? [s.low]);
      for (const sw of [...s.old, ...s.new]) expect(ELEVATIONS, name).toContain(sw);
      // the new side differs from the old: by a switch, or by a world's own materials
      expect(s.new.length > s.old.length || !!s.materials, name).toBe(true);
    }
  });
  it('draws the ground in layers’ four heights on Ultra and on Low, the visitors’ list before 2026-12-16 against the site’s', () => {
    for (const kind of ['temperate', 'dry', 'ice', 'airless']) {
      const rows = plan(`layers-${kind}`, ['from-2km', 'from-200m', 'from-20m', 'from-2m']);
      expect(rows.map((r) => `${r.name}.${r.level}`)).toEqual(['from-2km', 'from-200m', 'from-20m', 'from-2m'].flatMap((n) => [`${n}.ultra`]).concat(['from-2km', 'from-200m', 'from-20m', 'from-2m'].map((n) => `${n}.low`)));
      expect(rows.map((r) => r.km)).toEqual([2, 0.2, 0.02, 0.002, 2, 0.2, 0.02, 0.002]);
      expect(SUBJECTS[`layers-${kind}`].new).toEqual([...ELEVATE]);
    }
  });
  it('keeps only the angles asked for, and refuses a subject it does not know', () => {
    expect(plan('plants', ['forest-on-foot']).map((r) => `${r.name}.${r.level}`)).toEqual(['forest-on-foot.ultra', 'forest-on-foot.low']);
    expect(plan('plants', ['grassland-on-foot']).map((r) => r.level)).toEqual(['ultra']);
    expect(() => plan('nothing')).toThrow(/no such subject/);
  });
  it('is a script the desktop can run: no POSIX-only path in it', () => {
    const text = readFileSync(new URL('./astra-cover-proof.mjs', import.meta.url), 'utf8');
    expect(text).not.toMatch(/includes\('\/tests'\)/);
    expect(text).not.toMatch(/import\((?!'vite'\))/);
  });
});
