// The scene's travel (moved out of scene.js whole): the autopilot's trips,
// the jump, reduced motion's arrival and a trip to another pilot. Behaviour is the block's as it was; what scene.js declares
// below the call, or changes later, comes in as a thunk read each time
// (`props`, `powers`, `unique`, `heard`), never as a value kept at
// creation.
//
// createTrips({ state, props, emit, pilots, powers, unique, heard,
//   retarget, invalidate, reduced, onFoot, wall, settle })
//   resolve(id) → Destination | null: a generated place among the sectors
//     the scene has (places/resolve.js, never building one)
//   solids() → the frame's solids ({ at, r }), which a jump's line comes off (optional)
//   fetch(id) → Promise<Destination | null>, missing(id) → true when the
//     id's sector isn't at hand: the worker pool's, optional
//   → { travel(id, drive), stopHops(), continueHops(), dropAuto(), arriveAt(park), navTo(id),
//       withPilot(name), pilotGone(id, name), chasePilot(),
//       followPlace(), outOfJump(j) → park, endTrip(id) }
// worldPark(id, { park, t }, now) → park: a trip's park at a hand-made world moved on with it to now
//
// A hand-made world that goes round its star (systems.js: a fandom's world, a
// station) is gone to as it is now too: its park, worked out once where the
// world was when the trip set off, is moved by as far as the world has gone
// since (worldsNow.js's worldMoved, the same step worldCarry.js carries the
// ship by, so a ship carried beside it stays on its park: worldPark).
// A generated place (an `E:` id in any spelling) is gone to as it is now: its
// park moves with it (park.js's followPark), a jump comes out where it is at
// the flash, and one whose sector isn't made yet waits for the pool's fetch
// (state.pending), which a later trip, a drop, the stick or a crash calls off.
// A trip's end is state.arrived, a new object each time.

import { HYPER, driveById, hyperState, legOf, parkFor } from './nav';
import { clearLine } from '../../lib/flight/jump';
import { jumpOrbit } from './jumpOrbit';
import { portalById } from './portals';
import { OPEN_SPACE, headingTo, isGoal, noseOf } from './ship';
import { atTime, canonicalPlace } from './places/ids';
import { followPark, parkPlace, placeSpace } from './places/park';
import { REAIM_MS, parkBehind, pilotId, pilotSpace, reached } from './pilotGoal';
import { HOPS, JAMMED, jumpState } from './words';
import { hopCount, hopPoint } from './explore/route';
import { sectorAt } from '../../lib/space/address.js';
import { worldMoved } from './worldsNow';
import { POD_REACH } from './signatures/pod';

// (a course to your cargo pod: travel('pod'), parked this far from it, inside its reach)
export const POD_GOAL = 'pod';
const POD_STOP = POD_REACH * 0.6;

// a trip's park at a hand-made world, where the world is now: `world` is { park, t }, the park as it
// was worked out at the shared clock's t (a park, a new object; the same one when the world has not moved)
const MOVED = [0, 0, 0];
export function worldPark(id, world, t) {
  const [dx, dy, dz] = worldMoved(id, world.t, t, MOVED);
  if (dx === 0 && dy === 0 && dz === 0) return world.park;
  return { ...world.park, x: world.park.x + dx, y: (world.park.y ?? 0) + dy, z: world.park.z + dz };
}

