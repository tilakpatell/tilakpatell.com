// Hogwarts’ dive as shots (the design’s §8): each clip’s camera and ship keyframes in lib/cutscene/
// shot.js’s shape, in the grounds’ own frame (y up, the Black Lake at 0, the castle on its crag to
// the north, the lawn it opens on to the east). The film is rendered from the camera keys and the
// live ship is posed from the ship keys, so both are written here once. The places they are hung
// from are the world’s own, read through hogwarts/shared/cutscene.js and pinned by hogwarts.test.js:
// the ship is always ahead of the camera and clear of the Astronomy Tower’s crown, the castle’s
// middle, the boat route and the ground.
//
// Where the clips meet, they share a pose, written once and used by both: a branch begins where
// `dive-in` ends, the hold ends where it begins, and each outro begins where the hold does. The two
// outros end on the world’s own first frames: `dive-lawn` on the opening pose (a later visit), and
// `dive-station` on the arrival’s first shot (the first), which is in the station set’s own frame,
// so its last half second is a cut under the steam that fills the screen.
//
// Exports:
//   CLIPS: { [id]: clip } for dive-in, dive-towers, dive-water, dive-hold, dive-station, dive-lawn

// the pose `dive-in` ends on and both branches begin on
const FORK = {
  camera: { t: 0, at: [37.63, 131.5, 359.91], look: [32.82, 123.14, 315.85], fov: 52 },
  ship: { t: 0, at: [36, 128, 345], heading: 0.11, bank: 0.1, pitch: -0.21, throttle: 0.85 },
};

// the pose the hold begins and ends on, a few metres over the lake under the castle
const SETTLED = {
  camera: { at: [23.79, 8.5, 149.89], look: [18.44, 3.54, 105.36], fov: 52 },
  ship: { at: [22, 5, 135], heading: 0.12, bank: 0, pitch: -0.1, throttle: 0.5 },
};
const settled = (t) => ({ camera: { t, ...SETTLED.camera }, ship: { t, ...SETTLED.ship } });

const L = 'linear';

const diveIn = {
  id: 'dive-in',
  seconds: 3,
  camera: [
    { t: 0, at: [76.62, 203.5, 704.91], look: [71.83, 195.65, 660.75], fov: 52 },
    { t: 1, at: [63.71, 179.5, 584.9], look: [58.64, 171.53, 540.79], fov: 52, ease: L },
    { t: 2, at: [49.72, 155.5, 469.9], look: [44.63, 147.28, 425.85], fov: 52, ease: L },
    { ...FORK.camera, t: 3, ease: L },
  ],
  ship: [
    { t: 0, at: [75, 200, 690], heading: 0.11, bank: 0.3, pitch: -0.2, throttle: 1 },
    { t: 1, at: [62, 176, 570], heading: 0.11, bank: 0.35, pitch: -0.2, throttle: 1, ease: L },
    { t: 2, at: [48, 152, 455], heading: 0.12, bank: 0.25, pitch: -0.21, throttle: 0.9, ease: L },
    { ...FORK.ship, t: 3, ease: L },
  ],
};

// over the roofs, along the west side, past the Astronomy Tower
const diveTowers = {
  id: 'dive-towers',
  seconds: 3,
  camera: [
    FORK.camera,
    { t: 1, at: [5.38, 126.5, 214.61], look: [-4.77, 123.78, 170.78], fov: 52, ease: L },
    { t: 2, at: [-27.17, 124.5, 74.73], look: [-35.66, 123.07, 30.55], fov: 52, ease: L },
    { t: 3, at: [-45.77, 131.5, -45.17], look: [-52.44, 131.23, -89.62], fov: 52, ease: L },
  ],
  ship: [
    FORK.ship,
    { t: 1, at: [2, 123, 200], heading: 0.23, bank: 0.2, pitch: -0.02, throttle: 0.9, ease: L },
    { t: 2, at: [-30, 121, 60], heading: 0.19, bank: 0.3, pitch: 0.02, throttle: 0.9, ease: L },
    { t: 3, at: [-48, 128, -60], heading: 0.15, bank: 0.15, pitch: 0.06, throttle: 0.8, ease: L },
  ],
};

// down to the lake, slowing as it settles into the hold’s pose
const diveWater = {
  id: 'dive-water',
  seconds: 3,
  camera: [
    FORK.camera,
    { t: 1, at: [34.75, 47.5, 272.98], look: [32.79, 27.71, 233.88], fov: 52, ease: L },
    { t: 2, at: [29.46, 13.5, 199.93], look: [25.22, 2.47, 156.53], fov: 52, ease: L },
    { ...settled(3).camera, ease: 'out' },
  ],
  ship: [
    FORK.ship,
    { t: 1, at: [34, 44, 258], heading: 0.05, bank: 0.1, pitch: -0.63, throttle: 1, ease: L },
    { t: 2, at: [28, 10, 185], heading: 0.1, bank: 0.05, pitch: -0.31, throttle: 1, ease: L },
    { ...settled(3).ship, ease: 'out' },
  ],
};

