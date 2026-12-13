import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { createNav, route } from '../../../lib/rooms/nav';
import { createBody, stepBody } from '../../../lib/rooms/walker';
import { interiorOf, SIZES } from './interior';
import { piecesOf } from './insideBuild';
import { kitOf } from './insideKit';

// Every room of a station walked into from where you step out beside the
// ship, past the kit (its props, rails and walls, insideKit.js's solids) and
// the ship on its pad, by the walker the dock walks you with: the rooms
// library's route to each room's middle, followed step by step. A browser
// walks the main way with each pair of hands (scripts/dock-check.mjs); this
// walks every way, for every family, type and size.

const FAMILIES = ['own', 'rm', 'sw'];
const TYPES = ['mining', 'industry', 'farming', 'research', 'military', 'frontier', 'haven', 'grave'];
const DT = 1 / 30;
const STEP_OUT = 11; // dockScene.js's: where you step out, metres from the pad's middle
const SHIP_R = 6; // the ship on its pad (dockScene.js's shipSolid holds it under STEP_OUT − 1.5)
const NEAR = 0.35; // metres: a route's point reached
const LIMIT = 2400; // steps (80 s) a room: far more than any walk across a big station takes

const doorsOpen = () => true; // (each opens as you come up to it: doors.js; the walk is the walker's)

function walkEveryRoom(station) {
  const layout = buildLayout(interiorOf(station));
  const { solids } = kitOf(layout, { seed: station.seed, family: station.family, tier: 'high' });
  const pad = piecesOf(layout).pad;
  const ship = { room: 'bay', circle: { x: pad.x, z: pad.z, r: SHIP_R, y0: 0, y1: 8 } };
  const all = [ship, ...solids];
  const nav = createNav(layout);
  const solidsOf = (room) => all.filter((s) => s.room === room);
  const from = { x: pad.x + STEP_OUT, z: pad.z };
  const missed = [];
  for (const room of layout.rooms.values()) {
    const body = createBody({ x: from.x, y: 0, z: from.z, room: layout.roomAt(from.x, 0, from.z) });
    const middle = { x: (room.box.x0 + room.box.x1) / 2, z: (room.box.z0 + room.box.z1) / 2, room: room.id };
    // (the middle of the bay is the ship: there, a point beside it)
    const to = room.id === 'bay' ? { ...from, room: 'bay' } : middle;
    const way = route(nav, { ...from, room: body.room }, to, { solidsOf });
    if (!way) {
      missed.push(`${room.id}: no way`);
      continue;
    }
    let i = 0;
    let steps = 0;
    while (i < way.length && steps < LIMIT) {
      const p = way[i];
      const dx = p.x - body.x;
      const dz = p.z - body.z;
      const d = Math.hypot(dx, dz);
      if (d < NEAR) {
        i += 1;
        continue;
      }
      stepBody(body, { dir: { x: dx / d, z: dz / d }, run: true, jump: false }, DT, { layout, open: doorsOpen, solids: all });
      steps += 1;
    }
    if (body.room !== room.id) missed.push(`${room.id}: stopped in ${body.room} at ${body.x.toFixed(1)}, ${body.z.toFixed(1)}`);
  }
  return { rooms: layout.rooms.size, missed };
}

describe('every room of a station, walked from the ship', () => {
  for (const family of FAMILIES)
    for (const size of SIZES)
      it(`is reached past the kit and the ship (${family}, ${size})`, () => {
        for (let seed = 0; seed < 8; seed++) {
          const station = { seed, type: TYPES[(seed + FAMILIES.indexOf(family)) % TYPES.length], family, size };
          const { rooms, missed } = walkEveryRoom(station);
          expect(rooms).toBeGreaterThan(3);
          expect(missed, JSON.stringify(station)).toEqual([]);
        }
      });
});
