// The character's numbers: one set, for every ground, on the one ruler
// (metres, seconds, radians; Y up; docs/health/SCALE.md). Every scene that
// moves the character reads them here and keeps no copy. Where a number
// comes from is said beside it; “the design” is the lane's design,
// docs/superpowers/specs/2026-12-17-one-character-from-landing-to-lift-off-design.md
// (#3001, 7801707919). Pure: no three.js, no DOM, no clock.

const deg = Math.PI / 180

const freeze = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v)
  return Object.freeze(o)
}

export const NUMBERS = freeze({
  // The design's speeds, m/s: a walk, a run (the keys' default) and a sprint (run held).
  speed: { walk: 1.4, run: 3.4, sprint: 6 },
  // m/s with a weapon raised, in every direction (the manager's ruling, #3001 7802499826:
  // “a fight at a walk reads as an old game”); a sprint lowers the weapon.
  raised: 2.4,

  weight: {
    // The design: a press shows on the body within 50 ms ...
    shown: 0.05,
    // ... 90% of a run within 0.3 s ...
    reach: 0.3,
    // ... and a stop within 0.25 s from a run, 0.4 s from a sprint, its clip carrying it
    // (the manager's ruling, #3001 7802499826).
    stop: 0.25,
    stopSprint: 0.4,
    // m/s² speeding up: 0.9 × 3.4 / 12 = 0.255 s to 90% of a run, inside the 0.3 s.
    accel: 12,
    // m/s² slowing down: 3.4 / 16 = 0.2125 s to a stop from a run, inside the 0.25 s;
    // 6 / 16 = 0.375 s from a sprint, inside the 0.4 s.
    brake: 16,
    // m/s² of steering in the air: a jump keeps most of what it left with.
    air: 3,
  },

  // The design: the body turns into its motion at up to 720° a second.
  turn: 720 * deg,

  body: {
    // The design: radius 0.35 m (the rooms' walker and the map's, `src/lib/rooms/walker.js`).
    radius: 0.35,
    // The 2017 rig's soldier, 1.8 m, the height the people's face is measured on.
    height: 1.8,
    // The eyes in first person: 0.9 of the height, as the rooms' walker has them.
    eyes: 1.62,
    // The design: a step of 0.4 m climbed.
    step: 0.4,
    // The design: a jump of 0.5 m ...
    jump: 0.5,
    // ... under true gravity, m/s².
    gravity: 9.8,
    // Held to the ground going down: a drop up to this, in metres, is followed, not fallen.
    hold: 0.45,
  },

  ground: {
    // Walking up a slope at its grip's limit keeps this share of the speed; flat keeps all of it.
    climb: 0.4,
    // Below this speed, m/s, the body is standing (its gait is idle).
    still: 0.1,
  },

  // The design's feet: a planted foot slips under 2 cm, its sole within 1 cm of the
  // ground, no joint moving more than 15° between two frames.
  feet: { slip: 0.02, sole: 0.01, joint: 15 * deg },

  camera: {
    // The design: a 45° lens (vertical), ...
    fov: 45 * deg,
    // ... 3.2 m behind ...
    distance: 3.2,
    // ... over the right shoulder, m (to the right of the pivot).
    shoulder: 0.5,
    // The pivot the camera turns about, m above the feet: the shoulders of a 1.8 m body.
    pivot: 1.5,
    // The design: with a weapon raised, 1.6 m and 38°.
    aim: { distance: 1.6, fov: 38 * deg, shoulder: 0.6 },
    // Pitch, the camera's height above the pivot as an angle: the rest, and its limits.
    pitch: { rest: 0.22, low: -0.35, high: 1.1 },
    // How far the camera stays off the ground's face and off a solid, m.
    margin: 0.25,
    // The lens opens with speed past a run, at most this much at a sprint ...
    open: 6 * deg,
    // The spring's rate (1/s), critically damped: 95% of a move in 0.47 s.
    spring: 10,
    // The pull-in when something comes between, 1/s: quick, so nothing is seen through.
    pullIn: 40,
    // A look of one unit of the hands turns the camera this many radians.
    look: 1,
    // Within this distance the camera is first person, m.
    first: 0.6,
    // A blend from a pose handed in (the flight's camera at touchdown), s.
    blend: 1.2,
  },

  // The inner step, s: a frame is cut into equal steps no longer than this.
  tick: 1 / 240,
})

/** The design's turn, rad/s. */
export const TURN_RATE = NUMBERS.turn

/** The speed a jump leaves the ground at, m/s, to rise `height` under `gravity`. */
export function jumpSpeed(height = NUMBERS.body.jump, gravity = NUMBERS.body.gravity) {
  return Math.sqrt(2 * gravity * height)
}
