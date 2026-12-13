// The friends on the map as lock candidates (lane 2, slice 3): an ally pilot, your wing, your side of a battle. The
// guns never pick one up nor cycle to one (targeting.js's sideOf), but a tap may, to read its card; no help bends
// onto one and no torpedo homes on one (sight.js, the scenes' launch). Each scene adds this frame's, and the records
// are kept by id from frame to frame, so a steady wing makes nothing a frame. Pure.
//
//   createFriends() → {
//     start()                                        this frame's, from nothing
//     add(id, at, vel, size, kind, name)             one (vel null: still), a friend
//     done()                                         the ones not added this frame let go
//     list                                           this frame's, in the order added
//     kept                                           how many records are held
//   }

const STILL = Object.freeze({ x: 0, y: 0, z: 0 });

export function createFriends() {
  const kept = new Map();
  const list = [];
  let frame = 0;
  return {
    start() {
      frame += 1;
      list.length = 0;
    },
    add(id, at, vel, size, kind, name) {
      let r = kept.get(id);
      if (!r) {
        r = { id, at, vel: STILL, size: 0.3, kind: null, name: null, side: 'friend', threat: 0, seen: 0 };
        kept.set(id, r);
      }
      r.at = at;
      r.vel = vel ?? STILL;
      r.size = size || 0.3;
      r.kind = kind ?? null;
      r.name = name ?? null;
      r.seen = frame;
      list.push(r);
    },
    done() {
      if (kept.size === list.length) return;
      for (const [id, r] of kept) if (r.seen !== frame) kept.delete(id);
    },
    get list() {
      return list;
    },
    get kept() {
      return kept.size;
    },
  };
}
