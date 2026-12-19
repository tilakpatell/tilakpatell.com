// Which craft stands in each of the hangar's eight berths, whose it is, what a walker beside it is
// offered, and where its solid parts are on the deck. Pure: no three.js. The berths themselves are
// ./berths.js's (the owner's layout: x ±9.78, rows −22.2, −9.4, 3.4, 16.2, turned 0.72 rad), read
// through berthsOf, never copied; every length is src/data/hulls.js's row.
//
//   CRAFT: { tie, tieadvanced, tieinterceptor } → { hull, name, footprint }
//     hull: the craft's row in HULLS; footprint: where it is solid from above, in shares of its row's
//     metres (see FOOTPRINT below)
//   BERTH_ASSIGNMENTS: [{ berth, id, kind, owner, label, launch }]   one a berth, in berthsOf's order
//     (0 … 3 port, fore to aft; 4 … 7 starboard, fore to aft; fore is −z, the launch aperture's end)
//     owner: 'vader' | 'piett' (only that person launches it) | 'wing' (any pilot aboard may)
//   buildHangarBerths(layout = BERTHS) → [berth]   berthsOf's entries (position, forward, yaw, boarding),
//     each with its index and its assignment's id, kind, owner, label, launch, hull and metres
//   footprintOf(kind) → { wing: [in, out], along: [aft, fore], bend, ball: [aft, fore], body } in metres
//   berthNear(berths, x, z, maxDist = 2.9) → berth | null   the berth whose boarding place is nearest
//     a walker at (x, z) on the deck, within maxDist metres
//   berthPrompt(berth, who) → string | null   'Launch …' for a craft `who` may fly ('vader' | 'piett');
//     otherwise the craft's label, to look at (the static fallback, for anyone else or no one)
//   solidAtCraft(x, z, berths = buildHangarBerths()) → bool   whether a walker's middle at (x, z) is
//     inside any berthed craft's footprint, kept MARGIN off its wings and ball

import { HULLS } from '../../data/hulls';
import { BERTHS, berthsOf } from './berths';

// How far a walker's middle is kept from anything solid (./berths.js's margin, the same half metre).
export const MARGIN = 0.5;

// Where each craft is solid, seen from above, in shares of its row's metres, about the middle of its
// box (the point a berth stands it on), `along` the way its nose points:
//   wing: the panels' inner and outer edge, out from the centre line, at the panels' middle
//   along: where the panels start and end, aft (−) to fore (+)
//   bend: how far in the panels' ends are drawn, at their fore and aft tips (0: flat, as the TIE/ln's)
//   ball: the cockpit and the pylons out to the panels, aft to fore
//   body: a fuselage longer than the ball, narrower than the pylons ({ along: [aft, fore], half }), or null
// The TIE/ln's are its file's own (./berths.js's SOLID over its 6.18-unit length: the panels 2.5 to
// 3.025 out, the whole length; the ball and pylons ±1.17), so solidAtCraft keeps a walker exactly
// where solidAt did. The Advanced's and the Interceptor's are estimates from their published plan
// views, until their files are measured as the TIE's was: the Advanced's bent panels drawn in at both
// ends and its long, narrow aft fuselage; the Interceptor's narrower span and dagger panels reaching forward.
const LN = 6.18;
export const FOOTPRINT = Object.freeze({
  tie: Object.freeze({ wing: [2.5 / LN, 3.025 / LN], along: [-0.5, 0.5], bend: 0, ball: [-1.17 / LN, 1.17 / LN], body: null }),
  tieadvanced: Object.freeze({ wing: [0.4, 0.48], along: [-0.3, 0.5], bend: 0.12, ball: [-0.13, 0.13], body: Object.freeze({ along: [-0.5, 0.2], half: 0.08 }) }),
  tieinterceptor: Object.freeze({ wing: [0.3, 0.37], along: [-0.42, 0.5], bend: 0.08, ball: [-0.17, 0.2], body: null }),
});

export const CRAFT = Object.freeze({
  tie: Object.freeze({ hull: 'tie', name: 'TIE/ln Fighter', footprint: FOOTPRINT.tie }),
  tieadvanced: Object.freeze({ hull: 'tieadvanced', name: 'TIE Advanced x1', footprint: FOOTPRINT.tieadvanced }),
  // (HULLS names it `interceptor`: the craft is named for what it is, the row for the table's own key)
  tieinterceptor: Object.freeze({ hull: 'interceptor', name: 'TIE Interceptor', footprint: FOOTPRINT.tieinterceptor }),
});

const wing = (berth, id, kind) => ({ berth, id, kind, owner: 'wing', label: CRAFT[kind].name, launch: CRAFT[kind].name });

