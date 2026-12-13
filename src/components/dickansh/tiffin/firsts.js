// The first time at each station: one line under the step to do now saying
// how the hands start there, so a first day is learnt from the step line
// alone, without the design (./hud/Station.jsx). Shown until the station's
// first step is done once, then never again (the HUD remembers which
// stations you've done that at: `tp-dickansh-tiffin-seen`).
//
// HOW[kind] — the line; howTo(kind, guide, seen) → the line or null;
// seenAfter(seen, kind, guide) → `seen`, with `kind` once its first step is
// done (the same list when nothing changes).

export const HOW = {
  tawa: 'Drag a ladle over the tawa and hold it there to pour',
  steamer: 'Drag the ladle over a mould and hold it there to fill',
  fryer: 'Drag a piece off the board and let go over the oil',
  stove: 'Drag from a pan and let go over the pot, in the ticket’s order',
  coffee: 'Drag the jug over the tumbler and hold it there to pour',
  plating: 'Drag a ticket from the line down into the slot',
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
