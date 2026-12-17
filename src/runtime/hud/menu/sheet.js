// A sheet at a side (the game UI's design, §3.4, §5, A24): one at a time, a newer one replacing the one up; at the
// right unless the thing it is about is there; 420 u to 560 u wide and never more than a third of the screen (§3.11):
// where the two cannot both hold (a tablet on its side, 1180 px: a third is 393), the third wins. Pure.
//
//   openSheet(up, asked) → the sheet up after asking (null shuts it)
//   sideOf({ about }) → 'right', or 'left' when the thing it is about stands in the right half (about: a share of the width)
//   SHEET_W: { min, max };  sheetWidth(width, u = 1) → the sheet's width in u for a screen `width` px wide

export const SHEET_W = Object.freeze({ min: 420, max: 560 });

export const openSheet = (up, asked) => asked ?? null;

export const sideOf = ({ about = null } = {}) => (about != null && about > 0.5 ? 'left' : 'right');

export const sheetWidth = (width, u = 1) => Math.min(SHEET_W.max, Math.floor(width / u / 3));
