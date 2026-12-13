// What the world's HUD says and what Esc does, wherever you are in it: the
// rules, apart from the drawing (./DickanshWorld.jsx draws them with the
// HUD kit's parts). Pure, tested.
//
// backOut(at) → what Esc backs out of first: 'sheet' (the computer, or any
//   sheet open over the world), 'stand' (a seat), 'step-out' (a floor, on
//   foot), 'island' (a place the camera's at), else 'menu': nothing left to
//   back out of, so it opens the menu, as the universe's Esc does
// actsFor(at) → { sub, acts }: the foot's line and its pills, the key first.
//   Each act is { id, k, verb, thing? }; `id` is what the page does for it
// `at`: { mode, focus, walking, afoot, offer, sat, sheet, touch }: the
//   scene's mode ('gate' | 'warp' | 'universe', or 'hero' | 'party' while the
//   party at Granby Ct has the screen, with its own overlay and keys:
//   ./HeroEntry.jsx), where the camera is (-1, an
//   exhibit's index, 'doc', 'friends' or a terrace's name), on foot or not
//   and on which floor ('island', or a terrace's name), the seat on offer
//   and the one sat in (their names), the sheet open
// wayTo(to, mode) → how the menu takes you somewhere from wherever you are:
//   { now } to go straight there, { first, then } to go through the portal
//   ('enter'), the gazebo ('through') or the party's gate ('party') first
//   and on to `then` when you've arrived, or null where there's no way
//   from here (crossing over, or the hero's entry under way). `to`: 'gate',
//   'island', 'doc', 'friends', a terrace's name, an exhibit's index,
//   'hero' (the entry), 'party', 'party:<place>' (one of PARTY_PLACES),
//   'party:walk' (on foot at the party), 'party:games' (the mela's games,
//   listed) or 'tiffin' (on foot at the Tiffin House's door)
// THINGS: the menu's To do, a place at a time: each row an achievement a
//   visitor can earn, and where it's earned (`to`, for wayTo)
// PARTY_PLACES: [[id, name, colour]] where the party's camera goes
//   (./PartyHud.jsx's rail and the menu's Places)

import { ACHIEVEMENTS } from './achievements';

export function backOut({ sheet = null, sat = null, walking = false, focus = -1, mode = 'gate' } = {}) {
  if (sheet) return 'sheet';
  if (mode !== 'universe') return 'menu';
  if (sat) return 'stand';
  if (walking) return 'step-out';
  if (focus !== -1) return 'island';
  return 'menu';
}

export const KEYS = {
  walk: 'W S walk · A D step aside · ← → turn · Shift runs · Space jumps · V your own eyes · click to look with the mouse',
  touch: 'Drag to look round. The red carpet leads to the stairs down.',
  sat: 'A D a seat along · W S a row over · drag to look round · V your own eyes',
  look: 'Drag to circle the island. Scroll to come closer.',
  gate: 'Drag to look round. Scroll to come closer.',
  // (a finger can't scroll the view: it pinches)
  lookTouch: 'Drag to circle the island. Pinch to come closer.',
  gateTouch: 'Drag to look round. Pinch to come closer.',
};

const PC = { id: 'pc', k: 'C', verb: 'Use', thing: 'the computer' };
const STATIONS = { towels: 'the towel area', talkies: 'the picture hall', net: 'the net centre' };

