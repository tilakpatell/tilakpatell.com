import { expect, test } from 'vitest';
import { layoutSceneLabels } from './sceneLabels';

const mark = (id, x, y, props = {}) => ({ id, x, y, r: 8, w: 72, h: 44, label: true, station: true, priority: 1, ...props });

test('names all six stations around the sun in a narrow overview', () => {
  const rect = { x: 0, y: 56, w: 390, h: 788 };
  const sun = { x: 195, y: 450, r: 32 };
  const stations = [
    mark('home', 195, 486, { r: 5.5, w: 70 }),
    mark('experience', 143, 467, { r: 5.3, w: 102 }),
    mark('projects', 145, 434, { r: 5.2, w: 84 }),
    mark('resume', 195, 417, { r: 4.5, w: 84 }),
    mark('contact', 246, 432, { r: 4.9, w: 82 }),
    mark('terminal', 247, 469, { r: 4.7, w: 86 }),
  ];
  const previous = new Map([['resume', 'upright']]);
  const placements = layoutSceneLabels(stations, { rect, sun, previous });
  expect(placements.get('resume').side).toBe('up');
  expect(stations.every(({ id }) => !placements.get(id).off)).toBe(true);
});

test('keeps a priority name in a tight view and leaves off the competing name', () => {
  const rect = { x: 0, y: 0, w: 96, h: 120 };
  const quieter = mark('other', 48, 48, { priority: 0 });
  const focused = mark('focused', 48, 48, { priority: 4 });
  const signs = [{ x0: 0, y0: 0, x1: 96, y1: 45 }];
  const placements = layoutSceneLabels([quieter, focused], { rect, signs });
  expect(placements.get('focused')).toMatchObject({ off: false, side: 'down' });
  expect(placements.get('other').off).toBe(true);
});

test('keeps keyboard focus inside the map when a nearby body fills the view', () => {
  const rect = { x: 0, y: 56, w: 130, h: 144 };
  const focused = mark('focused', 110, 125, { priority: 4, r: 160, force: true });
  const placements = layoutSceneLabels([focused], { rect });
  const { dx, dy, w, h, off } = placements.get(focused.id);
  expect(off).toBe(false);
  expect(focused.x + dx).toBeGreaterThanOrEqual(8);
  expect(focused.x + dx + w).toBeLessThanOrEqual(122);
  expect(focused.y + dy).toBeGreaterThanOrEqual(64);
  expect(focused.y + dy + h).toBeLessThanOrEqual(192);
});

test('keeps a name on its previous side while that side has room', () => {
  const rect = { x: 0, y: 0, w: 300, h: 300 };
  const station = mark('home', 150, 150);
  const previous = new Map([[station.id, 'left']]);
  expect(layoutSceneLabels([station], { rect, previous }).get(station.id).side).toBe('left');
  expect(layoutSceneLabels([station], { rect: { ...rect, x: 100 }, previous }).get(station.id).side).toBe('down');
});
