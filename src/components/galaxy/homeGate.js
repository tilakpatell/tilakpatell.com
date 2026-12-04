// The gate home: the way back out of a galaxy far, far away, to the universe
// it hangs in. On the universe map you fly into a hyperspace gate to come in
// (gateway.js); here the same gate is seen from its far side, one in every
// system, gold where everything else in this galaxy is blue or red, with the
// universe you left turning in its mouth (homeGateDraw.js). Fly into it and
// you're on your way home; U, a tap on its name or E beside it flies you in.
// Pure numbers, so it's tested in Node: the scene places it and asks, the
// page leaves.
//
// HOME_GATE: its id, names, sizes and where the page goes
// gateSpot(sys, solids) → [x, y, z]: where it hangs in a system, the same for
//   every pilot every time, out past the moment round the planet and short of
//   the places to find, clear of everything solid there
// gateSolid(at) → the scene's solid for it (space.js's shape: a goal, not solid, flown `into`)
// intoGate(gate, ship) → { x, y, z, heading }: where the autopilot takes you: its middle
// throughGate(a, b, gate) → whether the step from a to b ({ x, y, z }) went into its mouth
// homeNoteDue(seen) / HOME_NOTE_KEY: the line that says where the way home is, once a visit

export const HOME_GATE = {
  id: 'homegate',
  name: 'The gate home',
  short: 'Home', // (the HUD's mark, beside the jump's)
  wide: 'Home · back to the universe', // (a touch screen's button, for the first moments of a visit)
  line: 'The gate home · back to the universe',
  to: '/universe/starwars', // (the gate you came in by, on the universe map)
  r: 14, // the ring's radius (a Star Destroyer is 16 long: a fighter flies in with room, a freighter too)
  reach: 26, // at it within this: where its prompt comes up
  mouth: 0.82, // of the ring's radius: nearer its middle than this and you're through
  accent: '#ffd27a', // Home's gold on the universe map (universes.js): the colour of the way back
};

// where it hangs: this far from the planet's middle at least (the moment
// round a planet is all within about 400, places.js), past the planet's own
// reach by `past`, and each try further out and round by `step`
const SPOT = { least: 520, past: 200, step: 70, rings: 5, turns: 16, height: 70, clear: 70 };

// a system's own number, from its id (the same every visit)
const seedOf = (id) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

// how much room a spot has: the least gap between the gate's reach and
// anything solid's (its reach, where it has one)
const roomAt = (x, y, z, solids) => {
  let room = Infinity;
  for (const o of solids) {
    if (o.id === HOME_GATE.id) continue;
    room = Math.min(room, Math.hypot(x - o.at[0], y - o.at[1], z - o.at[2]) - (o.reach ?? o.r) - HOME_GATE.reach);
  }
  return room;
};

export function gateSpot(sys, solids = []) {
  const planet = solids.find((o) => o.id === 'planet');
  const from = Math.max(SPOT.least, (planet ? (planet.reach ?? planet.r) : 0) + SPOT.past);
  const seed = seedOf(sys?.id ?? '');
  const a0 = seed * Math.PI * 2;
  let best = null;
  for (let ring = 0; ring < SPOT.rings; ring++) {
    const d = from + ring * SPOT.step;
    for (let i = 0; i < SPOT.turns; i++) {
      // (round from the system's own bearing, one side then the other; a little above or below the planet's plane, by the seed)
      const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / SPOT.turns);
      const at = [Math.cos(a) * d, (seed * 2 - 1) * SPOT.height, Math.sin(a) * d];
      const room = roomAt(at[0], at[1], at[2], solids);
      if (room >= SPOT.clear) return at;
      if (!best || room > best.room) best = { at, room };
    }
  }
  return best.at;
}

// (r: not solid, flown through; `into`: the autopilot goes to its middle, not to a park beside it)
export const gateSolid = (at) => ({ id: HOME_GATE.id, name: HOME_GATE.name, at: [...at], r: 0.01, reach: HOME_GATE.reach, goal: true, into: true });

export function intoGate(gate, ship) {
  const dx = gate.at[0] - ship.x;
  const dz = gate.at[2] - ship.z;
  // (the heading that looks along it: universe/ship.js's headingTo, written out so this file imports nothing)
  return { x: gate.at[0], y: gate.at[1], z: gate.at[2], heading: Math.atan2(-dx, -dz) };
}

export function throughGate(a, b, gate, r = HOME_GATE.r) {
  if (!a || !b || !gate) return false;
  const c = gate.at;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz;
  // (how close the step came to its middle: the gate faces whoever's looking, so its mouth is a ball)
  const k = l2 > 1e-12 ? Math.max(0, Math.min(1, ((c[0] - a.x) * dx + (c[1] - a.y) * dy + (c[2] - a.z) * dz) / l2)) : 1;
  const x = a.x + dx * k - c[0];
  const y = a.y + dy * k - c[1];
  const z = a.z + dz * k - c[2];
  const m = r * HOME_GATE.mouth;
  return x * x + y * y + z * z < m * m;
}

// the line on where the way home is, said once a visit (the session's)
export const HOME_NOTE_KEY = 'tp-galaxy-home';
export const homeNoteDue = (seen) => seen !== '1';
