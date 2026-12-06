// A controller's button for what E does (things/index.js's press: mine, salvage, survey, harvest…): X on
// a standard pad (games/pad.js's reading; A boosts and RT fires, controls.js's padAxes), taken on the
// press, not the hold, so one press is one act. Pure: the scene hands it the frame's reading.
//
// PAD_ACT: the button's name in the reading, and the cap the prompt shows while a pad is in use
// PAD_DUMP: the button for a jettison (cargo/jettison.js), and its cap
// createPadAct(button = PAD_ACT.button) → { pressed(reading | null) → true on the frame the button goes down }

export const PAD_ACT = Object.freeze({ button: 'x', cap: 'X' });
// (and Back/View for a jettison: lane F1's assignment of the pad's buttons, its #1676)
export const PAD_DUMP = Object.freeze({ button: 'back', cap: 'View' });

export function createPadAct(button = PAD_ACT.button) {
  let was = false;
  return {
    pressed(pad) {
      const down = Boolean(pad?.[button]);
      const edge = down && !was;
      was = down;
      return edge;
    },
  };
}
