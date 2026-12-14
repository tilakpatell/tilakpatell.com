// The things in space played in the scene: what's near enough to act on and
// the key that does it, an ion storm draining the shields, a pulsar's beam
// scrambling the HUD, a comet's tail paying for flying it, a wormhole's
// throat throwing you far away. The rules are rules.js's; this reads the
// sectors the Expanse has loaded and the ship, and says what happened. It
// stores only the planets you've surveyed: what's been paid is for the visit.
//
// createThingPlay({ sectors, pay, say, travelling, universe, reduced, stow, follow, thrown, trap, store, reap, noteHeld, shown, cap, resting, surface })
//   (cap() → the key the line said as a thing comes in reach names: the scene's keyCap, X or E, or null for none;
//   resting(id) → whether a mined thing rests, the market's isEmpty: its presses start again once it doesn't;
//   none given, they never do; surface(id, toward) → { at, out } | null: a lone rock's drawn surface facing a point, the expanse's)
//   → { update(state, dt, t), press(state) → boolean, work(target, ship, t) → the line said, or null (t: the shared
//   clock, the last update's if none),
//   near() → { id, kind, verb, name, grade } | null (grade: a field’s or lone rock’s ore grade, market/yields.js’s gradeOf, else null), band() → { id, at, r, moon, planet } | null (the mined-out moon whose band of
//   tailings the ship is in, looked for with the rest), surveys() → the planets surveyed (ids, newest last), ledger }
//   A field is mined at one of its rocks (cargo/rocks.js's reach of its skin), a lone rock or ice shard
//   of the lattice at its own, and a mined-out moon's workings from inside the band round it; what
//   a press gives breaks loose there (stow's `at` and `toward`: cargo/work.js; a mined-out moon's workings at the
//   rig or hulk nearest the ship, with the moon's spin there, `carry`: cargo/rigs.js). work() is the same
//   press for a target the guns broke a piece off ({ kind, id, row, sector, rock: { at, r } })
//   store: a localStorage-like store for the surveys' log (lib/space/planetPlay.js), or none
//   reap({ traits, id, sector }) → the line to say, a planet's harvest into the hold (the market's
//     harvest.js); reap.ready() → whether there's a hold to take it
//   sectors() → an iterable of loaded sectors; pay(what, n) the scene's earning (EARN keys);
//   say(text) a note on screen; travelling() → true mid-trip (a wormhole throws only by hand)
//   shown() → how many of a field's rocks the tier draws (all of them mined at; cargo/rocks.js's ROCKS.shown if none)
//   noteHeld() → true while the scene's one note is another's not to be cut (lane 4c's first minute's
//   line): a new thing's key waits, and is said once it's down, if the thing is still in reach
//   follow(row, lead) → boolean: a beacon's first press a visit hands its row and its lead to the
//   events (lane 4b's: what it leads to, beside it); true, and the event's own note stands for this one's
//   thrown(row): a wormhole's row as it throws you (lane 4b's: where you came in from, for the map)
//   trap(row): a trapped derelict salvaged (act's `trap`), as the hold takes it or with no hold, but
//   never one the hold says is stripped already (lane 4b's: it wakes and turns its guns on you)
//   update reads and writes the scene's state: shield, hitAt (the regen waits after a drain as
//   after a hit, but a drain is no hit: no laser, no shake), static (the HUD's scramble), ship
//   (a wormhole's throw), clock; its t is the clock the Expanse draws at (the scene's state.spaceT,
//   0 for less motion), so a planet, a storm or a comet is played where it's drawn
// A generated planet in orbit range is played too (lib/space/planetPlay.js): surveyed, its anomaly
// probed, its secret moon searched, its hazard braved low in its orbit.