export function createTrips(deps) {
  const { state, emit, pilots, reduced, onFoot, wall } = deps;
  const charge = () => hyperState({ last: state.hyperAt, now: wall(), interdicted: state.interdicted, recharge: HYPER.recharge * (state.stats.jump ?? 1) });
  const setHop = (hop) => {
    const active = Boolean(state.hop);
    state.hop = hop;
    if (active !== Boolean(hop)) emit({ type: 'hopRoute', active: Boolean(hop) });
  };
  // A hop already in flight has its own landing. Stop only the remaining
  // legs, including a sector lookup that would otherwise start the next one.
  const stopHops = () => {
    if (!state.hop) return false;
    const { id } = state.hop;
    if (state.pending?.id === id) state.pending = null;
    setHop(null);
    state.note = { text: HOPS.stopped, until: wall() + 3 };
    emit({ type: 'arrived', id, done: false });
    return true;
  };
  // the autopilot's trip dropped before it's done (the pilot, a rift, the
  // page): the page hears, so a tour or a trip on through the gate ends
  const dropAuto = () => {
    state.then = null; // (and a trip on through a portal with it)
    state.arrived = state.pending = null;
    stopHops();
    if (!state.auto) return;
    const id = state.auto.id;
    state.auto = null;
    emit({ type: 'arrived', id, done: false });
  };
  const busy = () => !state.ship || state.crash || state.dive || state.jump || deps.crossing?.() || deps.props().frozen || onFoot();
  // (`through`: a trip on through the Star Wars gate to a system in the galaxy, parked at its mouth: nav.js's parkFor)
  const travel = (id, drive = deps.props().drive, { through = false } = {}) => {
    if (busy()) return false;
    state.arrived = state.pending = null;
    const placeId = canonicalPlace(id);
    if (state.hop && (placeId !== state.hop.id || drive !== 'hyper')) stopHops();
    if (placeId) return toPlace(placeId, drive);
    if (id === POD_GOAL) return toPod(drive);
    const s = state.ship;
    // (another pilot, `pilot:<id>`, is somewhere to go while they're flying
    // here in sight: pilots.js's pose, and pilotGoal.js)
    const pid = pilotId(id);
    const pose = pid ? pilots.pose(pid) : null;
    if (!(isGoal(id) || pose)) return false;
    // (somewhere in the other sector of the map: to the portal first, and on
    // from its far end once through: portalThrough. nav.js legOf)
    const leg = legOf(s, id, pose);
    if (leg !== id) {
      // (flown, it parks in the portal's middle and is flown into; jumped, out past a great portal's pull,
      // facing it, and drawn in: nav.js's parkFor, pull.js's draw)
      if (!travel(leg, drive, { through: drive !== 'hyper' })) return false;
      state.then = { id, drive, name: pose?.name ?? null };
      return true;
    }
    state.then = null;
    // (the Maw's own spot is past its point of no return: to the edge of its pull instead; a pilot's, behind them)
    const park = pose ? parkBehind(pose) : parkFor(id, [s.x, s.z], { through });
    if (!park) return false;
    return setOff(id, park, drive, pose, pid, null, pose ? null : { park, t: state.worldT ?? 0 });
  };
  // your cargo pod (signatures/pod.js, the scene's `pod`: this crew's, in this space): parked within its reach on
  // the side you come from, by the map's portals first where it's in another part of the map (as a pilot is)
  const toPod = (drive) => {
    const pod = deps.pod?.();
    const s = state.ship;
    if (!pod || !s) return false;
    const [x, y, z] = pod.at;
    const leg = legOf(s, 'pilot:pod', { x, y, z });
    if (leg && leg !== 'pilot:pod') {
      if (!travel(leg, drive, { through: drive !== 'hyper' })) return false;
      state.then = { id: POD_GOAL, drive, name: null };
      return true;
    }
    state.then = null;
    const dx = s.x - x;
    const dz = s.z - z;
    const l = Math.hypot(dx, dz) || 1;
    const px = x + (dx / l) * POD_STOP;
    const pz = z + (dz / l) * POD_STOP;
    return setOff(POD_GOAL, { x: px, y, z: pz, heading: headingTo(x - px, z - pz) }, drive, null, null, null);
  };
  // under way to a park (travel's, the same for a place on the map, a pilot
  // and a generated place): the jump if it's charged, else the autopilot, or
  // simply there with reduced motion. `place` is a generated place's { dest,
  // park }, which its trip follows as it moves; `world` a hand-made world's { park, t } (worldPark)
  const setOff = (id, park, drive, pose, pid, place, world = null) => {
    const s = state.ship;
    deps.heard();
    state.view = state.seat;
    state.lastInput = performance.now();
    if (!state.flown) {
      state.flown = true;
      emit({ type: 'launch' });
    }
    if (reduced) {
      state.auto = null;
      const stop = place ? followPark(place.dest, park, state.spaceT) : park;
      arriveAt(drive === 'hyper' ? planetStop(id, stop, place) : stop);
      if (pose) withPilot(pose.name);
      deps.invalidate();
      if (!portalById(id)) setTimeout(() => emit({ type: 'arrived', id, done: true }), 0); // (there: the page's tour and a trip through the gate go on; after the page's own select. Through a portal, its trip ends at the far end: portalThrough)
      return true;
    }
    const hyper = drive === 'hyper' ? charge() : null;
    if (hyper?.ready) {
      // the jump, the galaxy's way: the ship comes round onto the place
      // first (fly(): `align`, aim.js), then spools up, the page plays the
      // site's own jump over the map, and at its flash the ship's out at
      // the place
      state.auto = null;
      const dx = park.x - s.x;
      const dy = park.y - s.y;
      const dz = park.z - s.z;
      const l = Math.hypot(dx, dy, dz) || 1;
      deps.powers().cancel();
      deps.unique().clear();
      // (the line it comes round onto, off any star or world standing between: past the Sun's limb, never into
      // its disc, lib/flight/jump.js's clearLine)
      const dir = clearLine([s.x, s.y, s.z], [dx / l, dy / l, dz / l], deps.solids?.(), { far: l, nose: noseOf(s) });
      state.jump = { id, park, phase: 'align', age: 0, dir, at: Infinity, name: pose?.name ?? null, place, world };
    } else {
      if (hyper) {
        // (not yet: on super speed instead, and the HUD says why)
        emit({ type: 'hyper', why: hyper.why, wait: hyper.wait });
        state.note = { text: hyper.why === 'interdicted' ? JAMMED.long : `${jumpState(false, hyper.wait)}: super speed instead`, until: wall() + 3.5 };
      }
      state.auto = { id, park, od: driveById(hyper ? 'super' : drive).od, world };
      if (place) Object.assign(state.auto, { place, space: placeSpace(state.flySpace ?? OPEN_SPACE, place.dest) });
      // (a pilot moves: where they'll be parked behind is worked out again every REAIM_MS, chasePilot)
      if (pose) Object.assign(state.auto, { pilot: pid, name: pose.name, drive, space: pilotSpace(state.flySpace ?? OPEN_SPACE, pid, pose), reaimAt: performance.now() + REAIM_MS });
    }
    deps.retarget(700);
    deps.invalidate();
    return true;
  };
  // a generated place: gone to now when the scene has it, else waited for
  // while the pool makes its sector; never when its sector is at hand and
  // hasn't got it (E:1,0:0:99), which is nowhere
  const toPlace = (id, drive) => {
    const dest = deps.resolve?.(id);
    if (dest) return go(dest, drive);
    if (!deps.fetch || !deps.missing?.(id)) return false;
    const pending = { id, drive };
    state.pending = pending;
    const gone = (d) => {
      if (state.pending !== pending) return; // (called off, or something else came first)
      state.pending = null;
      if (!d || !go(d, pending.drive)) {
        setHop(null);
        emit({ type: 'arrived', id, done: false });
      }
    };
    let ask;
    try {
      ask = Promise.resolve(deps.fetch(id)); // (asked now, so the pool starts at once)
    } catch {
      ask = Promise.resolve(null);
    }
    ask.then(gone, () => gone(null));
    return true;
  };
  const go = (dest, drive) => {
    if (busy()) return false; // the ship can enter a portal while its destination is being fetched
    const s = state.ship;
    const { id } = dest;
    // (from the Curve, by the portal home first, and on from its far end)
    const leg = legOf(s, id);
    if (leg !== id) {
      if (!travel(leg, drive)) return false;
      state.then = { id, drive, name: null };
      return true;
    }
    state.then = null;
    const park = parkPlace(dest, [s.x, s.z], state.spaceT);
    if (!park) return false;
    // Direct is one jump to the place. With hops selected, plot just the
    // next landing, so even a distant address needs no list of waypoints.
    if (drive === 'hyper' && !reduced && deps.props().controls?.longJump === 'hops' && charge().ready) {
      const at = [park.x, park.y ?? s.y, park.z];
      const sector = sectorAt(...at);
      const remaining = hopCount(sectorAt(s.x, s.y, s.z), sector, deps.range?.() ?? Infinity);
      if (remaining > 1 && !deps.portal?.(sector)) {
        const k = (state.hop?.k ?? 0) + 1;
        const [x, y, z] = hopPoint([s.x, s.y, s.z], at, 1, remaining);
        setHop({ id, k, n: k - 1 + remaining, at: [x, y, z] });
        state.note = { text: HOPS.going(k, state.hop.n, dest.name ?? null), until: wall() + 4 };
        return setOff(`hop:${id}`, { x, y, z, heading: headingTo(at[0] - s.x, at[2] - s.z) }, drive, null, null, null);
      }
    }
    if (state.hop) state.note = { text: HOPS.last(state.hop.k + 1, state.hop.n), until: wall() + 4 };
    setHop(null);
    return setOff(id, park, drive, null, null, { dest, park });
  };
  const continueHops = () => {
    if (!state.hop || busy() || state.auto || state.pending) return;
    const { at, id } = state.hop;
    const ship = state.ship;
    if (Math.hypot(ship.x - at[0], ship.y - at[1], ship.z - at[2]) > 60) stopHops();
    else if (charge().ready && !travel(id, 'hyper')) stopHops();
  };
  // the ship put straight down at a parking spot, still, level and facing
  // the place (reduced motion's trip, and a jump's way out of hyperspace)
  const arriveAt = (park) => {
    state.ship = { ...state.ship, ...park, speed: 0, vy: 0, lift: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, leanV: 0, edge: false };
    state.yaw = -state.ship.heading;
    deps.settle();
  };
  const navTo = (id) => travel(id);
  // Flying to another pilot (travel's `pilot:<id>`): there once within reach
  // of them, the HUD says who you're with; gone (offline, hidden, down on a
  // planet, blocked, off to another page) and the trip ends, the autopilot
  // off and their goal with it, and the HUD says so. Their name is only
  // ever the note's text (placePrompt sets it as textContent)
  const withPilot = (name) => {
    state.note = { text: `With ${name ?? 'them'}`, until: wall() + 3.5 };
  };
  const pilotGone = (id, name) => {
    state.note = { text: `${name ?? 'They'} ${name ? 'has' : 'have'} gone`, until: wall() + 3.5 };
    emit({ type: 'lost', id, name: name ?? null });
  };
  // each frame of a trip to a pilot, before the autopilot flies it (or on
  // the way to the portal, for one in the other sector): ended if they're
  // gone or reached, else re-aimed at where they are every REAIM_MS
  const chasePilot = () => {
    const a = state.auto;
    const then = !a?.pilot && state.then && pilotId(state.then.id) ? state.then : null;
    if (!a || !(a.pilot || then)) return;
    const id = a.pilot ? a.id : then.id;
    const name = a.pilot ? a.name : then.name;
    const pose = pilots.pose(pilotId(id));
    const park = parkBehind(pose);
    if (!park) {
      // (dropAuto: the page hears the trip's off; then why)
      dropAuto();
      pilotGone(id, name);
      return;
    }
    if (!a.pilot) return; // (on to the portal: the trip on to them is worked out at its far end)
    if (reached(state.ship, pose)) {
      state.auto = null;
      withPilot(name);
      emit({ type: 'arrived', id, done: true });
      return;
    }
    const now = performance.now();
    if (now < a.reaimAt) return;
    // (gone through a portal ahead of you: after them, by it)
    if (legOf(state.ship, id, pose) !== id) {
      state.auto = null;
      if (!travel(id, a.drive === 'hyper' ? 'super' : a.drive)) emit({ type: 'arrived', id, done: false });
      return;
    }
    a.reaimAt = now + REAIM_MS;
    a.park = park;
    a.space = pilotSpace(state.flySpace ?? OPEN_SPACE, a.pilot, pose);
  };

  // each frame of a trip to a generated place: its park where the place is
  // now, and its goal in the autopilot's space with it; to a hand-made world,
  // its park where the world is now (its goal is the world's live place)
  const followPlace = () => {
    const a = state.auto;
    if (a?.world) a.park = worldPark(a.id, a.world, state.worldT ?? 0);
    if (!a?.place) return;
    a.park = followPark(a.place.dest, a.place.park, state.spaceT);
    const g = a.space?.goals?.[a.id];
    if (g) atTime(a.place.dest, state.spaceT, g.at);
  };
  // out of hyperspace: where to come out (a pilot's, behind them as they are
  // now; a place's, where it is at the flash; else the jump's park)
  const planetStop = (id, park, place) => {
    const stop = jumpOrbit(id, park, place?.dest, state.spaceT, deps.aspect?.());
    if (stop) state.arrived = { id, orbit: stop.orbit };
    else if (!reduced) state.arrived = { id };
    return stop ?? park;
  };
  const outOfJump = (j) => {
    const pid = pilotId(j.id);
    const pose = pid ? pilots.pose(pid) : null;
    const park = j.place ? followPark(j.place.dest, j.place.park, state.spaceT) : (parkBehind(pose) ?? (j.world ? worldPark(j.id, j.world, state.worldT ?? 0) : j.park));
    if (pid && pose) withPilot(pose.name);
    else if (pid) pilotGone(j.id, j.name);
    return planetStop(j.id, park, j.place);
  };
  // the autopilot's done: the page hears, and the trip's end is an arrival
  const endTrip = (id) => {
    state.auto = null;
    emit({ type: 'arrived', id, done: true }); // (the page's tour, and a trip on through the gate, go on from here)
    state.arrived = { id };
  };
  return { travel, stopHops, continueHops, dropAuto, arriveAt, navTo, withPilot, pilotGone, chasePilot, followPlace, outOfJump, endTrip };
}
