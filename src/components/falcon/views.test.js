import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { asset } from './asset';
import { cameras as hold } from './hold';
import { entryView, exterior, frameOf, interior, posterOf } from './views';

const PUBLIC = fileURLToPath(new URL('../../../public', import.meta.url));

describe('the camera rail', () => {
  it('has six views outside, each a pose off the hull', () => {
    expect(exterior.map((v) => v.name)).toEqual(['Overview', 'Front', 'Starboard', 'Rear', 'Top', 'Underside']);
    for (const v of exterior) {
      expect(Math.hypot(...v.position.map((p, i) => p - v.target[i])), v.name).toBeGreaterThan(15); // (the ship is 12 m across here)
      expect(v.fov).toBeGreaterThan(20);
      expect(v.fov).toBeLessThan(60);
    }
  });

  it('has six stations inside, three in the cockpit and three in the hold, each a camera its set has', () => {
    expect(interior.filter((v) => v.place === 'cockpit')).toHaveLength(3);
    const inHold = interior.filter((v) => v.place === 'hold');
    expect(inHold.map((v) => v.name)).toEqual(hold.map((c) => c.name));
    for (const v of inHold) expect(hold[v.index], v.name).toBeTruthy();
    expect(new Set(interior.map((v) => `${v.place}:${v.index}`)).size).toBe(6);
  });

  it('has a still for every view, the overview its own', () => {
    expect(posterOf(false, 0)).toBe('/art/overview.jpg');
    expect(posterOf(false, 5)).toBe('/art/view5.jpg');
    expect(posterOf(true, 0)).toBe('/art/view6.jpg');
    expect(frameOf(true, 5)).toBe(11);
    for (const inside of [false, true]) {
      for (let i = 0; i < 6; i++) {
        expect(existsSync(PUBLIC + asset(posterOf(inside, i))), posterOf(inside, i)).toBe(true);
        expect(existsSync(PUBLIC + asset(`/art/view${frameOf(inside, i)}.jpg`))).toBe(true);
      }
    }
  });
});

describe('a link into the ship', () => {
  it('opens the station it names, by ?inside= or ?view=', () => {
    expect(interior[entryView('?inside=hold')].name).toBe('Main hold');
    expect(interior[entryView('?inside=dejarik')].name).toBe('Dejarik table');
    expect(interior[entryView('?view=corridor')].name).toBe('Corridor');
    expect(interior[entryView('?inside=cockpit')].name).toBe('Cockpit');
    expect(interior[entryView('?inside=pilots')].name).toBe('Pilot seats');
    expect(interior[entryView('?inside=controls')].name).toBe('Flight controls');
  });

  it('opens the hull for no name, or one it does not know', () => {
    expect(entryView('')).toBe(null);
    expect(entryView('?inside=engine')).toBe(null);
    expect(entryView('?inside=constructor')).toBe(null);
    expect(entryView('?inside=toString')).toBe(null);
  });
});
