// Where the showroom's camera goes for each slot of the shipyard, as a
// game's garage does: the paint, a hero's three-quarters from the front.
// Pure (showroom.js draws; these are tested in Node), and nothing in it
// changes the ship.
//
//   VIEWS[slot] / viewFor(slot) → { yaw, lift, near }
//     yaw: the turntable's turn (radians; the nose is −z, the camera at +z, so 0 shows the tail, π the nose)
//     lift: how high the camera stands, as a share of its distance (0 level, 1 from well above)
//     near: how close (1 the whole ship in frame; less, nearer)
//   HOME_VIEW: the shipyard's front door, a hero's three-quarters from the front
//   facing(yaw) → 'nose' | 'side' | 'tail', which end the camera sees (for the tests)
//   easeTo(from, to, dt), easeAngle(from, to, dt): a step toward it, frame-rate free

const RATE = 3.2; // (how quickly the camera settles: most of the way in about half a second)
const TAU = 2 * Math.PI;

export const HOME_VIEW = { yaw: Math.PI - 0.72, lift: 0.36, near: 0.92 };
export const VIEWS = {
  paint: HOME_VIEW,
};

export const viewFor = (slot) => VIEWS[slot] ?? HOME_VIEW;

export function facing(yaw) {
  // (how far round from showing the tail: 0 tail, π the nose)
  const a = Math.abs(((((yaw % TAU) + TAU + Math.PI) % TAU) - Math.PI));
  return a < Math.PI / 3 ? 'tail' : a > (2 * Math.PI) / 3 ? 'nose' : 'side';
}

export const easeTo = (from, to, dt) => from + (to - from) * (1 - Math.exp(-RATE * dt));

export function easeAngle(from, to, dt) {
  const d = ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;
  return d === 0 ? from : from + d * (1 - Math.exp(-RATE * dt));
}
