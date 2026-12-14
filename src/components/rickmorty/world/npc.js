// What the people of a place do while Morty's about: the NPC layer the
// dial's destinations (dimensions/stage.js), the street (visitors.js) and
// Blips and Chitz's regulars (arcade.js) share. Each figure placed with `ai`
// gets a brain here; the place steps it each frame with the render state,
// and the brains talk to RmWorld through state.emit ('caught', 'bark',
// 'spotted', 'duel', 'strike', 'done').
//
// Its body shows what the brain decided and decides nothing itself (the
// seam lib/ai/body.js draws): its feet paced to the ground it really covers
// (./living.js's stepMotion, so nothing skates), its eyes on Morty while it
// hunts him and its head sweeping about once it's lost him, a wave the first
// time Morty comes up to someone with something to say (lib/ai/social.js's
// greeting), its hands going while it says it or while Morty talks to it
// (lib/ai/react.js's `say`), a sharp look when it spots him and a jab when it
// catches him, a step aside for Morty walking at a walker, and walkers going
// round him and whoever else stands about rather than through them. And
// whatever the steering does, nobody who walks ends a step inside anything
// (./solid.js's settle): not in Morty, not in anyone else, not in a wall or
// a counter or a tree; into only what its own route goes into (its cot, its
// couch, the ball pit), and a stop it can't get any nearer to is passed by.
//
//   createNpcs({ id, area, solids, hard, words, others }) → { add(c, spot) → n, step(n, t, dt, state),
//     calm(), hunt(on), lookout(mode), fire(shot), pause(at), list(), posts(), npcs, hunting }
//   pause({ x, z }): the Pause Pellet (../adventure/perks.js's stun) flicked from
//     there: the nearest hunter after Morty within PELLET.reach (not a duel's)
//     forgets how legs work for PELLET.hold seconds, neither stepping nor
//     catching; → { who, name, hold }, or null with nobody to hit
//
// id: the area's; area: its box { x0, x1, z0, z1 }, kept to; solids: what's
// in the way ({ x, z, w, d } boxes and { x, z, r } posts, each with its id),
// steered round; hard: what Morty walks into there ({ colliders, walls }, as
// ./rules.js's collidersIn and wallsIn give them, its people left out),
// which no walker is ever inside (the solids, if not given); words: { caught,
// spotted }, the place's lines when a hunter catches or sees him; others:
// (state) → [{ x, z, r }], who else stands in the way this frame (the
// street's motorcade and agents, the parked cruiser). The state: the render
// state ({ morty, flying, done, emit, fading, talk }: `talk` is Morty's word
// to someone while it plays, { id, n, hold }, n a new number for each word;
// `flying`, Morty's up in the cruiser, not in anyone's way). posts(): where
// the walkers are this frame ({ id, x, z, r }), for Morty to walk into.

import * as THREE from 'three';
import { avoid, createContext, resolve, seek, separate } from '../../../lib/ai/steer';
import { createSocial } from '../../../lib/ai/social';
import { seeded } from '../../../lib/seeded';
import { STRIKE, aimFor, land, newDuel, strike as strikeAt } from './dimensions/duel';
import { EYES, heard, lineHold, scanAt, stepMotion } from './living';
import { PERSON_R, ownSolids, settle, solidGrid, solidsOf } from './solid';
import { WAY, crossesWall, wayGrid, wayRound } from './wayRound';

const SEARCH = 5; // seconds a hunter who's lost Morty looks about for him
// the Pause Pellet: how far it's flicked, in metres, and how long the one it hits holds still (its
// perk's line at Rick's bench says four seconds)
export const PELLET = Object.freeze({ reach: 9, hold: 4 });
// a walker no nearer its stop than this for this long goes on to the next
const STALLED = { by: 0.15, after: 3 };
const MORTY_R = 0.4; // the room Morty takes up, to a walker going round him (m)
const UP = new THREE.Vector3(0, 1, 0);
const hash = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h | 0;
};

