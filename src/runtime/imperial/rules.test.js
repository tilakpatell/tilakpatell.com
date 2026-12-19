import { describe, expect, it } from 'vitest';
import { destination, entryView, HOLOCOMM, smallScans, tourRatio, TRAINING, walk } from './rules';

describe('the Star Destroyer tour', () => {
  it('opens the requested section directly and falls back to the bridge', () => {
    expect(entryView('engines')).toEqual({ room: 'exterior', spot: 'Engines' });
    expect(entryView('exterior')).toEqual({ room: 'exterior' });
    expect(entryView('cockpit')).toEqual({ room: 'cockpit' });
    expect(entryView('constructor')).toEqual({ room: 'bridge' });
    expect(entryView(null)).toEqual({ room: 'bridge' });
    expect(entryView('sortie')).toEqual({ room: 'sortie' });
  });
  it('connects the ends of the passage to the aft doors', () => {
    expect(destination('bridge', 0, 7, Math.PI)).toBe('corridor');
    expect(destination('bridge', 0, 7, 0)).toBeNull();
    expect(destination('corridor', 0, -16, 0)).toBe('bridge');
    expect(destination('corridor', 0, 16, 0)).toBe('hangar');
    expect(destination('hangar', 0, 30, Math.PI)).toBe('flightway');
    expect(destination('hangar', 3, 30, Math.PI)).toBeNull();
  });
  it('opens the training room from the access panel and leaves by its door', () => {
    expect(entryView('training')).toEqual({ room: 'training' });
    expect(destination('corridor', -1.4, TRAINING.panel, Math.PI / 2)).toBe('training');
    expect(destination('corridor', -1.4, TRAINING.panel, -Math.PI / 2)).toBeNull();
    expect(destination('corridor', -1.4, TRAINING.panel + 3, Math.PI / 2)).toBeNull();
    expect(destination('training', 0, TRAINING.door.z - 1, Math.PI)).toBe('corridor');
    expect(destination('training', 0, 0, Math.PI)).toBeNull();
  });
  it('aligns the two side entrances with the doors on opposite walls', () => {
    expect(entryView('deck')).toEqual({ room: 'deck' });
    expect(destination('corridor', 1.5, -7.5, -Math.PI / 2)).toBe('deck');
    expect(destination('corridor', 1.5, -7.5, Math.PI / 2)).toBeNull();
    expect(destination('corridor', -1.5, 4.5, Math.PI / 2)).toBe('training');
    expect(destination('corridor', 1.5, 4.5, Math.PI / 2)).toBeNull();
    expect(destination('corridor', 1.5, 4.5, -Math.PI / 2)).toBe('holocomm');
  });
  it('opens the holocomm chamber from its starboard hatch, clear of the deck hatch, and leaves by its west door', () => {
    expect(entryView('holocomm')).toEqual({ room: 'holocomm' });
    expect(HOLOCOMM.panel).toBe(TRAINING.panel);
    expect(destination('corridor', 1.4, HOLOCOMM.panel, -Math.PI / 2)).toBe('holocomm');
    expect(destination('corridor', 1.4, HOLOCOMM.panel + 3, -Math.PI / 2)).toBeNull();
    expect(destination('corridor', 1.4, -7.5, -Math.PI / 2)).toBe('deck');
    expect(destination('holocomm', -5.3, 0.2, Math.PI / 2)).toBe('corridor');
    expect(destination('holocomm', -5.3, 0.2, -Math.PI / 2)).toBeNull();
    expect(destination('holocomm', 0, 0, Math.PI / 2)).toBeNull();
  });
  it('boards from a berth and leaves from the pilot seat', () => {
    const berths = [{ boarding: [7, 1.8, 16] }];
    expect(destination('hangar', 7, 15, 0, berths)).toBe('cockpit');
    expect(destination('hangar', 7, 6, 0, berths)).toBeNull();
    expect(destination('cockpit', 0, 0, 0)).toBe('hangar');
  });
  it('slides past pits and stops at the bulkhead', () => {
    const room = { bounds: [-1, 1, -3, 3], walkable: (x) => x < 0.3 || x > 0.6 };
    const point = { x: 0, z: 0 };
    walk(room, point, 1, 9);
    expect(point.x).toBeLessThan(0.3);
    expect(point.z).toBe(3);
    walk(room, point, -4, -12);
    expect(point).toEqual({ x: -1, z: -3 });
  });
  it('matches the 4K map on Ultra, while keeping the selected screen and device limits', () => {
    const wide = { level: 'ultra', w: 1280, h: 720, base: 1.8 };
    expect(tourRatio(wide)).toBe(3);
    expect(tourRatio({ ...wide, w: 768, h: 1024, base: 2 })).toBe(3.75);
    expect(tourRatio({ ...wide, level: 'mid', base: 1 })).toBe(1);
    expect(tourRatio({ ...wide, w: 3840, h: 2160, base: 1.5 })).toBe(1.5);
    expect(tourRatio({ ...wide, phone: true })).toBe(wide.base);
    expect(tourRatio({ ...wide, sharp: 0.75, base: 0.75 })).toBe(0.75);
  });
  it('gives Low, Mid, data saving and a small chip the 1,024 px room scans', () => {
    expect(smallScans({ cap: 512, maxTexture: 16384 })).toBe(true);
    expect(smallScans({ cap: 1024, maxTexture: 16384 })).toBe(true);
    expect(smallScans({ cap: 8192, maxTexture: 16384 })).toBe(false);
    expect(smallScans({ cap: 16384, maxTexture: 16384 })).toBe(false);
    expect(smallScans({ cap: 8192, maxTexture: 2048 })).toBe(true);
    expect(smallScans({ cap: 8192, maxTexture: 16384, saveData: true })).toBe(true);
  });
});

describe('the walked rooms’ exposure', () => {
  it('is a share of the one exposure, under it', async () => {
    const { DECK_EXPOSURE } = await import('./rules');
    expect(DECK_EXPOSURE).toBeGreaterThan(0);
    expect(DECK_EXPOSURE).toBeLessThan(1);
  });
});
