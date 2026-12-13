// The game screen's rules (spec 2026-10-18-avengers-hq-fix-and-hub-design,
// §5): each game's own 3D choice, what its switch says, its touch help, the
// way on and the score on the results card. No React, and no storage of its
// own: the caller passes a store, or the browser's is taken when there is one.

// the useStage ids, which the best keys tp-hq-<id>-best already use
export const GAMES = ['repulsor', 'lawn', 'ricochet', 'trickshot', 'widow', 'smash', 'thwip', 'tesseract'];

// Each mission uses the same actions and key-release semantics as its keyboard.
const directions = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };
const play = { ...directions, a: ' ', rt: ' ', start: 'Pause', back: 'Escape' };
export const GAME_PAD = {
  repulsor: { ...play, x: 'e' },
  lawn: { ...play, x: 'e' },
  ricochet: { ...play, x: 'r', lt: 'Shift' },
  trickshot: { ...play, x: 'e', y: 'f', b: 'x', lt: 'Shift' },
  widow: { ...play, x: 'e', y: 'h', b: 'Escape', rb: 'r' },
  smash: { ...play, a: 'ArrowUp', x: ' ' },
  thwip: play,
  tesseract: { ...play, x: 'r' },
};

export const PAD_HELP = {
  repulsor: 'Strafe with the D-pad or left stick. Hold RT/R2 to aim and fire. X/Square fires a charged unibeam.',
  lawn: 'Hold A/Cross and steer to lift the hammer. In the fight, A/Cross throws or recalls it and X/Square calls lightning.',
  ricochet: 'Aim left or right with the D-pad or left stick. Hold LT/L2 for fine aim. A/Cross throws the shield and X/Square restarts the room.',
  trickshot: 'Aim with the D-pad or left stick. Hold RT/R2 to draw and release to shoot. X/Square selects a trick arrow, Y/Triangle changes the draw and B/Circle lets the string down.',
  widow: 'The D-pad or left stick moves one tile. A/Cross waits. X/Square readies a bite, then choose a direction. RB/R1 restarts the level.',
  smash: 'Steer left or right with the D-pad or left stick. A/Cross leaps and RT/R2 smashes.',
  thwip: 'Hold RT/R2 to attach a web and release to fly. Steer with the D-pad or left stick and press up to reel in.',
  tesseract: 'Lean left or right with the D-pad or left stick. Hold RT/R2 for thrust. X/Square restarts the leg.',
};

// the game behind each door, in the compound's order (rules.js PLACES)
export const GAME_AT = { stark: 'repulsor', thor: 'lawn', cap: 'ricochet', hawkeye: 'trickshot', widow: 'widow', banner: 'smash', spidey: 'thwip', vault: 'tesseract' };

// ── a game's own 3D: JSON "on" or "off" in its key, no key for auto ──

export const local3DKey = (game) => `tp-hq-3d-${game}`;

