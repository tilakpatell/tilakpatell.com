// Fights that aren't yours, moved out of the scene and taught the generated
// universe: someone else's skirmish out ahead now and then (skirmishes.js),
// the far fights out among the generated systems (fightsOut.js, on the
// shared clock, so every pilot sees the same ones on), and a skirmish
// where you come up on one of those, the side's whose space it is. One
// player of the events' contract (sceneEvents.js), with no event of the
// director's yet (the battle you can join comes later in the lane).
//
// createFarPlay(deps) → {
//   kinds: [], start() → false, running() → [], count: 0, busy: false, drop(), dispose(),
//   clear(): what's burning read again on the next frame (a held pose's none),
//   update(dt, t, live, ctx) → false: the skirmish out ahead (every
//     SKIRMISH_EVERY) or at a fight out you've come within FAR of (once its
//     window, looked for four times a second), either only while nothing
//     else is on you and the map isn't up; the skirmish's own frame (its
//     ships going down, the freighter jumping away, thanks if you helped);
//     and, four times a second, what's burning (state.fights, which
//     farFights.js draws past FAR and the map lists),
//   fights() → [{ id, at: [x, y, z], size, hot, near?, label? }]: the
//     skirmish, the war's front, and the three nearest fights out past FAR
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
// deps: values `skirmishes` (null with reduced motion), `hunters`,
// `pieces`, `leviathans`, `meteors`, `pops`, `burn`, `crashFx`, `deed`,
// `camLocal` (the camera in the map's frame, set in place each frame),
// `expanse` (lane 2's: its loaded() sectors' systems; without it, the zones'),
// `side()` (the scene's holder-aware side), `later` (the existing play's
// queue), `look` (lane 3's lookup: where autopilot's headed), `reduced`,
// `rand`; and, read when wanted, `state()`, `emit`, `front()`, `solids()`
// (the frame's), `spaceT()` (the shared clock, s).

import * as THREE from 'three';
import { FAR, fightLabel, pickFightNode } from '../farFights';
import { ZONE as FRONT_ZONE } from '../front';
import { destinationById } from '../nav';
import { regionAt } from '../regions';
import { SOLIDS } from '../ship';
import { placeAt } from '../skirmish';
import { nose } from '../targeting';
import { NODES } from '../waypoints';
import { FIGHTS_OUT, fightNode, fightOf, fightsAround } from './fightsOut';
import { ZONE } from './zones';

export const SKIRMISH_EVERY = [110, 180]; // seconds between them
const READ_EVERY = 0.25; // (four times a second is plenty for a far flicker's place)
// the fights out looked for again this often (s of the scene's clock), or after the camera's gone this far: their places are fixed
export const OUT_EVERY = Object.freeze({ every: 1, moved: 2000 });

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const systemsOf = (ctx) => (ctx?.zones ?? []).filter((z) => z.what === 'system');

export function createFarPlay(deps) {
  const { skirmishes = null, hunters = null, pieces, leviathans, meteors, pops, burn, crashFx, deed, camLocal, expanse = null, side: sideNow, later, look = null, reduced = false, rand = Math.random } = deps;
  const { state, emit, front = () => null, solids = () => SOLIDS, spaceT = () => 0 } = deps;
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
    if (!skirmishes.start({ at: spot, heading: rand() * Math.PI * 2, ...side.skirmish })) return false;
    const st = state();
    st.skirmishHelped = 0;
    st.skirmishFamily = side.id;
    at = out;
    later.push({ at: st.clock + 1.5, run: () => emit({ type: 'event', id: 'skirmish', sub: side.id }) });
    return true;
  };
  // whether someone else's fight may start now: none on already, nothing on
  // you (hunters, a capital ship, leviathans passing, meteors), and not on the map
  const free = (st) => !skirmishes.active && !hunters?.count && !pieces.destroyerHere && !leviathans.busy && !meteors.count && st.view !== 'map';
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
      if (!f || fought.has(f.id) || Math.hypot(f.at[0] - live.x, f.at[1] - live.y, f.at[2] - live.z) > FAR) continue;
      // (given up for its window only once it's started: one that couldn't is tried again)
      if (!begin(placeAt({ at: f.at }, solids()), side, { id: f.id, name: f.name })) return;
      fought.set(f.id, t);
      st.skirmishAt = Math.max(st.skirmishAt, st.clock + SKIRMISH_EVERY[0]); // (and none out ahead straight after it)
      return;
    }
  };
  // the skirmish's own frame: its ships going down, the freighter away, how it ended
  const fightOn = (dt, t, live) => {
    const st = state();
    for (const e of skirmishes.update(dt, t, live)) {
      if (e.type === 'down') {
        const p = new THREE.Vector3(e.at.x, e.at.y, e.at.z);
        pops.hit({ point: p, normal: popDir.set(0, 1, 0), radius: e.side === 'freighter' ? 2.4 : 0.6 });
        burn(p, e.side === 'freighter' ? 1.3 : 0.35);
      }
      // the freighter jumping away (to lightspeed, or through a portal)
      if (e.type === 'away' || (e.type === 'over' && e.winner === 'jumped')) crashFx.arrive({ point: new THREE.Vector3(e.at.x, e.at.y, e.at.z), kind: st.skirmishFamily === 'rickmorty' ? 'cruiser' : 'xwing', heading: e.heading ?? 0 });
      else if (e.type === 'over' && live) {
        if (e.winner === 'escort' && st.skirmishHelped > 0) {
          emit({ type: 'event', id: 'skirmishThanks' });
          deed('helped');
        } else if (e.winner === 'enemy' && st.skirmishHelped > 0) emit({ type: 'event', id: 'skirmishLost' });
      }
    }
    if (!skirmishes.active) at = null;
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
    outs = fightsAround(systemsOut(), cam, spaceT(), { far: FAR }).map((f) => ({ ...f, label: fightLabel(f.at, f.name) }));
    return outs;
  };

  // the fights going on (a skirmish, the war's front, the fights out), as
  // the far fights' impostors and the chart see them (the front's battle is
  // drawn within its own ZONE.near)
  const fightsNow = () => {
    const list = [];
    const sk = skirmishes?.active && skirmishes.info;
    if (sk?.freighter) list.push({ id: 'skirmish', at: sk.freighter.at, size: 1 + sk.hunters.length + sk.escort.length, hot: sk.over ? 0.15 : Math.min(1, sk.hunters.length / 4), ...(at ? { label: fightLabel(sk.freighter.at, at.name) } : {}) });
    const w = front()?.where();
    if (w) list.push({ id: 'front', at: w.at, size: 40, hot: 0.7, near: FRONT_ZONE.near });
    for (const f of outsNow()) if (!(sk && at?.id === f.id)) list.push(f); // (the one a skirmish is at: the skirmish is it)
    return list;
  };

  return {
    kinds: [],
    start: () => false,
    update(dt, t, live, ctx = null) {
      if (ctx) ctxNow = ctx;
      if (skirmishes) {
        comeUpOn(live, ctxNow);
        outAhead(live, ctxNow);
        fightOn(dt, t, live);
      }
      const st = state();
      if (!st.fights || st.clock - st.fightsAt > READ_EVERY) [st.fights, st.fightsAt] = [fightsNow(), st.clock];
      return false;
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
    running: () => [],
    count: 0,
    busy: false,
    drop() {},
    // (wherever the scene ends what's going on: a held pose among them, whose
    // first frame must burn nothing from before)
    clear() {
      state().fights = null;
      at = null;
      outsAt = -Infinity;
      lookedAt = -Infinity;
    },
    dispose() {},
  };
}
