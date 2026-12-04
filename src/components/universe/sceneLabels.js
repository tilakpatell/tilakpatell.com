import { placeLabels } from './chartLabels';

// Lead with the side away from the sun for stations. In flight, put a name
// below its destination first so it doesn't cross the direction of travel.
const FLIGHT_SIDES = ['down', 'up', 'right', 'left', 'downright', 'downleft', 'upright', 'upleft'];
const RING_SIDES = {
  right: ['right', 'downright', 'upright', 'down', 'up', 'left', 'downleft', 'upleft'],
  left: ['left', 'downleft', 'upleft', 'down', 'up', 'right', 'downright', 'upright'],
  down: ['down', 'downright', 'downleft', 'right', 'left', 'up', 'upright', 'upleft'],
  up: ['up', 'upright', 'upleft', 'right', 'left', 'down', 'downright', 'downleft'],
};

function sidesFor(item, sun) {
  if (!sun || !item.station) return FLIGHT_SIDES;
  const x = item.x - sun.x;
  const y = item.y - sun.y;
  return RING_SIDES[Math.abs(x) >= Math.abs(y) ? (x >= 0 ? 'right' : 'left') : (y >= 0 ? 'down' : 'up')];
}

export function layoutSceneLabels(items, { rect, signs = [], sun = null, previous }) {
  const inset = 8;
  const box = { x0: rect.x + inset, y0: rect.y + inset, x1: rect.x + rect.w - inset, y1: rect.y + rect.h - inset };
  const ordered = items.filter((item) => item.label).sort((a, b) => b.priority - a.priority);
  const labels = ordered.map((item) => {
    const sides = sidesFor(item, sun);
    // Let the ring spread back out after the opening camera move or a resize.
    const side = sun && item.station ? null : previous?.get(item.id);
    return side ? { ...item, sides: [side, ...sides.filter((value) => value !== side)] } : { ...item, sides };
  });
  // Unnamed bodies still take up space, as does the sun in the overview.
  for (const item of items) if (!item.label) labels.push(item);
  if (sun) labels.push({ id: 'sun', x: sun.x, y: sun.y, r: sun.r, w: 0, h: 0, label: false });
  return placeLabels(labels, { box, obstacles: signs, gap: 6, room: 4 });
}
