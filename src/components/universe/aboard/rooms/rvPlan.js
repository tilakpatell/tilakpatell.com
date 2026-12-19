// The RV's coach as rooms, walked by the rooms library (src/lib/rooms/). Pure.
//
// A 27 ft 9 in Class A motorhome of 1987, by its own owner's manual (docs/research/2026-12-16-real-ship-interiors.md):
// 2.30 m wide and 1.98 m high inside. The layout is this site's own: the usual order of such a coach, front to back
// (the cab, the door and the dinette, the galley, the wet bay, the bed), not any show's set.
//
// The coach's frame, in metres: the middle of its floor behind the cab's seats at the origin, the floor at y = 0,
// the nose toward −z, the door's (kerb) side toward +x.
//
//   COACH: { width, height, length }   the inside's size
//   RV: a station in the rooms library's format (layout.js's validateStation finds nothing in it), with `spots`
//     (the driver's seat: where the walk starts and ends), `uses` (what E does something at: the galley bench and the
//     radio on the dash are worked, ../activities.js) and `solids` (what
//     stands in a room for the walker to go round)
//   reachOf(x, z, room) → the nearest use point in reach in that room, or null

export const COACH = Object.freeze({ width: 2.3, height: 1.98, length: 6.6 });
export const USE_REACH = 0.9;

const W = COACH.width / 2;
const H = COACH.height;
const room = (id, kind, name, x0, x1, z0, z1, o = {}) => ({ id, kind, name, section: 'rv', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: 0, h: H, ...o });
const door = (id, a, b, x, z, axis, w, h = 1.88) => ({ id, a, b, x, z, axis, w, h, kind: 'arch' });

// cab (−1.7 to 0), saloon (0 to 3.4: the door, the dinette opposite, the galley aft of the door, the sofa opposite),
// the wet bay across the coach (3.4 to 4.5: the shower room to the kerb side, the passage and the vanity to the road
// side) and the bedroom (4.5 to 6.6)
const ROOMS = [
  room('cab', 'cockpit', 'Cab', -W, W, -1.7, 0, { h: 1.7 }),
  room('saloon', 'hold', 'Saloon and galley', -W, W, 0, 3.4),
  room('passage', 'corridor', 'Rear passage', -W, 0.2, 3.4, 4.5),
  room('shower', 'bunks', 'Shower room', 0.2, W, 3.4, 4.5),
  room('bedroom', 'bunks', 'Bedroom', -W, W, 4.5, COACH.length),
];
const DOORS = [
  door('cab-saloon', 'cab', 'saloon', 0, 0, 'x', 0.9, 1.65),
  door('saloon-passage', 'saloon', 'passage', -0.45, 3.4, 'x', 0.62),
  door('passage-shower', 'passage', 'shower', 0.2, 3.95, 'z', 0.56),
  door('passage-bedroom', 'passage', 'bedroom', -0.45, 4.5, 'x', 0.62),
];

// behind the driver's seat (the road side, −x), facing aft into the coach
const SEAT = Object.freeze({ room: 'cab', x: -0.55, z: -0.35, yaw: Math.PI });
const USES = [
  { id: 'seat', room: 'cab', x: -0.55, z: -0.85, say: 'Take the wheel' },
  // (the scanner on the dash, worked: ../activities.js)
  { id: 'radio', room: 'cab', x: 0.2, z: -0.95, say: 'Run the radio scanner' },
  { id: 'door', room: 'saloon', x: 0.95, z: 0.75, say: 'The door is shut while she flies' },
  { id: 'galley', room: 'saloon', x: 0.75, z: 2.1, say: 'Work the galley bench' },
  { id: 'dinette', room: 'saloon', x: -0.45, z: 0.9, say: 'Sit at the dinette' },
  { id: 'bed', room: 'bedroom', x: 0, z: 5.0, say: 'The bed' },
];

// counters and furniture, sized from the research where it gave a size and from a coach's usual fittings where it
// did not (a counter 0.9 m high and 0.6 m deep; a dinette bench 0.45 m high; a short double bed 1.37 × 1.9 m)
const box = (x0, x1, z0, z1, y1) => ({ box: { x0, x1, z0, z1, y0: 0, y1 } });
const SOLIDS = [
  box(-W, -0.04, 0.2, 1.9, 0.95), // the dinette: its two benches and the table between (the model's 1.14 m deep)
  box(0.55, W, 1.3, 2.9, 0.9), // the galley counter, the sink and the hob
  box(0.55, W, 2.9, 3.4, 1.85), // the refrigerator's column
  box(-W, -0.6, 2.1, 3.4, 0.45), // the sofa
  box(-W, -0.75, 3.4, 4.5, 0.85), // the vanity
  box(-0.84, 0.84, 4.9, COACH.length, 0.6), // the bed (the model's 1.67 m across), its foot to the passage
  box(-W, W, -1.7, -1.05, 0.95), // the dash
];

export const RV = Object.freeze({
  id: 'rv',
  name: 'The RV',
  sections: { rv: 'The RV' },
  kinds: Object.freeze(['cockpit', 'hold', 'corridor', 'bunks']),
  rooms: ROOMS,
  doors: DOORS,
  lifts: [],
  starts: { rebel: SEAT, imperial: SEAT },
  spots: { seat: SEAT, saloon: { room: 'saloon', x: 0.25, z: 0.85, yaw: Math.PI }, bedroom: { room: 'bedroom', x: -0.45, z: 4.72, yaw: Math.PI } },
  uses: USES,
  solids: SOLIDS,
});

export function reachOf(x, z, roomId) {
  let best = null;
  let near = USE_REACH;
  for (const u of USES) {
    if (u.room !== roomId) continue;
    const d = Math.hypot(u.x - x, u.z - z);
    if (d <= near) [near, best] = [d, u];
  }
  return best;
}
