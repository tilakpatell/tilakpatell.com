import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREAS, HOTSPOTS, LINKS, MORTY, hardIn, supportAt } from '../rules';
import { settle, solidGrid } from '../solid';
import { DEST_X, PLANETS, destinationById, isBigPlanet, planetStart, validArrive } from './destinations';
import { districtPieces } from './districtScene';

const worlds = PLANETS.filter((id) => !isBigPlanet(id)).map(destinationById);
const sides = ['west', 'east', 'south'];
const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

// Follow the same solid geometry used by the walker, checking between bends
// as well as at the waypoints. Return the first obstructed local position.
function blockedOn(d, grid, path) {
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / MORTY.radius));
    for (let k = 0; k <= steps; k++) {
      const dx = ax + (bx - ax) * k / steps;
      const dz = az + (bz - az) * k / steps;
      const x = d.centre.x + dx;
      const z = d.centre.z + dz;
      if (x < d.area.x0 || x > d.area.x1 || z < d.area.z0 || z > d.area.z1) return [dx, dz];
      const [stopX, stopZ] = settle(x, z, MORTY.radius, { grid });
      if (Math.hypot(x - stopX, z - stopZ) > 0.001) return [dx, dz];
    }
  }
  return null;
}

describe('the seven walkable sector planets', () => {
  it('have distinct 300 × 197 m walking areas clear of every other active area', () => {
    expect(worlds).toHaveLength(7);
    for (const d of worlds) {
      const area = AREAS[d.id];
      expect(area.x1 - area.x0, d.id).toBe(300);
      expect(area.z1 - area.z0, d.id).toBe(197);
      const intersecting = Object.entries(AREAS).filter(([id, other]) => id !== d.id && overlaps(area, other));
      expect(intersecting.map(([id]) => id), d.id).toEqual([]);
    }
  });

  it('restores old local coordinates and keeps the current portal and southern saves in place', () => {
    for (const d of worlds) {
      const legacy = { area: d.id, x: DEST_X + 5, z: d.centre.z + 7, face: 1.3 };
      const migrated = { ...legacy, x: d.centre.x + 5 };
      expect(validArrive(legacy, AREAS)).toEqual(migrated);
      expect(validArrive(migrated, AREAS)).toEqual(migrated);
      const start = planetStart(d.id);
      expect(start).toEqual({ area: d.id, ...d.arrive });
      expect(validArrive(start, AREAS)).toEqual(start);
      const oldArrival = { ...start, x: DEST_X, z: d.centre.z + 18 };
      expect(validArrive(oldArrival, AREAS)).toEqual(start);
      const home = LINKS.find((l) => l.id === `${d.id}-portal`);
      expect(home).toMatchObject({ area: d.id, to: 'garage', x: d.back.x, z: d.back.z });
      const [dx, dz] = d.districts.south.at;
      const saved = { area: d.id, x: d.centre.x + dx, z: d.centre.z + dz, face: -0.6 };
      expect(validArrive(saved, AREAS)).toEqual(saved);
    }
  });

  it('registers every landmark model, matching solid and readable marker in the live world', () => {
    const models = new Set();
    for (const d of worlds) {
      const pieces = districtPieces(d);
      const { colliders } = hardIn(d.id);
      for (const side of sides) {
        const site = d.districts[side];
        const id = `${d.id}-${side}`;
        const [dx, dz] = site.at;
        expect(HOTSPOTS.find((h) => h.id === id && h.area === d.id), id).toMatchObject({
          x: d.centre.x + dx, z: d.centre.z + dz, label: site.name, verb: 'Look',
        });
        expect(d.say[id].text, id).toBe(site.info);
        expect(site.landmarks.length, id).toBeGreaterThan(0);
        for (const prop of site.landmarks) {
          const x = d.centre.x + prop.dx;
          const z = d.centre.z + prop.dz;
          expect(pieces, id).toContainEqual(expect.objectContaining({ model: prop.model, x, z, h: prop.h }));
          expect(colliders, id).toContainEqual(expect.objectContaining({ x, z, w: prop.w, d: prop.d }));
          models.add(prop.model);
        }
      }
    }
    for (const model of models) expect(existsSync(`public${model}`), model).toBe(true);
  });

  it('lets the walker gain height on the scenic overlooks without a jump', () => {
    for (const d of worlds) {
      const x = d.centre.x + d.lookout.dx;
      const z = d.centre.z + d.lookout.dz;
      let feet = 0;
      for (let offset = d.lookout.radius + 1; offset >= 0; offset -= 0.2) {
        feet = supportAt(d.id, x + offset, z, feet);
      }
      expect(feet, d.id).toBeGreaterThan(1);
      expect(supportAt(d.id, x + d.lookout.radius + 1, z, feet), d.id).toBe(0);
    }
  });

  it('lets Morty reach each marker from the boulevard and walk the full southern trail', () => {
    for (const d of worlds) {
      const { colliders, walls } = hardIn(d.id);
      const grid = solidGrid(colliders, walls);
      const { west, east, south } = d.districts;
      const boulevard = (site, edge) => [[edge, 19], [site.at[0], 19], site.at];
      expect.soft(blockedOn(d, grid, boulevard(west, -36)), `${d.id} west`).toBeNull();
      expect.soft(blockedOn(d, grid, boulevard(east, 36)), `${d.id} east`).toBeNull();
      expect(south.trail, d.id).toContainEqual(south.at);
      expect.soft(blockedOn(d, grid, south.trail), `${d.id} south`).toBeNull();
    }
  });
});
