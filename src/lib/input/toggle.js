// A hold that the visitor may make a toggle (the hands' design: boost and the
// sight): as a hold it is on while the hand is down; as a toggle each press
// turns it on or off, however long it is held. Pure, a frame or an event at a
// time.
//
//   createHoldToggle() → { step(down, toggle) → on, off() (let go: a seat left, the window lost) }

export function createHoldToggle() {
  let on = false;
  let was = false;
  let mode = false;
  return {
    step(down, toggle) {
      const d = Boolean(down);
      if (Boolean(toggle) !== mode) {
        mode = Boolean(toggle);
        on = false;
      }
      if (!mode) on = d;
      else if (d && !was) on = !on;
      was = d;
      return on;
    },
    off() {
      on = false;
    },
  };
}
