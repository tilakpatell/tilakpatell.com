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
      ],
    };
  return { sub: null, acts: tour };
}

// the keys, a place at a time, for the menu's Keys tab
export const KEY_ROWS = [
  { where: 'The gateway', rows: [['H', 'The hero’s entry, then Dickansh’s 16th at Granby Ct'], ['Enter', 'Through the portal to the island']] },
  { where: 'Anywhere', rows: [['Esc', 'Back out of where you are, then the menu'], ['← →', 'The tour: the stop before, the stop after'], ['Drag', 'Look round'], ['Scroll or pinch', 'Closer, or further off']] },
  { where: 'On foot', rows: [['E', 'Walk the island, or in at a station'], ['W S', 'Walk'], ['A D', 'Step aside'], ['← →', 'Turn (or Q and E)'], ['Shift', 'Run'], ['Space', 'Jump'], ['V', 'Your own eyes, or over the shoulder'], ['Click', 'Look round with the mouse; Esc gives it back']] },
  { where: 'The picture hall', rows: [['F', 'Sit down and get up; away from a seat, a handful of popcorn'], ['Tap', 'A handful of popcorn']] },
  { where: 'In a seat', rows: [['A D', 'A seat along'], ['W S', 'A row forward or back'], ['Drag', 'Turn your head'], ['F', 'Get up']] },
  { where: 'The net centre', rows: [['C', 'Use the computer'], ['Esc', 'Leave it']] },
];

// the menu's tabs (./WorldMenu.jsx)
export const MENU_TABS = [
  { id: 'places', label: 'Places' },
  { id: 'earned', label: 'Earned' },
  { id: 'keys', label: 'Keys' },
  { id: 'site', label: 'Site' },
];
