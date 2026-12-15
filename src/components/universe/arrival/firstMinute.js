// The scene's first minute, and its saves: where a new ship starts, what a
// first visit sees in its first seconds, and where the ship is kept between
// visits. Pure (no three.js, no React): the scene hands in what it has, as
// values made before this and as thunks for what's made after (scene.js
// makes this above its own size, state, emit and wall), so it runs in Node
// beside its tests.
//
// What it does:
// - the start: arrival/start.js's plan at the spawn (a pick, a link, where
//   you left off, the arrival, startAt), and its follow-ups: lane 3's jump
//   to a link's place once its sector lands, lane 4b's gentle minute
//   (events.arrive) when there's no link, and the traffic's crew for the
//   sector the ship starts in (`crew`): a pilot who left the ship in Rick's
//   pocket resumes there, and the scene set the crew before the spawn
// - the arrival made again for the canvas once it's measured: a page that
//   knows its ship as it loads spawns before the runtime's first resize,
//   when the canvas is 1 × 1 and the park a desktop's (parks.js's
//   ARRIVAL_FRAME). The first update with the canvas measured comes after
//   that resize and before the first frame is shown, so the park is made
//   again there for the screen it's on, with the same two draws; and again
//   whenever the open part changes while the arrival is as it was (never
//   flown, not held, on its park), its crossing laid again across it
//   unless it is past half way (then it flies on across the old lane). With
//   main's quiet HUD a flying ship has no sheet, so a phone's first measure
//   is the whole height under the bar, and the thumbs take the foot only as
//   the canvas is shown
// - the line, "Our home system…" or "Back where you left off…", for 6 s
//   from the first frame the canvas is shown, not from the spawn: in
//   software, and on a slow phone, the canvas is held behind the loading
//   veil for seconds to a minute after the scene starts. The scene has one
//   note, so a thing's key (things/index.js's noteHeld) waits while the line
//   is still to come or up; and the crews' "out into deep space" waits for
//   it too, and at an arrival till the ship is out past the home keep-out
//   (expanse's HOME_KEEP): the park is in the open, but the home system is
//   below it
// - Tempest marked as named on the nav map's chart (lane 6b's
//   charted.named) once the core's sector is at hand: a place by the nose
//   is tagged only within about 11,700, and the giant is 54,000 off
// - the crossing (traffic.js's cross, on parks.js's arrivalLane), asked for
//   1 s in and again whenever none of it flies until it has passed in front
//   of the home system: a change of crew clears every group, and a ship of
//   no side once had none. Never at a held pose: one flying as a pose is
//   held is ended, so what a pose measures doesn't hang on how long the page
//   took to draw
// - a resume by a generated place settled once its sector is at hand: a
//   planet or a moon has gone on round its orbit while you were away, so the
//   pilot's offset from it is put back on it where it is now; a place that
//   stays put (a system, a station, a fixed thing) leaves the ship exactly
//   where it was, since lane 3's here() names the system all through its
//   zone and parking there would take a pilot between the planets out to its
//   ring; and a generated body that has come onto the spot, which the start
//   couldn't see, has the ship parked off it
// - the saves: on a cadence (every 5 s at most, after 20 units of flight or
//   a change of place), at once when a place is arrived or docked at, as
//   the page goes and as the scene goes; and never held, diving, on foot,
//   crashing, jumping, frozen, in a solid's air or the Maw's pull, nor while
//   a resume is still to be settled (its place and time are the save's
//   until then). The dive's hand-over to the planet's page writes the last
//   ship that passed all of those, with the planet as its place (lane 5b's
//   hand-on), at the shared clock's time it passed them, so a resume by the
//   moving planet puts its offset back. So does the page going, or the
//   scene, with nothing but `frozen` in the way: main's flight menu, opened
//   offline, freezes the scene, and a reload, a closed tab or a phone's
//   switch of apps with it open would else resume up to 5 s of flight back.
//   None in a pocket universe
// - the cadence looks every LOOK s of wall clock, not every frame: here()
//   and the guards make small lists and walk every generated body, so they
//   are asked a few times a second. The last ship that passed is one
//   object, written over
// - starting over: lib/restart.js says so (RESTARTING) before it forgets
//   the visit's keys, and the reload it makes fires pagehide after the key
//   is gone; so from then on nothing is written, however it's asked
// - the cockpit's portal arrival: Rick's cruiser launched through his portal
//   goes on into his dimension, the Curve, once it flies (lib/arrival.js; the cockpit's
//   flash notes it, and the scene takes it as it's made or as tp:arrive
//   says), and the arrival gives way to it
//
// Why making it calls no thunk: it's made where the scene's own clock
// (wall), state and size are still in their temporal dead zone, so a thunk
// called then throws and the scene doesn't build. It reads takeArrival
// (lib/arrival.js's, which needs no scene) and adds its listeners, nothing
// more; the portal's 12 s are stamped on the first update or portalDue.
//
// FIRST = { line, cross, crossBy, name }: the line's seconds of wall clock; the crossing first asked
//   for `cross` s of the scene's clock past the spawn, and asked again until `crossBy`; the giant's
//   naming tried for `name` s of it
// LOOK: the seconds of wall clock between the cadence's looks
// createFirstMinute({ saves, shared, places, traffic, events, charted, note(text, s), invalidate(),
//   travel(id, drive), crew(sector), bodies(), onFoot(), frozen(), here(), shown(), wall(), now(), view(),
//   rand = Math.random, win, doc, takeArrival }) → {
//   start({ sel, link }) → Start (spawn()'s second argument), started(ship), update(dt, state),
//   heard(e), straightIn() → boolean, portalDue(state) → boolean, save(reason) → boolean,
//   lineUp() → boolean, deepHeld(ship) → boolean,
//   debug: { plan(), arrival(), saved(), lane(), line(), offset(), save(reason) }, dispose() }
//   saves: rt.saves; shared: the shared universe, not a pocket; places: lane 3's scenePlaces (park,
//   find, fetch, missing, resolve, solids); traffic: traffic.js's (null under reduced motion); events:
//   lane 4b's sceneEvents; charted: lane 6b's sceneChart. crew(sector) sets the traffic's crew for the
//   sector the ship starts in (layout.js's mapSectorOf; the scene's crewAt its kind). bodies() is the
//   Expanse's built bodies ([{ id, at, r }]), here() the generated place the ship is at, shown()
//   whether the canvas is shown (its box's data-gl is 'on'), wall() the page's seconds, now() the
//   shared clock (a save's t), worldT() the hand-made worlds' clock (worldsNow.js: a save's t beside a
//   world that goes round its star; now() unless given), view() the canvas and its open part
//   (parks.js's View). `state` is the
//   scene's: ship, clock, held, flown, dive, crash, jump, auto, kind, at, yaw, carryT and arrived.
//   carryT is the shared clock the scene's carry by a moving place goes on from (places/carry.js):
//   held at now() while a resume waits to settle, and set to it as the settle parks the ship off a
//   body, so the motion the settle catches up on isn't carried as well; and the time a save's t and
//   debug.offset() read, the ship's place being for the carry's time, not the clock's. arrived is a
//   trip's end, a new { id } each time: a settle that moves the ship ends one at the place, which lane
//   3's here() prefers, as its own keeps the system a still ship was in before the settle, and
//   carries the ship only by the place it's at
// lineUp(): the line still to come or on screen (the scene's note is its); deepHeld(ship): the crews'
//   'deep' event held, while the line is up and, at an arrival, with the ship within HOME_KEEP of home
// straightIn(): a resume starts with the camera behind the ship, not swooping in from the home
//   overview, which from millions out would cross the universe in a blur; the arrival, a pick and a
//   link frame as before
// debug.plan(): start.js's Plan with `settled` (null; 'kept', 'moved' or 'parked' once a resume by a
//   generated place is settled), or null before the spawn; arrival(): parks.js's arrivalAt object, the
//   one made again once it is; saved(): readSaved(saves); lane(): the crossing's group id while it
//   flies; line(): { text, from, until } on wall()'s clock once noted; offset(): the ship less the
//   place it's at (where it is now), or null

