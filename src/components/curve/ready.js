// Whether the Curve's world is up: the portal ride into it (the crossing's,
// jumps/) holds in its between-dimensions vortex while /curve loads behind
// it, and opens onto the Curve once this says so. pages/Curve.jsx marks it
// on the Curve's first drawn frame and clears it as the page goes. Pure, no
// React, so the ride and the page share it without importing each other.
//
// curveReady() → boolean; markCurveReady(on); onCurveReady(fn) → off (fn once, as it's ready, or at once if it is)

let ready = false;
const waiting = new Set();

export const curveReady = () => ready;

export function markCurveReady(on) {
  const was = ready;
  ready = Boolean(on);
  if (!ready || was) return;
  const now = [...waiting];
  waiting.clear();
  for (const fn of now) fn();
}

export function onCurveReady(fn) {
  if (ready) {
    fn();
    return () => {};
  }
  waiting.add(fn);
  return () => waiting.delete(fn);
}
