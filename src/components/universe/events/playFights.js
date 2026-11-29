// The fights played (fights.js's rules): a jump pulled up short by pirates,
// and the law after a runner. One player of the events' contract
// (sceneEvents.js), registering each while it runs: one of each kind at a
// time. It draws nothing of its own: the pirates and the police are the
// hunters' (hunters.js), the runner one of traffic's (traffic.js's escort).
//
// createFightsPlay(deps) → {
//   kinds: ['waylay', 'smuggler'],
//   spool(j, ship, ctx): a jump spooling up (the scene's events tell every
//     player once a jump): marked for a waylay when a check asked for the
//     next one (markJump: past the roll, the arrival's minute and the
//     director, but never one canWaylay leaves out), or when the roll hits
//     (waylayChance, by the system's hazard, the heat and the shields),
//     canWaylay allows it and the director would bring one now
//     (ctx.director.allows); either way a check's mark is used up,
//   markJump() → true (false with no hunters: reduced motion): the next jump
//     to spool is a check's to waylay,
//   outOfJump(j, park) → park: a marked jump's park pulled up short of it
//     (waylayPark, 1,500 to 6,000 short, in the destination's own sector,
//     clear of its bodies read from its rows, `places.sector(key)`, and of the
//     frame's solids), and the waylay armed; packs nothing (the jump's own
//     clears come after); the park as given for any other jump, a marked one
//     whose sector isn't at hand, or no room,
//   afterJump(j, park, ctx) → event: with the waylay armed for this jump,
//     no dock opens (lane 3's state.arrived goes), the side's pirates drop in
//     ahead and hold the drive down (interdict), the HUD says so, the director
//     counts it as its last (ctx.director.noted), 'waylay' is registered (big)
//     and the trip's cut short: { type: 'arrived', id, done: false }; else
//     { type: 'jumped', id }, a jump's own,
//   start(id, ship, ctx) → whether it started: 'waylay' with a jump going
//     marks it (the director's pick, or forced) if canWaylay allows it; with
//     none, forced only: the jump's flash where you are and the pirates in
//     ahead, as a waylaid jump's; 'smuggler', a runner of the side's (its
//     civil kind, outlawed, on smugglerLane at SMUGGLER.speed times its
//     speed) and the side's police after it; false with no hunters, traffic
//     or police, no room, or one already on,
//   update(dt, t, live) → moving (false: nothing of its own to draw): the
//     waylay let go once its pirates have gone (or after the most it lasts,
//     half again); the chase ended at smugglerEnd (the runner shot down, past
//     SMUGGLER.away or off the end of its lane, or the police gone),
//   running(), count, busy (both hold the director), drop(id), clear() (lets
//     go of both, and keeps a jump's mark and the armed waylay: the jump's
//     way out clears between outOfJump and afterJump), dispose(),
// }
// deps: values `hunters` and `traffic` (null with reduced motion), `places`
// (lane 3's: sector(key)), `rand` (the draws; the roll is ctx.rand); and,
// read when wanted, `state()` (ship, jump, then, arrived, heat, shield),
// `side()` (the scene's holder-aware side), `emit` (the crew's lines),
// `note(text)` (the HUD's), `flash(park)` (the jump's flash at a point:
// crashFx's arrival), `spaceT()` (the shared clock), `solids()` (the frame's).

import { parseSpaceId } from '../../../lib/space/address.js';
import { EVENTS } from '../director';
import { SOLIDS } from '../ship';
import { pick as pickFaction } from '../sides';
import { TYPES } from '../traffic';
import { EVENT } from '../words';
import { SMUGGLER, bodiesOf, canWaylay, smugglerEnd, smugglerLane, waylayChance, waylayPark } from './fights';

export const FIGHTS = Object.freeze(['waylay', 'smuggler']);
const PIRATES = [3, 4]; // (a waylay's pack)
const LONGEST = 1.5; // (an event held past this many times the most its row lasts is let go)

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const between = (rand, [a, b]) => a + Math.floor(rand() * (b - a + 1));