import { takeArrival as takeArrivalNow } from '../../../lib/arrival';
import { RESTARTING } from '../../../lib/restart';
import { HOME_KEEP } from '../../expanse/shared/arrival';
import { mapSectorOf } from '../layout';
import { destinationById } from '../nav';
import { atTime, isPlaceId } from '../places/ids';
import { PACE } from '../ship';
import { ARRIVAL_WORDS } from '../words';
import { ARRIVAL_ID, ARRIVAL_VIEW, arrivalLane, arrivalPark, isMeasured } from './parks';
import { startPlan } from './start';
import { WHERE, clearToResume, goesRound, inTheWay, readSaved, whereOf, writeSaved } from './where';

export const FIRST = Object.freeze({ line: 6, cross: 1, crossBy: 20, name: 60 });
export const LOOK = 0.25; // (a few frames at 60 a second; every frame in software GL, at one or two)

const PORTAL = 12; // (seconds of the wall's the portal's arrival is kept for the cruiser to fly out and through)
const AWAY = 200; // (the crossing isn't asked for once the ship is this far from its park)
const DRIFT = 50; // (a resume isn't settled once something else has moved the ship this far: a trip, a teleport)
const gap = (s, p) => Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z);
const spot = (s) => ({ x: s.x, y: s.y, z: s.z, heading: s.heading });

