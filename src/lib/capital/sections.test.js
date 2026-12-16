import { describe, expect, it } from 'vitest';
import { SHIP_PARTS } from '../combat/shipParts';
import { blastPoints, createSectionHealth, CUT, sectionAt, sectionsOf } from './sections';

describe('a capital ship’s sections', () => {
  const destroyer = sectionsOf(SHIP_PARTS.destroyer);

  it('reads every system of the Star Destroyer’s row as a section', () => {
    expect(Object.keys(destroyer.systems)).toEqual(expect.arrayContaining(['bridge', 'shields', 'engines', 'hangar', 'sensors', 'tractor', 'battery:port-1']));
  });

  it('cuts a hull that names no sections in thirds along its length, aft to fore', () => {
    const bare = sectionsOf({ parts: [{ id: 'body', kind: 'body', box: [-0.2, -0.1, -0.5, 0.2, 0.1, 0.5] }] });
    expect(bare.hull.map((s) => s.id)).toEqual(CUT);
    const [aft, midship, fore] = bare.hull;
    expect(aft.box[5]).toBeCloseTo(midship.box[2], 9);
    expect(midship.box[5]).toBeCloseTo(fore.box[2], 9);
    expect(fore.at[2]).toBeGreaterThan(aft.at[2]);
  });

  it('gives the Star Destroyer a fore, a mid and an aft section, by its own row or cut', () => {
    expect(destroyer.hull.map((s) => s.id).sort()).toEqual([...CUT].sort());
  });

  it('takes a row’s own sections where it measures them', () => {
    const row = { parts: [
      { id: 'section-ring-port', kind: 'section', box: [0, -1, -1, 1, 1, 1], break: { root: [0, 0, 0] } },
      { id: 'section-core', kind: 'section', box: [-0.2, -0.2, -0.2, 0.2, 0.2, 0.2] },
      { id: 'body', kind: 'body', box: [-1, -1, -1, 1, 1, 1] },
    ] };
    const s = sectionsOf(row);
    expect(s.hull.map((h) => h.id)).toEqual(['section-ring-port', 'section-core']);
    expect(s.hull[0].break).toEqual({ root: [0, 0, 0] });
  });

  it('has nothing for a kind not done', () => {
    expect(sectionsOf({ file: null, done: false })).toEqual({ systems: {}, hull: [] });
  });

  it('finds the section a hit falls in, or the nearest along the length', () => {
    const by = (id) => destroyer.hull.find((s) => s.id === id);
    expect(sectionAt(destroyer, by('section-fore').at)).toBe('section-fore');
    expect(sectionAt(destroyer, [0, 5, by('section-aft').at[2]])).toBe('section-aft');
  });

  it('breaks a hull section once, the first time it reaches nothing', () => {
    const h = createSectionHealth(destroyer);
    expect(h.hurt('section-mid', 0.6)).toEqual({ left: expect.closeTo(0.4, 9), broke: false });
    expect(h.hurt('section-mid', 0.6)).toEqual({ left: 0, broke: true });
    expect(h.hurt('section-mid', 0.6)).toEqual({ left: 0, broke: false });
    expect(h.broken()).toEqual(['section-mid']);
    expect(h.hurt('section-none', 1)).toEqual({ left: null, broke: false });
  });

  it('sets a section’s blasts at its middle and along its top, all inside its box', () => {
    const pts = blastPoints(destroyer, 'section-fore');
    const b = destroyer.hull.find((s) => s.id === 'section-fore').box;
    expect(pts).toHaveLength(5);
    for (const p of pts) for (let i = 0; i < 3; i++) {
      expect(p[i]).toBeGreaterThanOrEqual(b[i] - 1e-9);
      expect(p[i]).toBeLessThanOrEqual(b[i + 3] + 1e-9);
    }
    expect(blastPoints(destroyer, 'bridge').length).toBeGreaterThan(0);
    expect(blastPoints(destroyer, 'nothing')).toEqual([]);
  });
});