// a duel's hunter to a bolt: a person's height and a body's width round him
const BODY = { tall: 1.8, r: 0.4 };

export function createNpcs({ id, area: A, solids = [], hard = null, words = {}, others = null }) {
  // ── NPC behaviour ──
  // Anyone placed may carry `ai`: what they do while Morty's about.
  //   wander: [[x, z, face?], …]   walks the points in turn (speed m/s, pause s at each;
  //         `face`: which way to turn while it waits there, an arcade cabinet's)
  //   cheer: 0…1            at a stop, the chance it cheers (or gloats) a moment after arriving
  //   watch: r              turns to Morty when he's within r
  //   bark: { r, lines, every }  says one of `lines` when he's within r, at most every `every` s
  //   hunt: { speed, catchR, near?, lose?, until?, always?, line? }  goes for Morty while
  //         the place is hunting (S.hunt(true), or on its own when he's within `near`,
  //         given up past `lose`; `always`: from the start), and tells RmWorld 'caught'
  //         (state.emit) within catchR, with `line` or the place's `caught`; `until`: a
  //         task that, done, ends it
  //         duel: { hp, mortyHp?, task, won?, unlock? }: a fight instead of a catch (./duel.js): within reach he
  //         strikes (the 'punch' clip; RmWorld's 'strike' takes a point off Morty), and
  //         Morty's shots take his: the area's 'fire' action (F in RmWorld) says where
  //         to aim, the bolt flies (../rmShots.js) against 'bodies', and 'hit' is
  //         told when one lands; at nought he
  //         falls (the 'fall' clip), stays down for the page load (never set on Morty again, nor is his
  //         place: it hunts no more), and `task` is done ('done'), with `won` said; `unlock` its
  //         achievement, handed over by the place's stage once `task` is done. The duel is told to RmWorld as 'duel' { hp, max } as it goes.
  //   lookout: true        turned by the place's game (lookout(mode): the vat's
  //         freeze, ./games/freeze.js): its back to the room ('away'), at Morty
  //         with its head on him ('look'), started at him once ('seen'); no word
  //         and no wave while it's turned; `null`, as it was (calm clears it)
  //   clip: a shared clip looped while standing (Evil Morty's crossed arms)
  //   home: kept where placed between behaviours; `calm` puts everyone back
  const npcs = [];
  let hunting = false;
  let now = 0; // (the last step's clock: when a pellet lands)
  let lookouts = null; // (the place's game turning its lookouts: 'away' | 'look' | 'seen' | null)
  const ROOM_PAD = 0.8;
  const clampIn = (o) => {
    o.x = Math.min(A.x1 - ROOM_PAD, Math.max(A.x0 + ROOM_PAD, o.x));
    o.z = Math.min(A.z1 - ROOM_PAD, Math.max(A.z0 + ROOM_PAD, o.z));
  };
  const headingTo = (dx, dz) => Math.atan2(-dz, dx);
  // what no walker ends a step inside (./solid.js)
  const grid = solidGrid(hard?.colliders ?? solidsOf(solids), hard?.walls ?? []);
  // what's in the way of anyone walking here: the place's solids as circles
  // for the steering's avoid (a box as a row of circles along its long side,
  // each as wide as its short one, so a bench doesn't close the aisle)
  const blocks = solids.flatMap((o) => {
    if (o.r != null) return [{ id: o.id, at: { x: o.x, z: o.z }, r: o.r }];
    const long = Math.max(o.w, o.d);
    const short = Math.min(o.w, o.d);
    const n = Math.max(1, Math.ceil(long / short));
    const alongX = o.w >= o.d;
    return Array.from({ length: n }, (_, i) => {
      const u = n === 1 ? 0 : -long / 2 + short / 2 + (i * (long - short)) / (n - 1);
      return { id: o.id, at: { x: o.x + (alongX ? u : 0), z: o.z + (alongX ? 0 : u) }, r: short / 2 };
    });
  });

  // ── the crowd, once a frame: who stands about, and what they are to each
  // other and to Morty (social.js: a greeting, a step out of his way) ──
  const social = createSocial({ rand: seeded(hash(id)) });
  const crowd = { t: null, says: new Map(), posts: [], morty: null };
  const frameOf = (t, state) => {
    if (crowd.t === t) return;
    crowd.t = t;
    const m = state?.morty;
    crowd.posts = (others?.(state) ?? []).map((o) => ({ at: { x: o.x, z: o.z }, r: o.r ?? 0.3 }));
    crowd.morty = m && !state?.flying ? { at: { x: m.x, z: m.z }, r: MORTY_R } : null;
    const people = [];
    for (const n of npcs) {
      if (!n.c.group.visible || n.dead) continue;
      const p = n.c.group.position;
      // (only a walker steps aside; a hunter never waves)
      people.push({ id: n.key, x: p.x, z: p.z, yaw: n.c.group.rotation.y, busy: Boolean(n.ai.hunt) || !n.ai.wander?.length, line: !n.ai.hunt && Boolean(n.ai.bark || n.who) });
    }
    crowd.says.clear();
    const you = m ? { x: m.x, z: m.z, yaw: (m.face ?? 0) + Math.PI / 2, speed: m.speed ?? 0 } : null;
    for (const e of social.step(people, t, 0, { you })) crowd.says.set(e.who, e);
  };

  // The others about a walker, written into lists kept for the place and
  // read at once (separate and settle keep nothing): each walker made two
  // fresh lists of fresh points of the whole cast every frame, some 450
  // objects a frame at fifteen figures. Read where they stand now, as each
  // walker moves in turn, as the fresh lists were.
  const about = { out: [], pool: [] };
  const apart = { out: [], pool: [] };
  const put = (list, k, x, z, r) => {
    const e = (list.pool[k] ??= { x: 0, z: 0, r: 0 });
    e.x = x;
    e.z = z;
    e.r = r;
    list.out[k] = e;
    return k + 1;
  };
  // (everyone in sight but `n`, the fallen too: what a walker keeps apart from)
  const othersOf = (n) => {
    const out = apart.out;
    let k = 0;
    for (const o of npcs) {
      if (o === n || !o.c.group.visible) continue;
      k = put(apart, k, o.c.group.position.x, o.c.group.position.z, PERSON_R);
    }
    out.length = k;
    return out;
  };

  // a step towards `to` for `n`, round the solids, the others, whoever
  // stands about and (unless it's after him) Morty (context steering,
  // lib/ai/steer.js): where it's heading, or null if it's stuck. A hunter
  // only minds the solids nearer than Morty: a counter at his back is no
  // wall between them (it would mask every way to him, and he'd never be caught)
  const steerTo = (n, to, speed, dt, { round = true } = {}) => {
    const g = n.c.group;
    const from = { x: g.position.x, z: g.position.z };
    const ctx = (n.ctx ??= createContext(16));
    ctx.interest.fill(0);
    ctx.danger.fill(0);
    seek(ctx, from, to, 1);
    const vel = { x: Math.cos(n.heading ?? 0) * speed, z: -Math.sin(n.heading ?? 0) * speed };
    const toT = Math.hypot(to.x - from.x, to.z - from.z);
    // (not what its own route goes into: its couch, its cot)
    for (const b of blocks) if (!(b.id != null && n.own?.has(b.id)) && (round || Math.hypot(b.at.x - from.x, b.at.z - from.z) - b.r < toT)) avoid(ctx, from, vel, b, 0.45, 2.5);
    for (const b of crowd.posts) avoid(ctx, from, vel, b, 0.35, 1.5);
    if (round && crowd.morty) avoid(ctx, from, vel, crowd.morty, 0.35, 1.5);
    separate(ctx, from, othersOf(n), 1.3);
    const { dir, strength } = resolve(ctx, { blend: 0.25 });
    if (strength < 1e-4) return null;
    const l = Math.hypot(dir.x, dir.z) || 1;
    g.position.x += (dir.x / l) * speed * dt;
    g.position.z += (dir.z / l) * speed * dt;
    n.heading = headingTo(dir.x, dir.z);
    return n.heading;
  };
  const turnTo = (c, face, dt, k = 8) => {
    const want = face + Math.PI / 2;
    let diff = want - c.group.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    c.group.rotation.y += diff * Math.min(1, dt * k);
  };
  // a stop with Morty or someone else standing on it: near enough is there
  const taken = (x, z) => [crowd.morty, ...crowd.posts].some((b) => b && Math.hypot(b.at.x - x, b.at.z - z) < b.r + 0.6);

  // A way round the walls (./wayRound.js) for a walker whose straight line to
  // its stop crosses one: the steering goes round solids and people but walks
  // into a wall, held there till STALLED gave up on the stop. The corners are
  // laid once for the stop (the place's grid once, by the first who needs it),
  // and steered to in turn; a line that crosses no wall is left as it was.
  // → the next corner to steer to and how far it is round to the stop
  // ({ x, z, left }), or null: straight for the stop
  const walls = hard?.walls ?? [];
  let floor = null;
  const lay = (n, from, to, again = false) => {
    floor ??= wayGrid(A, { colliders: grid.colliders, walls }, { r: PERSON_R });
    const way = wayRound(floor, from, to);
    n.way = way ? { i: n.i, corners: way.corners, k: 0, again } : { i: n.i, none: true, again };
  };
  const wayTo = (n, p, tx, tz) => {
    if (!walls.length) return null;
    if (n.way?.i !== n.i) {
      n.way = null;
      if (!crossesWall(p, { x: tx, z: tz }, walls)) return null;
      lay(n, { x: p.x, z: p.z }, { x: tx, z: tz });
    }
    const w = n.way;
    if (!w || w.none) return null;
    const last = w.corners.length - 1;
    while (w.k < last && Math.hypot(w.corners[w.k].x - p.x, w.corners[w.k].z - p.z) < WAY.near) w.k++;
    if (w.k >= last) return null;
    let left = Math.hypot(w.corners[w.k].x - p.x, w.corners[w.k].z - p.z);
    for (let j = w.k; j < last; j++) left += Math.hypot(w.corners[j + 1].x - w.corners[j].x, w.corners[j + 1].z - w.corners[j].z);
    return { x: w.corners[w.k].x, z: w.corners[w.k].z, left };
  };
  // (stalled on a way round: laid again once from where it is, before giving up on the stop)
  const relay = (n, p, tx, tz) => {
    if (!n.way || n.way.again || n.way.i !== n.i) return false;
    lay(n, { x: p.x, z: p.z }, { x: tx, z: tz }, true);
    n.best = null;
    return true;
  };

  // a walker no nearer its stop for a while (something in the way it can't
  // get round, someone standing on it): on to the next
  const stalled = (n, dist, t) => {
    if (n.best == null || dist < n.best - STALLED.by) {
      n.best = dist;
      n.bestAt = t;
      return false;
    }
    return t - n.bestAt > STALLED.after;
  };
  // who's about a walker this frame: Morty (on foot), whoever stands about,
  // and everyone else in the place
  const peopleAbout = (n) => {
    const out = about.out;
    let k = 0;
    if (crowd.morty) k = put(about, k, crowd.morty.at.x, crowd.morty.at.z, crowd.morty.r);
    for (const b of crowd.posts) k = put(about, k, b.at.x, b.at.z, b.r);
    for (const o of npcs) {
      if (o === n || o.dead || !o.c.group.visible) continue;
      const p = o.c.group.position;
      k = put(about, k, p.x, p.z, PERSON_R);
    }
    out.length = k;
    return out;
  };

  const stepNpc = (n, t, dt, state) => {
    frameOf(t, state);
    const { c, ai } = n;
    const m = state?.morty;
    const done = state?.done ?? [];
    const g = c.group;
    const toM = m ? Math.hypot(m.x - g.position.x, m.z - g.position.z) : Infinity;
    // (Morty's eyes, for a head to turn to)
    const eyes = m ? { x: m.x, y: n.y + EYES, z: m.z } : null;
    const faceM = m ? headingTo(m.x - g.position.x, m.z - g.position.z) : n.face;
    const say = crowd.says.get(n.key);
    let move = 0;
    let look = null; // where its head turns this frame
    // Morty's word to it: its hands going while it plays, its head on him, a walker stopped for it
    if (heard(state?.talk, n.id, n.talkN)) {
      n.talkN = state.talk.n;
      n.talkUntil = t + (state.talk.hold ?? 2);
      if (eyes) c.react?.('say', { hold: state.talk.hold ?? 2, target: eyes });
    }
    const h = ai.hunt;
    const huntOver = h?.until && done.includes(h.until);
    if (h && !huntOver) {
      if (!n.hunting && !n.dead && (hunting || h.always || (h.near != null && toM < h.near))) {
        n.hunting = true;
        n.searchUntil = 0;
        // (one who's spotted him on his own says so: RmWorld's word and sound)
        if (!hunting && !h.always && !h.duel) {
          state.emit?.('spotted', { area: id, who: n.id, name: n.who ?? n.name, text: h.spotted ?? words.spotted ?? 'They’ve seen you. Move.' });
          if (eyes) c.react?.('alert', { target: eyes });
        }
      }
      if (n.hunting && !hunting && h.lose != null && toM > h.lose) {
        n.hunting = false;
        n.searchUntil = t + SEARCH; // (it looks about for him a while)
      }
    } else n.hunting = false;
    const talking = n.talkUntil > t && !n.hunting && m;
    const turned = Boolean(ai.lookout && lookouts && m);
    if (n.dead) {
      // down for the count: nothing more from him
    } else if (n.hunting && m && n.pausedUntil > t) {
      // hit by the Pause Pellet: stood where he was, his legs forgotten, catching nobody (he's still
      // after Morty: once it wears off he comes on again)
    } else if (n.hunting && m) {
      look = eyes;
      if (h.duel && !n.duel) {
        n.duel = newDuel({ hp: h.duel.hp ?? 6, mortyHp: h.duel.mortyHp ?? 3 });
        state.emit?.('duel', { area: id, who: n.id, name: n.who ?? n.name, hp: n.duel.hp, max: n.duel.max, mortyHp: n.duel.mortyHp, mortyMax: n.duel.mortyMax });
      }
      const face = faceM;
      const reach = h.duel ? STRIKE.reach : h.catchR;
      if (toM > reach) {
        const went = steerTo(n, { x: m.x, z: m.z }, Math.min(h.speed, (toM - reach * 0.8) / Math.max(dt, 1e-3)), dt, { round: false });
        move = went == null ? 0 : Math.min(1, h.speed / 3);
        turnTo(c, went ?? face, dt);
      } else if (h.duel) {
        turnTo(c, face, dt);
        if (!state.fading && t - (n.struckAt ?? -1e9) > STRIKE.every) {
          n.struckAt = t;
          n.duel = strikeAt(n.duel);
          c.play?.('punch', { hold: 0.1 });
          state.emit?.('strike', { area: id, who: n.id, name: n.who ?? n.name, hp: n.duel.hp, max: n.duel.max, mortyHp: n.duel.mortyHp, mortyMax: n.duel.mortyMax, beaten: n.duel.beaten, text: h.line ?? words.caught });
        }
      } else {
        turnTo(c, face, dt);
        if (!state.fading && t - (n.caughtAt ?? -1e9) > 3) {
          n.caughtAt = t;
          state.emit?.('caught', { area: id, who: n.id, name: n.who ?? n.name, text: h.line ?? words.caught });
          c.react?.('caught', { target: eyes });
        }
      }
    } else if (ai.wander?.length) {
      const [tx, tz] = ai.wander[n.i % ai.wander.length];
      const dist = Math.hypot(tx - g.position.x, tz - g.position.z);
      // (a wall between it and its stop: the way round's next corner, and how far round it still is)
      const via = wayTo(n, g.position, tx, tz);
      const left = via ? via.left : dist;
      const sp = ai.speed ?? 1.1;
      const way = say?.mode === 'makeway' ? say : null;
      // (stood aside or talking, it isn't stuck: its wait for the stop starts again after)
      if (way || talking || n.waitTill > t) n.best = null;
      if (way) {
        // Morty walking at it: a step aside, still facing the way it was (its hips turn), its eyes on him
        const d = Math.hypot(way.to.x - g.position.x, way.to.z - g.position.z);
        const went = d > 0.05 ? steerTo(n, way.to, Math.min(sp * 1.2, d / Math.max(dt, 1e-3)), dt) : null;
        move = went == null ? 0 : Math.min(0.5, sp / 2.4);
        look = eyes;
        if (way.shove && t - (n.shovedAt ?? -1e9) > 2) {
          n.shovedAt = t;
          c.react?.('hit', { where: 'chest', moving: true });
        }
      } else if (talking) {
        turnTo(c, faceM, dt, 4);
      } else if (n.waitTill > t) {
        if (ai.watch && toM < ai.watch) turnTo(c, faceM, dt, 4);
        else {
          // (at a stop that says which way to face: an arcade cabinet)
          const at = ai.wander[(n.i + ai.wander.length - 1) % ai.wander.length];
          if (at[2] != null) turnTo(c, at[2], dt, 3);
        }
        if (n.cheerAt != null && t >= n.cheerAt) {
          n.cheerAt = null;
          c.react?.('win', {});
        }
      } else if (dist < 0.3 || (dist < 1.6 && taken(tx, tz)) || (stalled(n, left, t) && !relay(n, g.position, tx, tz))) {
        n.i++;
        n.best = null;
        n.waitTill = t + (ai.pause ?? 1.5) * (0.6 + (0.8 * ((n.i * 7919) % 10)) / 10);
        // (a regular whose game went well)
        if (ai.cheer && (((n.i * 0.618034 + n.seed) % 1) + 1) % 1 < ai.cheer) n.cheerAt = t + 0.8 + ((n.i * 0.37) % 1) * 1.5;
      } else {
        const went = steerTo(n, via ?? { x: tx, z: tz }, Math.min(sp, dist / Math.max(dt, 1e-3)), dt);
        move = went == null ? 0 : Math.min(0.5, sp / 2.4);
        if (went != null) turnTo(c, went, dt, 6);
        // (stuck a while against something: on to the next point)
        n.stuck = went == null ? (n.stuck ?? 0) + dt : 0;
        if (n.stuck > 2) {
          n.i++;
          n.stuck = 0;
        }
      }
      if (talking || (ai.watch && toM < ai.watch)) look = eyes;
    } else if (turned) {
      // the place's game turns it: its back to the room, or at Morty
      if (lookouts === 'away') turnTo(c, n.face + Math.PI, dt, 4);
      else {
        turnTo(c, faceM, dt, 6);
        look = eyes;
        if (lookouts === 'seen' && !n.saw) {
          n.saw = true;
          c.react?.('alert', { target: eyes });
        }
      }
    } else if (ai.watch && m) {
      if (toM < ai.watch || talking) {
        turnTo(c, faceM, dt, 4);
        look = eyes;
      } else turnTo(c, n.face, dt, 2);
    }
    if (!n.dead && !n.hunting && !turned) {
      // a hunter that's lost him looks about; anyone else he's greeted, or who's talking to him, at him
      if (n.searchUntil > t) look = scanAt({ x: g.position.x, z: g.position.z, yaw: g.rotation.y }, t, { phase: n.phase });
      else if (talking || say?.look) look ??= eyes;
    }
    let barked = false;
    // (not while the place's hunters are after him: what's said of the hunt stays up to be read; not from the ground)
    if (ai.bark && m && !n.dead && !turned && !hunting && toM < ai.bark.r && t > (n.barkAt ?? -1e9) + (ai.bark.every ?? 14) && !state.fading) {
      n.barkAt = t;
      n.barkN = (n.barkN ?? -1) + 1;
      const text = ai.bark.lines[n.barkN % ai.bark.lines.length];
      state.emit?.('bark', { area: id, who: n.id, name: n.who ?? n.name, text });
      c.react?.('say', { hold: lineHold(text), target: eyes });
      barked = true;
    }
    // (the first time he comes up: a wave, unless it's just started talking to him, which is greeting enough)
    if (say?.wave && !barked && !n.dead && !n.hunting && !turned && eyes) c.react?.('greet', { target: eyes });
    // whoever walks (or hunts) ends the step out of everything (./solid.js)
    if (!n.dead && (ai.wander?.length || h)) {
      const [sx, sz] = settle(g.position.x, g.position.z, PERSON_R, { grid, people: peopleAbout(n), own: n.own, feet: n.y });
      g.position.x = sx;
      g.position.z = sz;
    }
    clampIn(g.position);
    g.position.y = n.y;
    // the feet, by the ground it covered this frame; the bones over the clips, once it's placed
    const next = { x: g.position.x, z: g.position.z, yaw: g.rotation.y };
    const motion = stepMotion(n.prev, next, dt, { scale: g.scale.x || 1 });
    n.prev = next;
    n.frame.forward.set(Math.sin(next.yaw), 0, Math.cos(next.yaw));
    // (`rate`: the share of frames its animator takes, set by whoever steps it with a camera: ./dimensions/stage.js; none, every frame)
    c.update?.(t, move, 0, n.rate == null ? { dt, motion, frame: n.frame } : { dt, motion, frame: n.frame, lodRate: n.rate });
    // its head: asked again only while it's on something, or to let go
    if (look || n.looking) {
      c.look?.(look);
      n.looking = Boolean(look);
    }
  };
  const calmNpcs = () => {
    hunting = false;
    lookouts = null;
    for (const n of npcs) {
      n.hunting = false;
      n.saw = false;
      // (a duel's hunter who's not been beaten gets up and goes home; one who has stays down)
      if (!n.dead) {
        n.duel = null;
        if (n.ai.clip) n.c.play?.(n.ai.clip, { loop: true });
        else n.c.stop?.();
      }
      n.i = 0;
      n.waitTill = 0;
      n.best = null;
      n.y = n.y0;
      n.c.group.position.set(n.home.x, n.y, n.home.z);
      n.c.group.rotation.y = n.face + Math.PI / 2;
      // (and put back, not walked back: no stride across the room, no search, its head ahead)
      n.prev = null;
      n.searchUntil = 0;
      n.talkUntil = 0;
      n.cheerAt = null;
      if (n.looking) {
        n.c.look?.(null);
        n.looking = false;
      }
    }
  };

  // a figure that does something: its brain, stepped by step() (`who`: the
  // name its own line gives it; `name`: its kind's, ./dimensions/names.js,
  // so what it says is never captioned with its id)
  const add = (c, { x, z, y = 0, face = 0, ai, id: nid = c.kind, who = null, name = null }) => {
    const seed = ((hash(`${id}:${nid}:${npcs.length}`) >>> 0) % 1000) / 1000;
    const n = { c, ai, id: nid, who, name, home: { x, z }, y, y0: y, face, i: 0, waitTill: 0, hunting: false, key: npcs.length, seed, phase: seed, prev: null, looking: false, searchUntil: 0, talkUntil: 0, talkN: null, cheerAt: null, best: null, bestAt: 0, frame: { forward: new THREE.Vector3(0, 0, 1), up: UP } };
    // (what its own route goes into: where it starts, and its stops)
    n.own = ownSolids(grid.colliders, [[x, z], ...(ai.wander ?? []).map(([sx, sz]) => [sx, sz])], PERSON_R);
    npcs.push(n);
    if (ai.clip) c.play?.(ai.clip, { loop: true });
    return n;
  };
  const step = (n, t, dt, state) => {
    now = t;
    return stepNpc(n, t, dt, state);
  };
  // where everyone is, for the QA scripts
  const list = () => npcs.map((n) => ({ id: n.id, x: +n.c.group.position.x.toFixed(1), y: n.c.group.position.y, z: +n.c.group.position.z.toFixed(1), hunting: n.hunting, visible: n.c.group.visible, hp: n.duel?.hp ?? null, dead: Boolean(n.dead) }));
  // where the walkers are, for Morty to walk into rather than through (one
  // who stands where it was put is in ./rules.js's colliders already)
  const posts = () => npcs.filter((n) => !n.dead && n.c.group.visible && (n.ai.wander?.length || n.ai.hunt)).map((n) => ({ id: n.id, x: n.c.group.position.x, z: n.c.group.position.z, r: PERSON_R }));
  // the place's hunters, after Morty (or not; never while its duel's hunter is down: the fight was the thing)
  const hunt = (on = true) => {
    hunting = on && !npcs.some((n) => n.dead);
    if (!hunting) for (const n of npcs) n.hunting = false;
  };
  // the Pause Pellet, flicked from where Morty stands: the nearest hunter after him in reach
  const pause = ({ x, z } = {}) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    let hit = null;
    let near = PELLET.reach;
    for (const n of npcs) {
      if (n.dead || !n.hunting || n.ai.hunt?.duel || !n.c.group.visible) continue;
      const p = n.c.group.position;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= near) {
        hit = n;
        near = d;
      }
    }
    if (!hit) return null;
    hit.pausedUntil = now + PELLET.hold;
    hit.c.play?.('hit', { hold: 0 });
    return { who: hit.id, name: hit.who ?? hit.name ?? null, hold: PELLET.hold };
  };
  // the duel's hunter, while he's after Morty and up
  const duellist = () => npcs.find((n) => n.ai.hunt?.duel && n.hunting && !n.dead && n.c.group.visible) ?? null;
  // Morty's shot, from where he stands facing `face`: where to aim (the
  // duel's hunter's middle, if he's in the cone; null, along his facing)
  const fire = ({ x, z, face }) => {
    const n = duellist();
    if (!n) return null;
    const p = n.c.group.position;
    const to = aimFor({ x, z }, face, { x: p.x, z: p.z });
    return { who: n.id, at: to && { x: p.x, y: p.y + BODY.tall * 0.55, z: p.z } };
  };
  // what a bolt can hit here: the duel's hunter as a capsule (lib/combat/bolt.js's body)
  const bodies = () => {
    const n = duellist();
    if (!n) return [];
    const p = n.c.group.position;
    return [{ id: n.id, a: [p.x, p.y + BODY.r, p.z], b: [p.x, p.y + BODY.tall - BODY.r, p.z], r: BODY.r, side: 'them', ref: 'duel' }];
  };
  // a bolt of Morty's has landed on `id`: a point off him, and at nought he falls
  const hit = (id) => {
    const n = npcs.find((o) => o.id === id && o.ai.hunt?.duel && !o.dead);
    if (!n) return null;
    n.duel ??= newDuel({ hp: n.ai.hunt.duel.hp ?? 6, mortyHp: n.ai.hunt.duel.mortyHp ?? 3 });
    n.duel = land(n.duel);
    if (n.duel.hit) n.c.play?.(n.duel.down ? 'fall' : 'hit', n.duel.down ? { hold: 1e9 } : { hold: 0 });
    if (n.duel.down) {
      n.dead = true;
      n.hunting = false;
      hunting = false;
      if (n.looking) {
        n.c.look?.(null);
        n.looking = false;
      }
    }
    return { hit: n.duel.hit, down: n.duel.down, hp: n.duel.hp, max: n.duel.max, who: n.id, task: n.ai.hunt.duel.task ?? null, won: n.ai.hunt.duel.won ?? null };
  };
  return {
    add,
    step,
    calm: calmNpcs,
    hunt,
    lookout: (mode) => {
      lookouts = mode;
    },
    fire,
    pause,
    bodies,
    hit,
    list,
    posts,
    npcs,
    get hunting() {
      return hunting;
    },
  };
}
