// Where things are on the winged RV, in metres (scripts/build-rv.mjs): its
// cab at −x, its roof at +y, its passenger side (the door, the awning) at
// −z. Proportions from the 1986 Fleetwood Bounder the show drove: a flat
// nose under a raked two-pane windscreen, a long rear overhang, dual rear
// wheels, stripes below the windows.

export const BODY = { half: 4.8, halfW: 1.22, y0: 0.4, y1: 3.02, noseTop: 1.55, screenTop: [-4.38, 2.8] };
export const AXLE_Y = 0.42;
export const TYRE = 0.42;
export const ARCH = 0.54;
export const WHEELS = [-3.35, 2.35]; // the axles
// [y0, y1, colour]: the belt's three, and a pair under the roof
export const STRIPES = [
  [1.2, 1.35, '#6e4526'],
  [1.39, 1.445, '#c9742b'],
  [1.485, 1.525, '#c9a36a'],
  [2.8, 2.845, '#6e4526'],
  [2.865, 2.89, '#c9742b'],
];
// [x, y, w, h], the middle and the size
export const WINDOWS = {
  left: [[-3.82, 2.12, 0.82, 0.8], [-2.25, 2.17, 1.3, 0.72], [-0.35, 2.17, 1.3, 0.72], [1.3, 2.3, 0.5, 0.45], [3.2, 2.17, 1.2, 0.72]],
  right: [[-3.82, 2.12, 0.82, 0.8], [-2.385, 2.25, 0.36, 0.5], [-0.75, 2.17, 1.3, 0.72], [0.95, 2.3, 0.5, 0.45], [2.75, 2.17, 1.2, 0.72]],
};
export const DOOR = [-2.72, -2.05, 0.74, 2.7]; // x0, x1, y0, y1
// a wing: its root's leading edge, its height there, the chords, how far out
// it goes from the body's side, its rise, and how far out the jet hangs
export const WING = { x0: -1.65, y: 1.02, chord: 1.85, tip: 1.2, span: 5.3, dihedral: 3.2, pod: 2.3 };
