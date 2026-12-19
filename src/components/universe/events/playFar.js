// Fights that aren't yours, moved out of the scene and taught the generated
// universe: someone else's skirmish out ahead now and then (skirmishes.js),
// the far fights out among the generated systems (fightsOut.js, on the
// shared clock, so every pilot sees the same ones on), and a skirmish
// where you come up on one of those, the side's whose space it is; and a
// battle you can join: two sides' fights side by side out ahead, each on
// the other's freighter, and your shots pick which you're with. One player
// of the events' contract (sceneEvents.js).
//
// createFarPlay(deps) → {
//   kinds: ['battle'],
//   start('battle', ship, ctx) → whether it started: battleSides of the side
//     (ctx.side: whose space it is, else the crew's) and the next, two fights
//     out ahead (battlePlan): the scene's skirmish plays fight one (the side's
//     attackers on the other's freighter), a second, made the first time a
//     battle comes (`makeFight`), fight two (the other way round); false with
//     no skirmishes (reduced motion), the scene's already fighting, one on, or
//     no room. EVENT.battle as it starts, and the crew's lines (sub 'out'),
//   running() → the battle while it's on, count, busy (it holds the
//     director), drop(id) (both its fights cleared), dispose(),
//   clear(): what's burning read again on the next frame (a held pose's
//     none), and the battle let go, its second fight cleared,
//   update(dt, t, live, ctx) → false: the skirmish out ahead (every
//     SKIRMISH_EVERY) or at a fight out you've come within FAR of (once its
//     window, looked for four times a second), either only while nothing
//     else is on you and the map isn't up; the skirmish's own frame (its
//     ships going down, the crew identifying the fight as you approach,
//     the freighter jumping away and thanks if you helped);
//     and, four times a second, what's burning (state.fights, which
//     farFights.js draws past FAR and the map lists),
//   strike(from, to, punch) → a shot into someone else's fight's hunters (the
//     skirmish's, or either of a battle's), as hunters.hit's answer with `at` a
//     Vector3, counted as help; null for none (the scene's farHit),
//   helped(r) → a hit on one of them (a ram's), counted, in that shape: in a
//     battle, BATTLE.pick of yours on one fight's attackers (battlePick) puts
//     you with the side they attack (EVENT.picked, the crew's 'picked'), and
//     that side winning its fight is deed('helped'),
//   targets: a battle's second fight's attackers, while nothing's after you
//     (the first's are the scene's skirmish's); bodies: both fights' (shipHits),
//   fights() → [{ id, at: [x, y, z], size, hot, near?, label? }]: the
//     skirmish, a battle's second fight ('battle'), and the three nearest
//     fights out past FAR
//     among every system of the sectors loaded round the ship, so there's
//     one to see in most directions (looked for again each OUT_EVERY; none
//     while a pose is held, in the core, or with reduced motion), each
//     out-fight and a skirmish at one named for its system (“Fighting near …”),
//   spot(ship) → { x, y, z } | null: somewhere out ahead, near enough to
//     see, clear of what's there now (the frame's solids), for the
//     skirmish's freighter or a character come by,
// }
// ctx (sceneEvents.js's, every frame): `side` (whose space it is: the
// holder's side, else the crew's), `here.core` (a hand-made region or the
// Rick and Morty pocket: no fights out), `zones` (the systems round the ship).
// In the core the skirmish out ahead goes to a waypoint or a beacon of the
// map's as ever; out among the generated systems, to where one of theirs
// would burn, within ZONE.near.
//
// deps: values `skirmishes` (null with reduced motion), `group` (the map)
// and `fleet` (a battle's second fight's: the scene's), `makeFight`
// (createSkirmishes: a test's fake), `spark` (the scene's flash on a hull a
// shot of theirs landed on: skirmishes.js's, the second fight's too), `hunters`,
// `pieces`, `leviathans`, `meteors`, `pops`, `burn`, `crashFx`, `deed`,
// `camLocal` (the camera in the map's frame, set in place each frame),
// `expanse` (lane 2's: its loaded() sectors' systems; without it, the zones'),
// `side()` (the scene's holder-aware side), `look` (lane 3's lookup: where autopilot's headed), `reduced`,
// `rand`; and, read when wanted, `state()`, `emit`, `note(text)` (the
// HUD's), `solids()` (the frame's), `spaceT()` (the shared clock, s), `gone(at)` (a place no fight
// out burns, nor is come up on: the Maw's tear, or past a black hole's point of no return).