export function createFightsPlay(deps) {
  const { hunters = null, traffic = null, places = null, rand = Math.random } = deps;
  const { state, side: sideNow = () => null, emit = () => {}, note = () => {}, flash = () => {}, spaceT = () => 0, solids = () => SOLIDS } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, age, … }
  let n = 0;
  let forceNext = false; // (a check's mark: the next jump to spool)
  let marked = null; // (the jump marked, till it comes out)
  let waylaid = null; // { id }: the waylay armed, between outOfJump and afterJump

  const register = (kind, ship, at, more = {}) => {
    n += 1;
    on.set(kind, { id: `${kind}:${n}`, kind, name: EVENT.name[kind], at, big: Boolean(EVENTS[kind]?.big), from: [ship.x, ship.y ?? 0, ship.z], age: 0, ...more });
    emit({ type: 'event', id: kind });
  };
  const end = (kind) => on.delete(kind);
  const mark = (j) => {
    if (!canWaylay(j, { then: state().then, arriving: false })) return false;
    marked = j;
    return true;
  };

  // the pirates in ahead of you, holding the drive down (a waylaid jump's, or one forced)
  const ambush = (ship, side) => {
    const who = pickFaction(side, 'pirates');
    if (!who || !hunters || !ship) return false;
    hunters.pack(who, ship, { ahead: true, interdict: true, size: between(rand, PIRATES), ace: false });
    note(EVENT.waylaid);
    register('waylay', ship, [ship.x, ship.y ?? 0, ship.z], { faction: who });
    return true;
  };

  // the runner: where it is, whether it's down or away
  const runnerNow = (s) => {
    const m = s.run.ship;
    if (!m.parent) return s.run.arrived ? 'away' : 'down';
    return far([m.position.x, m.position.y, m.position.z], s.start) > SMUGGLER.away ? 'away' : 'alive';
  };
  const startSmuggler = (ship, side, ctx) => {
    const kind = side.distress?.civil;
    const police = side.police?.faction;
    if (!hunters || !traffic || !kind || !police) return false;
    const r = ctx?.rand ?? rand;
    const pts = smugglerLane(ship, r, ctx?.solids ?? solids());
    if (!pts) return false;
    const run = traffic.escort(pts, SMUGGLER.speed * (TYPES[kind]?.speed ?? 5), side, { outlaw: true });
    if (!run) return false;
    hunters.pack(police, ship, { prey: run.ship, size: between(r, SMUGGLER.police), ace: false });
    register('smuggler', ship, pts[1], { run, start: [...pts[0]], police });
    note(EVENT.smuggler);
    return true;
  };

  return {
    kinds: [...FIGHTS],
    spool(j, ship, ctx) {
      const forced = forceNext;
      forceNext = false;
      if (!hunters || !j || marked === j) return;
      if (forced) {
        mark(j);
        return;
      }
      const st = state();
      const arriving = Boolean(ctx?.director?.arriving);
      const chance = waylayChance({ hazard: ctx?.here?.system?.hazard ?? null, heat: st.heat ?? 0, arriving, calm: (st.shield ?? 100) < 50 });
      if ((ctx?.rand ?? rand)() >= chance) return;
      if (canWaylay(j, { then: st.then, arriving }) && ctx?.director?.allows?.('waylay')) marked = j;
    },
    markJump() {
      if (!hunters) return false;
      forceNext = true;
      return true;
    },
    outOfJump(j, park) {
      if (!j || marked !== j) return park;
      marked = null;
      const key = parseSpaceId(j.id)?.key ?? null;
      const sector = key && places?.sector?.(key);
      const ship = state().ship;
      if (!sector || !ship || !park) return park;
      const bodies = [...bodiesOf(sector, spaceT(), [park.x, park.y ?? 0, park.z]), ...solids()];
      const p = waylayPark([ship.x, ship.y ?? 0, ship.z], park, rand, { bodies, key });
      if (!p) return park;
      waylaid = { id: j.id };
      return p;
    },
    afterJump(j, park, ctx) {
      if (!j || waylaid?.id !== j.id) return { type: 'jumped', id: j?.id ?? null };
      waylaid = null;
      const st = state();
      st.arrived = null; // (cut short: no dock opens, lane 3's)
      ambush(st.ship, ctx?.side ?? sideNow());
      ctx?.director?.noted?.('waylay');
      return { type: 'arrived', id: j.id, done: false };
    },
    start(id, ship, ctx = null) {
      if (!FIGHTS.includes(id) || !ship || on.has(id)) return false;
      const side = ctx?.side ?? sideNow();
      if (!side) return false;
      if (id === 'smuggler') return startSmuggler(ship, side, ctx);
      // (a waylay: a jump going is marked; with none, forced, the pirates where you are)
      const j = state().jump;
      if (j) return Boolean(hunters) && mark(j);
      if (!ctx?.force || !hunters || !pickFaction(side, 'pirates')) return false;
      flash({ x: ship.x, y: ship.y ?? 0, z: ship.z, heading: ship.heading ?? 0 });
      return ambush(ship, side);
    },
    update(dt) {
      if (!on.size) return false;
      for (const s of [...on.values()]) {
        s.age += dt;
        if (s.age > LONGEST * EVENTS[s.kind].lasts[1]) end(s.kind);
        else if (s.kind === 'waylay' && !hunters?.strength(s.faction)) end(s.kind);
        else if (s.kind === 'smuggler' && smugglerEnd({ runner: runnerNow(s), police: hunters?.strength(s.police) ?? 0 })) end(s.kind);
      }
      return false;
    },
    running: () => [...on.values()].map(({ id, kind, name, at, big, from }) => ({ id, kind, name, at, big, from })),
    get count() {
      return on.size;
    },
    get busy() {
      for (const s of on.values()) if (EVENTS[s.kind]?.holds) return true;
      return false;
    },
    drop(id) {
      for (const s of on.values()) if (s.id === id) return end(s.kind);
    },
    clear() {
      on.clear();
    },
    dispose() {
      on.clear();
    },
  };
}
