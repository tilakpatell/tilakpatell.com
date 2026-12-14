// A station that lands its ships in its own hangar: the room you walk is the
// room the ship flies into. The map draws a station many times the size a
// ship is (its bay's mouth is hundreds of metres across), so its landing was
// played in a tunnel that size and a lift took the ship to rooms drawn in
// metres somewhere else. A station with a berth has no tunnel and no lift:
// the run in is worked out for a door in metres, and from the door's field on
// it is drawn in the station's own space, in metres, the ship and the camera
// carried there from the map by one turn, one move and one scale. Pure (no
// React, DOM or three.js).
//
//   a berth (a station's own, home/station/plan.js's BERTH), metres in the dock's space:
//     { door: [x, y, z], yaw, reach, room, pad: { x, z }, speeds: { slow, fast, hot }, lands: { slow, fast, hot },
//       launch: { slow, fast, burst } }
//     door: the middle of the way in, where the ship crosses it; yaw: the way out of the door (0 is +z, as
//     three.js turns a group); reach: the dock's measure of the bay (bayEntry.js's and dockRun.js's sums are in
//     it: the field is three of them out); room: how far in a ship may stop; speeds: metres a second through
//     the door, by the way in; lands[kind]: { stop, bounce, drift }, metres in from the door it stops, and how
//     high it bounces and how far it slides across (the rest is bayEntry.js's SETTLE); launch[way]: { accel, speed,
//     rise }, metres a second² and a second, and the seconds it takes to come off the deck (bayEntry.js's LAUNCH_WAYS)
//   hangarMouth(mouth, berth, ride) → the dock's mouth for it: the map's { at, face } kept, and r, deck, room,
//     rest, door, settle in the map's units, `hangar: true`. ride: metres from the ship's middle down to what it
//     stands on
//   stageOf(mouth, berth) → { scale, turn, place(drift) → [x, y, z], point(p, drift) → [x, y, z] metres,
//     view(v, drift) → v in metres }: the map's space carried into the station's: a group at `place`, turned
//     `turn` about y and scaled `scale`, holds what is posed in the map's units where the station draws it
//     (drift: how far the mouth has gone since, [x, y, z], the dock's)
//   stopOf(mouth, berth, ship, drift) → { x, z, yaw }: where a ship posed on the map stands in the station, and
//     the way it faces (the walker's and the pad's)

import { METRE } from '../foot';

const LANDS = ['slow', 'fast', 'hot'];

export function hangarMouth(mouth, berth, ride = 0) {
  const settle = {};
  const door = {};
  for (const k of LANDS) {
    const l = berth.lands?.[k] ?? {};
    settle[k] = { ...(l.stop > 0 ? { reach: l.stop / berth.reach } : null), ...(l.bounce >= 0 ? { bounce: l.bounce / berth.reach } : null), ...(l.drift >= 0 ? { drift: l.drift / berth.reach } : null) };
    door[k] = (berth.speeds?.[k] ?? 30) * METRE;
  }
  return {
    at: [...mouth.at],
    face: [...mouth.face],
    r: berth.reach * METRE,
    deck: Math.max(1e-4, (berth.door[1] - ride) * METRE),
    room: berth.room * METRE,
    rest: Math.max(0, ride) * METRE,
    door,
    settle,
    ...(berth.launch ? { launch: Object.fromEntries(Object.entries(berth.launch).map(([k, l]) => [k, { accel: l.accel * METRE, speed: l.speed * METRE, rise: l.rise }])) } : null),
    hangar: true,
  };
}

export function stageOf(mouth, berth) {
  const f = mouth.face;
  const turn = (berth.yaw ?? 0) - Math.atan2(f[0], f[2]);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const scale = 1 / METRE;
  // (a turn about y, as three.js turns a group, of what is left of the mouth, in metres)
  const from = (p, drift) => {
    const x = (p[0] - mouth.at[0] - (drift?.[0] ?? 0)) * scale;
    const y = (p[1] - mouth.at[1] - (drift?.[1] ?? 0)) * scale;
    const z = (p[2] - mouth.at[2] - (drift?.[2] ?? 0)) * scale;
    return [berth.door[0] + x * c + z * s, berth.door[1] + y, berth.door[2] - x * s + z * c];
  };
  return {
    scale,
    turn,
    place: (drift) => from([0, 0, 0], drift),
    point: from,
    view: (v, drift) => ({ ...v, pos: from(v.pos, drift), look: from(v.look, drift), map: false }),
  };
}

export function stopOf(mouth, berth, ship, drift) {
  const stage = stageOf(mouth, berth);
  const [x, , z] = stage.point([ship.x, ship.y, ship.z], drift);
  return { x, z, yaw: (ship.heading ?? 0) + stage.turn };
}
