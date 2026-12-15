// The scene's landings: the generated planets and moons dressed in the maps
// baked from the ground you'd walk on, kept by id while they're built; the
// air round every planet you can fly into, the fandom planets' and the
// generated ones'; the way down into each: the dive into a rocky one and the
// hand-off to the planet flight's page, the dive into a fandom one and on into
// its world, and the plunge into anything nothing lands on, to its crash;
// and, for a script, the ship put just outside an air.
//
// It wraps the build its caller already has (near.js's, handed to dress), so
// it imports nothing of the galaxy's: the universe reaches the bodies only
// through the expanse it already draws. The flight lends the maps and the way
// down through its one face, made here on one marked line; with the flight
// gone there is no link, nothing is dressed, a rocky planet's air takes
// nothing (its solid does, as ever), and a giant still takes you down to
// your crash.
//
// The air, each frame the ship flies (air(ship), from the scene's fly()):
// - a fandom planet's: flown into at a speed it can land at, the dive, and
//   behind its white-out on into its world (flyInto, the page's own way in,
//   as E's is); one the NX-5 removed, said so; too fast, said so, and on it
//   goes to crash
// - a generated body's (the registry's), and a rogue world's (one of the near
//   things the expanse lends, a ball of its size, its type from its seed): too
//   fast into one the flight lands on, the dive out of hand and on into the
//   flight to crash there; too fast into anything else, said so, and on into
//   its solid; a giant (gas, ringed, a gas rogue, or
//   what the link won't land) or anything in a pocket universe, its line said
//   and the plunge (entry.js's crushPath) down into its cloud tops or its
//   ground, where the scene's crash takes it (crash); a rocky planet, moon or
//   rogue, the dive (with no link, nothing). A rogue near is a body too (the expanse's
//   rogues.js, dressed here like any other, its context the same { id, row,
//   rogue, type }), read from the kept once it's drawn; till then, and for one
//   past the few built, it's the ball the expanse lends, its frame the map's
// The dive (ride, each frame till it ends) runs on the wall clock, so the
// hand-off comes DIVE.hand seconds in at any frame rate: its beginning said
// ({ type: 'land', what: 'begin' }), the ship down entry.js's divePath
// toward the spot ahead, the entry show (reentry.js) round the planet's
// middle, and behind its white-out a generated planet's route, said once
// ({ type: 'land', what: 'hand' }), or a fandom planet's world gone into
// (flyInto, nothing said: the page's way in says it). Should the page not go
// DIVE.giveUp seconds after that (and a few frames, so a slow page gets its
// turn), the ship is put back over the air, flying ('cancel'). The plunge
// rides the same way, CRUSH.T seconds down to the ground, the show without
// its white-out, and ends in the crash ({ type: 'land', what: 'crash' }).
//
// createSceneLanding({ map, workers, tier, small, reduced, ship, setShip, busy, dropAuto, invalidate, link,
//     camera, emit, note, pocket, flyInto, open, placeName, roar, hush, prepare, model, begin, end,
//     clock, makeShow, things }) → {
//   dress(look, opts, build) → build(look, opts), with opts.orbit the link's for opts.of (none
//     for a giant, a body with no context or no link); a body with a context kept till it goes,
//     and one that goes before its map comes lets the map go (link.release)
//   bodies() → [{ id, of, body }]: every built body with a context, by id
//   pending() → how many of their maps are still baking
//   fading() → a map that came in is part way through its fade: the scene draws on till none
//     is (at rest it draws only when asked, and a map that comes in asks: invalidate)
//   air(ship, prev?) → true when the air took it (diving, or plunging); prev, the ship a frame before: the segment flown
//   near() → [{ id, at, r, air }]: every generated body and rogue world near, the top of its air with it (holdOff.js)
//   ride(dt, t) → true while it dives; diving() → the body's id, or null
//   cancel(): the dive given up, the ship back over the air; forget(): what it said, forgotten
//   crashOf(id) → { giant, colour, surface } | null: what a crash into a generated body or a
//     rogue is made of (scene.js's startCrash): down into a giant's clouds in its colour, or a
//     crater laid over the surface mesh; ball(id) → { id, at, r } | null: where a body or a
//     rogue is now (a crash's ship comes back out beside it)
//   debug: { diveAt(id, speed, from, aside), nearest('rock' | 'gas' | 'rogue', aired) → id | null (a body that
//     lands, a giant, a rogue that lands; aired, only one whose air burns and clouds), airOf(id) → its air
//     (descentAir's) or null, ball(id) → { id, at, r } | null (a body's or a rogue's
//     air, as entry.js reads it), state() → { diving, id, how, tau, handed, fx (the show's last), crushed, to },
//     pending, settled() → nothing baking, and every map that came in worn whole (orbitIn 1),
//     so a measure shows the maps, not their fade }
//     (scripts/entry-check.mjs, scripts/universe-check.mjs, scripts/universe-endless-check.mjs)
//   dispose(): the link's maps and their asks let go, the show freed, the registry cleared }
// ship() and setShip(s) read and write the scene's ship; busy() is on foot or crashing.
// emit(e) is the scene's word to the page; note(text, seconds) its line on the HUD; open(id)
// whether a fandom planet's landing is open; flyInto(id, colour) goes on into a fandom planet's
// world, the page's fade in that colour (false: it won't); roar(k) and hush() the air roaring
// past; rumble(k) the camera's shake while it does (0 … 1, the scene's shake); prepare(o) readies a thing's shaders; model() is the ship's model; begin(id) and end()
// start and end the scene's dive; crash({ id, speed, ball }) starts the scene's crash where the
// ship is (ball: the body's { at, r }, should the scene have no solid for it); clock() is the
// wall's seconds; things() the expanse's near things, [{ id, kind, at, size, row?, wonder? }] in the map's frame. link undefined is the flight's own; a test hands a fake,
// or null for none. workers and tier are read on the flight's marked line alone, so
// with it gone nothing is left unused. level (or tier) is the show's (reentry.js: how finely its cloud is
// marched); keyWay(into) the scene's key light's way in the world, into `into` (the cloud's sun); sunOf(id)
// toward a map planet's star in the map's axes, and a generated body's its system's, where there is no key.

