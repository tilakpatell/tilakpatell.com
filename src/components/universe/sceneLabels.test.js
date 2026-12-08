import { expect, test } from 'vitest';
import { NOSE_CLEAR, layoutSceneLabels, noseClear } from './sceneLabels';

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
  // (no room on the left: in flight, beside it on the right, as a tag)
  expect(layoutSceneLabels([station], { rect: { ...rect, x: 100 }, previous }).get(station.id).side).toBe('right');
});

test('in flight puts a name beside its place, right then left, as a generated place’s tag', () => {
  const rect = { x: 0, y: 0, w: 1280, h: 720 };
  const world = mark('rickmorty', 600, 200, { station: false, r: 14, w: 110, h: 28 });
  expect(layoutSceneLabels([world], { rect }).get(world.id)).toMatchObject({ side: 'right', off: false });
  const edge = { ...world, x: 1200 };
  expect(layoutSceneLabels([edge], { rect }).get(edge.id)).toMatchObject({ side: 'left', off: false });
});

test('keeps every name off the nose’s reticle', () => {
  const rect = { x: 0, y: 0, w: 1280, h: 720 };
  // (the world aimed at just up and to the left of the reticle, its name where it would have stood on it)
  const reticle = noseClear(640, 300);
  expect(reticle).toEqual({ x0: 640 - NOSE_CLEAR.side, y0: 300 - NOSE_CLEAR.up, x1: 640 + NOSE_CLEAR.side, y1: 300 + NOSE_CLEAR.down });
  const world = mark('starwars', 600, 290, { station: false, r: 14, w: 96, h: 28 });
  const free = layoutSceneLabels([world], { rect }).get(world.id);
  const box = (p) => ({ x0: world.x + p.dx, y0: world.y + p.dy, x1: world.x + p.dx + p.w, y1: world.y + p.dy + p.h });
  const hits = (b) => b.x0 < reticle.x1 && reticle.x0 < b.x1 && b.y0 < reticle.y1 && reticle.y0 < b.y1;
  expect(hits(box(free))).toBe(true);
  const kept = layoutSceneLabels([world], { rect, signs: [reticle] }).get(world.id);
  expect(kept.off).toBe(false);
  expect(hits(box(kept))).toBe(false);
});
