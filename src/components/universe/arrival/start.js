// Where a new ship starts: the one question the scene's spawn asks, answered
// here so it runs in Node beside its tests. Pure (no three.js, no React, no
// generator): a generated place is parked at through the lookup the scene
// hands in (lane 3's scenePlaces), never resolved here.
//
// The order, each the first that holds:
// - the page's pick (`sel`): spawn() parks at a picked planet itself, and
//   takes startAt's answer, as it always has, for anything else
// - a link (`link`, the page's startAt prop: /universe/aurelia, a generated
//   place's /universe/E:…, lane 5b's take-off back to one): beside it, as
//   today, save or none. A link says where to go; a save only where you were.
//   Never by the Maw, whose pull would have a new ship before it had flown.
//   A generated place whose sector hasn't come yet starts at startAt's and
//   jumps there once it lands (`travel`). Come back up out of that place's
//   flight (`risen`, the planet flight's way out), it starts over its air,
//   climbing on (./rise.js, through `places.rise`: `rose`); with its sector
//   not yet at hand the scene puts it there once it is, before the map is
//   shown, in the jump's place (`rise`)
// - where you left off (`saved`, arrival/where.js), in the shared universe:
//   at the very spot when it's clear (the hand-made solids and the Maw:
//   nothing generated is known yet at the spawn, so the scene checks again
//   once it is), else parked off the hand-made place the save names, else on
//   to the arrival. A generated place is settled by the scene once its
//   sector is at hand (`settle`), since a planet has gone on round its orbit
//   while you were away. A hand-made world that goes round its star has gone
//   on too, and where it is now is known at once (systems.js's worldAt), so
//   the spot is carried with it here (where.js's shipNow) before it is asked
//   whether it is clear. A save inside the map's old pocket of the Curve
//   (layout.js's SECTORS.rickmorty, from before the Curve was its own
//   universe) is no save here: the page takes that pilot to /curve
//   (curve/wayIn.js's fromSave), so the map never starts inside it
// - the arrival (arrival/parks.js), in the shared universe: a first visit's
//   park above the home system's edge, the giant behind it, made for the
//   part of the screen the view is drawn in (`view`)
// - otherwise (a pocket universe, where nothing is saved): startAt, as
//   before
//
// Why a saved place isn't parked at when it is the Maw or a portal: the
// Maw's park is in its pull (so it isn't clear), and a portal's is its
// middle, through it into another sector. A save that isn't clear is a save
// not to be trusted, so those go to the arrival.
//
// startPlan({ sel, link, risen, saved, shared, view, rand = Math.random, places, t = worldsTime() }) → Plan
//   t: the hand-made worlds' clock now (worldsNow.js: the scene sets it before the spawn)
//   sel: the page's pick, or null; link: the page's startAt (an id), or null; saved: what readSaved
//   gave (read again here, so anything else is no save); shared: the shared universe, not a pocket;
//   view: parks.js's View, the canvas and its open part at the spawn (none: ARRIVAL_FRAME's);
//   places: { park(id, from) → Start | null, missing(id) → boolean, rise(id) → Start with its speed | null },
//   lane 3's scenePlaces; risen: the link is the way back up out of that place's flight
// Plan = { kind, ship, place?, settle?, saved?, travel?, rose?, rise?, arrival? }, kind one of
//   'sel' | 'link' | 'resume' | 'arrival' | 'fallback'; ship = Start = { x, y, z, heading }, what
//   spawn(id, start) takes. A 'link' to a generated place carries `travel` (jump there once its sector
//   lands); a 'resume' carries `saved` (as read), `place` and `settle`; an 'arrival' carries parks.js's
//   arrivalAt object

import { mapSectorOf } from '../layout';
import { MAW } from '../maw';
import { parkFor } from '../nav';
import { isPlaceId } from '../places/ids';
import { portalById } from '../portals';
import { isGoal, startAt } from '../ship';
import { arrivalAt } from './parks';
import { worldsTime } from '../worldsNow';
import { clearToResume, readWhere, shipNow, shipOfWhere } from './where';

// (whatever a store handed back, a getter that throws included: a save that can't be read is none)
const trusted = (value) => {
  if (value == null) return null;
  try {
    return readWhere(value);
  } catch {
    return null;
  }
};

// (a save from the map's old pocket, which the map no longer flies, is none)
const outOfPocket = (where) => {
  if (!where) return null;
  const s = shipOfWhere(where);
  return mapSectorOf(s.x, s.y, s.z) === 'rickmorty' ? null : where;
};

const fromLink = (link, rand, places, risen) => {
  if (link !== MAW.id && isGoal(link)) return { kind: 'link', ship: parkFor(link, [0, 0]) ?? startAt(rand) };
  if (isPlaceId(link)) {
    // (come back up out of its flight: over its air, climbing on, where its sector is at hand)
    const rise = risen ? (places?.rise?.(link) ?? null) : null;
    if (rise) return { kind: 'link', ship: rise, travel: false, rose: true };
    const park = places?.park?.(link, [0, 0]) ?? null;
    const travel = Boolean(places?.missing?.(link));
    return { kind: 'link', ship: park ?? startAt(rand), travel, ...(risen && travel ? { rise: true } : null) };
  }
  return { kind: 'link', ship: startAt(rand) };
};

// off the hand-made place a save names, on the side the ship was, when that park is clear itself (the
// Maw's, in its pull, isn't)
const parkedOff = (place, at) => {
  if (!isGoal(place) || portalById(place)) return null;
  const park = parkFor(place, [at.x, at.z]);
  return park && clearToResume(park) ? park : null;
};

const fromSave = (saved, t) => {
  const at = shipNow(saved, t);
  const ship = clearToResume(at) ? at : parkedOff(saved.place, at);
  if (!ship) return null;
  return { kind: 'resume', ship, saved, place: saved.place, settle: isPlaceId(saved.place) };
};

export function startPlan({ sel = null, link = null, risen = false, saved = null, shared = false, view, rand = Math.random, places = null, t = worldsTime() } = {}) {
  if (sel) return { kind: 'sel', ship: startAt(rand) };
  if (link) return fromLink(link, rand, places, risen);
  if (!shared) return { kind: 'fallback', ship: startAt(rand) };
  const where = outOfPocket(trusted(saved));
  const resume = where && fromSave(where, t);
  if (resume) return resume;
  const arrival = arrivalAt(rand, view);
  return { kind: 'arrival', ship: arrival.ship, arrival };
}
