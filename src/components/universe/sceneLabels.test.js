import { expect, test } from 'vitest';
import { layoutSceneLabels } from './sceneLabels';

const mark = (id, x, y, props = {}) => ({ id, x, y, r: 8, w: 72, h: 44, label: true, station: true, priority: 1, ...props });

test('names all six stations around the sun in a narrow overview', () => {
  const rect = { x: 0, y: 64, w: 390, h: 640 };
  const sun = { x: 195, y: 420, r: 42 };
  const stations = [
    mark('home', 195, 476),
    mark('experience', 150, 448, { w: 94 }),
    mark('projects', 150, 391),
    mark('resume', 195, 364),
    mark('contact', 240, 391),
    mark('terminal', 240, 448),
  ];
  const placements = layoutSceneLabels(stations, { rect, sun });
  expect(stations.map(({ id }) => placements.get(id).side)).toEqual(['down', 'left', 'left', 'up', 'right', 'right']);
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

test('keeps a name on its previous side while that side has room', () => {
  const rect = { x: 0, y: 0, w: 300, h: 300 };
  const station = mark('home', 150, 150);
  const previous = new Map([[station.id, 'left']]);
  expect(layoutSceneLabels([station], { rect, previous }).get(station.id).side).toBe('left');
  expect(layoutSceneLabels([station], { rect: { ...rect, x: 100 }, previous }).get(station.id).side).toBe('down');
});