import * as THREE from 'three';
import { EVENTS } from '../director';
import { FAR, FAR_BAND, fightLabel, pickFightNode } from '../farFights';
import { destinationById } from '../nav';
import { regionAt } from '../regions';
import { escortOf } from '../sides';
import { fightSteps } from '../handling';
import { SOLIDS } from '../ship';
import { placeAt } from '../skirmish';
import { createSkirmishes } from '../skirmishes';
import { nose } from '../targeting';
import { NODES } from '../waypoints';
import { EVENT } from '../words';
import { battlePick, battlePlan, battleSides } from './fights';
import { FIGHTS_OUT, fightNode, fightOf, fightsAround } from './fightsOut';
import { ZONE } from './zones';

export const SKIRMISH_EVERY = [110, 180]; // seconds between them
const IDENTIFY_RANGE = 480; // map units from the embattled freighter
const READ_EVERY = 0.25; // (four times a second is plenty for a far flicker's place)
// the fights out looked for again this often (s of the scene's clock), or after the camera's gone this far: their places are fixed
export const OUT_EVERY = Object.freeze({ every: 1, moved: 2000 });
// a battle's second fight numbers its hunters from here (the scene's skirmish from a million: the lock follows a number)
export const BATTLE_IDS = 2e6;
const LONGEST = 1.5; // (a battle held past this many times the most its row lasts is let go)
const NONE = Object.freeze([]);

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const systemsOf = (ctx) => (ctx?.zones ?? []).filter((z) => z.what === 'system');