import { KINDS, THING_KINDS, moonAt, orbitAt, rowAt, tailOf, thingRow, traitsOf, wormholeExit } from '../../expanse/shared/gen';
import { planetTraits, traitFacts } from '../places/cards';
import { LOW, ORBIT, PLAY, addSurvey, hazardDrain, loadSurveys, saveSurveys, surveyPay, verbAt } from '../../../lib/space/planetPlay.js';
import { HOLD, THINGS } from '../words';
import { ROCKS, faceOf, fieldRocksAt, nearestRock } from '../cargo/rocks';
import { struckAt } from '../cargo/rigs';
import { WORK_AS } from '../cargo/work';
import { gradeOf } from '../market/yields';
import { beamDirs } from './layout';
import { planetRange, planetSystemsNear, withinCometRange, withinPlanetRange } from './proximity';
import { SCRAMBLE, STORM, TAIL, act, actionOf, createLedger, inBeam, jetDirs, startsAgain, stormDrain, wormholeThrows } from './rules';

// a field's or lone rock's ore grade, as its yields read it (cargo/work.js's WORK_AS: a lone rock as a field)
const gradeAt = (n) => gradeOf(WORK_AS[n.kind] ?? n.kind, n.id);
const LOOK = 0.25; // seconds between looks for what's near enough to act on
const LATTICE_ACTS = THING_KINDS.map((k) => actionOf(k.kind));
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createThingPlay({
  sectors, pay, say = () => {}, travelling = () => false, universe, reduced = false, stow = null,
  follow = null, thrown = null, trap = null, store = null, reap = null, noteHeld = () => false, shown = undefined, cap = () => 'E', resting = null, surface = null,
} = {}) {
  const ledger = createLedger();
  // (the planets round the ship: their traits, made when one is first in orbit range)
  const traitCache = new Map();
  const traitsAt = (p, sys) => {
    let t = traitCache.get(p.id);
    if (!t) {
      t = planetTraits(p, sys);
      if (traitCache.size > 128) traitCache.delete(traitCache.keys().next().value);
      traitCache.set(p.id, t);
    }
    return t;
  };
  let surveys = loadSurveys(store);
  let hazardAt = null; // { id, name, hazard } of the planet whose low orbit you're in
  let braveFor = 0;
  let looked = 0;
  let now = 0; // (the shared clock at the last update: a press works where things are by it)
  let near = null; // { id, kind, row, reach }
  let band = null; // { id, at, r }: the mined-out moon whose band of tailings the ship is in
  let owed = null; // (the id of the thing in reach whose key is still to be said)
  let inTail = null;
  let tailFor = 0;

  // the nearest thing you can act on, within its reach (actionOf's `near`, in its sizes)
  const look = (ship, t = 0) => {
    near = null;
    hazardAt = null;
    band = null;
    let best = Infinity;
    for (const s of sectors()) {
      // a planet you're in orbit round: survey it, probe it, search its secret moon, brave it
      for (const sys of planetSystemsNear(s, ship)) {
        if (!withinPlanetRange(sys, ship)) continue;
        for (const p of sys.planets ?? []) {
          const at = p.centre ? orbitAt(p, t) : p.at;
          const d = len(at, ship);
          if (d > planetRange(p.radius)) continue;
          const tr = traitsAt(p, sys);
          if (d < p.radius * LOW && hazardDrain(tr.hazard) > 0) hazardAt = { id: p.id, name: p.name, hazard: tr.hazard };
          const verb = verbAt(tr, ledger, p.id, { harvest: Boolean(reap?.ready?.()) });
          if (verb && d - p.radius * ORBIT < 0 && d - p.radius * ORBIT < best) {
            best = d - p.radius * ORBIT;
            near = { id: p.id, kind: 'planet', verb, row: p, traits: tr, sector: s };
          }
          // a mined-out moon's workings: salvaged once from inside the band of tailings round it
          for (const mm of p.moonList ?? []) {
            if (!mm.mined) continue;
            const mc = moonAt(mm, p, t);
            const dm = len(mc, ship);
            const w = actionOf('workings').near;
            if (dm < mm.radius * 1.2 || dm > mm.radius * w) continue;
            band = { id: mm.id, at: mc, r: mm.radius, moon: mm, planet: p }; // (the moon and its planet: its ring's dust, cargo/rigs.js's ringFrame)
            if (ledger.paid(`${mm.id}:workings`)) continue;
            if (dm - mm.radius * w < best) {
              best = dm - mm.radius * w;
              near = { id: `${mm.id}:workings`, kind: 'workings', verb: 'salvage', row: { ...mm, name: THINGS.workings(mm.name ?? p.name) }, sector: s, planet: p }; // (struck at the rig or hulk nearest the ship, where the moon is at the press: work())
            }
          }
          const m = tr.secret && p.moonList?.[tr.secret.moon];
          if (m && !ledger.paid(`${p.id}:search`)) {
            const dm = len(moonAt(m, p, t), ship) - m.radius * PLAY.search.near;
            if (dm < 0 && dm < best) {
              best = dm;
              near = { id: p.id, kind: 'secret', verb: 'search', row: m, traits: tr, sector: s };
            }
          }
        }
      }
      const o = s.origin;
      if (Math.max(Math.abs(ship[0] - o[0]), Math.abs(ship[1] - o[1]), Math.abs(ship[2] - o[2])) > 62000) continue;
      for (const rows of Object.values(s.extras ?? {}))
        for (const r of rows) {
          const a = actionOf(r.kind);
          if (!a) continue;
          const at = rowAt(r, 0);
          // (a field is mined at a rock: within reach of the nearest one's skin)
          if (a.verb === 'mine') {
            if (len(at, ship) > r.size * 1.1 + ROCKS.reach) continue;
            const rock = nearestRock(fieldRocksAt(r, shown?.()), ship);
            const d = rock ? rock.gap - ROCKS.reach : Infinity;
            if (d < 0 && d < best) {
              best = d;
              near = { id: r.id, kind: r.kind, row: r, sector: s, rock };
            }
            continue;
          }
          const d = len(at, ship) - r.size * a.near;
          if (d < 0 && d < best) {
            best = d;
            near = { id: r.id, kind: r.kind, row: r, sector: s };
          }
        }
      const th = s.things;
      for (let i = 0; i < (th?.count ?? 0); i++) {
        const a = LATTICE_ACTS[th.kind[i]];
        if (!a) continue;
        // (a lone rock: mined within reach of its skin, its drawn body `near` sizes round)
        const reach = th.size[i] * a.near + (a.verb === 'mine' ? ROCKS.reach : 0);
        const x = o[0] + th.at[i * 3];
        if (Math.abs(x - ship[0]) > reach) continue;
        const at = [x, o[1] + th.at[i * 3 + 1], o[2] + th.at[i * 3 + 2]];
        const d = len(at, ship) - reach;
        if (d < 0 && d < best) {
          best = d;
          near = { id: null, kind: THING_KINDS[th.kind[i]].kind, sector: s, i, rock: a.verb === 'mine' ? { at, r: th.size[i] * KINDS[THING_KINDS[th.kind[i]].kind].body } : null }; // (its solid's skin, as it's drawn)
        }
      }
    }
    if (near && !near.row) {
      near.row = thingRow(near.sector, near.i);
      near.id = near.row.id;
    }
  };

  const verbOf = (n) => n.verb ?? actionOf(n.kind).verb;

  const pressPlanet = () => {
    const { id, traits: tr, row } = near;
    if (near.verb === 'survey') {
      const n = ledger.pay(`${id}:survey`, surveyPay(tr), 1);
      if (!n) return false;
      pay('found', n);
      surveys = addSurvey(surveys, id);
      saveSurveys(store, surveys);
      say(THINGS.surveyed(row.name, traitFacts(tr).map(([k, v]) => `${k}: ${v}`)));
    } else if (near.verb === 'harvest') {
      const said = reap?.({ traits: tr, id, sector: near.sector });
      if (!said) return false;
      say(said);
      return true;
    } else if (near.verb === 'probe') {
      const n = ledger.pay(`${id}:probe`, PLAY.probe.pay, 1);
      if (!n) return false;
      pay('found', n);
      say(THINGS.probed(row.name, tr.anomaly.id));
    } else {
      const n = ledger.pay(`${id}:search`, PLAY.search.pay, 1);
      if (!n) return false;
      pay('found', n);
      say(THINGS.searched(row.name, tr.secret.kind));
    }
    near = null;
    return true;
  };

  // a press at a thing (E, or the guns breaking a piece off a rock): the ledger's act, and what it gives
  // broken loose by the hold's stow, at the rock's face or the wreck's side toward the ship; the line said
  const work = (n, ship, at = now) => {
    const traits = n.kind === 'workings' ? {} : traitsOf(n.row);
    // (a rock mined out whose rest has ended gives its presses again: the store's rest, startsAgain's rule)
    if (resting && actionOf(n.kind)?.verb === 'mine' && n.id != null && startsAgain(ledger.count(n.id), n.kind, resting(n.id))) ledger.restart(n.id);
    const r = act(ledger, { kind: n.kind, id: n.id, traits });
    if (!r) return null;
    const id = n.id ?? `${n.sector?.id}:t${n.i}`;
    // (a mined-out moon's workings shed at the struck rig's face, carrying the moon's spin there: cargo/rigs.js)
    // (the moon where it is now, not where it was at the last look, LOOK seconds ago at most: it goes round its planet)
    const rig = n.kind === 'workings' && n.planet && ship ? struckAt(n.row, moonAt(n.row, n.planet, at), ship, at) : null;
    const body = rig ?? n.rock ?? { at: rowAt(n.row, 0), r: (n.row?.size ?? 0) * 0.6 };
    // (a lone rock or shard breaks where it's drawn, its lumps inside its solid: the expanse's surface(); a field's rock,
    // a wreck or a moon's rig at its sphere or face as before)
    const drawn = !rig && (n.kind === 'rock' || n.kind === 'ice') && n.rock && ship && Number.isInteger(n.i) && n.sector ? surface?.(thingRow(n.sector, n.i).id, ship) : null;
    const face = rig ? { at: rig.at, out: rig.out } : drawn ? drawn : ship ? faceOf(body, ship) : { at: body.at, out: null };
    const stowed = stow?.({ kind: n.kind, id, sector: n.sector, worked: r.pay > 0, name: n.row?.name ?? null, at: face.at, toward: face.out, size: body.r, carry: rig?.carry ?? null }) ?? null;
    if (stowed) {
      if (r.trap && stowed !== HOLD.stripped(n.row?.name ?? null)) trap?.(n.row);
      return stowed;
    }
    if (r.pay) pay('found', r.pay);
    if (r.trap) trap?.(n.row);
    return THINGS.did({ ...r, kind: n.kind, name: n.row?.name });
  };

  return {
    ledger,
    work,
    band: () => band,
    near: () => (near ? { id: near.id, kind: near.kind, verb: verbOf(near), name: near.row.name, grade: gradeAt(near) } : null),
    surveys: () => surveys,
    update(state, dt, t) {
      const s = state.ship;
      if (!s || state.crash) return;
      const ship = [s.x, s.y, s.z];
      now = t;
      looked -= dt;
      if (looked <= 0) {
        looked = LOOK;
        const was = near?.id ?? null;
        look(ship, t);
        // (a new thing in reach: the key, said once; while the note is held, once it's down)
        if (near && near.id !== was) owed = near.id;
        if (near?.id !== owed) owed = null;
        if (owed !== null && !noteHeld()) {
          owed = null;
          say(THINGS.prompt(verbOf(near), near.row.name, gradeAt(near), cap()));
        }
      }
      let draining = false;
      let tail = null;
      for (const sec of sectors()) {
        const ex = sec.extras ?? {};
        for (const r of ex.storm ?? []) if (len(rowAt(r, t), ship) < r.size) draining = true;
        for (const r of ex.pulsar ?? [])
          if (len(r.at, ship) < 25 * r.size && inBeam(beamDirs(traitsOf(r), t), r.at, ship, r.size)) {
            if (!(state.static > 0) && !(state.beamSaid > state.clock)) say(THINGS.beam(r.kind));
            state.beamSaid = state.clock + SCRAMBLE * 4; // (said once a pass, not every sweep)
            // (the HUD scrambles a moment; for a visitor who asks for less motion, the note alone)
            if (!reduced) state.static = Math.max(state.static ?? 0, SCRAMBLE);
          }
        // (in a quasar's jet the shields drain, as in an ion storm, out to its jets' length)
        for (const r of ex.quasar ?? []) {
          const tr = traitsOf(r);
          if (inBeam(jetDirs(tr), r.at, ship, r.size, 0.08 * tr.jet * 1.25)) {
            draining = true;
            if (!(state.jetSaid > state.clock)) say(THINGS.jet);
            state.jetSaid = state.clock + 8;
          }
        }
        for (const r of ex.wormhole ?? [])
          if (wormholeThrows(r, ship, { travelling: travelling() })) {
            const exit = wormholeExit(r, universe);
            state.ship = { ...s, x: exit.at[0], y: exit.at[1], z: exit.at[2], heading: exit.heading, speed: 0 };
            thrown?.(r);
            say(THINGS.thrown(exit.key));
            return;
          }
        for (const r of ex.comet ?? []) {
          if (!withinCometRange(r, ship)) continue;
          const head = rowAt(r, t);
          const { dir, length } = tailOf(r, t);
          const L = length * r.size;
          const v = [ship[0] - head[0], ship[1] - head[1], ship[2] - head[2]];
          const along = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2];
          if (along <= 0 || along > L) continue;
          const side = Math.hypot(v[0] - dir[0] * along, v[1] - dir[1] * along, v[2] - dir[2] * along);
          if (side < 4 * r.size * (0.3 + 0.7 * (along / L))) tail = r;
        }
      }
      // (low over a planet with a hazard: the shields drain by how bad it is, and staying through
      // PLAY.brave.secs of it pays once)
      if (hazardAt) {
        // (said once as you drop into it)
        if (!braveFor) say(THINGS.hazard(hazardAt.name, hazardAt.hazard));
        const k = hazardDrain(hazardAt.hazard);
        const was = state.shield;
        if (state.shield > STORM.floor) state.shield = Math.max(STORM.floor, state.shield - STORM.drain * k * dt);
        if (state.shield < was) state.hitAt = state.clock;
        braveFor += dt;
        if (braveFor >= PLAY.brave.secs && !ledger.paid(`${hazardAt.id}:brave`)) {
          const n = ledger.pay(`${hazardAt.id}:brave`, PLAY.brave.per * hazardAt.hazard.level, 1);
          if (n) {
            pay('found', n);
            say(THINGS.braved(hazardAt.name));
          }
        }
      } else braveFor = 0;
      if (draining) {
        const was = state.shield;
        state.shield = stormDrain(state.shield, dt);
        if (state.shield < was) state.hitAt = state.clock; // (the regen waits, as after a hit)
      }
      // a comet's tail: TAIL.secs inside it pays, once a comet a visit
      if (tail && inTail === tail.id) tailFor += dt;
      else {
        inTail = tail?.id ?? null;
        tailFor = 0;
      }
      if (tail && tailFor >= TAIL.secs && !ledger.paid(tail.id)) {
        const n = ledger.pay(tail.id, TAIL.times, 1);
        if (n) {
          pay('found', n);
          say(THINGS.tail);
        }
      }
    },
    press(state) {
      if (!near || !state.ship) return false;
      if (near.kind === 'planet' || near.kind === 'secret') return pressPlanet();
      const first = !ledger.paid(near.id); // (read before work marks it)
      if (near.kind === 'beacon' && first) {
        const r = act(ledger, { kind: 'beacon', id: near.id, traits: traitsOf(near.row) });
        if (follow?.(near.row, r.leads)) return true;
        say(THINGS.did({ ...r, kind: near.kind, name: near.row?.name }));
        return true;
      }
      const said = work(near, [state.ship.x, state.ship.y, state.ship.z], Number.isFinite(state.spaceT) ? state.spaceT : now); // (by the clock the moon was drawn by)
      if (said) say(said);
      return Boolean(said);
    },
  };

}