// The berths' craft. Lord Vader's at port-fore, the berth nearest the launch aperture; the Admiral's
// flight lead across the flight line from it; the wing's TIE/ln fighters between, and the two
// Interceptors on the aft berths.
export const BERTH_ASSIGNMENTS = Object.freeze([
  { berth: 0, id: 'vader-tie-advanced', kind: 'tieadvanced', owner: 'vader', label: 'Vader’s TIE Advanced x1', launch: 'Vader’s TIE Advanced x1' },
  wing(1, 'tie-ln-1', 'tie'),
  wing(2, 'tie-ln-2', 'tie'),
  wing(3, 'tie-interceptor-1', 'tieinterceptor'),
  { berth: 4, id: 'piett-tie-fighter', kind: 'tie', owner: 'piett', label: 'TIE/ln Fighter (Flight Lead)', launch: 'TIE/ln Fighter' },
  wing(5, 'tie-ln-3', 'tie'),
  wing(6, 'tie-ln-4', 'tie'),
  wing(7, 'tie-interceptor-2', 'tieinterceptor'),
].map((a) => Object.freeze(a)));

export function buildHangarBerths(layout = BERTHS) {
  return berthsOf(layout).map((b, index) => {
    const a = BERTH_ASSIGNMENTS[index];
    const hull = CRAFT[a.kind].hull;
    return { ...b, index, id: a.id, kind: a.kind, owner: a.owner, label: a.label, launch: a.launch, hull, metres: HULLS[hull].metres };
  });
}

export function footprintOf(kind) {
  const craft = CRAFT[kind];
  if (!craft) throw new Error(`hangarCraft.js has no craft “${kind}”`);
  const m = HULLS[craft.hull].metres, f = craft.footprint;
  const body = f.body && { along: f.body.along.map((v) => v * m), half: f.body.half * m };
  return { wing: f.wing.map((v) => v * m), along: f.along.map((v) => v * m), bend: f.bend * m, ball: f.ball.map((v) => v * m), body };
}

export function berthNear(berths, x, z, maxDist = 2.9) {
  let best = null, d2 = maxDist * maxDist;
  for (const b of berths ?? []) {
    const d = (b.boarding[0] - x) ** 2 + (b.boarding[2] - z) ** 2;
    if (d <= d2) d2 = d, best = b;
  }
  return best;
}

// whether `who` may take this berth's craft out
export const mayLaunch = (berth, who) => Boolean(berth) && (who === 'vader' || who === 'piett') && (berth.owner === 'wing' || berth.owner === who);

export function berthPrompt(berth, who) {
  if (!berth) return null;
  return mayLaunch(berth, who) ? `Launch ${berth.launch}` : berth.label;
}

// Whether a point (lateral out from the centre line, along the nose) is inside one craft's footprint,
// in metres, kept MARGIN off. The panels are tested at their own place along, drawn in by the bend.
function insideCraft(f, lateral, along) {
  const [aft, fore] = f.along;
  if (along > aft - MARGIN && along < fore + MARGIN) {
    const mid = (aft + fore) / 2, half = (fore - aft) / 2;
    const shift = f.bend * Math.min(1, Math.abs(along - mid) / half);
    const inner = f.wing[0] - shift, outer = f.wing[1] - shift;
    if (lateral > inner - MARGIN && lateral < outer + MARGIN) return true;
  }
  // between the panels: the ball, its pylons and its fuselage (up to the panels' inner edge, less the
  // margin, as ./berths.js's solidAt: a drawn-in panel's own strip overlaps it, so no gap is left)
  if (lateral <= f.wing[0] - MARGIN && along > f.ball[0] - MARGIN && along < f.ball[1] + MARGIN) return true;
  return Boolean(f.body) && lateral < f.body.half + MARGIN && along > f.body.along[0] - MARGIN && along < f.body.along[1] + MARGIN;
}

const printed = new Map();
const printOf = (kind) => {
  if (!printed.has(kind)) printed.set(kind, footprintOf(kind));
  return printed.get(kind);
};

export function solidAtCraft(x, z, berths = buildHangarBerths()) {
  for (const b of berths) {
    const dx = x - b.position[0], dz = z - b.position[2];
    // (the berth's forward is level and unit: along is the nose's way, lateral across it)
    const along = dx * b.forward[0] + dz * b.forward[2];
    const lateral = Math.abs(dx * b.forward[2] - dz * b.forward[0]);
    if (insideCraft(printOf(b.kind ?? 'tie'), lateral, along)) return true;
  }
  return false;
}
