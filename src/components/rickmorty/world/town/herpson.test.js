import { describe, expect, it } from 'vitest';
import { AREAS, LINKS, MORTY, inArea } from '../rules';
import { SHOPS } from './plan';
import { AISLE, HERPSON_AREA, HERPSON_DOOR, HERPSON_ITEMS, HERPSON_PEOPLE, HERPSON_SPOTS, REEL, REEL_LENGTH, ROWS, SCREEN, SEAT, SEAT_W, reelAt } from './herpson';

const inside = (x, z) => x > HERPSON_AREA.x0 && x < HERPSON_AREA.x1 && z > HERPSON_AREA.z0 && z < HERPSON_AREA.z1;
const covers = (it, x, z) => Math.abs(x - it[2]) < it[4] / 2 && Math.abs(z - it[3]) < it[5] / 2;

describe('The Herpson, inside', () => {
  it('has its door on the cinema’s front, east of the box office window', () => {
    const cinema = SHOPS.find((s) => s.id === 'cinema');
    expect(HERPSON_DOOR.z).toBeLessThan(cinema.front);
    expect(Math.abs(HERPSON_DOOR.x - cinema.x)).toBeLessThan(cinema.w / 2);
  });

  it('keeps every row, the screen, the people and Morty’s seat in the room', () => {
    for (const it of HERPSON_ITEMS) {
      expect(inside(it[2] - it[4] / 2, it[3]) && inside(it[2] + it[4] / 2, it[3])).toBe(true);
    }
    expect(inside(SCREEN.x - SCREEN.w / 2, SCREEN.z + 0.01) && inside(SCREEN.x + SCREEN.w / 2, SCREEN.z + 0.01)).toBe(true);
    for (const p of HERPSON_PEOPLE) expect(inside(p.x, p.z)).toBe(true);
    expect(inside(SEAT.x, SEAT.z)).toBe(true);
  });

  it('leaves the aisle clear from the door to the screen, and Morty’s seat out of every solid', () => {
    const mid = (HERPSON_AREA.x0 + HERPSON_AREA.x1) / 2;
    for (const z of ROWS) for (const it of HERPSON_ITEMS) expect(covers(it, mid, z)).toBe(false);
    for (const it of HERPSON_ITEMS) expect(covers(it, SEAT.x, SEAT.z)).toBe(false);
    expect(AISLE - SEAT_W / 2).toBeGreaterThan(1.2); // (half the aisle, past a seat's half: room for Morty to walk)
  });

  it('sits each moviegoer in a seat of a row’s solid, and Morty’s seat is a spot that sits him', () => {
    for (const p of HERPSON_PEOPLE) expect(HERPSON_ITEMS.some((it) => covers(it, p.x, p.z))).toBe(true);
    const [id, x, z, , , more] = HERPSON_SPOTS[0];
    expect(id).toBe('hp-seat');
    expect([x, z]).toEqual([SEAT.x, SEAT.z]);
    expect(more.anim).toBe('sit');
  });

  it('runs the reel shot by shot, never back, and is over at its length', () => {
    expect(REEL_LENGTH).toBeCloseTo(REEL.reduce((n, s) => n + s.s, 0));
    let last = -1;
    for (let t = 0; t < REEL_LENGTH; t += 0.05) {
      const r = reelAt(t);
      expect(r.done).toBe(false);
      expect(r.i).toBeGreaterThanOrEqual(last);
      expect(r.k).toBeGreaterThanOrEqual(0);
      expect(r.k).toBeLessThan(1);
      last = r.i;
    }
    expect(last).toBe(REEL.length - 1);
    expect(reelAt(REEL_LENGTH + 0.01)).toMatchObject({ done: true, k: 1 });
    expect(reelAt(Number.NaN)).toMatchObject({ i: 0, done: false });
    expect(reelAt(0).id).toBe('leader5');
  });

  it('stands clear of every other area, is walked into from the shop row, and lets Morty into his seat', () => {
    for (const [id, a] of Object.entries(AREAS)) {
      if (id === 'herpson') continue;
      expect(a.x1 <= HERPSON_AREA.x0 || a.x0 >= HERPSON_AREA.x1 || a.z1 <= HERPSON_AREA.z0 || a.z0 >= HERPSON_AREA.z1, id).toBe(true);
    }
    // (that he can stand at the door's way in and in his seat, clear of everything: ../rules.test.js)
    const free = (x, z) => inArea('herpson', x, z, -MORTY.radius);
    const door = LINKS.find((l) => l.id === 'herpson-door');
    expect(door).toMatchObject({ area: 'street', to: 'herpson', kind: 'door', x: HERPSON_DOOR.x, z: HERPSON_DOOR.z });
    expect(free(door.arrive.x, door.arrive.z)).toBe(true);
    expect(LINKS.find((l) => l.id === 'herpson-exit')).toMatchObject({ area: 'herpson', to: 'street' });
    expect(free(SEAT.x, SEAT.z)).toBe(true);
  });
});
