// Finding a place once nothing far is drawn bigger than it is: the marks on
// the glass that stand where a body's own disc used to be lifted to. The
// owner, 2026-12-14: “I dont like how we can see our custom planets in the
// distance too. It looks so bad”; a far world is a point now, or nothing, so
// what a pilot is going to is found by a mark that is plainly interface, a
// bracket with its name and how far, never a disc that is not there.
//
// Pure rules. The tags draw them (places/placeTags.js), the places choose who
// gets one (places/scenePlaces.js), the setting is controls.js's `markers`.
//
// MARKERS → the three modes, in the order one key steps them: 'route' (the
//   default: only what is picked, aimed at, flown to or jumped to), 'all'
//   (every place the sky would name), 'off' (none)
// nextMarkers(mode) → the mode after it, round again; MARKER_LABEL, MARKER_HINT → the words for each
// BRACKET → { whole, gone, least, pad }: a bracket is whole while its body is under `whole` pixels across,
//   gone by `gone` (the body is plain to see by then), never drawn tighter than `least` across, `pad` clear of the body
// TICK → { px, under, faint }: a tick of `px` pixels at a target's true spot, while its body is under `under`
//   pixels across and its light's peak under `faint` (lib/space/apparent.js's, where the caller has it)
// markOf({ mode, route, across, peak }) → { bracket: 0 … 1 (how much of it shows), size (px across), tick: bool }
//   route: the place is on the route (picked, aimed at, going to); across: its body's width on the screen in
//   pixels, or null where the caller cannot say (then the bracket never fades and there is no tick)
// markersNow() → the mode the visitor has chosen, as the page last told it (setMarkersNow, called by
//   useControls.js as the settings are read and on every change): what the places read each frame where
//   the scene hands them no setting of its own, so the choice is live without a read of storage
// sunName(name, worlds) → a sun's name with the worlds that go round it: 'Vesper · Middle-earth'

export const MARKERS = Object.freeze(['route', 'all', 'off']);
export const MARKER_LABEL = Object.freeze({ route: 'Route', all: 'All', off: 'Off' });
export const MARKER_HINT = Object.freeze({
  route: 'A bracket on where you are going',
  all: 'A bracket on every place the sky names',
  off: 'No brackets and no names in the sky',
});
export const nextMarkers = (mode) => MARKERS[(Math.max(0, MARKERS.indexOf(mode)) + 1) % MARKERS.length];

export const BRACKET = Object.freeze({ whole: 24, gone: 36, least: 22, pad: 6 });
export const TICK = Object.freeze({ px: 3, under: 0.68, faint: 0.05 });

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const NONE = Object.freeze({ bracket: 0, size: BRACKET.least, tick: false });

export function markOf({ mode = 'route', route = false, across = null, peak = 0 } = {}) {
  if (mode === 'off' || (mode !== 'all' && !route)) return NONE;
  const known = Number.isFinite(across);
  const wide = known ? Math.max(0, across) : 0;
  return {
    bracket: known ? 1 - smooth(BRACKET.whole, BRACKET.gone, wide) : 1,
    size: Math.max(BRACKET.least, wide + 2 * BRACKET.pad),
    tick: known && route && wide < TICK.under && !(peak >= TICK.faint),
  };
}

let now = 'route';
export const markersNow = () => now;
export const setMarkersNow = (mode) => {
  now = MARKERS.includes(mode) ? mode : 'route';
};

export const sunName = (name, worlds = []) => (worlds.length ? `${name} · ${worlds.join(', ')}` : name);
