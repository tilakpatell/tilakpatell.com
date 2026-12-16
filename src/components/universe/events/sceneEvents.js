// The scene's events, put together: what's round the ship (zones.js) and
// whose space it is (holder.js), the traffic it keeps (life.js), the
// director (director.js) and the players that play what it picks (the
// events' contract: playExisting.js's, and the new events' from later in the
// lane), with one list of what's going on. Every event is registered while
// it runs, so the director, the map and the checks read the same list, and
// never more run at once than the tier's budget allows.
//
// createSceneEvents(deps) → {
//   update(dt, t, live) → moving: what's round a live ship first if it's
//     somewhere new (REFRESH.moved: a jump, the rift, a teleport), then every
//     player's update, handed a ctx with a live ship or none (moving: keep
//     the frames coming), then lets go of what the ship has left ZONE.near
//     behind,
//   step(dt, live): what's round the ship (once a second of the scene's
//     clock, or after REFRESH.moved of flight), then, while there are hunters
//     (none with reduced motion): a check's soon, a held event, the director,
//   happen(id, ship, { force, hold, at, side, species }) → whether it started
//     (or was kept; `species` a check's kind for a migration: species.js's): unforced, as the director would allow it and only while nothing
//     holds the director; forced, at once; forced and held (the law's bounty),
//     past the zone but after the arrival's minute, a big one
//     (for a big one) and a full budget, kept (one at most) till then,
//   arrive(): the director's gentle minute, from now,
//   running() → Running[], busy (the director's), director (its own),
//   holder(), here() → { system, holder, core }, zones(), life(): before
//     a live ship has been anywhere, the core's (core true, life null), so
//     nothing of out there shows before the ship is known to be out there,
//   pull(ship), targets, hit(from, to, punch): every player's, gathered (a
//     battle's second fight's attackers, a waking derelict; the one empty
//     list while there's none),
//   riftExit(ship) → { park, exit } | null: the first player's answer, the
//     one whose own the rift open is first (a wormhole's: exit null, thrown
//     far by lane 4a's rule), then the rest in order (out past the core, a
//     generated system round you; null: the scene's own),
//   spot(ship) → { x, y, z } | null: somewhere out ahead, clear of what's
//     there, for a skirmish or a character (the far play's: playFar.js),
//   fights() → what's burning that isn't yours (the far play's: state.fights),
//   follow(row, lead) → whether it started: a beacon of lane 4a's followed
//     (things/index.js's press), what its lead plays (signals.js's FOLLOW)
//     forced beside it (besideBeacon), not out ahead along the nose: the
//     pilot's own act at the beacon, so over the arrival's minute, a big one
//     and a full budget; false for any other lead, with no ship, or no room,
//   cameFrom() → { id, name, at, key } | null: where you last came in from
//     far away (a wormhole event's, or one of lane 4a's wormholes), kept till
//     the next: a clear leaves it; setCameFrom({ id, name, at, sector }) sets
//     it (sector [sx, sy, sz], or its key; key: sectorKey(...sector)),
//   outOfJump(j, park) → park: where a jump comes out, as the players say
//     (a waylaid one, short of it: playFights.js), the jump's own block's
//     first word, before its clears; afterJump(j, park) → the event the
//     block ends with, after them: a player's (a waylay's { type: 'arrived',
//     id, done: false }) or the jump's own { type: 'jumped', id },
//   setStep(step, floor): the events cap by the pace's quality step,
//   clear({ jumped }): every player cleared and a held event dropped (wherever the
//     scene ends what's going on: a jump, the rift, a portal, the ship
//     change, the Maw, a crash, a held pose); a jump's own (`jumped`) keeps
//     a hail held over the hops (HOPS_HOLD), dispose(),
//   debug: { kinds(), running(), here(), life(), zones(), director, soon(id, o),
//     clear(), spotFor(kind) → { x, y, z, heading, side, out } | null, cameFrom(),
//     markJump() → whether a player took it: the next jump to spool is a
//     check's to waylay (false with none: reduced motion) },
// }
// Running = { id, kind, name, at, big, from } (from: the ship where it started)
// ctx (what a player's start, update and riftExit are handed) = { side, here,
//   zones, life, solids, force, rand, budget, at }: side the side it plays for
//   (a check's SIDES[side], else the holder-aware side()), life the traffic
//   the system round the ship keeps (life.js's, null in the core), at where
//   to play it (the caller's) or null. update's is
//   one object, set in place each frame (a player that keeps it sees it
//   change); a start's and riftExit's are their own.
// debug.soon(id, o) is a check's force: happen(id, live, { force: true, ...o })
// on the next step, whatever the arrival, the budget or the director's busy,
// counted by the director as its last (noted). debug.director is what
// __universeDebug.director was: { soon, intensity, foretell }.
// spotFor(kind) is where (and for which side) a check forces a kind, from the
// loaded sectors, nothing built: the remover by a hand-made planet, the tidal
// pull off a black hole (else the Maw), the eclipse over a generated star,
// the trader parked at a station (for Lando), the derelict off a wreck, the
// council for the Council of Ricks, anything else off the nearest generated
// system; out there, moved out along its own line till it's clear of the
// system's bodies and its station (SPOT).
//
// A jump spooling up is told to every player once (step, with hunters:
// `spool(j, ship, ctx)`), and its way out asks them where it comes out and
// what's said of it (`outOfJump`, `afterJump`); those three are handed a
// ctx with the director's say, `ctx.director`: { arriving, allows(id) (would
// it bring that now, here: the side, what's round you, the zone, the
// shields, a big one), noted(id) (one came another way) }.
//
// A player's `count`, where it has one, is how many it has running: while
// every player's is 0, nothing's asked for its running() (a frame makes no
// list); a player without one is asked every frame. A player's `ownsRift`,
// where it has one, says the rift open is its own.
//
// deps: values `play` (the existing events' player), `players` (the rest),
// `hunters` (null with reduced motion: no director), `expanse`, `places`,
// `device` ({ tier, detail }), `small`, `rand`, `director` (a test's; else
// one is made, picking only the kinds the players play); and, read when wanted, `state()`, `side()` (the scene's
// holder-aware sideHere), `busyElse(live)` (what else holds the director:
// the law, hunters on you, the set pieces, the map view, a held pose…),
// `setHolder(h)` (whose space changed), `jumping()`, `atStation()`,
// `inGate()`, `hurtNow()`, `spaceT()`, `diff()`, `standing`, `litKey()` (the
// star lighting you, found among the Expanse's stars(): lighting's and the
// generated ones), `travelling(ship)`, `solids()` (the frame's), `hopping()`
// (a long jump's route of hops under way: trips.js's state.hop).