import * as THREE from 'three';
import { createFlightLink } from '../../expanse/shared/flight'; // planet flight
import { ASTRA_FACE } from '../../expanse/shared/astraFace'; // planet flight
import { ASTRA_WORLDS } from '../../../lib/space/astraWorlds.js'; // planet flight
import { AIR, DIVE, ENTRY, LANDABLE, LIVE_CRASH, airTop, crossing, crushFx, crushPath, deckOf, descentFx, descentWhole, diveHeldFx, divePath, diveSpot, entering, roughFx, roughen, velocityOf } from '../entry';
import { createReentry } from '../reentry';
import { SHIP, headingTo } from '../ship';
import { LAND_WORDS } from '../words';
import { rogueContext } from '../../expanse/shared/rogues';

const GIANTS = new Set(['gas', 'ringed']);
// what a body is, read without the flight: a rogue's type rides in its context (its row has
// none), anything else's is its generator row's
const typeOf = (of) => of?.type ?? of?.row?.type ?? null;
const giant = (of) => GIANTS.has(typeOf(of));
const LENGTH = 0.26; // the ship's length in map units, at its own scale (the show's size)
const AHEAD = 0.08; // seconds on along the way down: the way it's going
// The first EASE_IN.T seconds of a dive the ship comes round onto its way down from how it was
// flying, its lean and its bank let go, as a pilot rolls out into a dive: nothing jumps on the
// frame the air takes it. Its speed, which the chase camera stands back by, eases onto the
// way's over EASE_IN.speedTau seconds (to 1/e), so the camera doesn't lurch in or out. Its heading,
// with the way nearly straight up or down, is held, eased round as the way levels (EASE_IN.level:
// the share of the way along the level under which it's held): no spin about the vertical
export const EASE_IN = { T: 0.45, speedTau: 0.3, level: 0.25 };
// s at most the show is stepped in one frame: the way down is on the wall clock, and so is the show,
// its streaks shed and its clouds rushing by the time that passed (a frame's capped dt, under twenty
// frames a second, ran them slow against the ship); a stall's worth (a hidden tab, a hitch) is cut
// down to this, its streaks held to the pool as ever
export const SHOW_STEP = 0.25;
// how hard the air shakes the camera at the show's most (entry.js's fx.shake, 0 … 1), as the
// scene's shake: its trauma, so a shake of 0.4 moves it 0.16 of its most, a rumble, not a jolt
const RUMBLE = 0.4;
const smooth01 = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
// frames ridden past the hand-off, at the least, before the dive gives up: the page waits a
// moment before it asks for the route (landPlan), and at a frame every few seconds that wait
// only gets its turn between frames, so seconds alone would give up on a page about to go
const GIVE_UP_FRAMES = 3;
const SAY = { removed: 3, hot: 2.5, down: 4 }; // seconds each line is up
// The dive held for its ground (hold(), the one-shot way down): past the way's end the ship flies on
// round the planet at the height it came down to, slowly (`drift` rad/s; `bare` of it with no air, where
// it's seen standing off over the ground), eased in over `driftIn` s, and shows the chase and the
// engines a share of the speed it came in at (`cruise`), not the crawl it makes. `most`: s a hold
// lasts at most past its hand-off before it is given up as any dive is (a ground that never came)
const AHEAD_AT = 4; // air tops from a world it could land on: the flight's code is fetched from here
export const HELD = { drift: 0.045, bare: 0.2, driftIn: 1.2, cruise: 0.55, most: 60 };
const DECK = '#e9eef4'; // the cloud deck of a body with no colour of its own to give (footScene's)
// a generated body's own colour, from the look it was built in (planetLook's: a giant's middle
// band, anything else what it shows from far off), or null for a look named by hand
const colourOf = (look) => (look && typeof look === 'object' ? ((look.family === 'gas' ? look.pal?.band2 : null) ?? look.swatch ?? null) : null);

