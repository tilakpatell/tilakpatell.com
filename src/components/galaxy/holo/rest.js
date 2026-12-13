// The holotable at rest (./holoScene.js): an open map that nothing moves still beats (the contested sectors, the war’s
// marks), and that beat reads the same at 30 frames a second as at the display’s 60 or 120, so a still map is drawn
// through the post chain at 30 and a moving one at every frame. Its labels, the page’s buttons, are given each frame
// where their systems are; a label is written only where that differs from what it was last given, so a still map
// costs the page no style recalculation. Pure, tested beside.
//
//   createRest(hz = REST_HZ) → due(now, moved) → whether this frame is drawn: always when `moved` (the first moving
//     frame draws, and its labels with it), else when 1/hz has gone since the last drawn, less SLACK
//   writeLabel(el, next, was) → whether anything was written: next = { tf, off, tag, quiet, place, hang }, the label’s
//     transform and flags; `was` what it was given last (undefined: everything written)

export const REST_HZ = 30;
// (ms: a 60 Hz display’s frames come 16 to 17 ms apart, so the second after a drawn one is due at 30 a second and
// not the third; a 120 Hz display’s fourth, a 144 Hz’s fifth)
export const SLACK = 4;

export function createRest(hz = REST_HZ) {
  const gap = 1000 / hz - SLACK;
  let last = null;
  return (now, moved) => {
    if (!moved && last !== null && now - last < gap && now >= last) return false;
    last = now;
    return true;
  };
}

export function writeLabel(el, next, was) {
  if (was && next.tf === was.tf && next.off === was.off && next.tag === was.tag && next.quiet === was.quiet && next.place === was.place && next.hang === was.hang) return false;
  if (next.tf !== was?.tf) el.style.transform = next.tf;
  if (next.off !== was?.off) el.toggleAttribute('data-off', next.off);
  if (next.tag !== was?.tag) el.toggleAttribute('data-tag', next.tag);
  if (next.quiet !== was?.quiet) el.toggleAttribute('data-quiet', next.quiet);
  if (next.place !== was?.place) el.dataset.place = next.place;
  if (next.hang !== was?.hang) {
    if (next.hang) el.dataset.hang = next.hang;
    else delete el.dataset.hang;
  }
  return true;
}
