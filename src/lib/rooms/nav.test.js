import { describe, expect, it } from 'vitest';
import { buildLayout } from './layout';
import { createNav, route } from './nav';

// The paths' own tests, on tiny stations. The first Death Star's, on its
// stations and on more of these, stay beside them
// (deathstar/inside/rules/nav.test.js): a library imports no world.
const room = (id, x, z, w, d, o = {}) => ({ id, kind: 'corridor', name: id, section: 's', x, z, w, d, y: 0, h: 3, ...o });
const door = (id, a, b, x, z, axis, w = 2) => ({ id, a, b, x, z, axis, w, h: 2.4, kind: 'slide' });
const station = (rooms, doors = [], lifts = []) => {
  const at = { room: rooms[0].id, x: rooms[0].x, z: rooms[0].z, yaw: 0 };
  return { id: 't', name: 'Test', era: 'anh', sections: { s: 'Test' }, rooms, doors, lifts, starts: { rebel: at, imperial: at }, spots: {} };
};
const navOf = (s) => createNav(buildLayout(s));
const doorsOf = (path) => path.filter((p) => p.door).map((p) => p.door);

// three rooms round a corner: west and east share a door, and both open on north too
const corner = () =>
  station(
    [room('west', -5, 0, 10, 4), room('east', 5, 0, 10, 4), room('north', 0, -6, 20, 8)],
    [door('we', 'west', 'east', 0, 0, 'z'), door('wn', 'west', 'north', -5, -2, 'x'), door('en', 'east', 'north', 5, -2, 'x')],
  );

// two corridors one over the other, a lift at their west ends and a 46 m stair at their east
function tower(levels, levelHeight) {
  const y = -(levelHeight ?? 12) * levels;
  const s = station(
    [room('up', 0, 0, 20, 4), room('car-up', -11.5, 0, 3, 3, { kind: 'lift' }), room('down', 0, 10, 20, 4, { y }), room('car-down', -11.5, 10, 3, 3, { kind: 'lift', y }), room('stair', 15, 5, 10, 14)],
    [door('up-car', 'up', 'car-up', -10, 0, 'z'), door('down-car', 'down', 'car-down', -10, 10, 'z'), door('up-stair', 'up', 'stair', 10, 0, 'z'), door('stair-down', 'stair', 'down', 10, 10, 'z')],
    [{ id: 'lift', stops: ['car-up', 'car-down'] }],
  );
  return levelHeight === undefined ? s : { ...s, levelHeight };
}

describe('a route', () => {
  const from = { room: 'west', x: -8, z: 0 };
  const to = { room: 'east', x: 8, z: 0 };

  it('starts and ends where it was asked, and goes through the nearer door', () => {
    const path = route(navOf(corner()), from, to);
    expect(path[0]).toEqual({ x: -8, z: 0, room: 'west' });
    expect(path.at(-1)).toEqual({ x: 8, z: 0, room: 'east' });
    expect(doorsOf(path)).toEqual(['we']);
  });

  it('goes the longer way when the nearer door is refused, and nowhere when every door is', () => {
    const n = navOf(corner());
    expect(doorsOf(route(n, from, to, { canPass: (id) => id !== 'we' }))).toEqual(['wn', 'en']);
    expect(route(n, from, to, { canPass: () => false })).toBeNull();
  });

  it('is a single point when the start and the end are the same place in one room', () => {
    expect(route(navOf(corner()), from, { ...from })).toEqual([{ x: -8, z: 0, room: 'west' }]);
  });

  it('is nothing from or to a room the station doesn’t have, nor to a room no door reaches', () => {
    const n = navOf(station([room('a', 0, 0, 4, 4), room('island', 20, 0, 4, 4)]));
    expect(route(n, { room: 'nowhere', x: 0, z: 0 }, { room: 'a', x: 1, z: 0 })).toBeNull();
    expect(route(n, { room: 'a', x: 0, z: 0 }, { room: 'island', x: 20, z: 0 })).toBeNull();
  });

  it('bends round a solid in the way, keeping clear of it', () => {
    const n = navOf(station([room('hall', 0, 0, 20, 10)]));
    const crate = { box: { x0: -1, x1: 1, z0: -3, z1: 3 } };
    const path = route(n, { room: 'hall', x: -8, z: 0 }, { room: 'hall', x: 8, z: 0 }, { solidsOf: () => [crate] });
    expect(path.length).toBeGreaterThan(2);
    for (const p of path) expect(p.x > -1 && p.x < 1 && p.z > -3 && p.z < 3).toBe(false);
  });
});

describe('a route in a room of two decks', () => {
  // a hall with a deck 2 m up along its north side, reached by five treads from its west end
  const hall = () =>
    station([
      room('hall', 0, 0, 12, 8, {
        h: 6,
        floors: [{ x: 0, z: 0, w: 12, d: 8, y: 0 }, { x: 2, z: -3, w: 8, d: 2, y: 2 }, ...[1, 2, 3, 4, 5].map((k) => ({ x: -5 + 0.6 * (k - 0.5), z: -3, w: 0.6, d: 2, y: 0.4 * k }))],
      }),
    ]);
  const from = { room: 'hall', x: -5, z: 2 };
  const to = { room: 'hall', x: 5, z: -3 };

  it('is not turned by a solid that stands on another deck', () => {
    // (under the deck’s floor, as a wall’s units stand under a gallery: nothing to who walks on the deck)
    const under = [{ box: { x0: 0, x1: 1, z0: -4, z1: -2, y0: 0, y1: 1.8 } }];
    expect(route(navOf(hall()), from, to)?.at(-1)).toMatchObject({ x: 5, z: -3 });
    const path = route(navOf(hall()), from, to, { solidsOf: () => under });
    expect(path?.at(-1)).toMatchObject({ x: 5, z: -3 });
    // (and one that stands on the deck itself is still gone round: here it shuts the deck right across)
    const on = [{ box: { x0: 0, x1: 1, z0: -4, z1: -2, y0: 2, y1: 3.8 } }];
    expect(route(navOf(hall()), from, to, { solidsOf: () => on })).toBeNull();
    // (a solid that says no height is everywhere, as before)
    expect(route(navOf(hall()), from, to, { solidsOf: () => [{ box: { x0: 0, x1: 1, z0: -4, z1: -2 } }] })).toBeNull();
  });
});

describe('a ride', () => {
  const from = { room: 'up', x: -8, z: 0 };
  const to = { room: 'down', x: -8, z: 10 };
  const rides = (path) => path.some((p) => p.lift === 'lift');

  it('costs 8 m a level of 12 m, so four levels down rides and five walks the 46 m stair', () => {
    expect(rides(route(navOf(tower(4)), from, to))).toBe(true);
    expect(doorsOf(route(navOf(tower(5)), from, to))).toEqual(['up-stair', 'stair-down']);
  });

  it('counts a level by the station’s own `levelHeight` when it gives one', () => {
    expect(rides(route(navOf(tower(4, 5)), from, to))).toBe(true);
    expect(rides(route(navOf(tower(5, 5)), from, to))).toBe(false);
  });
});
