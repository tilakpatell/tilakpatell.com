// The director: now and then, while you fly, something happens. Pure (no
// three.js), so it's tested in Node; the scene plays each one out.
//
// What can happen depends on whose universe you fly in (the crew's side,
// sides.js: each event `needs` something of the side, or nothing):
// - hunt: a pack of hunters comes after you (the Empire for Luke and Han,
//   the Galactic Federation for Rick, the DEA or the cartel for Walt)
// - destroyer (Star Wars): a Star Destroyer drops out of hyperspace nearby
//   and launches its TIE fighters at you
// - council (Rick and Morty): portals open round you and the Council of
//   Ricks comes through, in their own cruisers, for their Rick
// - roadblock (Breaking Bad): the DEA drops in across your bows and holds
//   you there
// - distress: someone ordinary under attack (a Rebel transport and TIEs, a
//   family saucer and Gromflomites), yours to save or not
// - convoy: a line of freighters under escort goes by
// - comet: a comet crosses the sky
// - supernova: a star blows, far out, the flash seen from anywhere
// - flare: the nearest star flares, and its shockwave reaches you a few
//   seconds later (the shields take a knock, the HUD scrambles)
// - rift: a rift tears open ahead of you; fly into it and it takes you
//   somewhere else on the map (nav.js's riftExit)
// - leviathan: something enormous passes: a pod of purrgil (Star Wars) or
//   a Cromulon with something to say (Rick and Morty)
// - meteors: a stream of rocks crosses your path (meteors.js): shoot them
//   or steer round them
// - bounty: a bounty hunter comes for you alone, tough and quick (Boba Fett
//   in Slave I, Phoenixperson, or the Cousins: sides.js)
// - remover (Rick and Morty): the Galactic Federation's NX-5 Planet Remover
//   drops out of warp over the planet you're at and charges its cannon:
//   knock it out before it fires, or the planet's gone for a minute
//   (remover.js)
// - minefield: a band of mines across your way ahead (minefield.js): shoot
//   a way through or weave between them
// - escort: an ordinary ship asks to be seen to the next place, and pirates
//   come for it twice on the way (escort.js)
// - eclipse: a dark moon crosses the sun that lights you, and the light
//   dims through it (eclipse.js); only where there's a sun to cross
//   (withWhere: not at a station, not in the galaxy's gate)
// And out in the generated universe (events/: each needs something only
// where you are can give, withWhere's `near`, so a side alone never meets
// one and today's picks are as they were):
// - waylay: pulled out of a jump by pirates ('jump')
// - stranded: a distress beacon; reach the ship, hold off the pirates, be
//   remembered for it
// - battle: two sides fighting it out near you; pick one
// - derelict: a wreck near you powers up and turns its guns on you
//   ('derelict': one within reach)
// - wormhole: a wormhole opens for a minute; fly in and it throws you far
// - cometpass: a comet passes close, in a shower of ice
// - stormfront: an ion storm front sweeps across your way, draining the
//   shields
// - bloom: lantern jellies drifting in the gas ('open', 'nebula')
// - salvage: a recovery tug tows an engine section away from a wreck
// - calibration: a tender aligns a station’s navigation buoy
// - trader: a merchant hails you with a deal at a station near ('station',
//   'merchant')
// - migration: a herd of leviathans crosses, gargantuan-sized
// - tidal: near a black hole, its pull drags at you and all round you
//   ('blackhole')
// - treasure: a signal that leads to a cache
// - smuggler: the law after a runner ('police'); help either side
// Each event says how big it is (`big`: two big ones never run at once),
// whether it's `gentle` (an arrival's first minute brings only a gentle one
// that isn't big: arrive), whether it `holds` the director while it plays
// (the scene's busy) and how long it `lasts`, [least, most] seconds. A table
// without those columns (the galaxy's own rows) reads them as false.
// A system's hazard tilts what comes (HAZARD_TILT: a pirate system's
// distress calls and waylays), and so does what's round you (NEAR_TILT).
// Nothing happens in the first while, or while something else is going on;
// then one comes along every minute or two, sooner the more trouble you've
// been making (heat: what you've shot down lately, and `wanted`: the law
// has you marked, standing.js: twice the hunts), and never the same thing
// twice running. Low shields no longer hold off who comes after you (the
// living cast's lane B: `calm` was a mercy that let a hurt pilot fly on
// unchallenged); the mercy is one saved sliver a fight instead (SLIVER,
// createSliver: the scene's). And it paces the drama as Left 4 Dead's
// director does: an intensity that rises with the hits you take (`hurt`:
// damage this frame) and the kills you make (heat going up) and fades with
// time, its numbers set so a real fight peaks (INTENSITY); past its peak
// nothing new comes, and once it has fallen back there's a breather
// (INTENSITY.relax, 30 to 45 seconds) before the next thing, so a fight is
// followed by a lull and not another fight. One asked for with a cause
// (soon(id, { cause: true }): someone after you in person) comes through
// the breather.
//
// Where you are matters too (zoneOf: a place or the void; each event says
// where it can happen, its `zones`): at a place the hunts, the distress
// calls, the escorts; in the void the sights, the bounty hunter and a
// convoy going by; the capital ships either. Out in the generated universe a
// system is a place as a region is (zoneOf's systemAt: events/zones.js's,
// over what's round the ship).
//
// createDirector({ rand, events }) → {
//   update(dt, { side, heat, busy, travelling, wanted, hurt, zone, pace, big, hazard, near, capital }) → event id or null
//     (capital: you fly a capital ship, and CAPITAL_TILT weighs what comes),
//   soon(id, { cause }), foretell(side) → { id, in } | null (what's next, and in how long: then that's what comes), intensity,
//   arrive(seconds = ARRIVAL.gentle): the gentle minute, from now; arriving (a getter),
//   allows(id, { side, zone, big }) → whether it would bring that now (a caller starting one itself),
//   noted(id): one came another way (a waylaid jump), and counts as the last,
//   refused(id): the scene couldn't start what it just gave; something else comes RETRY.after on }
// `big`: a big event is running; `hazard`: the system's (null, 'storm',
// 'pirates', 'minefield'); `near`: what's round you (events/zones.js's
// whereFor). A forced or foretold one that isn't allowed now (arriving and
// not gentle, or big while a big one runs) waits until it is.
// `side` is sides.js's (`has(need)` says what it can bring; withWhere adds
// what the place you're at can), or null.
// `events` is the table it picks from: EVENTS, unless a map brings only some
// of them (the galaxy's roam.js opts in to what its scene can play)

