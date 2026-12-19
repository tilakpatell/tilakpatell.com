// The Star Destroyer's held views on the universe map, shared by the scripts
// that measure it (destroyer-hull-measure.mjs, shimmer-survey.mjs).
//
// A view is where the eye stands, in ship lengths, in a frame of the ship and
// its star: `sun` towards the star, `up` the ship's up, `side` across both.
// `at` is where it looks, along the ship's own axis (0 the middle, +1 a
// length astern), and `lift` above the keel line.
export const VIEWS = {
  sun: { eye: { sun: 1.1, up: 0.55, side: 0.7 }, at: 0, fov: 40 },
  shadow: { eye: { sun: -1.0, up: 0.45, side: 0.8 }, at: 0, fov: 40 },
  against: { eye: { sun: -1.45, up: 0.12, side: 0.1 }, at: 0, fov: 40 },
  side: { eye: { sun: 0.25, up: 0.08, side: 1.5 }, at: 0, fov: 40 },
  below: { eye: { sun: 0.2, up: -1.0, side: 0.5 }, at: 0, fov: 40 },
  plates: { eye: { sun: 0.12, up: 0.16, side: 0.14 }, at: -0.08, fov: 36 },
  engines: { eye: { sun: 0.1, up: 0.1, side: 0.22 }, at: 0.52, back: 0.42, fov: 36 },
};