// a slow sway out and back, so its end is its start and it can go round as often as it is needed
const diveHold = {
  id: 'dive-hold',
  seconds: 4,
  camera: [
    settled(0).camera,
    { t: 1, at: [27, 9.5, 151], look: [10, 18, 105], fov: 52 },
    { t: 2, at: [30, 10.5, 153], look: [2, 26, 108], fov: 52 },
    { t: 3, at: [27, 9.5, 151], look: [10, 18, 105], fov: 52 },
    settled(4).camera,
  ],
  ship: [
    settled(0).ship,
    { t: 1, at: [18, 5.5, 129], heading: 0.5, bank: 0.08, pitch: -0.02, throttle: 0.3 },
    { t: 2, at: [14, 6, 123], heading: 0.85, bank: 0.14, pitch: -0.02, throttle: 0.25 },
    { t: 3, at: [18, 5.5, 129], heading: 0.5, bank: 0.08, pitch: -0.02, throttle: 0.3 },
    settled(4).ship,
  ],
};

// Up the lake’s arm to Hogsmeade. The key at 3 s stands where the arrival’s first shot does, but at
// Hogsmeade’s platform; the last is the shot itself, the arrival’s station set far below the grounds.
const diveStation = {
  id: 'dive-station',
  seconds: 3.5,
  camera: [
    settled(0).camera,
    { t: 0.8, at: [117.15, 83.5, 25.32], look: [146.41, 86.59, -8.3], fov: 52, ease: 'in' },
    { t: 1.6, at: [260.11, 73.5, -138.72], look: [289.74, 69.48, -172.5], fov: 52, ease: L },
    { t: 2.4, at: [410.11, 53.5, -308.73], look: [439.59, 47.24, -342.32], fov: 52, ease: L },
    { t: 3, at: [529, 6.22, -465.4], look: [556, 6.8, -470.8], fov: 36, ease: L },
    { t: 3.5, at: [-17, 1.62, 4.6], look: [10, 2.2, -0.8], fov: 36, ease: L },
  ],
  ship: [
    settled(0).ship,
    { t: 0.8, at: [127, 80, 14], heading: -0.72, bank: -0.15, pitch: 0.17, throttle: 1, ease: 'in' },
    { t: 1.6, at: [270, 70, -150], heading: -0.72, bank: -0.25, pitch: -0.07, throttle: 1, ease: L },
    { t: 2.4, at: [420, 50, -320], heading: -0.72, bank: -0.3, pitch: -0.14, throttle: 1, ease: L },
    { t: 3, at: [550.57, 8.98, -469.71], heading: -1.37, bank: 0, pitch: 0, throttle: 0.3, ease: L },
    { t: 3.5, at: [4.57, 4.38, 0.29], heading: -1.37, bank: 0, pitch: 0, throttle: 0.3, ease: L },
  ],
  // into the Express’s steam, its engines’ glow going out in it
  fade: [
    [2.7, 1],
    [3.5, 0],
  ],
};

// Round the castle’s east front and down onto the lawn, the camera settling on the opening pose
const diveLawn = {
  id: 'dive-lawn',
  seconds: 3.5,
  camera: [
    settled(0).camera,
    { t: 1, at: [82.79, 78.5, 78.72], look: [117.94, 86.74, 53.61], fov: 52, ease: 'in' },
    { t: 1.9, at: [178.48, 83.5, 24.6], look: [212.94, 78.63, -4.12], fov: 52, ease: L },
    { t: 2.6, at: [215.89, 63.5, -15.03], look: [214, 52, -46.83], fov: 52, ease: L },
    { t: 3.5, at: [199.9114584, 33.4180226, -13.1630453], look: [188.1770832, 32.7180226, -15.6739093], fov: 55 },
  ],
  ship: [
    settled(0).ship,
    { t: 1, at: [95, 75, 70], heading: -0.95, bank: 0.2, pitch: 0.35, throttle: 1, ease: 'in' },
    { t: 1.9, at: [190, 80, 15], heading: -0.5, bank: 0.3, pitch: -0.1, throttle: 1, ease: L },
    { t: 2.6, at: [215, 60, -30], heading: 0.9, bank: 0.35, pitch: -0.3, throttle: 0.8, ease: L },
    { t: 3.5, at: [188.1770832, 34.767695, -15.6739093], heading: 1.36, bank: 0, pitch: -0.05, throttle: 0.1 },
  ],
  // it sets down beyond the camera and is gone from the shot
  fade: [
    [2.6, 1],
    [3.5, 0],
  ],
};

export const CLIPS = Object.fromEntries([diveIn, diveTowers, diveWater, diveHold, diveStation, diveLawn].map((c) => [c.id, c]));
