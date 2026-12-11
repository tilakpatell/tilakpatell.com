import { expect, it } from 'vitest';
import { roadsideSpeaker, roadsideLine } from './streetConversation';

it('only addresses a drawn person within speaking distance of the stopped car and clear of walls', () => {
  const car = { x: 0, z: 0, speed: 0 };
  const person = (id, x, visible = true) => ({ id, p: { group: { visible, position: { x, z: 0 } } } });
  const cast = [person('gus', 2, false), person('pete', 4), person('badger', 5.5)];
  expect(roadsideSpeaker(cast, car, () => [])).toBe('pete');
  expect(roadsideSpeaker(cast, { ...car, speed: -5 }, () => [])).toBeNull();
  expect(roadsideSpeaker(cast, car, () => [{ x: 2, z: 0, w: 0.1, d: 10 }])).toBeNull();
  expect(roadsideSpeaker(cast, { ...car, z: 15 }, () => [])).toBeNull();
});

it('gives directions to the door in its current open or locked state', () => {
  const place = { name: 'Los Pollos', open: false, hint: 'Visit the office.', sub: 'Restaurant on Central.' };
  expect(roadsideLine([place], place)).toContain('Visit the office.');
  expect(roadsideLine([place], { ...place, open: true })).toContain('Restaurant on Central.');
});
