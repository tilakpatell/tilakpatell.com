// The camera coming out of a great portal (lib/emerge.js): the end of a
// crossing’s cutscene, played by the page it opens on. The ship bursts out
// of its portal nose first, the portal behind it; the camera, waiting a
// little ahead and to one side, sees it come at it with the portal’s light
// behind, then swings round it, over the top of its pass, to sit behind it
// where the page’s chase view sits, and the page hands the flying back.
//
// Pure numbers, in the ship’s own frame, so each page puts them in its own
// world with its own chase view: `yaw` the radians round the ship from dead
// behind (0, where a chase camera sits) toward its nose (π), to the `side`
// it was given; `pitch` the radians above its level; `dist` the camera’s
// distance as a share of the page’s chase distance; `look` how far the
// point looked at has gone from the ship itself to where the chase view
// looks (its lead ahead and above), 0 … 1; `done` once it is the chase view.
//
// emergeAt(s, { side }) → { yaw, pitch, dist, look, done }   (`s` seconds since the way out began)
// shipOut(s) → the ship’s speed as a share of its cruise: out at a rush, easing to cruise
// coastAt(u) → the throttle the ship keeps `u` seconds after the pilot has it
//   back, while the pilot sets none: all of it, easing to none, so it glides
//   to a stop from its cruise rather than braking hard the moment the shot ends

export const EMERGE_SHOT = Object.freeze({
  hold: 0.45, // s the camera waits, ahead, as the ship comes at it
  swing: 1.55, // s it then takes round to behind
  yaw: 2.45, // rad round from behind it starts (a little off dead ahead, so the ship passes it)
  pitch: 0.16, // rad above the ship’s level it starts (the chase view’s own tilt it ends at)
  dist: 2.6, // chase distances away it starts, the portal behind the ship in the frame
  rush: 2.2, // the ship’s speed coming out, as a share of its cruise
  settle: 1.4, // s it takes to ease to cruise
  coast: 2.4, // s it then glides on, its throttle easing off, till the pilot sets one
});

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
// eased in and out, its rate and its rate’s rate nought at both ends: a swing with no jolt into or out of it
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);

export function emergeAt(s, { side = 1, shot = EMERGE_SHOT } = {}) {
  const k = smoother(clamp01((s - shot.hold) / shot.swing));
  const way = side < 0 ? -1 : 1;
  // (round over the top of its pass: the pitch rises as it swings, so the camera never cuts across the ship)
  const over = Math.sin(Math.PI * k) * 0.22;
  return {
    yaw: way * shot.yaw * (1 - k),
    pitch: shot.pitch * (1 - k) + over,
    dist: shot.dist + (1 - shot.dist) * k,
    look: k,
    done: k >= 1,
  };
}

export function shipOut(s, shot = EMERGE_SHOT) {
  return 1 + (shot.rush - 1) * (1 - smoother(clamp01(s / shot.settle)));
}

export const EMERGE_LENGTH = EMERGE_SHOT.hold + EMERGE_SHOT.swing;

export function coastAt(u, shot = EMERGE_SHOT) {
  return u < 0 ? 1 : 1 - smoother(clamp01(u / shot.coast));
}
