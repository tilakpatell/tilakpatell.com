// The home stations' names for the screen, by the owner's rule (the arriving design's J3 as corrected, 7800880413 on
// #3001): “If we want to go there we will see the name or open the map” (15 Dec). A name shows only where aim.js's
// `nameShows` says (on approach, within `nameNear` of its reach; picked, aimed at or gone to), and nothing is marked at
// the frame's edge but the place the ship is going to. Usually one name, at most the near and the aimed; the map and
// the directory are the menu of the six. Pure: the scene hands it each place's facts and a projection.
//
// A row: { id, name, at, bearing, picked, aimed, docks, range }: `at` the place on the screen in the frame's own
// coordinates (-1 to 1, up positive), or null out of the frame; `bearing` then, in degrees clockwise from up (the
// combat UI kit's names.js takes the same row); `aimed` the one nearest the frame's middle inside AIM_R, which `E`
// flies to (flyOffer), never the one the ship is parked at.
import { nameNear, nameShows } from './aim';

export const AIM_R = 0.12; // (how near the frame's middle a station must be to be aimed at, the frame's half-width a unit)

// the six, in the owner's order (universes.js's CORE), named as the site names them
export const homePlaces = (universes) => universes.filter((u) => u.kind === 'core').map((u) => ({ id: u.id, name: u.label }));

// places: [{ id, name, at: [x, y, z], reach, dist, noseDot }]; project(at) → { x, y, behind }
export function homeMarks(places, { project, picked = null, at = null, onFoot = false, viewAll = false, docks = () => true }) {
  if (onFoot) return [];
  const seen = places.map((p) => {
    const s = project(p.at);
    return { p, s, inFrame: !s.behind && Math.abs(s.x) <= 1 && Math.abs(s.y) <= 1 };
  });
  let aimed = null;
  let best = AIM_R;
  for (const { p, s, inFrame } of seen) {
    const d = Math.hypot(s.x, s.y);
    if (inFrame && p.id !== at && d < best) {
      best = d;
      aimed = p.id;
    }
  }
  const out = [];
  for (const { p, s, inFrame } of seen) {
    const isPicked = p.id === picked;
    // (the owner's rule, called: a home station is a station, named near, picked, aimed at or with the map in view)
    const named = nameShows({ id: p.id, k: 1, near: nameNear(p.dist, p.reach), station: true, picked: isPicked || p.id === aimed, viewAll, onFoot, noseDot: p.noseDot, aimed });
    if (!named || (!inFrame && !isPicked)) continue;
    let bearing = null;
    if (!inFrame) {
      const x = s.behind ? -s.x : s.x;
      const y = s.behind ? -s.y : s.y;
      bearing = ((Math.atan2(x, y || (x ? 0 : -1)) * 180) / Math.PI + 360) % 360;
    }
    out.push({ id: p.id, name: p.name, at: inFrame ? [s.x, s.y] : null, bearing, picked: isPicked, aimed: p.id === aimed, docks: Boolean(docks(p.id)), range: p.dist });
  }
  return out;
}

// the one prompt's place in flight at home, “E Fly to <name>”: the station aimed at; else, at the start (no trip made
// this visit, not parked), Home when the rule names it (near); else none
export function flyOffer(marks, { at, tripped }) {
  const aimed = marks.find((m) => m.aimed);
  if (aimed && aimed.id !== at) return aimed.id;
  return !tripped && !at && marks.some((m) => m.id === 'home') ? 'home' : null;
}
