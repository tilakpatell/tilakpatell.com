// A hold that the visitor may make a toggle (the hands' design: boost and the
// sight): as a hold it is on while the hand is down; as a toggle each press
// turns it on or off, however long it is held. Pure, a frame or an event at a
// time.
//
//   createHoldToggle() → { step(down, toggle) → on, press() (a key's press as its event comes, so a tap
//     between two frames on a slow page is not lost), off() (let go: a seat left, the window lost) }

export function createHoldToggle() {
  let on = false;
  let was = false;
  let mode = false;
  let pressed = false;
  return {
    step(down, toggle) {
      const d = Boolean(down);
      if (Boolean(toggle) !== mode) {
        mode = Boolean(toggle);
        on = false;
      }
      if (!mode) on = d;
      else if ((d && !was) || (pressed && !was)) on = !on;
      // (a press already counted as it went down is not counted again as the frame sees it down)
      was = d || (pressed && was);
      pressed = false;
      return on;
    },
    press() {
      pressed = true;
    },
    off() {
      on = false;
    },
  };
}