import { flavourOf } from './eventFlavour.js';

export const ZONES = ['place', 'void'];
const PLACE = ['place'];
const VOID = ['void'];
const CAPITAL = ['place', 'void'];
const BOTH = ['place', 'void'];
// each event's needs, weight, heat and zones; then how big it is, whether
// it's gentle, whether it holds the director and how long it lasts (s)
// flying a capital ship yourself (`capital`), what comes for you is tilted toward ships of your own size: the
// enemy's capital ship four times as often (the owner: "make it so capital ships attack vader not small
// squardans too"); the fighters' hunts still come
export const CAPITAL_TILT = { destroyer: 4 };

export const EVENTS = {
  hunt: { needs: 'hunt', weight: 3, heat: 1, zones: PLACE, big: true, gentle: false, holds: true, lasts: [40, 90] },
  destroyer: { needs: 'destroyer', weight: 1.3, heat: 0.6, zones: CAPITAL, big: true, gentle: false, holds: true, lasts: [60, 120] },
  council: { needs: 'council', weight: 1.5, heat: 0.6, zones: CAPITAL, big: true, gentle: false, holds: true, lasts: [40, 90] },
  roadblock: { needs: 'roadblock', weight: 1.4, heat: 0.6, zones: CAPITAL, big: true, gentle: false, holds: true, lasts: [30, 70] },
  distress: { needs: 'pirates', weight: 1.2, heat: 0, zones: PLACE, big: false, gentle: false, holds: true, lasts: [30, 60] },
  convoy: { needs: null, weight: 1.3, heat: 0, zones: ['place', 'void'], big: false, gentle: true, holds: false, lasts: [20, 40] },
  comet: { needs: null, weight: 0.9, heat: 0, zones: VOID, big: false, gentle: true, holds: false, lasts: [28, 28] },
  supernova: { needs: null, weight: 0.8, heat: 0, zones: VOID, big: false, gentle: true, holds: false, lasts: [55, 70] },
  flare: { needs: null, weight: 0.9, heat: 0, zones: VOID, big: false, gentle: false, holds: false, lasts: [8, 20] },
  rift: { needs: null, weight: 1.1, heat: 0, zones: VOID, big: false, gentle: false, holds: false, lasts: [10, 20] },
  leviathan: { needs: 'leviathan', weight: 1.0, heat: 0, zones: VOID, big: false, gentle: true, holds: true, lasts: [20, 45] },
  meteors: { needs: null, weight: 1.2, heat: 0, zones: PLACE, big: false, gentle: false, holds: true, lasts: [15, 30] },
  bounty: { needs: 'bounty', weight: 1.0, heat: 0.8, zones: VOID, big: true, gentle: false, holds: true, lasts: [30, 60] },
  remover: { needs: 'remover', weight: 1.1, heat: 0.5, zones: PLACE, big: true, gentle: false, holds: true, lasts: [40, 80] },
  minefield: { needs: null, weight: 1.0, heat: 0.3, zones: ['place', 'void'], big: false, gentle: false, holds: true, lasts: [20, 40] },
  escort: { needs: 'pirates', weight: 1.1, heat: 0.4, zones: PLACE, big: true, gentle: false, holds: true, lasts: [60, 120] },
  eclipse: { needs: 'sun', weight: 0.8, heat: 0, zones: PLACE, big: false, gentle: true, holds: true, lasts: [40, 60] },
  // (out in the generated universe: each needs what only where you are has)
  waylay: { needs: ['jump', 'pirates'], weight: 1.0, heat: 0.9, zones: BOTH, big: true, gentle: false, holds: true, lasts: [40, 90] },
  stranded: { needs: ['open', 'pirates'], weight: 1.0, heat: 0.3, zones: BOTH, big: true, gentle: false, holds: true, lasts: [60, 150] },
  battle: { needs: ['open'], weight: 0.9, heat: 0.5, zones: BOTH, big: true, gentle: false, holds: true, lasts: [60, 120] },
  derelict: { needs: ['derelict'], weight: 0.9, heat: 0.6, zones: BOTH, big: true, gentle: false, holds: true, lasts: [40, 90] },
  wormhole: { needs: ['open'], weight: 0.6, heat: 0, zones: VOID, big: false, gentle: false, holds: false, lasts: [60, 60] },
  cometpass: { needs: ['open'], weight: 0.8, heat: 0, zones: BOTH, big: false, gentle: false, holds: true, lasts: [20, 40] },
  stormfront: { needs: ['open'], weight: 0.8, heat: 0, zones: BOTH, big: true, gentle: false, holds: true, lasts: [30, 60] },
  bloom: { needs: ['open', 'nebula'], weight: 0.8, heat: 0, zones: BOTH, big: false, gentle: true, holds: false, lasts: [30, 60] },
  salvage: { needs: ['open', 'derelict'], weight: 1.3, heat: 0, zones: BOTH, big: false, gentle: true, holds: false, lasts: [96, 96] },
  calibration: { needs: ['open', 'station'], weight: 1.2, heat: 0, zones: BOTH, big: false, gentle: true, holds: false, lasts: [96, 96] },
  trader: { needs: ['open', 'merchant', 'station'], weight: 1.0, heat: 0, zones: BOTH, big: false, gentle: true, holds: false, lasts: [30, 60] },
  migration: { needs: ['open'], weight: 0.6, heat: 0, zones: VOID, big: true, gentle: true, holds: false, lasts: [40, 80] },
  tidal: { needs: ['blackhole'], weight: 1.2, heat: 0, zones: BOTH, big: true, gentle: false, holds: true, lasts: [30, 60] },
  treasure: { needs: ['open'], weight: 0.9, heat: 0, zones: BOTH, big: false, gentle: false, holds: false, lasts: [60, 180] },
  smuggler: { needs: ['open', 'police'], weight: 0.9, heat: 0.4, zones: BOTH, big: true, gentle: false, holds: true, lasts: [40, 90] },
};
// whether an event can happen where you are (an event with no `zones`, as
// the galaxy's own, can happen anywhere; not told where you are, anything)
const canBe = (e, zone) => !e.zones || !zone || e.zones.includes(zone);
// where the ship is: in a region ('place': regions.js's regionAt, the home
// system's among them) or a generated system (systemAt(x, y, z), when the
// caller has one: a system's reach and the link past it), or out between
// them ('void')
export const zoneOf = (s, { regionAt, systemAt = null }) => (regionAt(s.x, s.y ?? 0, s.z) || systemAt?.(s.x, s.y ?? 0, s.z) ? 'place' : 'void');
// whether a side can have an event
// (an event's needs are one, or a list it needs all of)
export const canHave = (side, e) => Boolean(side) && (e.needs === null || [].concat(e.needs).every((n) => side.has(n)));
// the side, and where you are: what an event needs of the place rather than
// the side (a sun to cross, for an eclipse: none at a station, where the
// sun's behind the station, nor in the galaxy's gate; and what's round you,
// `near`: events/zones.js's whereFor, the open, a jump, a station, a wreck)
export const withWhere = (side, { sun = false, station = false, gate = false, near = [] } = {}) =>
  side && { ...side, has: (need) => (need === 'sun' ? Boolean(sun) && !station && !gate : near.includes(need) || side.has(need)) };
