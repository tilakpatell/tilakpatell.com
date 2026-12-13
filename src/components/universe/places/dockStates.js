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
// launches out of the bay (`venting`).
//
// A home station's bay has doors, and its going in and out are filmed: in,
// the ship settles in the mouth and the doors shut on it, the lamps either
// side going round, the bay pressurised (`seal`), before the lift; out, the
// lift up into the bay, the air let out and the doors opened on the ship
// (`vent`), before the launch. A trader's bay has none: the lift straight
// from the run in, and the launch straight from the lift.
//
// The lift is seen to start in the bay and to end there, so the cut to its
// shaft and back says where the ship went: once the bay has its air, the
// deck under the ship goes down with it into its well (the seal's last
// SEAL.sink seconds, `sink` 0 … 1), and back from below it comes up out of
// the well as the air starts to go (VENT.rise). A seal that failed never
// went down: its vent starts with the ship on the deck.
// (proofs/Proofs/BayLift.lean: `sink_down`, `rise_starts_down`, `rise_up`)
//
// DOCK_PHASES: 'runIn', 'seal', 'lift', 'inside', 'rise', 'vent', 'launch', 'page'
// SEAL = { time, shut: [from, to], air: [from, to], sink: [from, to] }: the seconds the seal takes, the doors
//   shutting, the air coming in and the deck going down, in its seconds; VENT = { time, rise, air, open, burst,
//   jam }: the deck coming up, the air going out, then the doors opening; from `burst` seconds in the boost takes
//   the ship out through them, and they open at `jam` of the pace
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
//   arrived runIn: in the bay → lift (a home station's: → seal)
//   ready   runIn, seal or lift: the inside is built and warmed (ready: true)
//   tick    seal → lift once its time is up; lift → inside once its time is up and the inside ready, → rise
//           (failed) once held LIFT.hold past it; rise → launch once its time is up (a home station's: → vent);
//           vent → launch once its time is up
//   board, leave   inside → rise
//   page    runIn past the field, or inside → page (held there till abort)
//   fail    runIn → null (nothing to take down); seal → vent (failed: the doors opened again); lift → rise
//           (failed)
//   burst   vent, once its air is out and its doors are on the way open (VENT.burst): → launch, burst: true,
//           opened: the seconds into the vent it went (the boost held: out between doors still opening)
//   clear   launch: past the field → null
//   abort   anything → null (the page leaving, a reset)
//   Anything else, or an event a phase has no way out by, is the same state
//   back (the same object). A state that moves is a new object, `since` the
//   event's now.
// liftLamps(s, now) → { of, lit, round } for lift and rise (null otherwise):
//   `of` lamps, `lit` of them still lit as the time runs down (of at the start,
//   0 at the end), and once the time is up and the lift held, `round` the one
//   lamp going round (0 … of − 1), else null
// launching(station, now) → a state already launching: the ship out of the bay's mouth
// venting(station, now) → a state letting the air out of a home station's bay, the launch after it
//   (come back from its page)
// bayAt(s, now) → { shut, air, sink, stage, alarm } in seal and vent (null otherwise): the doors, 0 open … 1
//   shut, eased; the air in the bay, 0 … 1; sink: the deck under the ship, 0 level with the bay's … 1 down in
//   its well, eased; stage: 'shutting', 'pressurising', 'pressurised' (seal) or
//   'venting', 'opening', 'open' (vent); alarm: the lamps going round (the doors or the air on the move).
//   A launch that burst out of the vent goes on opening its doors, at VENT.jam of the vent's pace (the ship
//   shoving through them), null once they're open
// walkable(s) → whether you are on foot (inside)
// onMap(s) → whether the map is drawn and stepped: no state, runIn, seal, vent or launch
//   (the lift, the inside and the rise hide it)
// takesBack(s) → whether the stick still takes the ship back (runIn, before
//   the field)

export const DOCK_PHASES = Object.freeze(['runIn', 'seal', 'lift', 'inside', 'rise', 'vent', 'launch', 'page']);
export const LIFT = Object.freeze({ small: 2, middle: 3, big: 4, hold: 30, lamps: 8, round: 6 });
export const SEAL = Object.freeze({ time: 4.3, shut: Object.freeze([0.3, 1.5]), air: Object.freeze([1.1, 3.1]), sink: Object.freeze([3.3, 4.2]) });
export const VENT = Object.freeze({ time: 3.4, rise: Object.freeze([0.1, 1]), air: Object.freeze([0.2, 1.8]), open: Object.freeze([1.9, 3.1]), burst: 2.15, jam: 0.5 });

// (a home station's bay has doors: its going in and out filmed)
const doors = (s) => s?.station?.type === 'home';

export const liftTime = (size) => (size === 'small' || size === 'middle' || size === 'big' ? LIFT[size] : LIFT.middle);

export function docking(station, now) {
  return { phase: 'runIn', station, since: now, field: false, ready: false, failed: false };
}

export function launching(station, now) {
  return { phase: 'launch', station, since: now, field: true, ready: true, failed: false };
}

export function venting(station, now) {
  return { phase: 'vent', station, since: now, field: true, ready: true, failed: false };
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
      if (ev.type === 'arrived') return to(s, doors(s) ? 'seal' : 'lift', now);
      if (ev.type === 'fail') return null;
      return s;
    case 'seal':
      if (ev.type === 'ready') return s.ready ? s : { ...s, ready: true };
      if (ev.type === 'fail') return to(s, 'vent', now, { failed: true, flat: true }); // (flat: it never went down)
      if (ev.type === 'tick' && t >= SEAL.time) return to(s, 'lift', now);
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
      if (ev.type === 'tick' && t >= L) return to(s, doors(s) ? 'vent' : 'launch', now);
      return s;
    case 'vent':
      if (ev.type === 'tick' && t >= VENT.time) return to(s, 'launch', now);
      if (ev.type === 'burst' && t >= VENT.burst) return to(s, 'launch', now, { burst: true, opened: t });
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

const span = (t, [a, b]) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const ease = (k) => k * k * (3 - 2 * k);

export function bayAt(s, now) {
  if (s?.phase === 'launch' && s.burst) {
    // (shoved as the ship goes through them: they grind open at VENT.jam of their pace)
    const v = bayAt({ ...s, phase: 'vent', since: 0 }, s.opened + Math.max(0, now - s.since) * VENT.jam);
    return v && v.shut > 0 ? v : null;
  }
  if (s?.phase !== 'seal' && s?.phase !== 'vent') return null;
  const t = Math.max(0, now - s.since);
  if (s.phase === 'seal') {
    const shut = ease(span(t, SEAL.shut));
    const air = span(t, SEAL.air);
    return { shut, air, sink: ease(span(t, SEAL.sink)), stage: shut < 1 ? 'shutting' : air < 1 ? 'pressurising' : 'pressurised', alarm: air < 1 };
  }
  const air = 1 - span(t, VENT.air);
  const shut = 1 - ease(span(t, VENT.open));
  return { shut, air, sink: s.flat ? 0 : 1 - ease(span(t, VENT.rise)), stage: air > 0 ? 'venting' : shut > 0 ? 'opening' : 'open', alarm: shut > 0 };
}

export const walkable = (s) => s?.phase === 'inside';
export const onMap = (s) => !s || s.phase === 'runIn' || s.phase === 'seal' || s.phase === 'vent' || s.phase === 'launch';
export const takesBack = (s) => s?.phase === 'runIn' && !s.field;
