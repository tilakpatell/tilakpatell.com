import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { SIZES, interiorOf } from './interior';
import { WALL, inward, piecesOf } from './insideBuild';

const layoutOf = (o) => buildLayout(interiorOf(o));
const inside = (p, b, pad = 1e-6) => p.x0 >= b.x0 - pad && p.x1 <= b.x1 + pad && p.z0 >= b.z0 - pad && p.z1 <= b.z1 + pad;

describe('a station’s inside as pieces', () => {
  it('turns a wall’s normal into its room', () => {
    // walking east along z = 0, the room is to the south (+z)
    expect(inward({ x0: 0, z0: 0, x1: 4, z1: 0 })).toEqual([-0, 1]);
    expect(inward({ x0: 0, z0: 0, x1: 0, z1: -4 })).toEqual([1, 0]);
  });

  for (const family of ['own', 'rm', 'sw'])
    for (const size of SIZES)
      it(`stands every piece in its own room (${family}, ${size})`, () => {
        for (let seed = 0; seed < 12; seed++) {
          const layout = layoutOf({ seed, family, size, type: 'research' });
          const p = piecesOf(layout);
          for (const kind of ['floors', 'ceilings', 'walls', 'skirts', 'lamps'])
            for (const piece of p[kind]) {
              const room = layout.rooms.get(piece.room);
              expect(room, `${kind} of ${piece.room}`).toBeTruthy();
              expect(inside(piece, room.box), `${kind} in ${piece.room}, seed ${seed}`).toBe(true);
              expect(piece.y1).toBeGreaterThan(piece.y0);
            }
          // every wall the walker stops at, less the doorways and the bay's open side
          const solid = layout.walls.filter((s) => !s.door);
          expect(p.walls.length).toBe(solid.length - 1);
          for (const w of p.walls) expect(Math.min(w.x1 - w.x0, w.z1 - w.z0)).toBeCloseTo(WALL, 6);
          expect(p.doors.length).toBe(layout.doors.size);
        }
      });

  it('leaves the bay’s +z side open to space as a field', () => {
    const layout = layoutOf({ seed: 7, size: 'big' });
    const bay = layout.rooms.get('bay');
    const p = piecesOf(layout);
    expect(p.field).toEqual({ x0: bay.box.x0, x1: bay.box.x1, y0: bay.y, y1: bay.y + bay.h, z: bay.box.z1 });
    expect(p.walls.some((w) => w.room === 'bay' && w.z1 > bay.box.z1 - WALL - 1e-6 && w.x1 - w.x0 > WALL + 1e-6)).toBe(false);
    expect(p.box.z1).toBe(bay.box.z1);
  });

  it('puts the pad in the bay and lamps under every ceiling', () => {
    const layout = layoutOf({ seed: 3, size: 'middle', type: 'mining' });
    const p = piecesOf(layout);
    expect(layout.roomAt(p.pad.x, 0, p.pad.z)).toBe('bay');
    for (const room of layout.rooms.values()) {
      const mine = p.lamps.filter((l) => l.room === room.id);
      expect(mine.length, room.id).toBeGreaterThan(0);
      for (const l of mine) expect(l.y1).toBeCloseTo(room.y + room.h, 6);
    }
    expect(p.floors.length).toBe([...layout.rooms.values()].reduce((n, r) => n + r.floors.length, 0));
  });

  it('is the same for the same seed', () => {
    expect(piecesOf(layoutOf({ seed: 11, family: 'sw', size: 'big' }))).toEqual(piecesOf(layoutOf({ seed: 11, family: 'sw', size: 'big' })));
  });
});
