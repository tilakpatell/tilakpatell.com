// Which craft stands in each of the hangar's eight berths, whose it is, what a walker beside it is
// offered, and where its solid parts are on the deck. Pure: no three.js. The berths themselves are
// ./berths.js's (the owner's layout: x ±9.78, rows −22.2, −9.4, 3.4, 16.2, turned 0.72 rad), read
// through berthsOf, never copied; every length is src/data/hulls.js's row.
//
//   CRAFT: { tie, interceptor, tieadvanced } → { name, box, footprint }   the one table of the craft
//     the hangar holds and the sortie flies (./capital/sortieCombat.js reads its names from here). The
//     kind ids are HULLS's rows and #3477's launchRules.js's (`craftSpec(kind)`), so a kind is one word
//     everywhere; how a craft flies is craftSpec's, not this table's. box: its file's bounds (units, nose
//     +Z); footprint: where it is solid from above, in shares of its row's metres (see FOOTPRINT)
//   BERTH_ASSIGNMENTS: [{ berth, id, kind, owner, label, launch }]   one a berth, in berthsOf's order
//     (0 … 3 port, fore to aft; 4 … 7 starboard, fore to aft; fore is −z, the launch aperture's end)
//     owner: 'vader' | 'piett' (only that person launches it) | 'wing' (any pilot aboard may)
//   buildHangarBerths(layout = BERTHS) → [berth]   berthsOf's entries (position, forward, yaw, boarding),
//     each with its index and its assignment's id, kind, owner, label, launch and metres
//   footprintOf(kind) → { wing: [in, out], along: [aft, fore], ball: [aft, fore] } in metres
//   berthNear(berths, x, z, maxDist = 2.9) → berth | null   the berth whose boarding place is nearest
//     a walker at (x, z) on the deck, within maxDist metres
//   mayLaunch(berth, who) → bool; berthPrompt(berth, who) → string | null   'Launch …' for a craft `who`
//     may fly ('vader' | 'piett'); otherwise the craft's label, to look at (anyone else, or no one).
//     Who may fly what is this file's choice, not a rule the design gives: each may take any wing
//     craft, and neither the other's own.
//   solidAtCraft(x, z, berths = buildHangarBerths()) → bool   whether a walker's middle at (x, z) is
//     inside any berthed craft's footprint, kept MARGIN off its wings and ball

import { HULLS } from '../../data/hulls';
import { BERTHS, FIGHTER_BOX, berthsOf } from './berths';

// How far a walker's middle is kept from anything solid (./berths.js's margin, the same half metre).
export const MARGIN = 0.5;

// The files' own bounds, every vertex in the scene's frame, nose along +Z (as ./berths.js's TIE's):
// public/models/imperial/tie-advanced.glb and tie-interceptor.glb, read from origin/main with
// @gltf-transform/core (meshopt decoded) on 2026-12-19; hangarCraft.test.js says how. The TIE/ln's is
// ./berths.js's FIGHTER_BOX, imported, not copied.
export const ADVANCED_BOX = Object.freeze({ min: Object.freeze([-2.894, -1.686, -2.58]), max: Object.freeze([2.894, 1.685, 2.58]) });
export const INTERCEPTOR_BOX = Object.freeze({ min: Object.freeze([-3.424, -2.639, -3.65]), max: Object.freeze([3.424, 2.64, 3.65]) });

