// Where who's talking stands on the screen, for a page that hangs the line's
// bubble over them (SurfaceView's `talkAt`, a ref the scene writes each
// frame; off unless a page gives one). Pure, tested.
//
//   spotOf(ndc, w, h) → { x, y } in the canvas's pixels, or null when the
//     point is behind the camera or off the screen (`ndc`: the speaker's
//     head as three's project() leaves it, -1…1 across, up and in)
//   talkFor(text) → seconds a line stays up: as a page's bubble keeps it

export const EDGE = 1.05; // (a little past the frame's edge still counts: a bubble half on is better than one that jumps)
export const spotOf = (ndc, w, h) => {
  if (!ndc || !(ndc.z < 1) || Math.abs(ndc.x) > EDGE || Math.abs(ndc.y) > EDGE) return null;
  return { x: ((ndc.x + 1) / 2) * w, y: ((1 - ndc.y) / 2) * h };
};
export const talkFor = (text) => 3.5 + String(text ?? '').length * 0.045;