import { sectorAt, sectorKey } from '../../../lib/space/address.js';
import { bodiesAt, nearestOfKind, rowAt } from '../../expanse/shared/gen';
import { universeBudget } from '../budget';
import { EVENTS, createDirector, withWhere, zoneOf } from '../director';
import { canEclipse } from '../eclipse';
import { ORDER, POSITIONS, mapSectorOf } from '../layout';
import { STARS as LIT_STARS } from '../lighting';
import { MAW } from '../maw';
import { regionAt } from '../regions';
import { regionOf } from '../regionOf';
import { SIDES } from '../sides';
import { byId } from '../universes';
import { createHere } from './holder';
import { trafficHere } from './life';
import { FOLLOW, besideBeacon } from './signals';
import { WORK, planWork, workPose } from './worksites';
import { ZONE, systemAt, whereFor, zonesAround } from './zones';

// what's round the ship, gathered again this often (s of the scene's clock) or after this much flight
export const REFRESH = Object.freeze({ every: 1, moved: 2000 });
// a check's spots: past a system's reach (out), the step out of anything in
// the way and the room it leaves (step, clear), and how far off the remover's
// planet (in its sizes), the tidal pull's hole (in its reaches) and a wreck
export const SPOT = Object.freeze({ out: 500, step: 200, clear: 50, steps: 100, remover: 3, tidal: 3, derelict: 2000 });