const browserStore = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function readLocal3D(game, store = browserStore()) {
  try {
    const v = JSON.parse(store?.getItem(local3DKey(game)) ?? 'null');
    return v === 'on' || v === 'off' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function writeLocal3D(game, mode, store = browserStore()) {
  try {
    if (mode === 'on' || mode === 'off') store?.setItem(local3DKey(game), JSON.stringify(mode));
    else store?.removeItem(local3DKey(game));
  } catch {
    // a private window or a full store: the choice lasts for this visit only
  }
}

// The game's own choice first; the site's 3D only on auto.
export const resolveLocal3D = (local, { on, can, held }) => (local === 'auto' ? Boolean(on) : local === 'on' && Boolean(can) && !held);

// ── the switch in the bar, or the note under it ──

// HQFrame.jsx's lines for a 3D that stopped, verbatim
const STOPPED = {
  failed: '3D couldn’t start here, so here is the simple version.',
  slow: 'This device was struggling with 3D, so here is the simple version.',
  lost: 'The graphics chip reset, so here is the simple version.',
};

export function switchFor({ can, on, status, flat = false, stone = true }) {
  const why = stone ? 'The stone here is won in the 3D game.' : 'This game is played in 3D.';
  if (!can) return { bar: null, note: flat ? null : { text: why, action: null } };
  if (!on) return flat ? { bar: { label: 'Play in 3D', next: 'on' }, note: null } : { bar: null, note: { text: why, action: { label: 'Try 3D', next: 'on' } } };
  // (a game with a 2D view of its own falls back to it, and says so)
  if (STOPPED[status]) return { bar: null, note: { text: flat ? STOPPED[status].replace('the simple version', 'the 2D version') : STOPPED[status], action: { label: 'Try 3D again', next: 'retry' } } };
  return { bar: flat ? { label: 'Play in 2D', next: 'off' } : { label: '3D game: on', pressed: true, next: 'off' }, note: null };
}

// ── touch help: a few rows a game, each an icon and a line ──

export const TOUCH_ICONS = ['tap', 'hold', 'drag', 'swipe', 'button'];

export const TOUCH_HELP = {
  repulsor: [
    { icon: 'hold', text: 'Touch and hold to aim and fire' },
    { icon: 'button', text: 'The arrows strafe; Beam fires the unibeam once it’s charged' },
  ],
  lawn: [
    { icon: 'drag', text: 'To lift the hammer, hold and slide to keep the needle in the green' },
    { icon: 'tap', text: 'Tap to throw the hammer, and again to call it back' },
    { icon: 'button', text: 'The arrows walk; the bolt brings down lightning' },
  ],
  ricochet: [
    { icon: 'drag', text: 'Drag to aim the shield' },
    { icon: 'button', text: 'Throw throws it; ↺ starts the room again' },
  ],
  trickshot: [
    { icon: 'hold', text: 'Press to draw, drag to aim, lift to loose' },
    { icon: 'button', text: 'Full or Half sets the draw; Trick nocks a trick arrow' },
  ],
  widow: [
    { icon: 'tap', text: 'Tap a tile to step towards it, or a guard to bite him' },
    { icon: 'button', text: 'Or use the pad: the middle button waits a turn' },
  ],
  smash: [
    { icon: 'swipe', text: 'Swipe sideways to change lanes, and up to leap' },
    { icon: 'tap', text: 'Tap to smash' },
  ],
  thwip: [
    { icon: 'hold', text: 'Hold anywhere to swing, and let go to fly' },
    { icon: 'drag', text: 'Hold on the left or right of the screen to steer' },
  ],
  'widow-flat': [
    { icon: 'tap', text: 'Tap a tile next to her to see the step, then tap it again to take it' },
    { icon: 'tap', text: 'Tap her own tile twice to wait a turn' },
    { icon: 'button', text: 'Bite, then a guard’s tile, uses the Widow’s Bite' },
  ],
  'ricochet-flat': [
    { icon: 'drag', text: 'Press anywhere in the room to aim there, slide to adjust and lift to throw' },
    { icon: 'tap', text: 'Let go back on Cap to keep the shield' },
    { icon: 'button', text: 'The ↺ button starts the room again' },
  ],
  tesseract: [
    { icon: 'button', text: 'Hold Thrust, and the lean buttons' },
    { icon: 'hold', text: 'Or hold a finger on the view: the jet leans towards it' },
  ],
};

// ── the way on, the score and the stone ──

// The next stone not yet won, never the building just played (so a loss there
// never points back at it) and never the gate, which has no stone.
export function nextFor(prog, here, linkOf) {
  const p = prog?.places?.find((q) => q.stone && !q.done && q.id !== here);
  const to = p ? linkOf(p.id) : null;
  return to ? { id: p.id, label: p.name, to } : null;
}

export const fmt = (n) => Math.round(n).toLocaleString('en-US');

export function scoreLine({ score, best = 0, newBest = false, format = fmt }) {
  if (score == null) return null;
  return { big: format(score), small: newBest ? 'a new best' : best > 0 ? `best ${format(best)}` : 'points' };
}

export const stoneWords = (name, half = null) => (half ? `${half} half of the ${name} is yours.` : `The ${name} is yours.`);

// A game starts only on a stage that has drawn (the runtime reports 'on'
// only after its first frame), so a run never begins on a dark screen.
export const startable = (status) => status === 'on';

// Pause a game when its tab is hidden; the call returned stops listening.
export function watchHidden(doc, onHide) {
  if (!doc?.addEventListener) return () => {};
  const on = () => {
    if (doc.hidden) onHide();
  };
  doc.addEventListener('visibilitychange', on);
  return () => doc.removeEventListener('visibilitychange', on);
}
