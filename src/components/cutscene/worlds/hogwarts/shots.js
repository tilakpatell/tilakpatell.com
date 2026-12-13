// Hogwarts’ dive as shots (the design’s §8): each clip’s camera and ship keyframes in lib/cutscene/
// shot.js’s shape, in the grounds’ own frame (y up, the Black Lake at 0, the castle on its crag to
// the north, the lawn it opens on to the east). The film is rendered from the camera keys and the
// live ship is posed from the ship keys, so both are written here once. The places they are hung
// from are the world’s own, read through hogwarts/shared/cutscene.js and pinned by hogwarts.test.js:
// the ship is always ahead of the camera and clear of the Astronomy Tower’s crown, the castle’s
// middle, the boat route and the ground.
//
// Where the clips meet, they share a pose, written once and used by both: a branch begins where
// `dive-in` ends and ends where the hold begins, the hold ends where it begins, and each outro begins where the hold does. The two
// outros end on the world’s own first frames: `dive-lawn` on the opening pose (a later visit), and
// `dive-station` on the arrival’s first shot (the first), which is in the station set’s own frame,
// so it is reached by a cut (a camera key with `cut: true`) under the steam that fills the screen.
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

// over the roofs and along the west side to the Astronomy Tower, then a wide turn back out over the
// lake, the camera swinging round to wait where the hold’s does, so the hold is entered without a
// cut; the ship, slowing, turns to face the castle again as it settles
const diveTowers = {
  id: 'dive-towers',
  seconds: 3,
  camera: [
    FORK.camera,
    { t: 1, at: [-26.06, 127.5, 134.47], look: [-37.89, 125.5, 91.06], fov: 52, ease: L },
    { t: 1.8, at: [-60.94, 131.5, 14.71], look: [-62, 128, -20], fov: 52, ease: L },
    { t: 2.3, at: [-22, 98, 75], look: [-40, 90, 30], fov: 52, ease: L },
    { t: 2.65, at: [8, 34, 128], look: [-5, 40, 90], fov: 52, ease: L },
    { ...settled(3).camera, ease: 'out' },
  ],
  ship: [
    FORK.ship,
    { t: 1, at: [-30, 124, 120], heading: 0.27, bank: 0.3, pitch: 0, throttle: 0.9, ease: L },
    { t: 1.8, at: [-58, 128, 0], heading: 0.05, bank: 0.5, pitch: -0.2, throttle: 0.8, ease: L },
    { t: 2.3, at: [-40, 90, 30], heading: -2.6, bank: -0.3, pitch: -0.6, throttle: 0.7, ease: L },
    { t: 2.65, at: [-5, 40, 90], heading: -2.6, bank: -0.2, pitch: -0.5, throttle: 0.6, ease: L },
    { ...settled(3).ship, ease: 'out' },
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

// Up the lake’s arm to Hogsmeade. At 2.8 s the camera stands on Hogsmeade’s platform as the arrival’s
// first shot does in its station set, the ship by it; by 3.0 s the ship has faded out in the
// Express’s steam. The key at 3.0 s is a cut to the shot itself, in the station set far below the
// grounds, held to the end. The steam that fills the frame from 2.8 to 3.0 s is what hides the
// cut; the film renderer draws it (scripts/cutscene-film.mjs), not these keys.
const diveStation = {
  id: 'dive-station',
  seconds: 3.5,
  camera: [
    settled(0).camera,
    { t: 0.9, at: [117.28, 83.5, 25.42], look: [146.19, 86.3, -8.56], fov: 52, ease: 'in' },
    { t: 1.8, at: [280.12, 75.5, -168.72], look: [309.64, 70.21, -202.43], fov: 52, ease: L },
    { t: 2.8, at: [529, 6.22, -465.4], look: [556, 6.8, -470.8], fov: 36, ease: L },
    { t: 3, at: [-17, 1.62, 4.6], look: [10, 2.2, -0.8], fov: 36, cut: true },
    { t: 3.5, at: [-17, 1.62, 4.6], look: [10, 2.2, -0.8], fov: 36 },
  ],
  ship: [
    settled(0).ship,
    { t: 0.9, at: [127, 80, 14], heading: -0.7, bank: -0.15, pitch: 0.16, throttle: 1, ease: 'in' },
    { t: 1.8, at: [290, 72, -180], heading: -0.72, bank: -0.25, pitch: -0.11, throttle: 1, ease: L },
    { t: 2.8, at: [550.57, 8.98, -469.71], heading: -1.37, bank: 0, pitch: 0, throttle: 0.3, ease: L },
    // (it stays by the platform: it is gone in the steam before the cut, and not drawn after it)
    { t: 3.5, at: [550.57, 8.98, -469.71], heading: -1.37, bank: 0, pitch: 0, throttle: 0.3, ease: L },
  ],
  // into the Express’s steam, its engines’ glow going out in it: gone, over 0.8 s, by the cut
  fade: [
    [2.2, 1],
    [3, 0],
  ],
};

// Round the castle’s east front and down onto the lawn, the camera settling on the opening pose
const diveLawn = {
  id: 'dive-lawn',
  seconds: 3.5,
  ground: 33.57, // (the lawn under where it sets down, groundAt’s: the stage’s contact shadow lies on it)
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
