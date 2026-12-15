// The tour walks the same deck with the same body as a pilot coming down from flight.
import { clearDoorway, createDoors, passable, stepDoors } from '../../../lib/rooms/doors';
import { createBody, stepBody } from '../../../lib/rooms/walker';
import { createNav, route } from '../../../lib/rooms/nav';
import { COMPARTMENTS, DECK, HANGAR_DOOR, LIFT_DOOR } from './destroyer';

export function deckExit({ x, z }, yaw) {
  const at = (door) => Math.hypot(door.x - x, door.z - z) < door.reach;
  if (at(LIFT_DOOR) && Math.cos(yaw) < -0.35) return 'corridor';
  if (at(HANGAR_DOOR) && Math.cos(yaw) > 0.35) return 'hangar';
  return null;
}

export function createDeckWalk(layout, solids) {
  const nav = createNav(layout);
  const byRoom = new Map(DECK.rooms.map((r) => [r.id, solids.filter((s) => s.room === r.id)]));
  const solidsOf = (room) => byRoom.get(room) ?? [];
  const body = createBody({ ...DECK.starts.imperial, y: 0 });
  const doors = createDoors(layout);
  const open = (id) => passable(doors, id);
  const ajar = (id) => doors[id]?.open > 0;
  const world = { layout, solids, open };
  return {
    body, doors, ajar,
    destinations: COMPARTMENTS.map(({ id, name }) => ({ id, name })),
    guide(id) {
      const target = COMPARTMENTS.find((r) => r.id === id);
      if (!target || target.id === body.room) return [];
      return route(nav, body, DECK.spots[id], { solidsOf }) ?? [];
    },
    settled: () => Object.values(doors).every((d) => d.open === Number(d.want)),
    step(dir, run, dt) {
      // Keep the proximity check ahead of the body even on a slow frame.
      const steps = Math.max(1, Math.ceil(dt / 0.05));
      for (let i = 0; i < steps; i++) {
        stepDoors(doors, layout, dt / steps, { near: [body] });
        clearDoorway(doors, layout, [body]);
        stepBody(body, { dir, run }, dt / steps, world);
      }
    },
  };
}
