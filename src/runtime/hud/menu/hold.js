// The hold (the game UI's design, §4.7): what cannot be undone is confirmed by a hold of 0.6 s while the cap's own
// outline closes in the accent (A28); let go early and nothing happened. Pure: a hold is a frozen value, stepped by the time it is given.
//
//   hold() → the hold at rest;  press(h, now) → held from now;  step(h, now) → { at, share, fired, now }
//     share: 0 to 1, the outline's close; fired: it has fired; now: this step is the one that fired (once)
//   release(h) → at rest again, whatever had happened

export const HOLD_MS = 600;

const REST = Object.freeze({ at: null, share: 0, fired: false, now: false });

export const hold = () => REST;
export const press = (h, now) => (h.at == null ? Object.freeze({ ...REST, at: now }) : h);
export const release = () => REST;

export function step(h, now) {
  if (h.at == null) return h;
  const share = Math.min(1, Math.max(0, (now - h.at) / HOLD_MS));
  const fired = share >= 1;
  return Object.freeze({ at: h.at, share, fired, now: fired && !h.fired });
}
