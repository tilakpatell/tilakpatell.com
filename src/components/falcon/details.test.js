import { describe, expect, it } from 'vitest';
import { info, spots } from './details';
import { cameras as hold } from './hold';
import { interior } from './views';

describe('the hotspots', () => {
  it('are on the hull, in the cockpit and in the hold, each a point, a name and a note', () => {
    expect(Object.keys(spots)).toEqual(['ship', 'cockpit', 'hold']);
    for (const [place, list] of Object.entries(spots)) {
      expect(new Set(list.map((s) => s[1])).size, place).toBe(list.length);
      for (const [point, name, note] of list) {
        expect(point, name).toHaveLength(3);
        expect(point.every(Number.isFinite), name).toBe(true);
        expect(note.length, name).toBeGreaterThan(40);
        expect(note.endsWith('.'), name).toBe(true);
      }
    }
  });

  it('sit within the thing they mark: the hull’s 12 m, a cabin, the hold and its passage', () => {
    for (const [p] of spots.ship) expect(Math.hypot(p[0], p[2])).toBeLessThan(9);
    for (const [p] of spots.cockpit) expect(Math.hypot(...p)).toBeLessThan(3);
    for (const [p] of spots.hold) {
      expect(Math.abs(p[0])).toBeLessThan(4);
      expect(p[1]).toBeGreaterThanOrEqual(0);
      expect(p[1]).toBeLessThan(2.9);
    }
  });

  it('lead only to stations there are, and to the right one', () => {
    const go = Object.values(spots).flat().filter((s) => s[3] !== undefined);
    expect(go.length).toBeGreaterThan(3);
    for (const s of go) expect(interior[s[3]], s[1]).toBeTruthy();
    const by = (name) => Object.values(spots).flat().find((s) => s[1] === name);
    expect(interior[by('Cockpit')[3]].name).toBe('Cockpit');
    expect(interior[by('Dejarik table')[3]].name).toBe('Dejarik table');
    expect(interior[by('Padded passage')[3]].name).toBe('Corridor');
    expect(interior[by('Pressure door')[3]].name).toBe('Main hold');
  });

  it('puts the table’s mark on the table the camera looks at', () => {
    const table = spots.hold.find((s) => s[1] === 'Dejarik table')[0];
    const cam = hold.find((c) => c.name === 'Dejarik table');
    expect(Math.hypot(table[0] - cam.target[0], table[2] - cam.target[2])).toBeLessThan(0.3);
  });
});

describe('what the explorer says', () => {
  const words = [info, ...Object.values(spots).flat().flatMap((s) => [s[1], s[2]])];

  // (the sequel trilogy’s names are swept for site-wide: galaxy/sequel.test.js reads this folder too)
  it('is written with curly quotes, and credits the hull and its licence', () => {
    for (const text of words) expect(text.replace(/<[^>]+>/g, ''), text).not.toMatch(/['"]/);
    expect(info).toContain('Millennium Falcon by Johnson Martin');
    expect(info).toContain('https://creativecommons.org/licenses/by/4.0/');
    expect(info).toContain('Poly Haven');
  });
});