// Where each craft is solid, seen from above, in its file's units about the middle of its box (the
// point a berth stands it on), `along` the way its nose points (+Z):
//   wing: the panels' inner and outer edge, out from the centre line
//   along: where the panels start and end, aft (−) to fore (+)
//   ball: the cockpit, its pylons and anything else between the panels, aft to fore
// Measured as the TIE/ln's was (./berths.js's SOLID: panels 2.5 to 3.025 out, the whole length; the
// ball and pylons ±1.17), from every vertex of each file:
//   the Advanced: panels from 2.46 out to 2.894 the whole length (±2.58); between them the ball, its
//     long fuselage and its swept pylons fill the span from −2.261 to 2.11
//   the Interceptor: its dagger panels from 2.226 (their bent inner edges) to 3.424, the whole length
//     (±3.65); the ball and pylons sit aft of the box's middle, −2.881 to −0.696, with nothing ahead
//     of them between the daggers
// Match berths.js's fitFighter denominator (largest axis of the model box, height for the TIE/ln).
const units = (box) => Math.max(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
const share = (box, { wing, along, ball }) => {
  const u = units(box);
  return Object.freeze({ wing: wing.map((v) => v / u), along: along.map((v) => v / u), ball: ball.map((v) => v / u) });
};
export const FOOTPRINT = Object.freeze({
  tie: share(FIGHTER_BOX, { wing: [2.5, 3.025], along: [-3.09, 3.09], ball: [-1.17, 1.17] }),
  interceptor: share(INTERCEPTOR_BOX, { wing: [2.226, 3.424], along: [-3.65, 3.65], ball: [-2.881, -0.696] }),
  tieadvanced: share(ADVANCED_BOX, { wing: [2.46, 2.894], along: [-2.58, 2.58], ball: [-2.261, 2.11] }),
});

export const CRAFT = Object.freeze({
  tie: Object.freeze({ name: 'TIE/ln Fighter', box: FIGHTER_BOX, footprint: FOOTPRINT.tie }),
  interceptor: Object.freeze({ name: 'TIE Interceptor', box: INTERCEPTOR_BOX, footprint: FOOTPRINT.interceptor }),
  tieadvanced: Object.freeze({ name: 'TIE Advanced x1', box: ADVANCED_BOX, footprint: FOOTPRINT.tieadvanced }),
});

const craftOf = (kind) => {
  const craft = CRAFT[kind];
  if (!craft) throw new Error(`hangarCraft.js has no craft “${kind}”`);
  return craft;
};

const wing = (berth, id, kind) => ({ berth, id, kind, owner: 'wing', label: CRAFT[kind].name, launch: CRAFT[kind].name });

// The berths' craft. Lord Vader's at port-fore, the berth nearest the launch aperture (shipPlan.js's
// player berth, `hangar-port-0`); the Admiral's flight lead across the flight line from it; TIE/ln
// fighters on the other six. shipPlan.js's BAY puts his starboard rack in squadron 0 and his port rack
// in the fourth, TIE/ln craft both: the Interceptors (squadron 1) stand in the port hall, planned and
// not yet drawn, so the aft berths 3 and 7 hold TIE/ln fighters until it is (the orchestrator's ruling).
export const BERTH_ASSIGNMENTS = Object.freeze([
  { berth: 0, id: 'vader-tie-advanced', kind: 'tieadvanced', owner: 'vader', label: 'Vader’s TIE Advanced x1', launch: 'Vader’s TIE Advanced x1' },
  wing(1, 'tie-ln-1', 'tie'),
  wing(2, 'tie-ln-2', 'tie'),
  wing(3, 'tie-ln-3', 'tie'),
  { berth: 4, id: 'piett-tie-fighter', kind: 'tie', owner: 'piett', label: 'TIE/ln Fighter (Flight Lead)', launch: 'TIE/ln Fighter' },
  wing(5, 'tie-ln-4', 'tie'),
  wing(6, 'tie-ln-5', 'tie'),
  wing(7, 'tie-ln-6', 'tie'),
].map((a) => Object.freeze(a)));

export function buildHangarBerths(layout = BERTHS) {
  return berthsOf(layout).map((b, index) => {
    const a = BERTH_ASSIGNMENTS[index];
    return { ...b, index, id: a.id, kind: a.kind, owner: a.owner, label: a.label, launch: a.launch, metres: HULLS[a.kind].metres };
  });
}

export function footprintOf(kind) {
  const f = craftOf(kind).footprint, m = HULLS[kind].metres;
  return { wing: f.wing.map((v) => v * m), along: f.along.map((v) => v * m), ball: f.ball.map((v) => v * m) };
}

export function berthNear(berths, x, z, maxDist = 2.9) {
  let best = null, d2 = maxDist * maxDist;
  for (const b of berths ?? []) {
    const d = (b.boarding[0] - x) ** 2 + (b.boarding[2] - z) ** 2;
    if (d <= d2) d2 = d, best = b;
  }
  return best;
}

export const mayLaunch = (berth, who) => Boolean(berth) && (who === 'vader' || who === 'piett') && (berth.owner === 'wing' || berth.owner === who);

export function berthPrompt(berth, who) {
  if (!berth) return null;
  return mayLaunch(berth, who) ? `Launch ${berth.launch}` : berth.label;
}

// Whether a point (lateral out from the centre line, along the nose) is inside one craft's footprint,
// in metres, kept MARGIN off: the panels' strip the length of the panels, and between the panels
// (up to their inner edge, less the margin, as ./berths.js's solidAt) the ball's stretch.
function insideCraft(f, lateral, along) {
  if (lateral > f.wing[0] - MARGIN && lateral < f.wing[1] + MARGIN && along > f.along[0] - MARGIN && along < f.along[1] + MARGIN) return true;
  return lateral <= f.wing[0] - MARGIN && along > f.ball[0] - MARGIN && along < f.ball[1] + MARGIN;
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
