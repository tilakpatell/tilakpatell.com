// A press is never lost (the arriving design, J2, comment 7800143205 on #3001). The dock's code (dockScene.js) is a
// lazy import: E at a station before it has come used to say “The berth is opening” and drop the press, so the dock
// started on the second. Now the press is held, the prompt says the berth is opening for as long as it is, and it is
// answered once, when the code arrives, if the ship is still where it was pressed; leave, and it is dropped. The code
// itself is wanted before any press: as a station is picked as where the ship is going, aimed at, neared or parked by
// (wantsDockCode), so the press usually finds it here. Pure: the scene owns the fetch and the dock.

// kind: 'home' (a home station's bay, homePress) or 'dock' (a generated station's, dockPress)
export function createPressHeld() {
  let held = null;
  return {
    hold(kind, id) {
      held = { kind, id };
    },
    waiting(id) {
      return Boolean(held && held.id === id);
    },
    // the code is here: the press to answer, if the ship is still at its place; at most once either way
    answer(here) {
      const h = held;
      held = null;
      return h && h.id === here ? h : null;
    },
    drop() {
      held = null;
    },
    get held() {
      return held;
    },
  };
}

// going: a trip's place; jumping: a jump's; aimed: the name the nose is on; near: the nearest place in reach; at: parked
export function wantsDockCode({ going = null, jumping = null, aimed = null, near = null, at = null, station }) {
  return [going, jumping, aimed, near, at].some((id) => id != null && station(id));
}