export function createFarPlay(deps) {
  const { skirmishes = null, hunters = null, pieces, leviathans, meteors, pops, burn, crashFx, deed, camLocal, expanse = null, side: sideNow, look = null, reduced = false, rand = Math.random } = deps;
  const { group = null, fleet = null, hulls = null, spark = null, makeFight = createSkirmishes } = deps;
  const { state, emit, note = () => {}, solids = () => SOLIDS, spaceT = () => 0, gone = () => false } = deps;
  const popDir = new THREE.Vector3();
  const ahead = [0, 0, 0];
  let ctxNow = null; // (the last ctx: whose space and what's round the ship, as the events' step had them)
  let at = null; // the fight out the skirmish is at ({ id, name }), while it's going
  const fought = new Map(); // a fight out's id → the shared clock it was come up on (not again in its window)
  let lookedAt = -Infinity; // (the scene's clock when a fight to come up on was last looked for)
  let outs = []; // the fights out, as last looked for
  let outsAt = -Infinity; // (the scene's clock then, and where the camera was)
  const outsFrom = [0, 0, 0];
  let loadedKey = null; // (the loaded sectors' ids, and their systems: made again only when they change)
  let loadedSystems = [];
  let second = null; // a battle's second fight (skirmishes.js's, made the first time a battle comes)
  let battle = null; // { id, kind, name, at, big, from, a, b, hits: { one, two }, picked, age }
  let battles = 0;
  let unreported = false;

  // where autopilot's taking you (a waypoint of the region you're headed for, if any)
  const headedFor = () => {
    const st = state();
    const goal = st.auto && look ? destinationById(st.then?.id ?? st.auto.id, look) : null;
    return goal ? (regionAt(...goal.at)?.id ?? null) : null;
  };
  // where a skirmish may be sent: the map's waypoints and beacons in the
  // core; out there, where the systems round you burn, and the map's within
  // reach (none of those: the map's, as ever)
  const nodesFor = (live, ctx) => {
    if (!ctx || ctx.here?.core) return NODES;
    const p = [live.x, live.y, live.z];
    const near = [...systemsOf(ctx).map(fightNode), ...NODES].filter((n) => far(n.at, p) <= ZONE.near);
    return near.length ? near : NODES;
  };
  const begin = (spot, side, out = null) => {
    if (!skirmishes.start({ at: spot, heading: rand() * Math.PI * 2, ...side.skirmish, escort: escortOf(side, rand) })) return false;
    const st = state();
    st.skirmishHelped = 0;
    st.skirmishFamily = side.id;
    at = out;
    unreported = true;
    return true;
  };
  // whether someone else's fight may start now: none on already, nothing on
  // you (hunters, a capital ship, leviathans passing, meteors), and not on the map
  const free = (st) => !skirmishes.active && !battle && !hunters?.count && !pieces.destroyerHere && !leviathans.busy && !meteors.count && st.view !== 'map';
  // someone else's fight, now and then, while nothing's after you: out ahead
  // of you, a freighter under attack and its escort fighting the attackers off
  const outAhead = (live, ctx) => {
    const st = state();
    if (!live || st.clock <= st.skirmishAt || !free(st)) return;
    st.skirmishAt = st.clock + SKIRMISH_EVERY[0] + rand() * (SKIRMISH_EVERY[1] - SKIRMISH_EVERY[0]);
    const side = ctx?.side ?? sideNow();
    const node = side && pickFightNode({ ship: live, headedFor: headedFor(), nodes: nodesFor(live, ctx), rand });
    const spot = node && placeAt(node, solids());
    if (spot) begin(spot, side);
  };
  // within FAR of a fight out that's on, and not come up on this window:
  // the skirmish there, the side's whose space it is, in place of its light;
  // looked for four times a second (FAR is 2,000: plenty), and waiting, as
  // the one out ahead does, while something else is on you or the map is up
  const comeUpOn = (live, ctx) => {
    const st = state();
    if (!live || !ctx || ctx.here?.core || st.held || st.clock - lookedAt < READ_EVERY) return;
    lookedAt = st.clock;
    if (!free(st)) return;
    const t = spaceT();
    for (const [id, when] of fought) if (!(t - when < FIGHTS_OUT.on && t >= when)) fought.delete(id); // (a window is `on` long: one older is over)
    const side = ctx.side ?? sideNow();
    if (!side) return;
    for (const z of ctx.zones ?? []) {
      if (z.what !== 'system') continue;
      const f = fightOf(z, t);
      if (!f || gone(f.at) || fought.has(f.id) || Math.hypot(f.at[0] - live.x, f.at[1] - live.y, f.at[2] - live.z) > FAR) continue;
      // (given up for its window only once it's started: one that couldn't is tried again)
      if (!begin(placeAt({ at: f.at }, solids()), side, { id: f.id, name: f.name })) return;
      fought.set(f.id, t);
      st.skirmishAt = Math.max(st.skirmishAt, st.clock + SKIRMISH_EVERY[0]); // (and none out ahead straight after it)
      return;
    }
  };
  // a fight's own frame (the skirmish's, or a battle's second: `which`): its
  // ships going down, the freighter away, how it ended
  // (on the ship's clock, as the hunters round it are: a slow device's frame the wall clock's, in short steps, handling.js's fightSteps)
  const fightOn = (fight, which, dt, t, live) => {
    const st = state();
    const family = which === 'two' ? battle?.a.id : st.skirmishFamily; // (whose the freighter is)
    fightSteps(dt, st.catchUp ?? 1, steps);
    for (let i = 0; i < steps.n; i++) fightEvents(fight, which, family, steps.each, t, live, st, i === steps.n - 1); // (drawn on the last)
    if (!skirmishes.active) at = null;
  };
  const steps = { n: 1, each: 0 };
  const fightEvents = (fight, which, family, dt, t, live, st, draw) => {
    for (const e of fight.update(dt, t, live, draw)) {
      if (e.type === 'down') {
        const p = new THREE.Vector3(e.at.x, e.at.y, e.at.z);
        pops.hit({ point: p, normal: popDir.set(0, 1, 0), radius: e.side === 'freighter' ? 2.4 : 0.6 });
        burn(p, e.side === 'freighter' ? 1.3 : 0.35);
      }
      // the freighter jumping away (to lightspeed, or through a portal)
      if (e.type === 'away' || (e.type === 'over' && e.winner === 'jumped')) crashFx.arrive({ point: new THREE.Vector3(e.at.x, e.at.y, e.at.z), kind: family === 'rickmorty' ? 'cruiser' : 'xwing', heading: e.heading ?? 0 });
      else if (e.type === 'over' && live) {
        // (in a battle, only the fight you picked: the side you're with winning it, or not)
        const yours = battle ? battle.picked === which : st.skirmishHelped > 0;
        if (e.winner === 'escort' && yours) {
          emit({ type: 'event', id: 'skirmishThanks' });
          deed('helped');
        } else if (e.winner === 'enemy' && yours) emit({ type: 'event', id: 'skirmishLost' });
      }
    }
  };

  // ── a battle you can join ──
  const startBattle = (ship, ctx) => {
    if (!skirmishes || skirmishes.active || battle) return false;
    const sides = battleSides(ctx?.side ?? sideNow());
    const plan = sides && battlePlan(ship, ctx?.rand ?? rand, ctx?.solids ?? solids(), sides);
    if (!plan) return false;
    second ??= makeFight(group, { fleet, solids, rand, firstId: BATTLE_IDS, hulls, graze: true, zones: true, spark });
    second.clear();
    if (!skirmishes.start(plan.one)) return false;
    if (!second.start(plan.two)) {
      skirmishes.clear();
      return false;
    }
    const [a, b] = sides;
    const st = state();
    st.skirmishHelped = 0;
    st.skirmishFamily = b.id; // (fight one's freighter is the other side's)
    at = null;
    unreported = false;
    battles += 1;
    battle = { id: `battle:${battles}`, kind: 'battle', name: EVENT.name.battle, at: plan.at, big: true, from: [ship.x, ship.y ?? 0, ship.z], a, b, hits: { one: 0, two: 0 }, picked: null, age: 0 };
    note(EVENT.battle(a.label, b.label));
    emit({ type: 'event', id: 'battle', sub: 'out' });
    return true;
  };
  // a hit on one of a fight's attackers: counted, and in a battle, maybe your side picked
  const helped = (r, which = r.id >= BATTLE_IDS ? 'two' : 'one') => {
    if (which === 'one') state().skirmishHelped += 1;
    if (battle) {
      battle.hits[which] += 1;
      const p = !battle.picked && battlePick(battle.hits);
      if (p) {
        battle.picked = p;
        note(EVENT.picked((p === 'one' ? battle.b : battle.a).label)); // (you're with the side they attack)
        emit({ type: 'event', id: 'picked' });
      }
    }
    // (normal: the way the plating it met faces, where the hit was on its hull; zone, crit: the part of it, lib/combat/zones.js)
    return { id: r.id, kind: r.kind, at: new THREE.Vector3(r.at.x, r.at.y, r.at.z), size: r.size, down: r.down, ...(r.normal ? { normal: r.normal } : null), ...(r.zone ? { zone: r.zone, crit: r.crit } : null) };
  };
  const endBattle = (clearFights = false) => {
    battle = null;
    second?.clear();
    if (clearFights) skirmishes?.clear();
  };

  // every system of the sectors loaded round the ship (lane 2's Expanse),
  // else of the zones round it
  const systemsOut = () => {
    if (!expanse) return systemsOf(ctxNow);
    const ids = expanse.loaded();
    const key = ids.join('|');
    if (key !== loadedKey) {
      const sectors = expanse.sectors();
      loadedKey = key;
      loadedSystems = ids.flatMap((id) => sectors.get(id)?.systems ?? []);
    }
    return loadedSystems;
  };
  // the three nearest burning past FAR: none while a pose is held (its
  // clock is 0), in the core, or with reduced motion (no flicker out there)
  const outsNow = () => {
    const st = state();
    const core = ctxNow?.here?.core ?? true;
    if (st.held || reduced || core) {
      outsAt = -Infinity;
      return (outs = []);
    }
    const cam = [camLocal.x, camLocal.y, camLocal.z];
    if (st.clock - outsAt < OUT_EVERY.every && far(cam, outsFrom) <= OUT_EVERY.moved) return outs;
    outsAt = st.clock;
    [outsFrom[0], outsFrom[1], outsFrom[2]] = cam;
    outs = fightsAround(systemsOut(), cam, spaceT(), { far: FAR * FAR_BAND[0], gone }).map((f) => ({ ...f, label: fightLabel(f.at, f.name) }));
    return outs;
  };

  // the fights going on (a skirmish, a battle's second fight, the fights
  // out), as the far fights' impostors and the chart see them
  const fightsNow = () => {
    const list = [];
    const sk = skirmishes?.active && skirmishes.info;
    if (sk?.freighter) list.push({ id: 'skirmish', at: sk.freighter.at, size: 1 + sk.hunters.length + sk.escort.length, hot: sk.over ? 0.15 : Math.min(1, sk.hunters.length / 4), ...(at ? { label: fightLabel(sk.freighter.at, at.name) } : {}) });
    const two = battle && second?.active && second.info;
    if (two?.freighter) list.push({ id: 'battle', at: two.freighter.at, size: 1 + two.hunters.length + two.escort.length, hot: two.over ? 0.15 : Math.min(1, two.hunters.length / 4) });
    for (const f of outsNow()) if (!(sk && at?.id === f.id)) list.push(f); // (the one a skirmish is at: the skirmish is it)
    return list;
  };

  return {
    kinds: ['battle'],
    start: (id, ship, ctx = null) => id === 'battle' && Boolean(ship) && startBattle(ship, ctx),
    update(dt, t, live, ctx = null) {
      if (ctx) ctxNow = ctx;
      if (skirmishes) {
        comeUpOn(live, ctxNow);
        outAhead(live, ctxNow);
        fightOn(skirmishes, 'one', dt, t, live);
      }
      if (second) fightOn(second, 'two', dt, t, live);
      if (battle) {
        battle.age += dt;
        if ((!skirmishes.active && !second.active) || battle.age > LONGEST * EVENTS.battle.lasts[1]) endBattle();
      }
      const st = state();
      if (!st.fights || st.clock - st.fightsAt > READ_EVERY) {
        st.fights = fightsNow();
        st.fightsAt = st.clock;
        const fight = st.fights[0]; // the live freighter precedes the distant signals
        if (unreported && live && st.view !== 'map' && fight?.id === 'skirmish' &&
          Math.hypot(live.x - fight.at[0], live.y - fight.at[1], live.z - fight.at[2]) <= IDENTIFY_RANGE) {
          unreported = false;
          emit({ type: 'event', id: 'skirmish', sub: st.skirmishFamily });
        }
      }
      return Boolean(battle);
    },
    strike(from, to, punch = 1) {
      const r = skirmishes?.active ? skirmishes.hit(from, to, punch) : null;
      if (r) return helped(r, 'one');
      const r2 = battle && second?.active ? second.hit(from, to, punch) : null;
      return r2 ? helped(r2, 'two') : null;
    },
    helped: (r) => helped(r),
    get targets() {
      return battle && second?.active && !hunters?.active ? second.targets : NONE;
    },
    get bodies() {
      const one = skirmishes?.active ? skirmishes.bodies : NONE;
      const two = second?.active ? second.bodies : NONE;
      if (!two.length) return one;
      return one.length ? [...one, ...two] : two;
    },
    fights: () => state().fights ?? [],
    // a spot out ahead of the ship, near enough to see, clear of anything solid
    spot(s) {
      if (!s) return null;
      const n = nose(s, ahead);
      const l = Math.hypot(n[0], n[2]) || 1;
      const round = solids();
      for (let i = 0; i < 6; i++) {
        const d = 70 + rand() * 40;
        const side = (rand() - 0.5) * 50;
        const p = { x: s.x + (n[0] / l) * d - (n[2] / l) * side, y: s.y + (rand() - 0.5) * 16, z: s.z + (n[2] / l) * d + (n[0] / l) * side };
        if (round.every((o) => Math.hypot(p.x - o.at[0], p.y - o.at[1], p.z - o.at[2]) > o.r + 50)) return p; // (the freighter goes round in a ring 40-odd across)
      }
      return null;
    },
    running: () => (battle ? [{ id: battle.id, kind: battle.kind, name: battle.name, at: battle.at, big: battle.big, from: battle.from }] : NONE),
    get count() {
      return battle ? 1 : 0;
    },
    get busy() {
      return Boolean(battle) && Boolean(EVENTS.battle.holds);
    },
    drop(id) {
      if (battle?.id === id) endBattle(true); // (left far behind: both its fights go)
    },
    // (wherever the scene ends what's going on: a held pose among them, whose
    // first frame must burn nothing from before)
    clear() {
      state().fights = null;
      unreported = false;
      at = null;
      outsAt = -Infinity;
      lookedAt = -Infinity;
      if (battle || second?.active) endBattle();
    },
    dispose() {
      second?.dispose();
    },
  };
}
