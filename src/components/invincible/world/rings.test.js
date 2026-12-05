import { describe, expect, it } from 'vitest';
import { buildWorld } from './map';
import { MOD, STOREY, burgerParts, lotCars, ring, schoolParts, shopParts } from './rings';
import { near } from './map';

const world = buildWorld();
const L = Object.fromEntries(world.landmarks.map((l) => [l.id, l]));
const boxOf = (key, id) => world.boxes.find((b) => b[key] === id);
const inside = (parts, b, pad = 0.6) => parts.filter((p) => !(p.x >= b.x0 - pad && p.x <= b.x1 + pad && p.z >= b.z0 - pad && p.z <= b.z1 + pad && p.y >= 0 && p.y <= b.y1 + 1.3));

describe('the kit’s rings of modules round a box', () => {
  it('puts a module every 2 m round all four faces, a storey every 3 m, a cornice and a roof', () => {
    const parts = ring({ x: 0, z: 0, w: 6, d: 4, yaw: 0 }, { storeys: 2, wall: () => 'Brick_Plain_3', cornice: 'Cornice_Brick_Center' });
    const walls = parts.filter((p) => p.model === 'Brick_Plain_3');
    expect(walls).toHaveLength(2 * 2 * (3 + 2));
    expect(new Set(walls.map((p) => p.y))).toEqual(new Set([0, STOREY]));
    expect(parts.filter((p) => p.model === 'Cornice_Brick_Center')).toHaveLength(2 * (3 + 2));
    expect(parts.filter((p) => p.model === 'Roof_2x2')).toHaveLength(3 * 2);
    // (each face's modules on its own face, facing out)
    for (const p of walls) {
      const out = [Math.sin(p.yaw), Math.cos(p.yaw)];
      expect(Math.abs(p.x * out[0] + p.z * out[1])).toBeCloseTo(Math.abs(out[0]) > 0.5 ? 3 : 2, 6);
    }
    expect(MOD).toBe(2);
  });

  it('refuses a box the modules do not fit', () => {
    expect(() => ring({ x: 0, z: 0, w: 5, d: 4 }, { storeys: 1, wall: () => 'Brick_Plain_3' })).toThrow();
  });
});

describe('the suburb’s landmarks from the kit', () => {
  it('builds the high school inside its box, four storeys to its roof, its doors where the map’s door is', () => {
    const s = L.school;
    const parts = schoolParts(s);
    // (all but the portico's columns, which stand out before its doors as the old ones did)
    expect(inside(parts.filter((p) => !p.model.startsWith('Trim_Column')), boxOf('landmark', 'school'))).toEqual([]);
    const doors = parts.filter((p) => p.model === 'DoorFrame_Wooden');
    expect(doors).toHaveLength(2);
    const door = world.places.find((p) => p.id === 'school').door;
    expect((doors[0].x + doors[1].x) / 2).toBeCloseTo(door[0], 6);
    expect(Math.max(...parts.filter((p) => p.model !== 'Roof_2x2').map((p) => p.y))).toBe(s.h);
    // the portico's four columns, each three pieces high
    expect(parts.filter((p) => p.model.startsWith('Trim_Column'))).toHaveLength(12);
  });

  it('builds Burger Mart inside its box, its doors on the arterial side where the map’s door is', () => {
    const m = L.burgermart;
    const parts = burgerParts(m);
    expect(inside(parts, boxOf('landmark', 'burgermart'))).toEqual([]);
    const door = world.places.find((p) => p.id === 'burgermart').door;
    const doors = parts.filter((p) => p.model === 'DoorFrame_Metal_Single');
    expect(doors.length).toBeGreaterThan(0);
    for (const d of doors) {
      expect(d.x).toBeCloseTo(m.x + m.w / 2, 6);
      expect(Math.abs(d.z - door[1])).toBeLessThan(2.1);
    }
  });

  it('builds every shop on the strip inside its box, its shopfront toward the arterial', () => {
    for (const [k, s] of world.shops.entries()) {
      expect(s.w % MOD).toBe(0);
      expect(s.d % MOD).toBe(0);
      expect(s.h % STOREY).toBe(0);
      const parts = shopParts(s, k);
      expect(inside(parts, world.boxes.find((b) => b.shop && Math.abs((b.x0 + b.x1) / 2 - s.x) < 1e-6 && Math.abs((b.z0 + b.z1) / 2 - s.z) < 1e-6))).toEqual([]);
      const fronts = parts.filter((p) => p.model === 'Trim_FirstFloor_Window_001');
      expect(fronts.length).toBeGreaterThan(0);
      for (const f of fronts) expect(f.x).toBeCloseTo(s.x + s.w / 2, 6);
    }
  });

  it('is the same every time', () => {
    expect(shopParts(world.shops[3], 3)).toEqual(shopParts(buildWorld().shops[3], 3));
  });
});

describe('the car parks’ cars', () => {
  const cars = lotCars(world);
  it('parks cars in the strip’s and Burger Mart’s car parks, in their bays, nose to the row', () => {
    expect(cars.length).toBeGreaterThan(60);
    for (const c of cars) {
      expect(Math.abs(c.yaw)).toBeCloseTo(Math.PI / 2, 6);
      // (a bay's middle, between the painted lines every 3 m)
      expect(Math.abs((((c.z % 3) + 3) % 3) - 1.5)).toBeLessThan(1e-6);
    }
    expect(cars.filter((c) => Math.abs(c.z - L.burgermart.z) < 40).length).toBeGreaterThan(4);
  });

  it('keeps them out of every box, off Burger Mart’s door and apart', () => {
    const out = [];
    const door = world.places.find((p) => p.id === 'burgermart').door;
    const bad = cars.filter((c) => near(world, c.x, c.z, 3, out).some((b) => c.x > b.x0 - 2.6 && c.x < b.x1 + 2.6 && c.z > b.z0 - 1.2 && c.z < b.z1 + 1.2) || Math.hypot(c.x - door[0], c.z - door[1]) < 8);
    expect(bad).toEqual([]);
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) if (Math.hypot(cars[i].x - cars[j].x, cars[i].z - cars[j].z) < 2.9) throw new Error('two cars on top of each other');
    expect(lotCars(buildWorld())).toEqual(cars);
  });
});
