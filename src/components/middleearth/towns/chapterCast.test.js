import { expect, it } from 'vitest';
import { Group } from 'three';
import { chapterCast } from './chapterCast';

it('uses the positions of the drawn figures and excludes other floors, sets, and the player', () => {
  const scene = new Group(), hall = new Group(), otherSet = new Group();
  scene.add(hall, otherSet);
  hall.position.x = 90;
  otherSet.position.x = 90;
  const figure = (parent, x, y) => {
    const group = new Group();
    group.position.set(x, y, 0);
    parent.add(group);
    return { group };
  };
  const me = figure(hall, 0, 0), sam = figure(hall, 2, 0), guard = figure(otherSet, 1, 0);
  const cast = chapterCast([['Frodo', me], ['Sam', sam], ['Guard', guard]]);
  expect(cast(me)).toBe('Guard');
  otherSet.visible = false;
  expect(cast(me)).toBe('Sam');
  sam.group.position.y = 4;
  expect(cast(me)).toBeNull();
  hall.visible = false;
  expect(cast(me)).toBeNull();
});
