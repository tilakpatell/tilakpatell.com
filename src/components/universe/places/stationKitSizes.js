// A generated station's true parts, each named and given its box in metres, in one place the plans and
// stationParts.js read: what the stations' table states (src/data/stationSizes.js: the mouths, the freighter's
// hangar, a storey, a door, a plate) taken from it, and the rest at their own true size. The names and sizes
// are the hull kit's list (comment 7799442933 on #3001, section B), so a made model can later stand in a
// part's box without a plan changing. Parts are true and never scale: a bigger station has more of them.
// Pure, tested.
//
// PART: { [name]: { box: [x, y, z] metres (x across, y up, z deep), source, … } }
// metre(hull) → a hull frame's units in a metre (1 / hull.scale): a part's metres in the frame it is built in

import { HANGAR, MOUTH, PARTS } from '../../../data/stationSizes';

const part = (box, source, more = {}) => Object.freeze({ box: Object.freeze(box), source, ...more });
const FRAME = 6; // (the depth of a mouth's docking face)

export const PART = Object.freeze({
  mouthFreighter: part([62, 26, FRAME], 'the table’s freighter mouth in its docking face, 62 by 26 m and 6 m deep (the hull kit’s stand-in box, 7800463841); the table’s hangar behind it', {
    mouth: Object.freeze([MOUTH.freighter.width, MOUTH.freighter.height]),
    frame: FRAME,
    hangar: Object.freeze([HANGAR.freighter.width, HANGAR.freighter.height, HANGAR.freighter.depth]),
  }),
  mouthFighter: part([32, 14, FRAME], 'the table’s fighter mouth in its docking face, 32 by 14 m and 6 m deep (the kit’s stand-in box); a lit tunnel behind it', {
    mouth: Object.freeze([MOUTH.fighter.width, MOUTH.fighter.height]),
    frame: FRAME,
    tunnel: Object.freeze([MOUTH.fighter.width + 4, MOUTH.fighter.height + 2, 30]),
  }),
  // (one storey of windows 14 m long: four cells of 3.5 m, each a pane in its frame)
  windowBand: part([14, PARTS.storey.metres, 0.6], 'one storey high, the table’s, 14 m long and 0.6 m deep (the kit’s stand-in box); four panes a band', { cell: Object.freeze([3.5, PARTS.storey.metres]), pane: Object.freeze([2.6, 1.5]) }),
  plate: part([2.5, 2.5, 0.02], 'a plate of hull, the table’s 2 to 3 m: drawn by the plating map'),
  // (what geometry plates a hull in: sections of 24 m and up, near flush, with a true seam)
  section: part([24, 24, 0.25], 'a hull section, 24 m and up, lifted 0.05 to 0.25 m, its seam 0.12 m', { lift: Object.freeze([0.05, 0.25]), seam: 0.12, thick: 0.08 }),
  hatch: part([1.2, PARTS.door.metres, 0.3], 'a person’s hatch, the table’s door'),
  ladder: part([0.5, 3, 0.2], 'a ladder, 3 m'),
  rail: part([0.04, 1.1, 0.04], 'a handrail 1.1 m high on 40 mm tubes'),
  navLight: part([0.4, 0.4, 0.4], 'a navigation light: its lamp 0.25 m in its housing'),
  flood: part([0.8, 0.5, 0.4], 'a floodlight’s head, on a post of its own height'),
  approachBar: part([5, 0.3, 0.3], 'an approach bar, a lamp at each end'),
  strobe: part([0.5, 0.5, 0.5], 'a strobe at a mast’s head'),
  truss: part([16, 4, 4], 'a truss 4 m square in section, a bay 16 m long: its chords 0.3 m, its braces 0.18 m', { chord: 0.3, brace: 0.18 }),
  tankSphere: part([12, 12, 12], 'a spherical tank of 12 m on its saddle'),
  tankCylinder: part([8, 24, 8], 'a tank 8 m across and 24 m long'),
  dish: part([6, 2, 6], 'a dish of 6 m'),
  dishBig: part([18, 6, 18], 'a dish of 18 m'),
  mast: part([1.2, 12, 1.2], 'a lattice mast 12 m: legs 0.12 m'),
  radiator: part([30, 12, 0.3], 'a radiator 12 by 30 m, panels 0.2 m thick'),
  solarWing: part([40, 0.2, 12], 'a solar wing 12 by 40 m'),
  small: part([0.5, 0.5, 0.5], 'a small thing: a valve, a junction box'),
  smallMid: part([2, 2, 2], 'a middling thing: a pump, an air unit'),
  smallBig: part([8, 8, 8], 'a machinery block'),
  container: part([2.4, 2.6, 6.1], 'a cargo container, twenty feet'),
  rack: part([5.6, 8.4, 12.8], 'a rack for twelve containers, 2 across, 3 high, 2 deep', { holds: 12, of: Object.freeze([2, 3, 2]) }),
  // (no chamfer on a built thing is wider than this, whatever the size of the box it rounds)
  edge: part([1.5, 1.5, 1.5], 'the widest chamfer'),
});

export const metre = (hull) => 1 / hull.scale;
