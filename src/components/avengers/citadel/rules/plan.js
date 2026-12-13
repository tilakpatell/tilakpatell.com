// The Citadel's plan, in metres (the design, §4.4; lane M4's first stretch:
// the shelf, the causeway, the doors and the hall). Pure, so the scene, the
// walk and the tests read one plan.
//
// North is -z, up is +y, the shelf's middle is the origin. The ground you
// walk is a list of pieces, each a box in plan with a height that is level
// (a shelf, a landing, the terrace, the hall's floor) or climbs north (a
// flight); `groundAt(x, z)` is the walkable height there, or null over the
// drop. The walls you cannot pass are the pieces' open edges and the hall's
// sides; the doors are a wall until they open (rules/doors.js).
//
//   PLAN: { shelf, flights, landings, terrace, doors, hall, dial, pendulum, spawn }
//   PIECES: [{ id, x: [w, e], z: [n, s], y: [south, north] }]
//   groundAt(x, z) → height | null
//   pieceAt(x, z) → piece | null
//   inHall(x, z) → bool

export const RISE = 30; // the causeway's climb, the shelf to the doors
// (a flight's treads climb between `climb`'s two distances from its foot and run
// level after, as the stair model is made: measured on its centre line, lane M4)
export const FLIGHT = { length: 30, rise: 10, width: 14, climb: [1.5, 21.5] };
export const LANDING = 14; // a landing's side

const SHELF = { id: 'shelf', x: [-20, 20], z: [-12.5, 12.5], y: [0, 0] };

// the causeway: three flights, a landing between each two
function causeway() {
  const flights = [];
  const landings = [];
  let z = SHELF.z[0];
  let y = 0;
  for (let i = 0; i < 3; i++) {
    flights.push({ id: `flight-${i + 1}`, x: [-FLIGHT.width / 2, FLIGHT.width / 2], z: [z - FLIGHT.length, z], y: [y, y + FLIGHT.rise], climb: FLIGHT.climb });
    z -= FLIGHT.length;
    y += FLIGHT.rise;
    if (i < 2) {
      landings.push({ id: `landing-${i + 1}`, x: [-LANDING / 2, LANDING / 2], z: [z - LANDING, z], y: [y, y] });
      z -= LANDING;
    }
  }
  return { flights, landings, top: z };
}
const { flights: FLIGHTS, landings: LANDINGS, top: TOP } = causeway();

// the terrace before the doors, then the doors in the carved front, then the hall
const DOORS_Z = -180;
const TERRACE = { id: 'terrace', x: [-22, 22], z: [DOORS_Z, TOP], y: [RISE, RISE] };
const HALL = { id: 'hall', x: [-12, 12], z: [DOORS_Z - 60, DOORS_Z], y: [RISE, RISE], height: 30 };
// the doorway itself: a strip of floor through the front's thickness
const THRESHOLD = { id: 'threshold', x: [-5, 5], z: [DOORS_Z - 0.5, DOORS_Z + 0.5], y: [RISE, RISE] };

export const PLAN = Object.freeze({
  shelf: SHELF,
  flights: FLIGHTS,
  landings: LANDINGS,
  terrace: TERRACE,
  // fourteen metres tall, two leaves of five metres each
  doors: { z: DOORS_Z, y: RISE, width: 10, height: 14, opensWithin: 12 },
  hall: HALL,
  // the floor's clock, twenty metres across, in the nave's middle
  dial: { x: 0, z: DOORS_Z - 30, y: RISE, radius: 10 },
  // hung from the vault over the dial
  pendulum: { x: 0, z: DOORS_Z - 30, top: RISE + HALL.height - 2, length: 22, swing: 0.35, period: 6 },
  // where a visitor who came on foot stands: the shelf's north end, facing the causeway
  spawn: { x: 0, z: -6, y: 0, heading: 0 },
  // where the ship sets down
  pad: { x: 0, z: 4, y: 0 },
});

// the walkable pieces, the hall's floor last (the threshold joins it to the terrace)
export const PIECES = Object.freeze([SHELF, ...FLIGHTS, ...LANDINGS, TERRACE, THRESHOLD, HALL]);

const inside = (p, x, z) => x >= p.x[0] && x <= p.x[1] && z >= p.z[0] && z <= p.z[1];

export function pieceAt(x, z) {
  for (const p of PIECES) if (inside(p, x, z)) return p;
  return null;
}

// the height of a piece at z: level, or climbing from its south edge to its north one
// (a flight between its `climb`'s two distances from its foot, level either side)
export function heightOn(p, z) {
  if (p.y[0] === p.y[1]) return p.y[0];
  const [from, to] = p.climb ?? [0, p.z[1] - p.z[0]];
  const k = (p.z[1] - z - from) / (to - from);
  return p.y[0] + (p.y[1] - p.y[0]) * Math.min(1, Math.max(0, k));
}

export function groundAt(x, z) {
  const p = pieceAt(x, z);
  return p ? heightOn(p, z) : null;
}

export const inHall = (x, z) => inside(HALL, x, z);

// the doors stand in the line z = DOORS_Z: closed, a wall from one side of
// the terrace to the other; open, the doorway's ten metres can be walked
export const crossesDoors = (z0, z1) => (z0 - DOORS_Z) * (z1 - DOORS_Z) < 0 || (z1 === DOORS_Z && z0 !== DOORS_Z);