export function createFirstMinute({
  saves = null,
  shared = false,
  places = null,
  traffic = null,
  events = null,
  charted = null,
  note = () => {},
  invalidate = () => {},
  travel = () => {},
  rise = null,
  crew = () => {},
  bodies = () => [],
  onFoot = () => false,
  frozen = () => false,
  here = () => null,
  shown = () => true,
  wall = () => performance.now() / 1000,
  now = () => 0,
  worldT = now,
  view = () => null,
  rand = Math.random,
  win = typeof window !== 'undefined' ? window : null,
  doc = typeof document !== 'undefined' ? document : null,
  takeArrival = takeArrivalNow,
} = {}) {
  let plan = null;
  let link = null;
  let st = null; // (the scene's state, as the last update had it: an event or the page going reads it)
  let born = null; // (the scene's clock at the first update after the spawn)
  let arrival = null;
  let laneView = null; // (the view the arrival's park was made for)
  let kept = false; // (the arrival touched, flown, held or off its park: it no longer follows the open part)
  let line = null;
  let wantLine = false;
  let naming = false;
  let crossing = false; // (still to cross, or crossing: watched for a held pose)
  let lane = null;
  let crossed = false;
  let settling = false;
  let shifted = false;
  let parkedOff = false;
  let put = null; // (where the settle last left the ship)
  let last = null; // (the last write: { place, at, when })
  let lastShip = null; // (the last ship that passed every guard, and the shared clock's `t` then: one object, written over)
  let looked = -Infinity; // (the wall's time of the cadence's last look)
  let restarting = false;
  let portal = null; // ({ sector, until }: the cockpit's portal arrival)

  // the cockpit's portal arrival: taken now (no wall clock yet: its 12 s are stamped once there is one)
  const sector = takeArrival();
  if (sector) portal = { sector, until: null };
  const stamp = () => {
    if (portal && portal.until === null) portal.until = wall() + PORTAL;
  };

  const placeOf = (s) => here() ?? s.at ?? s.beside ?? null; // (beside: a deep star's planet, which only the carry knows the ship is at, worldCarry.js)
  // (the shared clock's time the ship's place is for: each frame carries it to the time the frame before had, then
  // moves the clock on, so a save's t and the offset read are the carry's, else the clock)
  const timeOf = (s) => s?.carryT ?? now();
  const unsafe = (s, still = frozen()) => !s?.ship || Boolean(s.held || s.dive || s.crash || s.jump) || onFoot() || still || !clearToResume(s.ship, bodies(), places?.solids?.() ?? []);
  const unsettled = () => settling && plan?.settled === null;
  // (beside a hand-made world that goes round its star, or a deep star's planet, the time kept is the worlds'
  // clock's: the scene's, which stands still with motion reduced while the shared one reads 0. where.js's shipNow)
  const write = (ship, place, t = timeOf(st), wt = worldT()) => {
    if (!shared || restarting || !ship) return false;
    const w = whereOf(ship, { place, t: goesRound(place) ? wt : t });
    if (!w || !writeSaved(saves, w)) return false;
    last = { place, at: [ship.x, ship.y, ship.z], when: wall() };
    return true;
  };
  const save = () => {
    if (!st || unsafe(st) || unsettled()) return false;
    return write(st.ship, placeOf(st));
  };
  // as the page goes or the scene does: frozen and nothing else in the way, the scene holds the ship and the cadence
  // writes nothing, so the last ship that passed every guard is written, unless a write since holds it already
  const saveGoing = () => {
    if (save() || !st || !lastShip || !frozen() || unsafe(st, false) || unsettled()) return;
    if (!last || lastShip.when > last.when) write(lastShip, lastShip.place, lastShip.t, lastShip.wt);
  };

  // the line: where you are, once the canvas can be seen; up from the spawn till it's down
  const lineUp = () => wantLine || (line !== null && wall() < line.until);
  const lineStep = (s) => {
    if (!wantLine) return;
    if (s.held || portal) {
      wantLine = false;
      return;
    }
    if (!shown()) return;
    wantLine = false;
    const name = plan.kind === 'resume' && plan.place ? (destinationById(plan.place, { place: (id) => places?.resolve?.(id) ?? null })?.name ?? null) : null;
    const text = plan.kind === 'resume' ? ARRIVAL_WORDS.back(name) : ARRIVAL_WORDS.here;
    note(text, FIRST.line);
    const w = wall();
    line = { text, from: w, until: w + FIRST.line };
  };

  // the giant, known by name once the core's sector is at hand
  const nameStep = (age) => {
    if (!naming) return;
    if (age > FIRST.name) {
      naming = false;
      return;
    }
    if (!places?.resolve?.(ARRIVAL_ID)) return;
    naming = false;
    charted?.named?.([ARRIVAL_ID]);
  };

  // the crossing: asked for until it has passed in front of the home system; ended at a held pose
  const flying = () => (lane === null ? null : (traffic?.progress?.(lane) ?? null));
  const crossStep = (s, age) => {
    if (!crossing) return;
    if (s.held) {
      if (flying() !== null) traffic.end(lane);
      lane = null;
      crossing = false;
      return;
    }
    if (age < FIRST.cross) return;
    const k = flying();
    if (k !== null) {
      if (k >= 0.5) crossed = true;
      return;
    }
    if (crossed || age > FIRST.crossBy || s.flown || portal || !traffic || gap(s.ship, arrival.ship) > AWAY) {
      lane = null;
      crossing = false;
      return;
    }
    lane = traffic.cross(arrivalLane(arrival, laneView), { speed: ARRIVAL_VIEW.lane.speed * PACE }) ?? null;
  };

  // the arrival made again for the canvas once it's measured, and again as its open part changes while the arrival is
  // as it was; a crossing flying across the view before is ended, and crossStep lays it again across this one, unless
  // it's past half way (crossStep lays none then, so ended it would vanish in mid-flight: it flies on, the old lane)
  const sameView = (a, b) => Boolean(a && b) && a.w === b.w && a.h === b.h && ['x', 'y', 'w', 'h', 'sx', 'sy'].every((k) => a.rect?.[k] === b.rect?.[k]);
  const remakeStep = (s) => {
    if (kept || plan.kind !== 'arrival') return;
    const v = view();
    if (!isMeasured(v) || sameView(v, laneView)) return;
    if (s.flown || s.held || portal || gap(s.ship, arrival.ship) > 1) {
      kept = true;
      return;
    }
    const { turn, near } = arrival;
    arrival = { ...arrivalPark({ turn, near, view: v }), giant: ARRIVAL_ID, turn, near };
    laneView = v;
    s.ship = { ...s.ship, ...arrival.ship };
    s.yaw = -arrival.ship.heading;
    const k = flying();
    if (crossed || (k !== null && k >= 0.5)) return;
    if (k !== null) traffic.end(lane);
    lane = null;
  };

  // a resume by a generated place, settled once its sector's at hand
  const settleStep = (s, age) => {
    if (!settling) return;
    if (age >= WHERE.settle || s.flown || s.held || s.auto || s.jump || gap(s.ship, put) > DRIFT) {
      settling = false;
      return;
    }
    if (!shifted) {
      // (the scene's carry by a moving place held at the clock till then: the saved spot is by the planet as it was,
      // and from the page's start the carry would move the ship again by all the settle catches up on)
      s.carryT = now();
      const d = places?.find?.(plan.place) ?? null;
      if (d) {
        shifted = true;
        const a = d.moving ? atTime(d, now()) : null;
        const b = d.moving ? atTime(d, plan.saved.t) : null;
        if (a && b) {
          s.ship = { ...s.ship, x: s.ship.x + a[0] - b[0], y: s.ship.y + a[1] - b[1], z: s.ship.z + a[2] - b[2] };
          s.arrived = { id: plan.place }; // (a trip's end there: lane 3's here() keeps the system a still ship came in at)
          put = spot(s.ship);
          plan.settled = 'moved';
        } else plan.settled = 'kept';
      } else if (places && !places.missing(plan.place)) {
        shifted = true; // (its sector's at hand, and doesn't hold it: left where it is)
        plan.settled = 'kept';
      }
    }
    if (parkedOff) return;
    const hit = inTheWay(s.ship, bodies(), places?.solids?.() ?? []);
    if (!hit || !isPlaceId(hit.id)) return;
    parkedOff = true;
    const p = places?.park?.(hit.id, [s.ship.x, s.ship.z]) ?? null;
    if (!p) return;
    s.ship = { ...s.ship, ...p };
    s.carryT = now();
    s.arrived = { id: hit.id };
    put = spot(s.ship);
    plan.settled = 'parked';
  };

  // the cadence: a look every LOOK s, before here() and the guards are asked
  const keep = (ship, place, when) => {
    lastShip ??= { x: 0, y: 0, z: 0, heading: 0, t: 0, wt: 0, place: null, when: 0 };
    lastShip.x = ship.x;
    lastShip.y = ship.y;
    lastShip.z = ship.z;
    lastShip.heading = ship.heading;
    lastShip.t = timeOf(st);
    lastShip.wt = worldT();
    lastShip.place = place;
    lastShip.when = when;
  };
  const saveStep = (s) => {
    if (!shared || restarting) return;
    const w = wall();
    if (w - looked < LOOK) return;
    looked = w;
    const place = placeOf(s);
    if (!last) {
      last = { place, at: [s.ship.x, s.ship.y, s.ship.z], when: w };
      return;
    }
    if (unsafe(s)) return;
    keep(s.ship, place, w);
    if (unsettled()) return;
    if (place !== last.place) write(s.ship, place);
    else if (w - last.when >= WHERE.every && Math.hypot(s.ship.x - last.at[0], s.ship.y - last.at[1], s.ship.z - last.at[2]) >= WHERE.moved) write(s.ship, place);
  };

  const onArrive = () => {
    const next = takeArrival();
    if (!next) return;
    portal = { sector: next, until: wall() + PORTAL };
    invalidate();
  };
  const onHide = () => saveGoing();
  const onHidden = () => {
    if (doc?.hidden) saveGoing();
  };
  const onRestart = () => {
    restarting = true;
  };
  win?.addEventListener?.('tp:arrive', onArrive);
  win?.addEventListener?.('pagehide', onHide);
  win?.addEventListener?.(RESTARTING, onRestart);
  doc?.addEventListener?.('visibilitychange', onHidden);

  const debug = {
    plan: () => plan,
    arrival: () => arrival,
    saved: () => readSaved(saves),
    lane: () => (flying() === null ? null : lane),
    line: () => line,
    offset() {
      const s = st?.ship;
      const id = st ? (placeOf(st) ?? plan?.place ?? null) : null;
      if (!s || !id) return null;
      const hand = destinationById(id);
      const d = hand ? null : (places?.resolve?.(id) ?? null);
      const at = hand ? hand.at : d ? atTime(d, timeOf(st)) : null;
      return at ? [s.x - at[0], s.y - at[1], s.z - at[2]] : null;
    },
    save: () => save(),
  };

  return {
    start({ sel = null, link: to = null, risen = false } = {}) {
      link = to;
      const saved = shared && !sel && !to ? readSaved(saves) : null;
      const v = view();
      plan = { ...startPlan({ sel, link: to, risen, saved, shared, view: v, rand, places }), settled: null };
      arrival = plan.arrival ?? null;
      laneView = v;
      kept = false;
      born = null;
      line = null;
      wantLine = naming = crossing = crossed = settling = shifted = parkedOff = false;
      lane = null;
      put = spot(plan.ship);
      if (plan.kind === 'resume' && plan.settle) {
        settling = true;
        Promise.resolve(places?.fetch?.(plan.place)).catch(() => {}); // (its sector asked for now: one worker build)
      }
      return plan.ship;
    },
    started(ship) {
      if (!plan) return;
      // spawn() levels a new hull. Restore the arrival's view on a measured
      // tablet, as remakeStep does when the measurement follows the spawn.
      if (ship && arrival && !portal) ship.pitch = arrival.ship.pitch;
      if (ship) crew(mapSectorOf(ship.x, ship.y, ship.z)); // (the scene set it before the spawn, from no ship: the main map's)
      // (a link whose sector hadn't come: by the jump once it does; back up out of that place's flight, put over its
      // air once it does, before the map is shown: ./rise.js, the scene's `rise`)
      if (plan.travel) plan.rise && rise ? rise(link) : travel(link, 'hyper');
      if (!link) events?.arrive?.(); // (a new pilot's first minute: a gentle event, never an ambush)
      if (portal) return; // (the arrival gives way to Rick's portal)
      if (plan.kind === 'arrival') wantLine = naming = crossing = true;
      else if (plan.kind === 'resume') wantLine = true;
    },
    update(dt, state) {
      stamp();
      st = state;
      if (!plan || !state?.ship) return;
      if (born === null) born = state.clock;
      const age = state.clock - born;
      remakeStep(state);
      lineStep(state);
      nameStep(age);
      crossStep(state, age);
      settleStep(state, age);
      saveStep(state);
    },
    heard(e) {
      if (e?.type === 'land' && e.what === 'hand') {
        if (lastShip) write(lastShip, e.id ?? null, lastShip.t, lastShip.wt); // (the dive's: the ship as the dive began, at its time then, the planet as its place)
        return;
      }
      if (e?.type !== 'place' || (e.what !== 'arrive' && e.what !== 'dock')) return;
      if (st && !unsafe(st) && !unsettled()) write(st.ship, e.id ?? placeOf(st));
    },
    straightIn: () => plan?.kind === 'resume',
    lineUp,
    deepHeld: (ship) => lineUp() || (plan?.kind === 'arrival' && Boolean(ship) && Math.hypot(ship.x, ship.y, ship.z) < HOME_KEEP),
    portalDue(state) {
      if (!portal) return false;
      stamp();
      if (wall() > portal.until) {
        portal = null;
        return false;
      }
      if (state.kind !== 'cruiser' || !state.ship || state.jump || state.held) return false;
      // (through the gun's portal, which from the map opens on the Curve: scene.js's gunThrough, gunPortal.js)
      portal = null;
      return true;
    },
    save,
    debug,
    dispose() {
      saveGoing();
      win?.removeEventListener?.('tp:arrive', onArrive);
      win?.removeEventListener?.('pagehide', onHide);
      win?.removeEventListener?.(RESTARTING, onRestart);
      doc?.removeEventListener?.('visibilitychange', onHidden);
    },
  };
}
