// The uncharted systems on the galaxy map (wilds.js's: the official map's thousands and the seeded ones; HoloMap.jsx
// and WildDots.jsx draw them): each a small dim dot in its main star's colour, a size under the charted worlds',
// drawn as one SVG path a colour a few grid squares (zero-length strokes with round caps, one dot each), not
// thousands of elements, nor one path the whole disc wide (a path a block, so a tile of the map is drawn with the dots
// on it alone).
// Unnamed on the whole galaxy; zoomed in, a few in each grid square on the view (the official map's first) are named
// where labelPlace.js finds them room once every other name is down (`optional`), more the closer you are; the one
// picked and where you are are named as a film's world is. A press on the map finds the nearest to it. Pure, tested.
//
// WILD_NAMES_AT: screen px a grid square must have before their names come in (and WILD_NEAR_AT, before their dots grow)
// wildPaths() → [{ key, color, d }] the dots, one path a colour a block of BLOCK squares (made the first time it's asked)
// everySystem() → the films' worlds, the charted and the uncharted, in that order (the find's, and the pick the map opens with)
// mapAt(view, boxPx, [x, y]) → the map point under a point in the box (px from its top left)
// wildItems(view, boxPx, { pick, current }) → labelPlace.js items for the uncharted systems to name on the view
// wildAt(view, boxPx, [x, y], within) → the id of the uncharted system nearest a point in the box, within `within` px, or null
// wildHands({ box, view, hover, onChoose, onHover }) → the stage's onClick, onPointerMove and onPointerLeave: a press
//   near an uncharted dot picks it (HoloMap.jsx's choose), the mouse near one hovers it; a system's own button keeps its own

import { SYSTEMS } from './systems';
import { allWilds, isWild, wildById, wildsIn, wildsNear } from './wilds';
import { FRAME, toBox } from './mapView';
import { estimateWidth } from './labelPlace';

export const WILD_NAMES_AT = 56;
export const WILD_NEAR_AT = 60;
const PER_SQUARE = 40; // (screen px a square has for each name tried in it: one at WILD_NAMES_AT, up to MOST)
const MOST = 4;
const NAME_PX = 12; // (a name's letters, galaxy.css's 0.7 rem and a little over: they're guessed, not measured)
const NAME_H = 16;
const YOU_PX = 32; // (the YOU tag, as HoloMap.jsx's)
const BLOCK = 3;
export const WILD_DOT = 2; // (a dot's radius, px, as labelPlace.js has it: the drawn one's a little under)
const PICK_PX = 10; // (how near a press must be, px: a mouse's, and a finger's)
const TAP_PX = 18;

let paths = null;
export function wildPaths() {
  if (paths) return paths;
  const by = new Map();
  for (const s of allWilds()) {
    const key = `${s.accent} ${Math.floor(s.pos[0] / BLOCK)},${Math.floor(s.pos[1] / BLOCK)}`;
    if (!by.has(key)) by.set(key, { key, color: s.accent, d: [] });
    by.get(key).d.push(`M${s.pos[0]} ${s.pos[1]}h0`);
  }
  paths = [...by.values()].map((p) => ({ ...p, d: p.d.join('') }));
  return paths;
}

let every = null;
export const everySystem = () => (every ??= [...SYSTEMS, ...allWilds()]);

export function mapAt(view, boxPx, [x, y]) {
  return [FRAME.x0 + ((x / boxPx - view.x) / view.k) * FRAME.size, FRAME.z0 + ((y / boxPx - view.y) / view.k) * FRAME.size];
}

// (a square's tried first: the official map's, in its own order)
const FIRST = new Map();
const firstIn = (col, row) => {
  const key = `${col},${row}`;
  if (!FIRST.has(key)) FIRST.set(key, [...wildsIn(col, row)].sort((a, b) => Number(Boolean(b.listed)) - Number(Boolean(a.listed))));
  return FIRST.get(key);
};

export function wildItems(view, boxPx, { pick = null, current = null } = {}) {
  const unit = (boxPx * view.k) / FRAME.size;
  const inBox = (s) => toBox(view, s.pos).map((v) => v * boxPx);
  const item = (s, [x, y], must) => ({ id: s.id, x, y, w: estimateWidth(s.name, NAME_PX, must === 100 ? YOU_PX : 0), h: NAME_H, prio: must, ...(!must && { optional: true, dot: WILD_DOT }) });
  const out = [];
  for (const id of new Set([current, pick])) {
    const s = isWild(id) ? wildById(id) : null;
    if (s) out.push(item(s, inBox(s), id === current ? 100 : 90));
  }
  if (unit < WILD_NAMES_AT) return out;
  const per = Math.min(MOST, Math.floor(unit / PER_SQUARE));
  const [x0, z0] = mapAt(view, boxPx, [0, 0]);
  const [x1, z1] = mapAt(view, boxPx, [boxPx, boxPx]);
  for (let row = Math.floor(z0); row <= Math.floor(z1); row++)
    for (let col = Math.floor(x0); col <= Math.floor(x1); col++)
      for (const s of firstIn(col, row).slice(0, per)) {
        if (s.id === pick || s.id === current) continue;
        const at = inBox(s);
        if (at[0] >= 0 && at[1] >= 0 && at[0] <= boxPx && at[1] <= boxPx) out.push(item(s, at, 0));
      }
  return out;
}

export function wildAt(view, boxPx, point, within) {
  const unit = (boxPx * view.k) / FRAME.size;
  return wildsNear(mapAt(view, boxPx, point), within / unit)[0]?.id ?? null;
}

export function wildHands({ box, view, hover, onChoose, onHover }) {
  // (undefined: the press is a system button's own, or there's no map to measure)
  const near = (e, within) => {
    if (typeof e.target?.closest !== 'function' || e.target.closest('.holomap-system')) return undefined;
    const r = box.current?.getBoundingClientRect();
    return r?.width ? wildAt(view, r.width, [e.clientX - r.left, e.clientY - r.top], within) : undefined;
  };
  return {
    onClick: (e) => {
      const id = near(e, e.nativeEvent?.pointerType === 'mouse' ? PICK_PX : TAP_PX);
      if (id) onChoose(id);
    },
    onPointerMove: (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return; // (a drag's a pan, not a look)
      const id = near(e, PICK_PX);
      if (id !== undefined && id !== hover && (id || isWild(hover))) onHover(id);
    },
    onPointerLeave: () => isWild(hover) && onHover(null),
  };
}
