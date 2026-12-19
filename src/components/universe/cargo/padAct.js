// A controller's button for what E does (things/index.js's press: mine, salvage, survey, harvest…): X on
// a standard pad (games/pad.js's reading; A boosts and RT fires, controls.js's padAxes), taken on the
// press, not the hold, so one press is one act. Pure: the scene hands it the frame's reading.
//
// PAD_ACT: the button's name in the reading, and the cap the prompt shows while a pad is in use
// createPadAct(button = PAD_ACT.button) → { pressed(reading | null) → true on the frame the button goes down }

export const PAD_ACT = Object.freeze({ button: 'x', cap: 'X' });
// (View, which was a jettison, is the map everywhere now; a jettison is K held and a row of the menu: lib/input's table)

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