// what a system's hazard makes likelier, and what's round you (a weight's
// multiplier; 1 for anything else): tiltOf(id, { hazard, near }) → number
export const HAZARD_TILT = Object.freeze({
  pirates: Object.freeze({ distress: 2, stranded: 2, waylay: 2, escort: 1.5, smuggler: 1.5 }),
  storm: Object.freeze({ stormfront: 3 }),
  minefield: Object.freeze({ minefield: 3 }),
});
export const NEAR_TILT = Object.freeze({ nebula: Object.freeze({ bloom: 2 }) });
const tilt = (table, key, id) => (key && Object.hasOwn(table, key) && Object.hasOwn(table[key], id) ? table[key][id] : 1);
export const tiltOf = (id, { hazard = null, near = [] } = {}) => near.reduce((k, n) => k * tilt(NEAR_TILT, n, id), tilt(HAZARD_TILT, hazard, id));
// the arrival's first minute: gentle for this long, and its first event this soon (s)
export const ARRIVAL = Object.freeze({ gentle: 60, first: [20, 40] });
// a pick the scene couldn't start: the next comes this soon, and that one
// isn't picked again for this long (s)
export const RETRY = Object.freeze({ after: 4, bar: 30 });
export const PACE = { first: [30, 50], gap: [45, 85] }; // seconds before the first, and between the rest
// (set so a real fight peaks: half your shields lost and a few kills in
// ten seconds is over `peak`, and so is being shot down in seventeen;
// before lane B a fight reached 0.16 to 0.57)
export const INTENSITY = {
  hurt: 0.012, // a point of damage taken is worth this much
  kill: 0.2, // and a kill
  decay: 0.02, // a second, falling
  peak: 0.75, // over this, nothing new comes…
  low: 0.35, // …until it has fallen under this, and then
  relax: [30, 45], // seconds of breather
};
// One saved sliver a fight, in place of `calm`: the first hit in a fight
// that would take your shields to nothing leaves `at` instead, once; a
// fight is over once `quiet` seconds have gone by with nobody after you,
// and the next one has its sliver again. (Another pilot's hit gets none:
// the scene's to say.)
export const SLIVER = { at: 6, quiet: 12 };
export function createSliver({ at = SLIVER.at, quiet = SLIVER.quiet } = {}) {
  let used = false;
  let still = Infinity; // (seconds with nobody after you)
  return {
    get used() {
      return used;
    },
    // a frame: whether anyone's after you
    update(dt, fighting) {
      still = fighting ? 0 : still + (dt > 0 ? dt : 0);
      if (still > quiet) used = false;
    },
    // your shields after a hit that takes `loss` of them
    take(shield, loss) {
      const after = Math.max(0, shield - loss);
      if (after > 0 || used || shield <= at) return after;
      used = true;
      return at;
    },
  };
}

