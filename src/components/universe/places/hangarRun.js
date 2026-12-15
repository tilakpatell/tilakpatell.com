// A station that lands its ships in its own hangar: the room you walk is the
// room the ship flies into. The map draws a station many times the size a
// ship is (its bay’s mouth is hundreds of metres across), so its landing was
// played in a tunnel that size and a lift took the ship to rooms drawn in
// metres somewhere else. A station with a berth has no tunnel and no lift:
// the run in is worked out for a door in metres, and from the door’s field on
// it is drawn in the station’s own space, in metres, the ship and the camera
// carried there from the map by one turn, one move and one scale. Pure (no
// React, DOM or three.js).
//
//   a berth (a station’s own, home/station/plan.js’s BERTH), metres in the dock’s space:
//     { door: { y, z }, yaw, reach, back, pads: [{ id, x, z, r }], speeds: { slow, fast, hot }, launch: { slow, fast, burst } }
//     door: how high the middle of the way in is and where the door stands (a ship crosses it on its pad’s
//     line); yaw: the way out of the door (0 is +z, as three.js turns a group); reach: the dock’s measure of the
//     bay (bayEntry.js’s and dockRun.js’s sums are in it: the field is three of them out); back: the back wall’s
//     z; pads: where ships stand, the largest first; speeds: metres a second through the door, by the way in;
//     launch[way]: { accel, speed, rise }, metres a second² and a second, and the seconds it takes to come off
//     the deck (bayEntry.js’s LAUNCH_WAYS)
//   HULLS, hullOf(kind) → { length } | null: a ship’s true length, metres, by its kind (null for a kind with no
//     row: it is drawn the size the map draws it). A stand-in for the ships’ own table, to be read from it
//   padFor(berth, length) → the pad a hull of that length stands on: the smallest that holds it (its radius no
//     less than FIT of the length); null where none does, and the ship does not come in
//   landsOf(berth, pad, length) → { slow, fast, hot } each { stop, bounce, drift }: metres in from the door a
//     landing stops (gentle: on the pad; fast and crashed: on past it by the hull’s length, no nearer the back
//     wall than half of it and CLEAR), and how high it bounces and how far it slides across, by its length
//   hangarMouth(mouth, berth, { ride, length }) → the dock’s mouth for it, or null where no pad holds the hull:
//     the map’s { at, face } kept (its `at` moved across the door to the pad’s line, where the berth’s door has an x), and r, deck, room, rest, door, settle, launch in the map’s units, `hangar:
//     true`, its `pad`, and `stage` (the door’s point on the pad’s line and the way out, the dock’s space).
//     ride: metres from the ship’s middle down to what it stands on
//   stageOf(mouth) → { scale, turn, place(drift) → [x, y, z], point(p, drift) → [x, y, z] metres,
//     view(v, drift) → v in metres }: the map’s space carried into the station’s: a group at `place`, turned
//     `turn` about y and scaled `scale`, holds what is posed in the map’s units where the station draws it
//     (drift: how far the mouth has gone since, [x, y, z], the dock’s)
//   stopOf(mouth, ship, drift) → { x, z, yaw }: where a ship posed on the map stands in the station, and
//     the way it faces (the walker’s and the pad’s)

import { METRE } from '../foot';

const LANDS = ['slow', 'fast', 'hot'];
export const FIT = 0.55; // a pad’s radius against the length of the longest hull it takes (a little over half)
export const CLEAR = 4; // metres a stopped hull’s end keeps off the back wall

// (true lengths, metres: the Millennium Falcon’s 34.75, a T-65’s 13.4, a motorhome of the RV’s kind, the space
// cruiser a car and a half, an Eta-2’s 5.47, an Imperial-class Star Destroyer’s 1,600; the ships lane’s src/data/hulls.js, not yet on main, agrees)
export const HULLS = Object.freeze({ falcon: 34.75, xwing: 13.4, rv: 8.2, cruiser: 6, eta2: 5.47, destroyer: 1600 });
export const hullOf = (kind) => (HULLS[kind] > 0 ? { length: HULLS[kind] } : null);

export function padFor(berth, length) {
  const fits = (berth?.pads ?? []).filter((p) => p.r >= FIT * length);
  return fits.length ? fits.reduce((a, b) => (b.r < a.r ? b : a)) : null;
}

export function landsOf(berth, pad, length) {
  const on = berth.door.z - pad.z;
  const most = Math.max(on, berth.door.z - berth.back - length / 2 - CLEAR);
  return {
    slow: { stop: on, bounce: 0, drift: 0 },
    fast: { stop: Math.min(most, on + Math.max(8, 0.5 * length)), bounce: 0.2 + 0.03 * length, drift: 0.12 * length },
    hot: { stop: Math.min(most, on + Math.max(14, 1.1 * length)), bounce: 0.1 * length, drift: 0.28 * length },
  };
}

export function hangarMouth(mouth, berth, { ride = 0, length = 10 } = {}) {
  const pad = padFor(berth, length);
  if (!pad) return null;
  const lands = landsOf(berth, pad, length);
  const settle = {};
  const door = {};
  for (const k of LANDS) {
    settle[k] = { reach: lands[k].stop / berth.reach, bounce: lands[k].bounce / berth.reach, drift: lands[k].drift / berth.reach };
    door[k] = (berth.speeds?.[k] ?? 30) * METRE;
  }
  // (the map's mouth is the door's middle where the berth says where that is: in on the pad's own line, across it
  // by the pad's offset, the dock's +x being the map's (face.z, 0, −face.x))
  const f = mouth.face;
  const across = berth.door.x === undefined ? 0 : (pad.x - berth.door.x) * METRE;
  return {
    at: [mouth.at[0] + f[2] * across, mouth.at[1], mouth.at[2] - f[0] * across],
    face: [...mouth.face],
    r: berth.reach * METRE,
    deck: Math.max(1e-4, (berth.door.y - ride) * METRE),
    room: (berth.door.z - berth.back - length / 2 - CLEAR) * METRE,
    rest: Math.max(0, ride) * METRE,
    door,
    settle,
    ...(berth.launch ? { launch: Object.fromEntries(Object.entries(berth.launch).map(([k, l]) => [k, { accel: l.accel * METRE, speed: l.speed * METRE, rise: l.rise }])) } : null),
    hangar: true,
    pad,
    stage: { at: [pad.x, berth.door.y, berth.door.z], yaw: berth.yaw ?? 0 },
  };
}

export function stageOf(mouth) {
  const f = mouth.face;
  const door = mouth.stage.at;
  const turn = mouth.stage.yaw - Math.atan2(f[0], f[2]);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const scale = 1 / METRE;
  // (a turn about y, as three.js turns a group, of what is left of the mouth, in metres)
  const from = (p, drift) => {
    const x = (p[0] - mouth.at[0] - (drift?.[0] ?? 0)) * scale;
    const y = (p[1] - mouth.at[1] - (drift?.[1] ?? 0)) * scale;
    const z = (p[2] - mouth.at[2] - (drift?.[2] ?? 0)) * scale;
    return [door[0] + x * c + z * s, door[1] + y, door[2] - x * s + z * c];
  };
  return {
    scale,
    turn,
    place: (drift) => from([0, 0, 0], drift),
    point: from,
    view: (v, drift) => ({ ...v, pos: from(v.pos, drift), look: from(v.look, drift), map: false }),
  };
}

export function stopOf(mouth, ship, drift) {
  const stage = stageOf(mouth);
  const [x, , z] = stage.point([ship.x, ship.y, ship.z], drift);
  return { x, z, yaw: (ship.heading ?? 0) + stage.turn };
}