const far = (a, b) => Math.hypot(a[0] - b[0], (a[1] ?? 0) - (b[1] ?? 0), a[2] - b[2]);
const posOf = (ship) => [ship.x, ship.y ?? 0, ship.z];
const farFrom = (a, ship) => Math.hypot(a[0] - ship.x, (a[1] ?? 0) - (ship.y ?? 0), a[2] - ship.z); // (far(a, posOf(ship)), with no array made)
const nothing = () => {};
const NONE = Object.freeze([]); // (what's going on while nothing is: no list made)

// What the director picks while a long jump goes in hops and is only worth saying after: a trader's hail,
// whose line says the Jump to go there, while the Jump button stops the hops. It waits till the hops are
// done and the last jump is out (then it's hailed from a station near where you came out, its line naming
// the Jump as it is then), at most the deal's own most (`lasts`), past which the deal has gone and the
// director gives something else its turn (refused). Seconds of the step's clock.
export const HOPS_HOLD = Object.freeze({ trader: EVENTS.trader.lasts[1] });

export function createSceneEvents(deps) {
  const { play = null, players = [], hunters = null, expanse = null, places = null, device = {}, small = false, rand = Math.random, standing = null } = deps;
  const { state, side: sideNow, busyElse = () => false, setHolder = nothing, jumping = () => null, atStation = () => false, inGate = () => false } = deps;
  const { hurtNow = () => 0, spaceT = () => 0, diff = () => ({ pace: 1 }), litKey = () => null, travelling = () => false, solids = () => [], capital = () => false } = deps;
  const { hopping = () => false } = deps;
  const all = [play, ...players].filter(Boolean);
  // (the director picks only what a player here plays: a kind waits for its player)
  const played = new Set(all.flatMap((p) => p.kinds));
  const director = deps.director ?? createDirector({ rand, events: Object.fromEntries(Object.entries(EVENTS).filter(([id]) => played.has(id))) });

  let budget = universeBudget(device, 0);
  const here = createHere();
  let zones = [];
  let core = true; // (not known yet: the core's, till a live ship's been somewhere)
  let life = null;
  let gathered = null; // (where the zones were gathered, and how long ago)
  let since = 0;
  let held = null; // { id, o, from }: the law's bounty, waiting its turn
  let soon = null; // { id, o }: a check's force, on the next step
  let last = null; // (the live ship the last step had)
  let came = null; // { id, name, at, key }: where you last came in from far away
  let spooled = null; // (the jump the players were last told of)
  let hopHeld = null; // { id, left }: what the director picked in the hops, waiting for them (HOPS_HOLD)

  // what's round the ship, and whose space it is
  const refresh = (at) => {
    gathered = at;
    since = 0;
    core = Boolean(regionAt(...at)) || mapSectorOf(...at) === 'rickmorty';
    const t = spaceT();
    zones = expanse ? zonesAround(expanse.sectors(), at, { t, rowAt }) : [];
    const was = here.holder;
    here.update(zones, at, { core });
    if (here.holder !== was) setHolder(here.holder);
    life = trafficHere({ zones, at, core, holder: here.holder, crew: state().kind, budget, t, small });
  };
  const due = (at) => !gathered || since >= REFRESH.every || far(gathered, at) > REFRESH.moved;
  // (somewhere new since the last step, or nowhere yet: its zones now; no array made else)
  const fresh = (ship) => {
    if (!gathered || farFrom(gathered, ship) > REFRESH.moved) refresh(posOf(ship));
  };

  const running = () => all.flatMap((p) => p.running());
  // (gathered once a frame, in update, and again only once a start, a let-go
  // or a clear has changed it; none made while every player says it has none)
  let runs = null;
  const idle = (p) => p.count === 0;
  const runsNow = () => (runs ??= all.every(idle) ? NONE : running());
  const busyNow = (live, list = runsNow()) => Boolean(busyElse(live)) || all.some((p) => p.busy) || list.length >= budget.events;
  // whether a held one waits: the arrival's minute, a big one over a big one, a full budget
  const waits = (id, list = runsNow()) => director.arriving || (Boolean(EVENTS[id]?.big) && list.some((r) => r.big)) || list.length >= budget.events;
  const playerOf = (id) => all.find((p) => p.kinds.includes(id)) ?? null;
  const ctxFor = (o = {}) => ({
    side: (o.side && SIDES[o.side]) || sideNow(),
    here: { system: here.system, holder: here.holder, core },
    zones,
    life,
    solids: solids(),
    force: Boolean(o.force),
    rand,
    budget,
    at: o.at ?? null,
    species: o.species ?? null,
  });
  // the ctx every player's update is handed: one, set to how things are now
  // each frame (nothing read here: the scene's state isn't made yet)
  const frame = { side: null, here: { system: null, holder: null, core }, zones, life, solids: null, force: false, rand, budget, at: null };
  const frameCtx = () => {
    frame.side = sideNow();
    frame.here.system = here.system;
    frame.here.holder = here.holder;
    frame.here.core = core;
    frame.zones = zones;
    frame.life = life;
    frame.solids = solids();
    frame.budget = budget;
    return frame;
  };
  const startOn = (id, ship, o) => {
    const p = playerOf(id);
    const ok = Boolean(p && ship && p.start(id, ship, ctxFor(o)));
    if (ok) runs = null;
    return ok;
  };

  // where the ship is, for the director: a sun lighting it (one the eclipse
  // can cross, a generated one too, never a neighbourhood's glow), at a
  // station, in the gate, docked, jumping, and what's round it
  const sunFor = (ship) => {
    const key = litKey();
    const sun = key && key.strength > 1.2 ? (expanse?.stars?.() ?? LIT_STARS).find((st) => st.id === key.id && !st.glow) : null;
    return Boolean(sun && canEclipse({ eye: posOf(ship), sun }));
  };
  const whereNow = (ship, side) => whereFor({ zones, ship, side, sun: sunFor(ship), station: atStation(), gate: inGate(), docked: Boolean(places?.docked()), jumping: Boolean(jumping()) });
  const zoneNow = (ship) => zoneOf(ship, { regionAt, systemAt: (x, y, z) => systemAt(zones, [x, y, z]) });
  // a jump's ctx: a start's, with the director's say
  const jumpCtx = (ship) => {
    const c = ctxFor();
    c.director = {
      arriving: director.arriving,
      allows: (id) => director.allows(id, { side: withWhere(c.side, whereNow(ship, c.side)), zone: zoneNow(ship), big: runsNow().some((r) => r.big) }),
      noted: (id) => director.noted(id),
    };
    return c;
  };

  const happen = (id, ship, { force = false, hold = false, at = null, side = null, species = null } = {}) => {
    if (!ship || !playerOf(id)) return false;
    fresh(ship);
    const p = posOf(ship);
    const o = { force, at, side, species };
    if (force) {
      if (!hold || !waits(id)) return startOn(id, ship, o);
      held = { id, o, from: p };
      return true;
    }
    const list = runsNow();
    if (busyNow(ship, list)) return false;
    const s = (side && SIDES[side]) || sideNow();
    if (!director.allows(id, { side: withWhere(s, whereNow(ship, s)), zone: zoneNow(ship), big: list.some((r) => r.big) })) return false;
    return startOn(id, ship, o);
  };

  // what's left ZONE.near behind (a teleport, a trip with reduced motion, a
  // long flight) is let go, by the player that plays its kind (startOn's)
  const letGo = (ship) => {
    for (const r of runsNow()) {
      if (farFrom(r.from, ship) <= ZONE.near) continue;
      playerOf(r.kind)?.drop?.(r.id);
      runs = null;
    }
    if (held && farFrom(held.from, ship) > ZONE.near) held = null;
  };

  // ── a check's spots ──
  const sectorsNow = () => (expanse ? expanse.sectors() : new Map());
  // d from `target`, level with it, on the side of `from`, facing it
  const off = (target, from, d) => {
    let dx = from[0] - target[0];
    let dz = from[2] - target[2];
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) [dx, dz] = [0, 1];
    else [dx, dz] = [dx / l, dz / l];
    return { x: target[0] + dx * d, y: target[1], z: target[2] + dz * d, heading: Math.atan2(dx, dz) }; // (ship.js's headingTo(−dx, −dz))
  };
  // moved out from the nearest system's star along its own line, SPOT.step
  // at a time, till it's SPOT.clear clear of every body and the station
  const clearOf = (spot) => {
    const n = expanse?.nearestSystem([spot.x, spot.y, spot.z]);
    if (!n) return spot;
    const { system, sector } = n;
    const spheres = bodiesAt(system, spaceT()).map((b) => ({ at: b.at, r: b.r }));
    for (const st of sector?.stations ?? []) if (st.system === system.id) spheres.push({ at: st.at, r: st.size });
    const p = [spot.x, spot.y, spot.z];
    const l = far(p, system.at);
    const dir = l < 1e-6 ? [0, 1, 0] : [0, 1, 2].map((a) => (p[a] - system.at[a]) / l);
    for (let i = 0; i < SPOT.steps && spheres.some((b) => far(b.at, p) < b.r + SPOT.clear); i++) for (let a = 0; a < 3; a++) p[a] += dir[a] * SPOT.step;
    return { ...spot, x: p[0], y: p[1], z: p[2] };
  };
  const out = (spot, side = null) => clearOf({ ...spot, side, out: true });
  // the nearest generated system's reach + SPOT.out off its star, level, facing it
  const besideSystem = (at, side = null) => {
    const n = expanse?.nearestSystem(at);
    if (!n) return { x: at[0], y: at[1], z: at[2], heading: state().ship?.heading ?? 0, side, out: !(Boolean(regionAt(...at)) || mapSectorOf(...at) === 'rickmorty') };
    return out(off(n.system.at, at, (n.system.reach ?? 0) + SPOT.out), side);
  };
  const removerSpot = (at) => {
    let best = null;
    for (const id of ORDER) {
      const u = byId(id);
      if (u.kind === 'core') continue;
      const d = far(POSITIONS[id], at);
      if (!best || d < best.d) best = { id, d, size: u.size };
    }
    return { ...off(POSITIONS[best.id], at, SPOT.remover * best.size), side: null, out: false };
  };
  const rowIn = (sector, id) => {
    for (const rows of Object.values(sector?.extras ?? {})) for (const r of rows) if (r.id === id) return r;
    return null;
  };
  const tidalSpot = (at, sectors, t) => {
    const hole = nearestOfKind(sectors.values(), 'hole', at, t);
    const row = hole && rowIn(sectors.get(hole.sector), hole.id);
    if (row) return { ...off(hole.at, at, SPOT.tidal * row.size), side: null, out: true };
    return { ...off(MAW.at, at, SPOT.tidal * MAW.reach), side: null, out: false };
  };
  const eclipseSpot = (at) => {
    const n = expanse?.nearestSystem(at);
    if (!n) return besideSystem(at);
    const star = n.system.at;
    return out({ x: star[0], y: star[1] + (n.system.reach ?? 0) / 2, z: star[2], heading: state().ship?.heading ?? 0 });
  };
  const traderSpot = (at, sectors, t) => {
    const st = nearestOfKind(sectors.values(), 'station', at, t);
    const park = st && places?.park(st.id, [at[0], at[2]]);
    return park ? out({ x: park.x, y: park.y, z: park.z, heading: park.heading }, 'starwars') : besideSystem(at, 'starwars');
  };
  const derelictSpot = (at, sectors, t) => {
    const near = ['derelict', 'debris'].map((k) => nearestOfKind(sectors.values(), k, at, t)).filter(Boolean);
    const wreck = near.sort((a, b) => far(a.at, at) - far(b.at, at))[0];
    return wreck ? out(off(wreck.at, at, SPOT.derelict)) : besideSystem(at);
  };
  const spotFor = (kind) => {
    const ship = state().ship;
    if (!ship) return null;
    const at = posOf(ship);
    const t = spaceT();
    if (kind === 'remover') return removerSpot(at);
    if (kind === 'tidal') return tidalSpot(at, sectorsNow(), t);
    if (kind === 'eclipse') return eclipseSpot(at);
    if (kind in WORK) {
      const sectors = sectorsNow();
      const kinds = kind === 'salvage' ? ['derelict', 'debris'] : ['station'];
      const sites = kinds.map((k) => nearestOfKind(sectors.values(), k, at, t)).filter(Boolean);
      for (const site of sites.sort((a, b) => far(a.at, at) - far(b.at, at))) {
        const around = zonesAround(sectors, site.at, { t, rowAt });
        const host = around.find((z) => z.id === site.id && z.what === WORK[kind]);
        if (!host) continue;
        const [x, y, z] = host.at;
        const plan = planWork(kind, { x, y: y + host.reach + 32, z }, [host], solids());
        if (plan) return out(off(workPose(plan, t, { craft: [], target: [] }).craft, at, 220));
      }
      return null;
    }
    if (kind === 'trader') return traderSpot(at, sectorsNow(), t);
    if (kind === 'derelict') return derelictSpot(at, sectorsNow(), t);
    return besideSystem(at, kind === 'council' ? 'rickmorty' : null);
  };

  const api = {
    update(dt, t, live) {
      let moving = false;
      if (live) fresh(live); // (a jump's first frame is where it came out: the core's, or out there)
      const ctx = frameCtx(); // (with no live ship too: the far fights burn while you're down)
      for (const p of all) if (p.update(dt, t, live, ctx)) moving = true;
      runs = null; // (what each let go of, this frame's)
      if (live) letGo(live);
      return moving;
    },
    step(dt, live) {
      if (!live) return;
      last = live;
      since += dt;
      const at = posOf(live);
      if (due(at)) refresh(at);
      if (!hunters) return; // (reduced motion: no events, as ever)
      const j = jumping();
      if (j?.phase === 'spool' && j !== spooled) {
        spooled = j;
        const c = jumpCtx(live);
        for (const p of all) p.spool?.(j, live, c);
      }
      if (soon) {
        const { id, o } = soon;
        soon = null;
        if (happen(id, live, { force: true, ...o })) director.noted(id);
      }
      if (held && !waits(held.id)) {
        const { id, o } = held;
        held = null;
        startOn(id, live, o);
      }
      if (hopHeld) {
        hopHeld.left -= dt;
        if (hopHeld.left < 0) {
          director.refused(hopHeld.id); // (the deal's gone: something else's turn)
          hopHeld = null;
        } else if (!hopping() && !jumping() && !busyNow(live)) {
          const { id } = hopHeld;
          hopHeld = null;
          if (!startOn(id, live, {})) director.refused(id);
        }
      }
      const st = state();
      const side = sideNow();
      const where = whereNow(live, side);
      const list = runsNow();
      const id = director.update(dt, {
        zone: zoneNow(live),
        // (the Expanse's region you're in, which tilts what comes: eventFlavour.js)
        region: regionOf(sectorAt(live.x, live.y ?? 0, live.z)),
        hurt: hurtNow(),
        side: withWhere(side, where),
        heat: st.heat,
        busy: busyNow(live, list),
        travelling: travelling(live),
        wanted: standing?.wanted,
        pace: diff().pace,
        big: list.some((r) => r.big),
        hazard: here.system?.hazard ?? null,
        near: where.near,
        capital: capital(), // (you fly a capital ship: its like comes for you, director.js's CAPITAL_TILT)
      });
      if (id && id in HOPS_HOLD && hopping()) {
        if (hopHeld) director.refused(id);
        else hopHeld = { id, left: HOPS_HOLD[id] };
      } else if (id && !startOn(id, live, {})) director.refused(id);
    },
    happen,
    arrive: () => director.arrive(),
    running,
    get busy() {
      return busyNow(last ?? state().ship ?? null, running());
    },
    director,
    holder: () => here.holder,
    here: () => ({ system: here.system, holder: here.holder, core }),
    zones: () => zones,
    life: () => life,
    pull(ship) {
      for (const p of all) {
        const v = p.pull?.(ship);
        if (v) return v;
      }
      return null;
    },
    get targets() {
      let out = NONE; // (nothing to aim at, no list made: the scene asks every frame)
      for (const p of all) {
        const t = p.targets;
        if (t?.length) out = out === NONE ? t : [...out, ...t];
      }
      return out;
    },
    hit(from, to, punch) {
      for (const p of all) {
        const h = p.hit?.(from, to, punch);
        if (h) return h;
      }
      return null;
    },
    riftExit(ship) {
      if (!ship) return null;
      fresh(ship);
      const ctx = ctxFor();
      for (const pl of [...all.filter((p) => p.ownsRift), ...all.filter((p) => !p.ownsRift)]) {
        const v = pl.riftExit?.(ship, ctx);
        if (v) return v;
      }
      return null;
    },
    spot(ship) {
      if (!ship) return null;
      for (const p of all) {
        const v = p.spot?.(ship);
        if (v) return v;
      }
      return null;
    },
    fights: () => all.flatMap((p) => p.fights?.() ?? []),
    follow(row, lead) {
      const kind = lead && Object.hasOwn(FOLLOW, lead) ? FOLLOW[lead] : null;
      const ship = state().ship;
      if (!kind || !ship || !playerOf(kind)) return false;
      const at = besideBeacon(row, ship, solids());
      return Boolean(at) && happen(kind, ship, { force: true, at });
    },
    cameFrom: () => came,
    setCameFrom({ id, name = null, at, sector }) {
      came = { id, name, at: [...at], key: Array.isArray(sector) ? sectorKey(...sector) : (sector ?? null) };
    },
    outOfJump(j, park) {
      let p = park;
      for (const pl of all) if (pl.outOfJump) p = pl.outOfJump(j, p) ?? p;
      return p;
    },
    afterJump(j, park) {
      const ship = state().ship;
      if (ship) {
        fresh(ship); // (where it came out: its holder, for whose pirates)
        const c = jumpCtx(ship);
        for (const p of all) {
          const e = p.afterJump?.(j, park, c);
          if (e && e.type !== 'jumped') {
            runs = null;
            return e;
          }
        }
      }
      return { type: 'jumped', id: j.id };
    },
    setStep(step, floor) {
      budget = universeBudget(device, step, floor);
    },
    clear({ jumped = false } = {}) {
      for (const p of all) p.clear();
      held = null;
      if (!jumped) hopHeld = null; // (a hop's own jump out keeps it; anything else ending what's going on drops it)
      runs = null;
    },
    dispose() {
      for (const p of all) p.dispose();
    },
  };
  api.debug = {
    kinds: () => [...new Set(all.flatMap((p) => p.kinds))],
    running,
    here: api.here,
    life: api.life,
    zones: api.zones,
    director: {
      soon: (id, o) => api.debug.soon(id, o),
      get intensity() {
        return director.intensity;
      },
      foretell: (...a) => director.foretell(...a),
    },
    soon(id, o = {}) {
      soon = { id, o };
    },
    clear: () => api.clear(),
    spotFor,
    cameFrom: () => came,
    markJump: () => all.some((p) => p.markJump?.() === true),
  };
  return api;
}
