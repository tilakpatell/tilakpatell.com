// Docking into a station's bay, as states and their ways out. Pure (no
// React, DOM or three.js): the scene sends what happened, and reads back
// where the dock is.
//
// The ship is run in onto the station's mouth (gunPull.js's runIn), and the
// stick takes it back until it crosses the mouth's field. In the bay a lift
// takes it down while the interior is built and warmed: two to four seconds
// by the station's size, its lamps counting down, then held with a lamp going
// round until the inside is ready, so nothing waits on a frozen frame. Inside
// you walk; boarding (E by the ship, or the ground menu's “Leave the station”)
// sends the lift back up, and the ship launches out of the mouth onto the map,
// facing out, flying again once it is past the field. A build that fails, or
// one held too long, sends the lift back up as if you had boarded.
//
// A home station (homeBays.js) has one more way out: `page`, into its page,
// from the run in once the ship is past the mouth's field (the way straight to
// the page) or from inside (its screen, or O); the page then comes up over it,
// and the dock is let go with the map. Come back from the page, the ship
// launches out of the bay (`launching`).
//
// DOCK_PHASES: 'runIn', 'lift', 'inside', 'rise', 'launch', 'page'
// LIFT = { small, middle, big, hold, lamps, round }: the seconds the lift takes
//   down (and up) at each station size, the most it is held past that before
//   it gives up, its lamps, and how many lamps a second the held one goes round
// liftTime(size) → seconds: LIFT[size], middle's for any other size
// docking(station, now) → the first state: { phase: 'runIn', station, since:
//   now, field: false, ready: false, failed: false }. station: { id, size, … },
//   kept as given
// dockStep(s, ev) → the next state, or null once flying again. ev: { type, now }:
//   stick   runIn before the field → null; otherwise nothing
//   field   runIn: the ship is past the mouth's field (field: true)
//   arrived runIn: in the bay → lift
//   ready   runIn or lift: the inside is built and warmed (ready: true)
//   tick    lift → inside once its time is up and the inside ready, → rise
//           (failed) once held LIFT.hold past it; rise → launch once its time is up
//   board, leave   inside → rise
//   page    runIn past the field, or inside → page (held there till abort)
//   fail    runIn → null (nothing to take down); lift → rise (failed)
//   clear   launch: past the field → null
//   abort   anything → null (the page leaving, a reset)
//   Anything else, or an event a phase has no way out by, is the same state
//   back (the same object). A state that moves is a new object, `since` the
//   event's now.
// liftLamps(s, now) → { of, lit, round } for lift and rise (null otherwise):
//   `of` lamps, `lit` of them still lit as the time runs down (of at the start,
//   0 at the end), and once the time is up and the lift held, `round` the one
//   lamp going round (0 … of − 1), else null
// launching(station, now) → a state already launching: the ship out of the bay's mouth (a home
//   station's, come back from its page)
// walkable(s) → whether you are on foot (inside)
// onMap(s) → whether the map is drawn and stepped: no state, runIn or launch
//   (the lift, the inside and the rise hide it)
// takesBack(s) → whether the stick still takes the ship back (runIn, before
//   the field)

export const DOCK_PHASES = Object.freeze(['runIn', 'lift', 'inside', 'rise', 'launch', 'page', 'arrival']);
export const LIFT = Object.freeze({ small: 2, middle: 3, big: 4, hold: 30, lamps: 8, round: 6 });

export const liftTime = (size) => (size === 'small' || size === 'middle' || size === 'big' ? LIFT[size] : LIFT.middle);

export function docking(station, now) {
  return { phase: 'runIn', station, since: now, field: false, ready: false, failed: false };
}

export function launching(station, now) {
  return { phase: 'launch', station, since: now, field: true, ready: true, failed: false };
}

const to = (s, phase, now, more) => ({ ...s, ...more, phase, since: now });

export function dockStep(s, ev) {
  if (!s || !ev) return s ?? null;
  const now = ev.now ?? s.since;
  if (ev.type === 'abort') return null;
  const t = now - s.since;
  const L = liftTime(s.station?.size);
  switch (s.phase) {
    case 'runIn':
      if (ev.type === 'stick') return s.field ? s : null;
      if (ev.type === 'field') return s.field ? s : { ...s, field: true };
      if (ev.type === 'ready') return s.ready ? s : { ...s, ready: true };
      if (ev.type === 'page') return s.field ? to(s, 'page', now) : s;
      if (ev.type === 'ontoDeck') return to(s, 'arrival', now);
      if (ev.type === 'arrived') return to(s, 'lift', now);
      if (ev.type === 'fail') return null;
      return s;
    case 'arrival':
      if (ev.type === 'ready') return { ...s, ready: true };
      if (ev.type === 'landed' && s.ready) return to(s, 'inside', now);
      if (ev.type === 'fail' || (ev.type === 'tick' && t >= LIFT.hold)) return to(s, 'rise', now, { failed: true });
      return s;
    case 'lift':
      if (ev.type === 'ready') return s.ready ? s : { ...s, ready: true };
      if (ev.type === 'fail') return to(s, 'rise', now, { failed: true });
      if (ev.type === 'tick') {
        if (t >= L && s.ready) return to(s, 'inside', now);
        if (t >= L + LIFT.hold) return to(s, 'rise', now, { failed: true });
      }
      return s;
    case 'inside':
      if (ev.type === 'board' || ev.type === 'leave') return to(s, 'rise', now);
      if (ev.type === 'page') return to(s, 'page', now);
      return s;
    case 'rise':
      if (ev.type === 'tick' && t >= L) return to(s, 'launch', now);
      return s;
    case 'launch':
      if (ev.type === 'clear') return null;
      return s;
    default:
      return s;
  }
}

export function liftLamps(s, now) {
  if (s?.phase !== 'lift' && s?.phase !== 'rise') return null;
  const L = liftTime(s.station?.size);
  const t = Math.max(0, now - s.since);
  const of = LIFT.lamps;
  const lit = Math.max(0, Math.min(of, Math.ceil(of * (1 - t / L))));
  const round = t >= L ? Math.floor((t - L) * LIFT.round) % of : null;
  return { of, lit, round };
}

export const walkable = (s) => s?.phase === 'inside';
export const onMap = (s) => !s || s.phase === 'runIn' || s.phase === 'launch';
export const takesBack = (s) => s?.phase === 'runIn' && !s.field;