export function actsFor({ mode = 'gate', focus = -1, walking = false, afoot = walking ? 'talkies' : null, offer = null, sat = null, sheet = null, touch = false } = {}) {
  if (mode === 'warp' || mode === 'hero' || mode === 'party' || sheet) return { sub: null, acts: [] };
  if (mode === 'gate')
    return {
      sub: touch ? KEYS.gateTouch : KEYS.gate,
      acts: [
        { id: 'hero', k: 'H', verb: 'Hero entry', thing: 'Dickansh’s 16th' },
        { id: 'enter', k: 'Enter', verb: 'Step through', thing: 'the portal' },
      ],
    };
  if (sat) return { sub: touch ? `${sat}. Drag to look round.` : `${sat} · ${KEYS.sat}`, acts: [{ id: 'stand', k: 'F', verb: 'Get up' }] };
  if (walking) {
    const acts = offer ? [{ id: 'sit', k: 'F', verb: 'Sit down', thing: offer }] : [];
    // (the hall's own panel has its eyes; the computer is used from its own floor)
    if (afoot === 'net') acts.push(PC);
    if (afoot !== 'talkies') acts.push({ id: 'eyes', k: 'V', verb: 'Your own eyes' });
    const sub = !touch ? KEYS.walk : afoot === 'talkies' ? 'Drag to look. Tap for a handful of popcorn.' : KEYS.touch;
    return { sub, acts: [...acts, { id: 'step-out', k: 'Esc', verb: afoot === 'island' ? 'Step off' : 'Step out' }] };
  }
  const tour = [
    { id: 'prev', k: '←', verb: 'Back' },
    { id: 'next', k: '→', verb: 'Next' },
  ];
  if (STATIONS[focus]) return { sub: null, acts: [...(focus === 'net' ? [PC] : []), { id: 'walk', k: 'E', verb: 'Walk in', thing: STATIONS[focus] }, ...tour] };
  if (focus === -1)
    return {
      sub: touch ? KEYS.lookTouch : KEYS.look,
      acts: [
        { id: 'walk', k: 'E', verb: 'Walk', thing: 'the island' },
        { id: 'next', k: '→', verb: 'Start the tour' },
        { id: 'party', k: 'P', verb: 'The party', thing: 'at Granby Ct' },
      ],
    };
  return { sub: null, acts: tour };
}

// the keys, a place at a time, for the menu's Keys tab
export const KEY_ROWS = [
  { where: 'Controller, gate and island', rows: [['X / Square', 'Step through, walk, use the computer or take a seat when offered'], ['Left stick', 'Walk and turn'], ['Right stick', 'Look round while walking'], ['A / Cross', 'Jump while walking'], ['Y / Triangle', 'Hero entry at the gateway; your own eyes while walking'], ['D-pad down', 'The party from the island overview'], ['D-pad left / right', 'The tour; move a seat while seated'], ['D-pad up / down', 'Move a row while seated'], ['B / Circle', 'Back out'], ['Start / Options', 'The menu']] },
  { where: 'Controller, party', rows: [['X / Square or B / Circle', 'Skip the entry'], ['Left stick', 'Walk'], ['Right stick', 'Look around'], ['A / Cross', 'Jump'], ['X / Square', 'Walk or use what is nearby'], ['Y / Triangle', 'Your own eyes; manager action when offered'], ['D-pad up', 'Open party controls'], ['B / Circle', 'Back'], ['Start / Options', 'The menu']] },
  { where: 'The gateway', rows: [['H', 'The hero’s entry, then Dickansh’s 16th at Granby Ct'], ['Enter', 'Through the portal to the island']] },
  { where: 'The island', rows: [['P', 'Over to the party at Granby Ct']] },
  { where: 'Anywhere', rows: [['Esc', 'Back out of where you are, then the menu'], ['← →', 'The tour: the stop before, the stop after'], ['Drag', 'Look round'], ['Scroll or pinch', 'Closer, or further off']] },
  { where: 'On foot', rows: [['E', 'Walk the island, or in at a station'], ['W S', 'Walk'], ['A D', 'Step aside'], ['← →', 'Turn (or Q and E)'], ['Shift', 'Run'], ['Space', 'Jump'], ['V', 'Your own eyes, or over the shoulder'], ['Click', 'Look round with the mouse; Esc gives it back']] },
  { where: 'The picture hall', rows: [['F', 'Sit down and get up; away from a seat, a handful of popcorn'], ['Tap', 'A handful of popcorn']] },
  { where: 'In a seat', rows: [['A D', 'A seat along'], ['W S', 'A row forward or back'], ['Drag', 'Turn your head'], ['F', 'Get up']] },
  { where: 'The net centre', rows: [['C', 'Use the computer'], ['Esc', 'Leave it']] },
  { where: 'The Tiffin Room', rows: [['F', 'What’s in reach: sit, take the order, work a station'], ['1–9', 'A ticket off the line'], ['Drag', 'At a station, cook by hand'], ['Enter', 'Serve, at the plating table'], ['Backspace', 'Throw it away and start the station again'], ['Esc', 'Step away from the station']] },
  { where: 'Controller, a Tiffin Room station', rows: [['Left stick', 'Aim'], ['A / Cross', 'Hold and move'], ['LB / RB', 'The ticket before, the ticket after'], ['X / Square', 'Pick the ticket'], ['Y / Triangle', 'Serve, at the plating table'], ['View / Share', 'Start the station again'], ['B / Circle', 'Step away']] },
  { where: 'Granby Ct', rows: [['W S', 'On foot: walk'], ['A D', 'Step aside'], ['Shift', 'Run'], ['Space', 'Jump'], ['V', 'Your own eyes'], ['Esc', 'Put a card away, stop walking, then back to the gateway']] },
];

