import { describe, expect, it } from 'vitest';
import { SYSTEMS, systemOf, worldAt } from '../../systems';
import { WONDERS } from '../../deep';
import { byId } from '../../universes';
import { orreryPlace } from './home';
import { courseWords, coursesOf } from './homeCourse';

const system = SYSTEMS.find((s) => s.worlds.includes('home'));

describe('the course console', () => {
  it('offers every world of the home system but Home and Earth it goes round, its stations first', () => {
    const c = coursesOf(0);
    expect(c.map((x) => x.id).sort()).toEqual(system.worlds.filter((id) => id !== 'home' && id !== 'travel').sort());
    const kinds = c.map((x) => x.kind);
    expect(kinds.indexOf('world') === -1 || kinds.lastIndexOf('station') < kinds.indexOf('world')).toBe(true);
    for (const x of c) expect(x.label).toBe(byId(x.id)?.label ?? WONDERS.find((w) => w.id === x.id).name);
  });

  it('gives each the bearing the orrery hangs it on, clockwise from north, and how far out it is', () => {
    const t = 1234.5;
    const centre = systemOf('home').ring.centre;
    for (const c of coursesOf(t)) {
      expect(c.bearing).toBeGreaterThanOrEqual(0);
      expect(c.bearing).toBeLessThan(360);
      const [x, z] = orreryPlace(worldAt(c.id, t, [0, 0, 0]), centre, 1);
      const want = ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;
      expect(Math.abs(((c.bearing - want + 540) % 360) - 180)).toBeLessThanOrEqual(0.5);
      expect(c.far).toBeGreaterThan(0);
    }
  });

  it('moves them round with the clock', () => {
    const year = systemOf('home').year;
    const a = coursesOf(0).find((c) => c.kind === 'station');
    const b = coursesOf(year / 4).find((c) => c.id === a.id);
    expect(a.bearing).not.toBe(b.bearing);
  });

  it('says a course in words', () => {
    expect(courseWords({ label: 'Projects', bearing: 42, far: 1234 })).toBe('Projects: bearing 042°, 1,234 out from the sun');
  });
});