export function createDirector({ rand = Math.random, events = EVENTS } = {}) {
  const between = ([a, b]) => a + rand() * (b - a);
  let clock = 0;
  let nextAt = between(PACE.first);
  let last = null;
  let before = null; // (what was last before the last pick: refused puts it back)
  let forced = null;
  let told = null; // what's been foretold (an informant's word: foretell)
  let intensity = 0;
  let lastHeat = 0;
  let peaked = false;
  let relaxUntil = -Infinity;
  let cause = false; // (the forced one has a cause: it comes through a breather)
  let arriveUntil = -Infinity; // (the gentle minute's end: arrive)
  const barred = new Map(); // refused id → till when it isn't picked
  const arriving = () => clock <= arriveUntil;
  // whether it waits now: a big one while a big one runs, and anything but
  // a gentle one that isn't big in the arrival's minute (a row without the
  // columns, the galaxy's own, is neither)
  const waits = (e, big) => (big && e.big) || (arriving() && !(e.gentle && !e.big));
  const fits = (e, { side, zone = null, big = false }) => canHave(side, e) && canBe(e, zone) && !waits(e, big);
  const picked = (id) => {
    before = last;
    last = id;
  };
  // the next event, picked by weight (more hunts the more trouble you've
  // made, and on the way somewhere; and what the region you're in makes likelier, eventFlavour.js; tilted by the system's hazard and
  // what's round you), never the last one again, nor one just refused
  const choose = (side, { heat = 0, travelling = false, wanted = false, zone = null, big = false, hazard = null, near = [], region = null, capital = false } = {}) => {
    const choices = Object.entries(events).filter(([id, e]) => fits(e, { side, zone, big }) && id !== last && !(barred.get(id) > clock));
    if (!choices.length) return null;
    const flavour = flavourOf(region);
    const weight = (id, e) => e.weight * (1 + e.heat * Math.min(heat, 6) * 0.5) * (travelling && e.heat > 0 ? 2 : 1) * (wanted && e.heat > 0 ? 2 : 1) * tiltOf(id, { hazard, near }) * flavour(id, e) * (capital && id in CAPITAL_TILT ? CAPITAL_TILT[id] : 1);
    let r = rand() * choices.reduce((s, [id, e]) => s + weight(id, e), 0);
    for (const [k, e] of choices) if ((r -= weight(k, e)) <= 0) return k;
    return choices[choices.length - 1][0];
  };
  return {
    // side: the crew's (no ship: null, and nothing happens);
    // heat: 0 and up; busy: something's already going on (hunters after
    // you, a crash playing out), so not now; travelling: out in the open at
    // speed, between places, where things come sooner and more of them are
    // hunters (an ambush on the way);
    // zone: where you are (zoneOf), and only what can happen there comes;
    // pace: how much sooner things come (difficulty.js: harder, sooner);
    // big: a big event is running, so no other big one; hazard and near:
    // the system's hazard and what's round you, which tilt the pick
    update(dt, { side, heat = 0, busy = false, travelling = false, wanted = false, hurt = 0, zone = null, pace = 1, big = false, hazard = null, near = [], region = null, capital = false }) {
      if (!side) return null;
      clock += dt;
      // the drama's intensity: up with what you take and what you shoot down, fading with time
      intensity = Math.min(1, Math.max(0, intensity + hurt * INTENSITY.hurt + (heat > lastHeat + 0.5 ? INTENSITY.kill : 0) - INTENSITY.decay * dt)); // (at most 1, as Left 4 Dead's: a hammering falls back in good time)
      lastHeat = heat;
      if (intensity > INTENSITY.peak) peaked = true;
      else if (peaked && intensity < INTENSITY.low) {
        peaked = false;
        relaxUntil = clock + between(INTENSITY.relax);
      }
      // (from its peak till it has fallen back under `low`, and the breather after: nothing new)
      if (busy || ((peaked || clock < relaxUntil) && !(forced && cause))) {
        nextAt = Math.max(nextAt, clock + 12); // and a breather after it
        return null;
      }
      // (a forced one comes at once, once it may: not over a big one, nor
      // in the arrival's minute unless it's gentle)
      if (forced && events[forced] && canHave(side, events[forced]) && !waits(events[forced], big)) {
        const id = forced;
        forced = null;
        cause = false;
        told = null;
        picked(id);
        nextAt = clock + between(PACE.gap);
        return id;
      }
      // Cruise spends the wait faster only while the pilot is travelling.
      if (travelling) nextAt -= dt * 1.2;
      if (clock < nextAt) return null;
      // (one foretold comes as it was told, if it still can, wherever you
      // are now; one that must wait for now waits, and something else comes)
      let id = null;
      if (told && events[told] && canHave(side, events[told])) {
        if (!waits(events[told], big)) {
          id = told;
          told = null;
        }
      } else told = null;
      id ??= choose(side, { heat, travelling, wanted, zone, big, hazard, near, region, capital });
      if (!id) return null;
      picked(id);
      nextAt = clock + between(PACE.gap) / (1 + Math.min(heat, 6) * 0.25) / Math.max(0.25, pace);
      return id;
    },
    // bring an event on next (for checking from a browser)
    soon(id, { cause: why = false } = {}) {
      forced = id;
      cause = Boolean(why);
    },
    // how hot the drama is, 0 and up (for the HUD, and checking)
    get intensity() {
      return intensity;
    },
    // what comes next, and in how many seconds (an informant tells you):
    // picked now, so it's what comes; null without a side
    foretell(side, opts = {}) {
      if (!side) return null;
      told ??= forced ?? choose(side, opts);
      return told ? { id: told, in: Math.max(0, nextAt - clock) } : null;
    },
    // an arrival: for `seconds` from now only a gentle event that isn't big
    // comes, and the first of them soon (ARRIVAL.first)
    arrive(seconds = ARRIVAL.gentle) {
      arriveUntil = clock + seconds;
      nextAt = clock + between(ARRIVAL.first);
    },
    get arriving() {
      return arriving();
    },
    // whether it would bring this one now, by the rules it chooses by (for
    // a caller about to start one itself: the law's bounty)
    allows(id, { side, zone = null, big = false } = {}) {
      return Boolean(events[id]) && fits(events[id], { side, zone, big });
    },
    // one came another way (a waylaid jump): it counts as the last, and the
    // next comes a whole gap on
    noted(id) {
      if (forced === id) forced = null;
      if (told === id) told = null;
      picked(id);
      nextAt = clock + between(PACE.gap);
    },
    // the scene couldn't start what it just gave (no star for a flare, no
    // port for an escort): it doesn't count, something else comes soon, and
    // not that again for a while
    refused(id) {
      if (last === id) last = before;
      if (told === id) told = null;
      barred.set(id, clock + RETRY.bar);
      nextAt = clock + RETRY.after;
    },
  };
}