// the menu's tabs (./WorldMenu.jsx)
export const MENU_TABS = [
  { id: 'places', label: 'Places' },
  { id: 'trail', label: 'His trail' },
  { id: 'todo', label: 'To do' },
  { id: 'earned', label: 'Earned' },
  { id: 'keys', label: 'Keys' },
  { id: 'site', label: 'Site' },
];

// where the party's camera goes: the rail's Places and the menu's
export const PARTY_PLACES = [
  ['floor', 'The dance floor', '#ff4fa8'],
  ['stage', 'The stage', '#43d2ff'],
  ['pool', 'The pool', '#3fe0c8'],
  ['food', 'The food stalls', '#ffb347'],
  ['romance', 'The proposal', '#ff5a7a'],
  ['rain', 'The rain corner', '#7aa8ff'],
  ['balcony', 'The balcony', '#ffd23a'],
  ['house', 'The house', '#f4e7cf'],
  ['gazebo', 'The gazebo', '#ff8a3a'],
  ['gate', 'The gate', '#8dff7a'],
  ['mela', 'The mela', '#ff7ad0'],
];

const ISLAND = new Set(['island', 'doc', 'friends', ...Object.keys(STATIONS)]);
const PARTY = (to) => to === 'party' || to === 'tiffin' || (typeof to === 'string' && to.startsWith('party:'));

export function wayTo(to, mode = 'gate') {
  if (mode === 'warp' || mode === 'hero') return null;
  if (to === 'gate') return mode === 'gate' ? null : { now: 'gate' };
  if (to === 'hero') return { now: 'hero' };
  if (PARTY(to)) return mode === 'party' ? { now: to } : { first: 'party', then: to };
  if (typeof to === 'number' || ISLAND.has(to)) return mode === 'universe' ? { now: to } : { first: mode === 'party' ? 'through' : 'enter', then: to };
  return null;
}

// the To do: every achievement a visitor can earn, by where it's earned, and the way there
const ROWS = [
  ['The gateway', [['entry', 'hero'], ['universe', 'island']]],
  ['The island', [['tour', 0], ['doc', 'doc'], ['towels', 'towels'], ['friends', 'friends']]],
  ['The picture hall', [['talkies', 'talkies'], ['seat', 'talkies'], ['party', 'talkies']]],
  ['The net centre', [['pc', 'net'], ['crash', 'net']]],
  ['Granby Ct', [['granby', 'party'], ['afoot', 'party:walk'], ['rounds', 'party'], ['mass', 'party:floor'], ['mela', 'party:mela']]],
  ['The mela’s games', [['games', 'party:games'], ['metre', 'party:games'], ['meter', 'party:games']]],
  ['The Tiffin Room', [['tiffin', 'tiffin'], ['cook', 'tiffin'], ['dosa', 'tiffin'], ['usual', 'tiffin'], ['streak', 'tiffin'], ['owner', 'tiffin']]],
  ['His trail', [['trail', 'friends']]],
];
const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const THINGS = ROWS.map(([where, rows]) => ({ where, rows: rows.map(([id, to]) => ({ id, to, name: BY_ID.get(id).name, how: BY_ID.get(id).how })) }));

// where your feet are at the party, as the walk names it (./partywalk.js
// placeOf), as one of PARTY_PLACES, or null where it's none of them
const NAMED = {
  'The dance floor': 'floor',
  'The stage': 'stage',
  'The pool': 'pool',
  'The food stalls': 'food',
  'The gazebo': 'gazebo',
  'The balcony': 'balcony',
  'The red carpet': 'gate',
  'Granby Ct': 'gate',
  'The mela': 'mela',
  'The giant wheel': 'mela',
  'The merry-go-round': 'mela',
};
const ROOMS = ['The house', 'The porch', 'The foyer', 'The living hall', 'The reading nook', 'The dining room', 'The sweets room', 'The kitchen', 'The gallery', 'The landing'];
export const placeIdOf = (name) => NAMED[name] ?? (ROOMS.includes(name) ? 'house' : null);
