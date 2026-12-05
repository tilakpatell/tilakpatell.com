import { describe, expect, it } from 'vitest';
import { buildWorld } from './map';
import { HTILE, MOD, ROOF, WALL, houseParts, housesByTile, htileOf } from './houses';

const world = buildWorld();
const home = world.houses.find((h) => h.home);
const turn = (x, z, yaw) => [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)];

describe('the suburb’s houses from the kit’s modules', () => {
  it('sizes every house to the modules: an odd number across (the door a module’s middle), whole ones deep, two storeys and the roof', () => {
    for (const h of world.houses) {
      expect((h.w / MOD) % 2).toBe(1);
      expect(Number.isInteger(h.d / MOD)).toBe(true);
      expect(h.h).toBe(WALL);
    }
    const box = world.boxes.find((b) => b.house === world.houses.indexOf(home));
    expect(box.y1).toBe(WALL + ROOF);
  });

  it('is the same every time', () => {
    expect(houseParts(world.houses[40])).toEqual(houseParts(buildWorld().houses[40]));
  });

  it('builds a house inside its box: walls on its four faces, the slate on top', () => {
    for (const h of [home, world.houses[40], world.houses[41], world.houses[1000]]) {
      const parts = houseParts(h);
      for (const p of parts) {
        expect(Math.abs(p.x - h.x)).toBeLessThanOrEqual(h.w / 2 + 1e-6);
        expect(Math.abs(p.z - h.z)).toBeLessThanOrEqual(h.d / 2 + 1e-6);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(WALL + ROOF + 0.3);
      }
      const walls = parts.filter((p) => p.y < WALL);
      // (every metre-wide stretch of its four faces, both storeys)
      expect(walls.length).toBe(2 * 2 * (h.w / MOD + h.d / MOD) + 1); // (the door's leaf in its frame besides)
      const roof = parts.filter((p) => p.y >= WALL);
      expect(roof.some((p) => p.model === 'Roof_Slate_Window_1')).toBe(true);
      expect(roof.filter((p) => p.model === 'Roof_Slate_Corner')).toHaveLength(4);
    }
  });

  it('puts the front door where the map’s door is, facing the street', () => {
    const door = world.places.find((p) => p.id === 'home').door;
    const frame = houseParts(home).find((p) => p.model === 'DoorFrame_Wooden');
    expect(frame.x).toBeCloseTo(door[0], 6);
    expect(frame.y).toBe(0);
    // (its +z, the way a module faces, toward the door's side of the house)
    const [, fz] = turn(0, 1, frame.yaw);
    expect(Math.sign(fz)).toBe(Math.sign(door[1] - home.z));
    expect(Math.abs(frame.z - home.z)).toBeCloseTo(home.d / 2, 6);
  });

  it('files every house under the tile its middle is in', () => {
    const tiles = housesByTile(world);
    let n = 0;
    for (const [key, list] of tiles) for (const i of list) {
      expect(htileOf(world.houses[i].x, world.houses[i].z)).toBe(key);
      n++;
    }
    expect(n).toBe(world.houses.length);
    expect(HTILE).toBeGreaterThan(0);
  });
});
