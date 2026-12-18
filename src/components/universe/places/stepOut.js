// Out of the ship, facing the way on, and back to it (the stations' journey, J8 and J13: comment 7800143205 on
// #3001). Where you step out is the dock's as it was (beside the ship, `step` metres on its `side`); which way you
// face is now the bay's door into the station, so the first frame on foot has the way on in the middle of it,
// whichever wall the station put that door in (Home's is ahead of the ship, Experience's 45° off it, Projects' on
// the bay's far side). Where you board from is the same point, facing the ship, so a check (and the characters
// lane's one way out of a ship, 7801089684) has a place to stand. Pure: plain numbers in, plain numbers out.
//
// In metres, the station's own frame, Y up; a yaw faces [−sin yaw, −cos yaw] (dockScene.js), so 0 looks along −z.
//   STEP_OUT, BOARD: metres (dockScene.js's): where you step out from the pad's middle; the reach of "by the ship"
//   faceTo(from, to) → the yaw that faces `to` from `from`
//   wayOn(doors, from) → the door out of the bay nearest `from` ({ id, x, z, … }), or null; doors: any iterable
//     of a layout's doors ({ a, b, x, z }), a Map's values() too
//   stepOutOf({ pad, doors }) → { x, z, yaw, door }: where you stand and face as you step out
//   boardSpot(pad) → { x, z, yaw, reach } | null: where to stand to board, facing the ship

export const STEP_OUT = 11;
export const BOARD = 13;

export const faceTo = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

export function wayOn(doors, from) {
  let best = null;
  let d = Infinity;
  for (const door of doors ?? []) {
    if (door.a !== 'bay' && door.b !== 'bay') continue;
    const far = Math.hypot(door.x - from.x, door.z - from.z);
    if (far < d) (best = door), (d = far);
  }
  return best;
}

const outAt = (pad) => ({ x: pad.x + (pad.side ?? 1) * (pad.step ?? STEP_OUT), z: pad.z });

export function stepOutOf({ pad, doors }) {
  const at = outAt(pad);
  const door = wayOn(doors, at);
  return { ...at, yaw: door ? faceTo(at, door) : 0, door: door ? { id: door.id, x: door.x, z: door.z } : null };
}

export function boardSpot(pad) {
  if (!pad) return null;
  const at = outAt(pad);
  return { ...at, yaw: faceTo(at, pad), reach: Math.max(BOARD, (pad.step ?? 0) + 2) };
}
