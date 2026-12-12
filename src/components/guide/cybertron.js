// Cybertron's world, its keys: written once, here, and read by the guide's
// /cybertron page (./pages.js), the world's basics (tour/briefs.js) and the
// start card the world opens with (cybertron/game/GameWorld.jsx), so the
// three never say different things. A file of its own, not a const in
// ./pages.js, so the world's chunk doesn't carry the whole guide to draw
// nine rows. Rows as the guide writes them ([keys, what they do], ./keys.js).

import { VIEW_ROW } from '../../lib/viewMode';

export const CYBERTRON_KEYS = [
  ['W A S D', 'Walk or drive'],
  ['Mouse', 'Look and aim'],
  ['Click / F', 'Fire'],
  ['Q', 'Transform'],
  ['Shift', 'Run or boost'],
  ['Space', 'Jump'],
  ['E', 'Talk, use bridges'],
  VIEW_ROW,
  ['M', 'Missions'],
  ['Esc', 'Let go'],
];

// …and a tablet's, by touch (the buttons' own words)
export const CYBERTRON_TOUCH = [
  ['Stick', 'Walk or drive'],
  ['Drag', 'Look round (right of the screen)'],
  ['Fire', 'Hold to fire'],
  ['Transform', 'Transform'],
  ['Jump', 'Jump'],
  ['Use', 'Talk, use bridges'],
  ['Run / Boost', 'Hold to run, or to boost as the truck'],
  ['Map', 'Tap it for the missions'],
  ['Menu', 'View: over the shoulder, or through his eyes'],
  ['Leave', 'Let go, and give the page back'],
];

// …and a controller's, as a line of the guide's tips (games/pad.js reads the
// standard layout)
export const CYBERTRON_PAD = 'In the world: the left stick walks or drives and the right looks; RT fires, Y transforms, LB runs or boosts, A jumps, X talks and takes a bridge. D-pad up changes the view, left and right zoom, Start opens missions, and B releases the controls.';

// the rows for these keys, in this order (a brief's few, from the one list)
export const cybertronRows = (keys, rows = CYBERTRON_KEYS) => keys.map((k) => rows.find(([key]) => key === k)).filter(Boolean);