export function createSceneLanding(deps = {}) {
  const { map = null, camera = null, small = false, reduced = false, pocket = false, ship, setShip, busy = () => false, dropAuto = () => {}, invalidate = () => {} } = deps;
  const { emit = () => {}, note = () => {}, flyInto = () => false, open = () => true, placeName = (id) => id, roar = () => {}, hush = () => {}, rumble = () => {}, prepare = () => {}, model = () => null, begin = () => {}, end = () => {}, crash = () => {} } = deps;
  const { clock = () => performance.now() / 1000, makeShow = createReentry, things = () => [] } = deps;
  let link = deps.link;
  if (link === undefined) link = createFlightLink({ workers: deps.workers ?? null, tier: deps.tier ?? 'mid', worlds: ASTRA_WORLDS ? ASTRA_FACE : null }); // planet flight
  link ??= null;
  // The entry show, made once and hidden, so the first dive makes no shaders mid-flight (its
  // shaders readied from the first air, prepare: the scene's warm-up is made after this). It
  // sits in a holder at the planet's middle, as footScene's root is: the show builds its cloud
  // deck on a sphere round its group's origin and fades it to a floor from there, and its
  // float32 positions stay tens of units, so the ship's sheath doesn't shake far out. Made with
  // the flight gone too (a fandom planet's dive plays it, and a plunge); none with reduced
  // motion (the hand-off, or the crash, comes at once).
  let show = !reduced ? makeShow({ small, reduced, level: deps.level ?? deps.tier ?? 'mid' }) : null;
  const holder = show ? new THREE.Group() : null;
  if (holder) {
    holder.name = 'landing:entry';
    holder.add(show.group);
    map?.add(holder);
  }
  let prepared = false;
  const kept = new Map(); // id → { id, of, body }, in the order built
  const looks = new WeakMap(); // a kept body → the look it was built in (its colour, for a plunge and a crash)
  const wearing = new WeakSet(); // the bodies whose map came in
  const waiting = new WeakSet(); // the bodies whose map is still baking
  let baking = 0;

  // a body whose map came in, kept, and a frame asked for: its fade runs on drawn frames
  const wear = (map, body) => {
    if (!map) return;
    wearing.add(body);
    invalidate();
  };
  // the map counted till its promise settles, whichever way
  const count = (map, body) => {
    if (typeof map?.then !== 'function') return wear(map, body);
    baking++;
    waiting.add(body);
    const done = (m) => {
      baking--;
      waiting.delete(body);
      wear(m, body);
    };
    map.then(done, () => done(null));
  };

  function dress(look, opts, build) {
    const of = opts?.of ?? null;
    const asked = of && link ? link.orbit(of) : null;
    // (High and Ultra's finer map, asked by the body once it's big on the screen: at rest the
    // scene draws when asked, so its coming in asks, and a body gone first lets its bake go)
    const pending = new Map();
    const refine = (level) => () => {
      if (pending.has(level)) return pending.get(level);
      const p = asked[level]();
      pending.set(level, p);
      p.then(
        (m) => { if (pending.delete(level)) wear(m, body); },
        () => pending.delete(level),
      );
      return p;
    };
    const orbit = asked?.fine
      ? { ...asked, fine: refine('fine'), ultra: !small && asked.ultra ? refine('ultra') : null }
      : asked;
    const body = build(look, orbit ? { ...opts, orbit } : opts);
    if (orbit) count(orbit.map, body);
    if (of && typeof of.id === 'string' && body) {
      const entry = { id: of.id, of, body };
      looks.set(body, look);
      kept.delete(of.id);
      kept.set(of.id, entry);
      const own = body.dispose;
      body.dispose = (...a) => {
        if (kept.get(of.id) === entry) kept.delete(of.id);
        // (gone before its map came: the bake let go, so it holds up no map still wanted)
        if (waiting.has(body)) {
          waiting.delete(body);
          link?.release(of);
        }
        for (const level of pending.keys()) link?.release(of, { [level]: true });
        pending.clear();
        return own?.apply(body, a);
      };
    }
    return body;
  }

  // ── The air ──

  const v = new THREE.Vector3();
  // a kept body's middle in the map's frame, into `v`, or false where it isn't drawn in the map
  // (not in it, or hidden on the way up to it); centreOf, the same as a new [x, y, z] or null
  const centreInto = (body) => {
    const g = body?.group;
    if (!g || !map) return false;
    for (let o = g; o !== map; o = o.parent) if (!o?.visible) return false;
    map.worldToLocal(g.getWorldPosition(v));
    return true;
  };
  const centreOf = (body) => (centreInto(body) ? [v.x, v.y, v.z] : null);
  // Stand-ins use the same context as the near body, including a legacy wonder's radius.
  const rogueOf = (t) => t?.kind === 'rogue' && t.size > 0 ? rogueContext(t) : null;
  const lentRogue = (id) => {
    for (const t of things()) if (t?.id === id && rogueOf(t)) return t;
    return null;
  };
  // the generated bodies and the rogues as entry.js reads a planet: { id, at, r }, with their
  // context. Only those whose air the ship `s` is in (entering reads no other), each kept in one
  // record refilled where it is now, so the look every flying frame makes nothing new
  let fetched = false; // the flight's code asked for ahead (once a visit)
  const balls = [];
  const records = new WeakMap(); // a kept body, or a rogue's context → its record
  // (in its air now, or the segment flown from `prev` into it: entry.js's crossing)
  const inAir = (s, x, y, z, r, prev = null) => (s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2 < (r * AIR) ** 2 || Boolean(prev && crossing([prev.x, prev.y, prev.z], [s.x, s.y, s.z], [x, y, z], r * AIR)); // (airTop's)
  const gather = (s, prev = null) => {
    balls.length = 0;
    for (const k of kept.values()) {
      const r = k.body.radius;
      if (!(r > 0) || !centreInto(k.body)) continue;
      // (coming to a world it could land on: the flight's code is asked for ahead, once a visit, so
      // the ground is being made from the dive's first frame and not after a fetch)
      if (!fetched && (s.x - v.x) ** 2 + (s.y - v.y) ** 2 + (s.z - v.z) ** 2 < (r * AIR * AHEAD_AT) ** 2 && lands(k.of)) {
        fetched = true;
        link?.ahead?.();
      }
      if (!inAir(s, v.x, v.y, v.z, r, prev)) continue;
      let b = records.get(k.body);
      if (!b) records.set(k.body, (b = { id: k.id, at: [0, 0, 0], r, of: k.of, body: k.body }));
      b.at[0] = v.x;
      b.at[1] = v.y;
      b.at[2] = v.z;
      b.r = r;
      balls.push(b);
    }
    for (const t of things()) {
      const of = rogueOf(t);
      if (!of || !inAir(s, t.at[0], t.at[1], t.at[2], t.size, prev)) continue;
      // (a rogue built as a body is among the kept, above, with its body: the frame its map lies in)
      if (kept.has(of.id) && balls.some((o) => o.id === of.id)) continue;
      let b = records.get(of);
      if (!b) records.set(of, (b = { id: of.id, at: t.at, r: t.size, of, body: null }));
      b.at = t.at;
      b.r = t.size;
      balls.push(b);
    }
    return balls;
  };
  // every generated body and rogue world near, with the top of its air, as holdOff.js reads
  // them (a hull too big for any bay holds off these as it does the map's own): [{ id, at, r, air }]
  const near = () => {
    const out = [];
    for (const k of kept.values()) {
      const r = k.body.radius;
      if (!(r > 0) || !centreInto(k.body)) continue;
      out.push({ id: k.id, at: [v.x, v.y, v.z], r, air: r * AIR });
    }
    for (const t of things()) {
      const of = rogueOf(t);
      if (of && !(kept.has(of.id) && out.some((o) => o.id === of.id))) out.push({ id: of.id, at: [...t.at], r: t.size, air: t.size * AIR });
    }
    return out;
  };
  // where a dive's body is now: a fandom planet's place (moved in place as it goes round its
  // star: worldsNow.js); a body's middle as it goes round its star; a rogue's place
  const whereIs = (d) => (d.place ? d.place.at : d.body ? centreOf(d.body) : (lentRogue(d.id)?.at ?? null));

  // what's been said, once an entry: a fandom planet removed (removed) or flown into too fast
  // (hot); a generated one flown into too fast (fast)
  const said = { removed: null, hot: null, fast: null };
  let crushed = null; // the last body plunged into to its crash (for a script)
  let to = null; // the route the last hand-off said, or the world gone into (for a script)
  let dive = null;

  // The fandom planets: at a speed it can land at, the dive, and behind its white-out on into
  // its world (flyInto, at the hand-off); any faster, no way in, and the HUD says so
  const fandom = (s, prev = null) => {
    const air = entering(s, LANDABLE, prev);
    // (a planet the NX-5 removed: no landing on it till it's back)
    if (air?.kind === 'enter' && !open(air.id)) {
      if (said.removed !== air.id) {
        said.removed = air.id;
        note(`${placeName(air.id)} has been removed. Give it a minute.`, SAY.removed);
      }
    } else if (air?.kind === 'enter' || (air?.kind === 'hot' && !reduced && LIVE_CRASH.has(air.id) && open(air.id))) {
      // (too fast into a world that brings a crash down inside itself: the same dive, out of hand, its
      // fire harder and the ship shaken, and on into the world to crash there, LIVE_CRASH)
      const p = LANDABLE.find((o) => o.id === air.id);
      if (air.kind === 'hot') note(LAND_WORDS.plunge(placeName(air.id)), SAY.down);
      down(s, air, { id: p.id, at: p.at, r: p.r, of: null, body: null, place: p }, 'world', air.kind === 'hot' ? 'hot' : null);
      return true;
    }
    if (air?.kind !== 'enter') said.removed = null;
    if (air?.kind !== 'hot') said.hot = null;
    else if (said.hot !== air.id) {
      said.hot = air.id;
      note(LAND_WORDS.hot(placeName(air.id)), SAY.hot);
    }
    return false;
  };

  // The generated bodies: too fast into one the flight lands on, the same dive out of hand
  // (roughFx), its line said, and on into the flight to crash there (its route's `arrival`,
  // 'crash'); too fast into anything else, said so, and on it goes into
  // the solid; a giant, anything the flight won't land, or anything in a pocket universe, its
  // line said and the plunge to its crash; with no flight, a rocky body's air takes nothing
  // (its solid does); else, down
  const generated = (s, prev = null) => {
    const e = entering(s, gather(s, prev), prev);
    if (!e) {
      said.fast = null;
      return false;
    }
    const b = balls.find((o) => o.id === e.id);
    const name = b.of?.row?.name ?? b.id;
    if (e.kind === 'hot' && link && !pocket && !giant(b.of) && link.landable(b.of)) {
      said.fast = null;
      note(LAND_WORDS.plunge(name), SAY.down);
      down(s, e, b, 'land', 'hot');
      return true;
    }
    if (e.kind === 'hot') {
      if (said.fast !== b.id) {
        said.fast = b.id;
        note(LAND_WORDS.hot(name), SAY.hot);
      }
      return false;
    }
    said.fast = null;
    const why = giant(b.of) || (link && !link.landable(b.of)) ? 'gas' : pocket ? 'pocket' : null;
    if (why) {
      note(why === 'gas' ? LAND_WORDS.gas(name) : LAND_WORDS.pocket, SAY.down);
      down(s, e, b, 'crush', why);
      return true;
    }
    if (!link) return false;
    down(s, e, b, 'land');
    return true;
  };

  // (`prev`: the ship a frame before, when the step met a solid this frame at a crash's speed: the air it crossed on
  // the way in has the first word, entry.js's segment, so a dive at the boost isn't the map's crash: scene.js)
  function air(s, prev = null) {
    if (!s) return false;
    if (holder && !prepared) {
      prepared = true;
      prepare(holder);
    }
    if (dive) return true;
    return fandom(s, prev) || generated(s, prev);
  }

  // ── The dive ──

  const way = new THREE.Vector3(); // the way it's going, in the map's frame
  const step = new THREE.Vector3();
  const shipV = new THREE.Vector3();
  const upV = new THREE.Vector3();
  const atV = new THREE.Vector3();
  const sunV = new THREE.Vector3();
  const holdQ = new THREE.Quaternion();
  const lookV = new THREE.Vector3();
  const mapQ = new THREE.Quaternion();
  const bodyQ = new THREE.Quaternion();
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  const wantQ = new THREE.Quaternion();
  const shipQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const NO_TURN = new THREE.Quaternion();

  // the cloud deck a dive comes down through: a generated planet's the clouds it wears from
  // orbit (the flight's, which its page comes in under), a fandom planet's its air's (the page
  // fades in it too), a plunge's the body's own colour (a giant's cloud tops)
  const deckFor = (b, how) => (how === 'world' ? deckOf(b.id) : how === 'land' ? (link?.cover(b.of) ?? '#ffffff') : (colourOf(looks.get(b.body)) ?? link?.cover(b.of) ?? DECK));

  // into the air of a body: the scene's dive begun, the way down (a landing's, to over the spot
  // ahead along the track; a plunge's, to the ground), and the show (with reduced motion, the
  // hand-off, or the crash, at once). `how`: 'land' (a generated planet, on to the planet
  // flight's page), 'world' (a fandom planet, on into its world) or 'crush' (down to a crash;
  // `why`, 'gas' or 'pocket')
  const down = (s, e, b, how, why = null) => {
    begin(b.id);
    const track = velocityOf(s);
    const crushing = how === 'crush';
    const spot = crushing ? null : diveSpot({ n: e.n, track, speed: e.speed, R: b.r });
    const path = crushing ? crushPath({ nE: e.n, hE: e.h, R: b.r, track, speed: e.speed }) : divePath({ nE: e.n, hE: e.h, nS: spot.n, R: b.r, track });
    const cloud = deckFor(b, how);
    // (a generated planet's own air, Astra's: how hot, how much cloud, how rough, and none of either
    // where there is none; lib/space/descentAir.js, through the flight's face)
    const air = how === 'land' ? (link?.air?.(b.of) ?? null) : null;
    // (how it was flying as the air took it: the way down eases on from there. The flight's step
    // moved the ship this frame and stopped short of its model, so the model's put with it: a
    // frame behind, it jumped on the screen as the dive began)
    const m = model();
    m?.group.position.set(s.x, s.y, s.z);
    const from = { q: m ? m.group.quaternion.clone() : null, pivot: m?.pivot ? m.pivot.quaternion.clone() : null, bank: s.bank ?? 0, lean: s.lean ?? 0, heading: s.heading ?? 0 };
    const d = { id: b.id, how, why, of: b.of, body: b.body, place: b.place ?? null, r: b.r, at: [...b.at], n: e.n, spot, path, fx: crushing ? crushFx : why === 'hot' ? roughFx : diveHeldFx, cloud, air, start: clock(), tau: 0, speed: e.speed, shown: Math.abs(s.speed ?? e.speed), heading: from.heading, from, last: null, handed: false, after: 0, giveAt: Infinity, hold: false, release: null, whole: false, route: null };
    // a generated planet's show is its own air's, and holds in its cloud while the page makes its
    // ground behind it (hold()); never held, it goes whole from the hand-off, as the dive always has
    if (how === 'land')
      d.fx = (t) => {
        const fx = descentFx(t, { air: d.air, release: d.hold ? d.release : DIVE.hand });
        return d.why === 'hot' ? roughen(fx, t, d.air ? d.air.burn : 1) : fx;
      };
    dive = d;
    to = null;
    said.fast = null;
    way.set(...track);
    if (way.lengthSq() < 1e-12) way.set(...e.n).negate();
    way.normalize();
    // (a generated planet's route is known from here, the spot being the dive's own: the page may make
    // the flight's world behind the dive with it, and hold the dive for that, hold())
    if (how === 'land') d.route = routeOf(d);
    emit({ type: 'land', what: 'begin', id: b.id, ...(d.route ? { to: d.route.to, state: d.route.state } : null) }); // (the page keeps its menu shut from here)
    // (the light the cloud is lit by, toward the body's own star: a generated one's from its system, a
    // map planet's as the scene lights it, sunOf)
    const star = b.of?.system?.at;
    d.sun = Array.isArray(star) ? [star[0] - b.at[0], star[1] - b.at[1], star[2] - b.at[2]] : (deps.sunOf?.(b.id) ?? null);
    if (reduced) hand(dive);
    else {
      show?.wear?.(m); // (the plasma wraps the ship's own hull)
      show?.start(air ? { cloud, glow: air.glow } : { cloud });
    }
  };

  // The route to a generated planet's flight, from where its dive comes down: the spot and the way the
  // ship heads there, in the body's own frame (it spins: read as it is now)
  const routeOf = (d) => {
    if (map) map.getWorldQuaternion(mapQ);
    else mapQ.identity();
    // (only a stand-in has no turning body, so its own frame is the map's)
    if (d.body) d.body.group.getWorldQuaternion(bodyQ).premultiply(mapQ.invert()).invert();
    else bodyQ.identity();
    const dir = step.set(...d.spot.n).applyQuaternion(bodyQ).toArray();
    const track = step.set(...d.spot.f).applyQuaternion(bodyQ).toArray();
    const star = d.of?.system?.at;
    const sun = Array.isArray(star) && d.at ? step.set(star[0] - d.at[0], star[1] - d.at[1], star[2] - d.at[2]).applyQuaternion(bodyQ).toArray() : null;
    return link?.route(d.of, { dir, track, sun, arrival: d.why === 'hot' ? 'crash' : 'smooth' }) ?? null;
  };

  // Where the ship is t seconds into its dive, in the planet's frame: down its way, and, held for
  // its ground past the way's end, on round the planet from there the way it was heading, at the
  // height it came down to (HELD.drift, eased in: nothing jumps as the way ends)
  const driftAxis = new THREE.Vector3();
  const driftP = new THREE.Vector3();
  const driftN = new THREE.Vector3();
  const pathAt = (d, t) => {
    const T = d.path.T;
    const end = d.path.at(Math.min(t, T));
    if (!d.hold || !(t > T) || !d.spot) return end;
    const over = t - T;
    const rate = HELD.drift * (d.air?.airless ? HELD.bare : 1);
    // (the angle flown: the rate eased in over driftIn, a smooth step's integral)
    const k = Math.min(1, over / HELD.driftIn);
    const angle = rate * (over < HELD.driftIn ? HELD.driftIn * (k * k * k - (k * k * k * k) / 2) : over - HELD.driftIn / 2);
    driftAxis.set(...end.n).cross(driftP.set(...d.spot.f));
    if (driftAxis.lengthSq() < 1e-12) return end;
    driftAxis.normalize();
    driftP.set(...end.p).applyAxisAngle(driftAxis, angle);
    driftN.set(...end.n).applyAxisAngle(driftAxis, angle);
    return { ...end, p: [driftP.x, driftP.y, driftP.z], n: [driftN.x, driftN.y, driftN.z] };
  };

  // the ship down the way, its nose along it, at the speed the step makes; its model placed
  // there; the show round the planet's middle, seen from where the camera is
  const glide = (d, tau, t) => {
    // (the time the wall clock has moved since the last frame drawn: what the show and the speed shown step by)
    const dt = d.last ? Math.min(SHOW_STEP, Math.max(0, tau - d.last.tau)) : 0;
    const a = pathAt(d, tau);
    const b = pathAt(d, tau + AHEAD);
    step.set(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    if (step.lengthSq() > 1e-14) way.copy(step).normalize();
    const x = d.at[0] + a.p[0];
    const y = d.at[1] + a.p[1];
    const z = d.at[2] + a.p[2];
    const gap = d.last ? tau - d.last.tau : 0;
    const speed = d.last && gap > 1e-6 ? Math.hypot(x - d.last.x, y - d.last.y, z - d.last.z) / gap : (d.last?.speed ?? d.speed);
    d.last = { x, y, z, tau, speed };
    // (held past the way's end, the chase and the engines are shown a flying speed, not the drift's crawl)
    const flown = d.hold && tau > d.path.T ? Math.max(speed, HELD.cruise * d.speed) : speed;
    // (the speed shown, eased: a frame's step is the way's, and the way's pace changes as it bends)
    d.shown += (flown - d.shown) * (1 - Math.exp(-Math.max(0, dt) / EASE_IN.speedTau));
    const s = ship();
    // its nose along the way; its heading held where the way's nearly up or down
    const level = Math.hypot(way.x, way.z);
    if (level > 1e-6) d.heading = turnTo(d.heading, headingTo(way.x, way.z), Math.min(1, level / EASE_IN.level));
    const heading = d.heading;
    const pitch = Math.asin(Math.max(-1, Math.min(1, way.y)));
    // and come round onto it from how it was flying
    const k = smooth01(tau / EASE_IN.T);
    const m = model();
    wantQ.setFromEuler(euler.set(pitch, heading, 0, 'YXZ'));
    let turn = { heading, pitch, bank: 0 };
    if (d.from.q && k < 1) {
      shipQ.slerpQuaternions(d.from.q, wantQ, k);
      euler.setFromQuaternion(shipQ, 'YXZ');
      // (its heading kept whole turns on from where it was, as the flight keeps it)
      const was = s?.heading ?? heading;
      turn = { heading: turnTo(was, euler.y, 1), pitch: euler.x, bank: -euler.z };
    } else shipQ.copy(wantQ);
    // (come in too fast: the air throws it about, a roll it fights and a nose it can’t hold still)
    if (d.why === 'hot') turn = { ...turn, bank: turn.bank + 0.3 * Math.sin(tau * 7.1) + 0.12 * Math.sin(tau * 13.3 + 1), pitch: turn.pitch + 0.06 * Math.sin(tau * 11.2 + 2) };
    const lean = d.from.lean * (1 - k);
    if (s) setShip({ ...s, x, y, z, ...turn, speed: d.shown, vy: way.y * d.shown, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean });
    if (m) {
      m.group.position.set(x, y, z);
      m.group.rotation.set(turn.pitch, turn.heading, -turn.bank, 'YXZ'); // (as the flight turns it)
      if (m.pivot) {
        if (d.from.pivot && k < 1) m.pivot.quaternion.slerpQuaternions(d.from.pivot, NO_TURN, k);
        else m.pivot.quaternion.identity();
      }
      m.update?.(t);
    }
    if (!show) return;
    atV.set(...d.at);
    holder.position.copy(atV);
    if (camera && map) {
      // (the camera in the map's frame, which a drag turns, from the planet's middle)
      map.updateWorldMatrix(true, false);
      camera.getWorldPosition(cam.pos);
      lookV.copy(cam.pos).add(camera.getWorldDirection(step));
      map.worldToLocal(cam.pos).sub(atV);
      map.worldToLocal(cam.look.copy(lookV)).sub(atV);
      cam.up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(bodyQ)).applyQuaternion(map.getWorldQuaternion(mapQ).invert());
    }
    // (past the hand-off the show holds at its white-out, from the hand-off's own frame however late it
    // reads it: the page's fade comes up over it, and the cloud mustn't clear onto the ground under the
    // fade meanwhile: entry.js's diveHeldFx)
    const fx = d.fx(tau);
    d.shownFx = fx;
    // (the light the planet and the ship are lit by, the scene's key, turned into the planet's frame: the
    // cloud's sun and its shadow past the terminator; the body's own star only where the scene gives none)
    let sun = deps.keyWay ? deps.keyWay(sunV) : null;
    if (sun) sun.applyQuaternion(holder.getWorldQuaternion(holdQ).invert());
    else if (d.sun) sun = sunV.set(...d.sun);
    show.update(dt, { ship: shipV.set(...a.p), dir: way, up: upV.set(...a.n), size: LENGTH * (m?.group.scale.x ?? 1), cam, fx, t: tau, sun });
    roar(fx.burn + 0.45 * fx.cloud);
    rumble(fx.shake * RUMBLE); // (the air shaking the camera a little as it's heard)
    // (held and let go: the view has gone whole, said once, and the page changes the world under it)
    if (d.hold && descentWhole(tau, d.release)) wholeNow(d);
  };

  const wholeNow = (d) => {
    if (d.whole) return;
    d.whole = true;
    d.giveAt = d.tau + DIVE.giveUp; // (the world under it changes now, or the dive is given up as any is)
    d.after = 0;
    emit({ type: 'land', what: 'whole', id: d.id });
  };

  // behind the cloud: the route to the planet flight's page, said once, with the spot, the
  // way it was heading there and the way to its star in the body's own frame (so a body turned
  // on its axis names the ground under the spot, and the ground's sun stands where it stood); or a fandom planet's world, gone into the page's own way (it won't:
  // the ship back over the air). The page has its DIVE.giveUp seconds from the hand-off itself,
  // so one that comes late (the tab hidden mid-dive, no frames meanwhile) still gives it them
  // all. A plunge has no hand-off: its end is its crash
  const hand = (d) => {
    if (d.how === 'crush') return crashed(d);
    d.handed = true;
    d.giveAt = d.tau + DIVE.giveUp;
    if (d.how === 'world') {
      to = d.id;
      if (!flyInto(d.id, d.cloud, d.why === 'hot' ? 'crash' : 'smooth')) cancel();
      return;
    }
    // (held for its ground: no route goes. It holds in its cloud till the page lets it go, release(),
    // and says so, for the page to put its panels away; with less motion there is no show to hold in)
    if (d.hold && !reduced) {
      d.giveAt = d.tau + HELD.most;
      emit({ type: 'land', what: 'hold', id: d.id });
      return;
    }
    // (the route the dive began with, which the page may have begun on)
    const route = d.route ?? routeOf(d);
    if (!route) return cancel();
    to = route.to;
    emit({ type: 'land', what: 'hand', id: d.id, colour: link.cover(d.of) ?? null, ...route });
  };

  // The page's, for the one-shot way down (pages/Universe.jsx): hold(id) keeps a generated planet's
  // dive in its cloud past its hand-off, for a ground being made behind it (false: no such dive, or
  // one whose route has gone); release(id), the ground is ready, lets the view go whole, and 'whole'
  // is said when it has; free(id), the ground isn't coming that way, gives the dive back to its own
  // hand-off, at once if that is past (the route goes, as it always has)
  const heldDive = (id) => (dive && dive.id === id && dive.how === 'land' && dive.hold ? dive : null);
  function hold(id) {
    const d = dive;
    if (!d || d.id !== id || d.how !== 'land' || !d.route || reduced || d.handed) return false;
    d.hold = true;
    return true;
  }
  function release(id) {
    const d = heldDive(id);
    if (!d) return false;
    d.release ??= Math.max(d.tau, DIVE.hand);
    return true;
  }
  function free(id) {
    const d = heldDive(id);
    if (!d || d.whole) return false;
    d.hold = false;
    if (d.handed) hand(d);
    return true;
  }

  // (dt, the scene's frame time, isn't used: the way down and its show are on the wall clock)
  function ride(dt, t) {
    const d = dive;
    if (!d) return false;
    const tau = Math.max(0, clock() - d.start);
    d.tau = tau;
    d.at = whereIs(d) ?? d.at; // (the body goes on round its star; gone, where it last was)
    if (!reduced) glide(d, tau, t);
    if (d.how === 'crush') {
      if (tau >= d.path.T) crashed(d);
      return true;
    }
    if (d.handed) d.after++;
    else if (tau >= DIVE.hand) hand(d);
    if (dive === d && tau >= d.giveAt && d.after >= GIVE_UP_FRAMES) cancel();
    return true;
  }

  // the page never went: the show gone, and the ship put back over the air where it went in,
  // still, its nose out, flying
  function cancel() {
    const d = dive;
    if (!d) return;
    dive = null;
    show?.stop();
    hush();
    const s = ship();
    const up = airTop({ r: d.r }) + ENTRY.clear;
    const [nx, ny, nz] = d.n;
    if (s) setShip({ ...s, x: d.at[0] + nx * up, y: d.at[1] + ny * up, z: d.at[2] + nz * up, heading: Math.hypot(nx, nz) > 0.05 ? headingTo(nx, nz) : s.heading, pitch: 0, bank: 0, speed: 0, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0 });
    end();
    emit({ type: 'land', what: 'cancel', id: d.id });
    invalidate();
  }

  // the plunge's end: the ship on the ground (or the cloud tops) where its way down ends, the
  // dive over and the show gone, said ('crash'), and the scene's crash begun from there
  function crashed(d) {
    dive = null;
    crushed = d.id;
    show?.stop();
    hush();
    const p = d.path.at(d.path.T).p;
    const s = ship();
    const speed = d.last?.speed ?? d.speed;
    if (s) setShip({ ...s, x: d.at[0] + p[0], y: d.at[1] + p[1], z: d.at[2] + p[2], speed });
    end();
    emit({ type: 'land', what: 'crash', id: d.id, why: d.why });
    crash({ id: d.id, speed, ball: { at: [...d.at], r: d.r } });
    invalidate();
  }

  // ── For a script ──

  // the registry's body, or a rogue the expanse lends, as entry.js reads a planet, while it's
  // drawn in the map
  const ballOf = (id) => {
    const k = kept.get(id);
    const at = k && centreOf(k.body);
    if (at) return { id, at, r: k.body.radius };
    const t = lentRogue(id);
    return t ? { id, at: t.at, r: t.size } : null;
  };
  const lands = (of) => !giant(of) && !pocket && Boolean(link?.landable(of));
  // the nearest body that lands (rock), the nearest giant (gas), or the nearest rogue that lands
  // (rogue), drawn in the map
  // a body's own air (descentAir's: how hot, how much cloud), through the flight's face, or null
  const airOf = (id) => {
    const k = kept.get(id);
    return k?.of && link?.air ? (link.air(k.of) ?? null) : null;
  };
  // (`aired`: only a body whose air burns and clouds, for a check that films the show)
  const thick = (of) => {
    const a = of && link?.air ? link.air(of) : null;
    return Boolean(a && !a.airless && a.burn > 0.4 && a.deck > 0.4);
  };
  const nearest = (kind, aired = false) => {
    const s = ship();
    if (!s) return null;
    // (each as { of, at }: a body kept, where it's drawn in the map, or a rogue lent, where it is)
    const near = kind === 'rogue' ? things().map((t) => ({ of: rogueOf(t), at: t?.at })) : [...kept.values()].map((k) => ({ of: k.of, at: centreOf(k.body) }));
    let best = null;
    let far = Infinity;
    for (const { of, at } of near) {
      const fits = of && at && (kind === 'gas' ? giant(of) : kind === 'rock' || kind === 'rogue' ? lands(of) : false) && (!aired || thick(of));
      if (!fits) continue;
      const d = Math.hypot(at[0] - s.x, at[1] - s.y, at[2] - s.z);
      if (d < far) {
        far = d;
        best = of.id;
      }
    }
    return best;
  };
  const state = () => ({ diving: Boolean(dive), id: dive?.id ?? null, how: dive?.how ?? null, tau: dive?.tau ?? 0, handed: dive?.handed ?? false, held: Boolean(dive?.hold), released: dive?.release ?? null, whole: Boolean(dive?.whole), air: dive?.air ?? null, fx: dive?.shownFx ?? null, crushed, to });
  // what a crash into a generated body is made of: a giant's goes down into its clouds in its
  // colour; anything else lays its crater over the surface mesh buildBody hands back. A rogue
  // the expanse only lends, by its type alone. A giant with no look of its own to read goes
  // down into the clouds it wears from orbit, the deck its plunge came down through (deckFor's
  // way): with none, the plunge came through its clouds and the crash threw up the default's
  const crashOf = (id) => {
    const k = kept.get(id);
    const cloudsOf = (of) => (of && giant(of) ? (link?.cover(of) ?? null) : null);
    if (k) return { giant: giant(k.of), colour: colourOf(looks.get(k.body)) ?? cloudsOf(k.of), surface: k.body.surface ?? null };
    const t = lentRogue(id);
    const of = t ? rogueOf(t) : null;
    return of ? { giant: giant(of), colour: cloudsOf(of), surface: null } : null;
  };

  // (development: the ship put just outside a planet's air, a fandom one's or a generated
  // one's, level, flying at its middle at `speed` from the way `from` points, for flying in
  // from a script: scripts/entry-check.mjs, scripts/universe-endless-check.mjs; `aside`, a
  // share of the air's top under 1, moves its line that far to its right (left, under 0), so it
  // goes in at a slant and the spot ahead has a way along the ground. Either way it's 0.6 short
  // of where its line meets the air, so a body going round meanwhile hasn't time to draw away)
  const diveAt = (id, speed = SHIP.cruise, from = [1, 0, 0], aside = 0) => {
    const p = LANDABLE.find((o) => o.id === id) ?? ballOf(id);
    const s = ship();
    if (!p || !s || busy() || dive) return false;
    const l = Math.hypot(from[0], from[2]) || 1;
    const [ux, uz] = [from[0] / l, from[2] / l];
    const top = airTop(p);
    // (its right, heading along −u: (uz, −ux))
    const side = Math.max(-0.95, Math.min(0.95, Number.isFinite(aside) ? aside : 0)) * top;
    const r = Math.sqrt(top * top - side * side) + 0.6;
    dropAuto();
    setShip({ ...s, x: p.at[0] + ux * r + uz * side, y: p.at[1], z: p.at[2] + uz * r - ux * side, heading: headingTo(-ux, -uz), pitch: 0, bank: 0, speed, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, edge: false });
    invalidate();
    return true;
  };
  const pending = () => baking;
  const settled = () => baking === 0 && [...kept.values()].every(({ body }) => !wearing.has(body) || typeof body.orbitIn !== 'function' || body.orbitIn() >= 1);
  // (begun, not whole: a map that came in but never took can't keep the scene drawing)
  const fading = () => {
    for (const { body } of kept.values()) {
      if (!wearing.has(body) || typeof body.orbitIn !== 'function') continue;
      const k = body.orbitIn();
      if (k > 0 && k < 1) return true;
    }
    return false;
  };

  return {
    dress,
    bodies: () => [...kept.values()],
    near,
    pending,
    fading,
    air,
    ride,
    hold,
    release,
    free,
    // the flight's world for a route of a dive's (the link's: none with no flight), and its code ahead
    world: (to, state, opts) => link?.world?.(to, state, opts) ?? Promise.resolve(null),
    ahead: () => link?.ahead?.(),
    cancel,
    diving: () => dive?.id ?? null,
    crashOf,
    ball: ballOf, // (where a body is now: a crash's comes back out beside it, where it's gone on to)
    // (the scene's own ways in, flown or set down: what was said is forgotten, as it was there)
    forget() {
      said.hot = said.fast = null;
    },
    debug: { diveAt, nearest, airOf, ball: ballOf, state, pending, settled },
    dispose() {
      link?.dispose();
      link = null;
      dive = null;
      show?.dispose();
      holder?.removeFromParent();
      show = null;
      kept.clear();
    },
  };
}
