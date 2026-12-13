// The first time at each station: one line under the step to do now saying
// how the hands start there, so a first day is learnt from the step line
// alone, without the design (./hud/Station.jsx). Shown until the station's
// first step is done once, then never again (the HUD remembers which
// stations you've done that at: `tp-dickansh-tiffin-seen`).
//
// HOW[kind] — the line; howTo(kind, guide, seen) → the line or null;
// seenAfter(seen, kind, guide) → `seen`, with `kind` once its first step is
// done (the same list when nothing changes).

// (each short enough to stand whole under the step on the narrowest work strip)
export const HOW = {
  tawa: 'Hold a ladle over the tawa to pour',
  steamer: 'Hold the ladle over a mould to fill it',
  fryer: 'Drag a piece off the board into the oil',
  stove: 'Drag from a pan, let go over the pot',
  coffee: 'Hold the jug over the tumbler to pour',
  plating: 'Drag a ticket from the line to the slot',
};

const list = (seen) => (Array.isArray(seen) ? seen : []);
const started = (guide) => Boolean(guide?.done?.[0]);

export function howTo(kind, guide, seen) {
  if (!guide || !HOW[kind] || started(guide) || list(seen).includes(kind)) return null;
  return HOW[kind];
}

export function seenAfter(seen, kind, guide) {
  const had = list(seen);
  if (!started(guide) || had.includes(kind)) return Array.isArray(seen) ? seen : had;
  return [...had, kind];
}
