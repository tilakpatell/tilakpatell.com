// What the nav map's stage keeps clear round its names and its ship, out of
// NavChart.jsx so a test pins it (a merge once dropped the glyphs from it):
// the boxes the plane's writing goes round (paint.js's `clear`: no sector's
// name is written on one), each name drawn as wide as it shows, a generated
// planet's with its traits' glyphs on its line; and the ship's box, its ring
// or its hull where that's longer (seen from above at the system level, it
// reaches past its ring), which the chart's names keep off too (place.js's
// `avoid`). Pure.
//
// SHIP_RING: the ring round the ship, in px (NavChart.jsx draws it)
// glyphsOf(mark) → its tags' glyphs, '' with none
// nameText(mark) → the words its name shows: its name, then its glyphs
// shipReach(scale) → how far each way the ship's box reaches, in px, with
//   its hull drawn at `scale` (shipShapes.js's HULL_REACH)
// clearOf(placed, ship, { measure, width, height }) → [{ x0, y0, x1, y1 }]: the
//   name of each placed mark that has one, a side and isn't under another,
//   width(mark) wide where the chart gives it (a name set in its class's
//   type, names.js), measure(nameText) otherwise, then the ship's ({ x, y,
//   r }), when there is one

import { TAG_GLYPHS } from '../places/genMarks';
import { HULL_REACH } from './shipShapes';

export const SHIP_RING = 30;

export const glyphsOf = (mark) => (mark.tags?.length ? mark.tags.map((t) => TAG_GLYPHS[t] ?? '').join('') : '');
export const nameText = (mark) => (glyphsOf(mark) ? `${mark.name} ${glyphsOf(mark)}` : (mark.name ?? ''));
export const shipReach = (scale) => Math.max(SHIP_RING, HULL_REACH * scale);

export function clearOf(placed, ship, { measure, width = null, height }) {
  const wide = (mark, p) => (width ? width(mark, p) : measure(nameText(mark)));
  const out = placed.filter((p) => p.mark.name && p.side !== null && !p.under).map((p) => ({ x0: p.x + p.dx, y0: p.y + p.dy, x1: p.x + p.dx + wide(p.mark, p), y1: p.y + p.dy + height }));
  if (ship) out.push({ x0: ship.x - ship.r, y0: ship.y - ship.r, x1: ship.x + ship.r, y1: ship.y + ship.r });
  return out;
}
