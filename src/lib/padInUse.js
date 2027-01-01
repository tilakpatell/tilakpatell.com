// Whether a controller is what's flying the ship (the universe map's scene
// says so as a pad's used and as a key is pressed again: its `padSeen`), for
// the help and the HUD to name its buttons rather than the keys. Pure: a
// value and its listeners; a component reads it with useSyncExternalStore.
//
//   padInUse() → boolean; setPadInUse(on); onPadInUse(fn) → off()
//   PAD_CAPS: what each of the ship's controls is called on a standard pad (View is the map
//   everywhere; the jettison has no button, it is held K and a row of the menu: #3001, 7801163956)
//   (universe/controls.js's padAxes and PAD_PRESSES say what each does)

import { subscribeSet } from './storeBus';

export const PAD_CAPS = Object.freeze({ throttle: 'LS', nose: 'RS', boost: 'A', fire: 'RT', brake: 'LT', act: 'X', prevTarget: 'LB', nextTarget: 'RB', weapon: 'Y', power: 'B', jump: '↑', scan: '↓', seat: '←', map: 'View', menu: 'Start', home: '↓', cell: 'L3', pack: 'R3' });

let on = false;
const listeners = new Set();

export const padInUse = () => on;
export function setPadInUse(next) {
  const v = Boolean(next);
  if (v === on) return;
  on = v;
  for (const fn of listeners) fn(on);
}
export const onPadInUse = (fn) => subscribeSet(listeners, fn);
