// Named characters with their own heads: Saul parked at a station with a
// deal, Mike alongside you with word of what's coming, Evil Morty circling
// you for a duel he means to call a draw. Each is a registry row
// (npcs/index.js: who, whose side, which ship, which brain, who they fear
// and who they hunt, and their stats) and a brain (npcs/brains/: a small
// state machine on plain numbers). This runs them all the same way, each
// frame, and says what each wants (where it flies, what it fires at, what
// it says); npcs.js draws them and the scene voices them. Pure (no
// three.js), so it's tested in Node; the design is
// docs/superpowers/specs/2026-10-06-universe-sides-design.md, part 4.
//
// What a character knows of you is what it has perceived (lib/ai/perception:
// npcs/index.js's `senses` a row): it's sent to you by the director, so it
// knows where you are when it comes; after that it sees you while nothing
// solid is between you, keeps the truth a couple of seconds after a planet
// hides you (intuition), then holds a guess that drifts the way you were
// going and fades over its memory span, and forgets you. A brain is given
// `world.you` as its character believes it (`me.you`: the truth while it can
// see you, the guess while it can't, null once it has forgotten you; and
// `me.last`, the last it had), and `world.hunters` the same way, so one
// behind a moon fires at where it thinks you are, and misses. A shot of
// yours is heard (`world.stims`: the scene's) from further than it sees.
//
// A brain: (npc, me, world, dt, rand) → intent, where `me` is the one
// flying ({ n, id, npc, pos, vel, hp, hpMax, clock, leaving, sees: whether
// it has you in sight, mind: its own notes }) and the intent { to?: point it flies to, match?: a velocity it
// flies along with (yours, alongside), speed?, fire?: 'you' | a hunter's id,
// fireRate?: of its usual time between shots (a nemesis in a fury: less),
// say?: a line's key, event?: { type, … }, leave?: true, delegate?: { via:
// 'wing', kind } | { via: 'hunt', faction } (the wing or the hunt flies it:
// wingRules.js, hunterRules.js) }.
//
// A shot at you is a real bolt (BOLT: it flies, and it hits you only if it
// meets you), and whether it is aimed to land is the hit budget's say
// (lib/npc/pressure.js, the hunters' rule: the living cast's lane B), the
// budget's numbers the level's (`world.pressure`) and its damage the
// level's too (`world.damage`). Turning hard, pitching hard or boosting
// still loads it your way: up to NPC.dodge of it, three times over,
// lengthens the wait before the next of its shots may land (`dodge`), on top of the budget's own
// straight and jinking, so flying straight and level under fire is what
// gets you hit. A shot at a hunter is still a throw of the dice.
//
// Relations, the same for every brain: one that `fears` a faction leaves
// when one of them comes near it; one that `hunts` a faction goes after one
// near you and shoots at that instead of doing what it was doing.
//
// Memory: every character remembers you between meetings (`memory`, kept
// by whoever made the brains, for the visit: by character id, { met: how
// many times it's come, shot: how often you've hit it, grudge: how often
// it's had cause (it had to run from you, or call for help), downed: how
// often you've shot it down, downedYou: how often it's shot you down,
// last: { how: 'retreat' | 'downed' | 'downedYou' | 'draw' | 'fled', from: 'left' | 'right' } (how the last meeting ended, and which
// side of you it was on: a nemesis opens from the other) }). A brain reads `me.memory` and does with it
// what it will: a nemesis comes back tougher and brings friends, a
// merchant you shot has nothing for you, an inspector who had to call for
// help finds you wanted on sight.
//
// A brain may turn hostile (`intent.hostile`): a neutral who's had enough
// of you is on the guns from then on, like an enemy. `me.hurt` is what
// you've hit it for this meeting.
//
// createBrains({ rand, firstId, memory, pressure }) → { add(npc, at, { route }?) → id | null, remove(id),
//   update(dt, world) → { events }, hit(id, damage) → { id, kind, at, down } | null,
//   live, targets, bolts }
// world: { you: { x, y, z, heading, speed } | null, hunters: [{ id, at,
//   vel?, faction }], stations: [{ id, at, r }], solids: [{ at: [x, y, z], r }],
//   stims: [{ type, at, radius, from: 'you', loudness }] (your shots, heard),
//   next: the director's next event ({ id, in }), heat: the trouble you've
//   made lately (scene.js's), shield: your shields, 0…100, damage / pressure: the level's (difficulty.js's), wanted / feared /
//   friend: your standing (standing.js: the law's inspectors find a wanted
//   pilot on every scan, the merchants shun a feared one, Hondo waves a
//   friend of pirates through) }
// Events: { type: 'say', n, id, key } ('seen', 'hello', 'hit', 'leaving', and each brain's own),
// { type: 'delegate', n, via, kind | faction }, { type: 'offer', n },
// { type: 'tip', n, next }, { type: 'shot', n, from, to, at, hit, damage } (at you, `hit`: aimed to land),
// { type: 'laser', n, damage, from } (a bolt that met you: the scene's to take off your shields),
// { type: 'fled', n, faction }, { type: 'draw', n }, { type: 'downed', n },
// { type: 'busted', n, faction, size?, why } (an inspector or a trickster
// calling its faction in on you), { type: 'calls', n, faction } (a nemesis
// bringing friends), { type: 'retreat', n }, { type: 'gone', n }. `n` is
// the one's number (its id on the guns).

import { MISS, SHIP_R, blocked, clearOf, turnToward } from './hunterRules';
import { PACE, SHIP } from './ship';
import { intercept, sweptHit } from './targeting';
import { createPressure } from '../../lib/npc/pressure';
import { createMotion } from './fightMotion';
import { belief, createSenses, sense } from '../../lib/ai/perception';
import { SENSES } from './npcs/index';
import { npcStation, watchPose } from './npcs/portWatch';
import { NPC, add, apart, nearest, sub, unit, velocityOf } from './npcs/brains/common';
import wingman from './npcs/brains/wingman';
import bounty from './npcs/brains/bounty';
import merchant from './npcs/brains/merchant';
import { radioIntent } from './npcs/radio';
import informant from './npcs/brains/informant';
import rival from './npcs/brains/rival';
import inspector from './npcs/brains/inspector';
import nemesis from './npcs/brains/nemesis';
import tagalong from './npcs/brains/tagalong';
import trickster from './npcs/brains/trickster';

export { NPC };
export const BRAINS = { wingman, bounty, merchant, informant, rival, inspector, nemesis, tagalong, trickster };
// the brains that have word of what's coming (the scene asks the director while one's about)
export const tells = (brain) => Boolean(BRAINS[brain]?.tells);
// a fresh memory of a character (createBrains keeps one per character id in `memory`)
export const remember = (memory, id) => (memory[id] ??= { met: 0, shot: 0, grudge: 0, downed: 0, downedYou: 0, last: null });
// you were shot down, and `id`'s bolt was the last to hit you: it remembers (a death costs: the living cast's lane B)
export const downedYou = (memory, id) => {
  const mem = remember(memory, id);
  mem.downedYou = (mem.downedYou ?? 0) + 1;
  mem.last = { how: 'downedYou', from: mem.last?.from ?? 'left' };
  return mem;
};
// which side of you a character is on (your right is heading + π/2 round)
const sideOf = (me, you) => (you ? ((me.pos.x - you.x) * Math.cos(you.heading ?? 0) - (me.pos.z - you.z) * Math.sin(you.heading ?? 0) > 0 ? 'right' : 'left') : 'left');

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const between = (rand, [a, b]) => a + rand() * (b - a);
// how much of a shot at you is dodged, 0…NPC.dodge: turning, pitching, boosting
export const dodge = (you) => (you ? clamp(Math.abs(you.rate ?? 0) / 2.2 + Math.abs(you.tipRate ?? 0) / 2.2 + (Math.abs(you.speed ?? 0) > 15 * PACE ? 0.3 : 0), 0, NPC.dodge) : 0);
// you, as a character that can't see you believes you to be: at its guess,
// going the way it last saw you go (heading 0 is −z, as ship.js has it)
const guessed = (b) => ({ x: b.at.x, y: b.at.y, z: b.at.z, heading: Math.atan2(-b.vel.x, -b.vel.z), speed: Math.hypot(b.vel.x, b.vel.z), rate: 0, tipRate: 0, guessed: true });
const GUESS_CHANCE = 0.3; // of a shot's chance, at a guess
// a character's bolt at you: its speed over its own, how long it flies (so it reaches about 36), and the pool
export const BOLT = { speed: 34, life: 0.9, count: 12 };
// (numbered well clear of the hunters' and the skirmishes': the lock follows a number)
export function createBrains({ rand = Math.random, firstId = 900001, brains = BRAINS, memory = {}, pressure = {} } = {}) {
  const live = [];
  // the bolts at you, and when one may land (the hit budget, as the hunters'; false: every bolt aimed true)
  let budget = pressure ? createPressure(pressure) : null;
  let tuned = pressure || null; // (the level's numbers it was made with: a new row, a new budget)
  const motion = createMotion(); // (what you're doing, as the budget reads it)
  const youNow2 = { straightFor: 0, jinking: false, boosting: false, distance: Infinity };
  let clock = 0;
  const bolts = Array.from({ length: BOLT.count }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, damage: 0, n: 0, miss: false }));
  const youPrev = { x: 0, y: 0, z: 0 };
  const youNow = { x: 0, y: 0, z: 0 };
  const youVel = [0, 0, 0];
  let had = false; // (a frame of you to sweep from)
  const boltFrom = { x: 0, y: 0, z: 0 };
  const targets = [];
  const later = []; // what happened between frames (a hit), told on the next
  let nextId = firstId;
  const dir = [0, 0, 1];
  const wantDir = [0, 0, 1];

  const take = (me) => {
    budget?.drop(me.n);
    const i = live.indexOf(me);
    if (i >= 0) live.splice(i, 1);
  };
  const say = (events, me, key) => {
    if (me.said.has(key)) return;
    me.said.add(key);
    events.push({ type: 'say', n: me.n, id: me.npc.id, key });
  };
  const leave = (events, me) => {
    if (me.leaving) return;
    me.leaving = true;
    me.left = me.clock;
    say(events, me, 'leaving');
  };
  // a bolt at you (as it believes you to be): aimed true where the budget lets it land (a guess never
  // does), else off by MISS, to go by where you'll see it; its 'shot' says where it was aimed and
  // whether it may land, and a bolt that meets you says so later ('laser')
  const shoot = (me, tgt, d, guess, damage) => {
    const s0 = Math.hypot(me.vel.x, me.vel.y, me.vel.z);
    const speed = BOLT.speed + s0 * 0.5;
    const lands = !guess && (!budget || (budget.want(me.n, clock) && budget.shot(me.n, clock, Object.assign(youNow2, motion.state, { distance: d }), 1 + 3 * dodge(world0.you)) === 'hit'));
    const meet = guess ? null : intercept(me.pos, speed, tgt, youVel);
    let ax = (meet ? meet.x : tgt.x) - me.pos.x;
    let ay = (meet ? meet.y : tgt.y) - me.pos.y;
    let az = (meet ? meet.z : tgt.z) - me.pos.z;
    const l = Math.hypot(ax, ay, az) || 1;
    if (!lands) {
      const by = MISS[0] + rand() * (MISS[1] - MISS[0]);
      const ux = rand() - 0.5;
      const uy = (rand() - 0.5) * 0.6;
      const uz = rand() - 0.5;
      const along = (ux * ax + uy * ay + uz * az) / (l * l);
      const ox = ux - ax * along;
      const oy = uy - ay * along;
      const oz = uz - az * along;
      const ol = Math.hypot(ox, oy, oz) || 1;
      ax += (ox / ol) * by;
      ay += (oy / ol) * by;
      az += (oz / ol) * by;
    }
    const al = Math.hypot(ax, ay, az) || 1;
    const b = bolts.find((o) => !o.on) ?? bolts[0];
    Object.assign(b, { on: true, x: me.pos.x, y: me.pos.y, z: me.pos.z, vx: (ax / al) * speed, vy: (ay / al) * speed, vz: (az / al) * speed, life: BOLT.life, damage, n: me.n, miss: !lands });
    return { type: 'shot', n: me.n, from: { ...me.pos }, to: { x: me.pos.x + ax, y: me.pos.y + ay, z: me.pos.z + az }, at: 'you', hit: lands, damage };
  };
  const world0 = { you: null }; // (this frame's you, for a shot's dodge)
  const stepBolts = (dt, you, events) => {
    world0.you = you;
    for (const b of bolts) {
      if (!b.on) continue;
      if ((b.life -= dt) <= 0) {
        b.on = false;
        continue;
      }
      boltFrom.x = b.x;
      boltFrom.y = b.y;
      boltFrom.z = b.z;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      // (a ghost isn't there to hit; a refused one can't hurt)
      if (you && !you.ghost && !b.miss && sweptHit(boltFrom, b, youPrev, youNow, SHIP_R) !== null) {
        b.on = false;
        events.push({ type: 'laser', n: b.n, damage: b.damage, from: { x: b.x, y: b.y, z: b.z } });
      }
    }
  };

  return {
    live,
    bolts,

    // a character comes in at `at`: its number, or null for one without a brain
    add(npc, at, { route = null } = {}) {
      if (!brains[npc?.brain]) return null;
      const n = nextId++;
      const hp = npc.stats?.hp ?? 4;
      const mem = remember(memory, npc.id);
      if (!route) mem.met += 1;
      live.push({ n, id: n, npc, route, pos: { ...at }, vel: { x: 0, y: 0, z: 0 }, hp, hpMax: hp, clock: 0, cool: 1 + rand(), far: 0, leaving: false, left: 0, delegated: false, hostile: false, hurt: 0, memory: mem, said: new Set(), mind: {}, senses: createSenses(npc.senses ?? SENSES), beliefs: {}, dir: null, met: false, sees: false, you: null, last: null, hunters: [] });
      return n;
    },
    remove(n) {
      const me = live.find((o) => o.n === n);
      if (me) take(me);
    },

    update(dt, world) {
      const events = later.splice(0);
      const you = world.you ?? null;
      clock += dt > 0 ? dt : 0;
      if (budget && world.pressure && world.pressure !== tuned) (budget = createPressure(world.pressure)), (tuned = world.pressure);
      if (you) {
        const v = velocityOf(you);
        youVel[0] = v.x;
        youVel[1] = Number.isFinite(you.vy) ? you.vy : 0;
        youVel[2] = v.z;
        if (had) Object.assign(youPrev, youNow);
        youNow.x = you.x;
        youNow.y = you.y;
        youNow.z = you.z;
        if (!had) Object.assign(youPrev, youNow);
        had = true;
        motion.observe(dt, youVel, Math.abs(you.speed ?? 0) > SHIP.cruise * 1.2);
      } else had = false;
      stepBolts(dt, you, events);
      const solids = world.solids ?? [];
      const seesThrough = (a, b) => !blocked(a, b, solids);
      const targets = [];
      if (you) targets.push({ id: 'you', at: you, vel: velocityOf(you), hostile: true });
      for (const h of world.hunters ?? []) targets.push({ id: `h:${h.id}`, at: h.at, vel: h.vel ?? null, kind: 'hunter', faction: h.faction, hostile: true });
      for (const me of [...live]) {
        const { npc } = me;
        const st = npc.stats ?? {};
        me.clock += dt;
        me.mind.clock = me.clock;
        let intent;
        if (me.delegated) continue; // (the wing or the hunt has it now)
        if (me.route) {
          watchPose(me.route, world.spaceT, me.pos, me.vel);
          const distance = you ? apart(you, me.pos) : Infinity;
          const threat = nearest(world.hunters, me.pos, (h) => npc.relations?.fears?.includes(h.faction));
          if (!me.hurt && !(distance < NPC.seen && seesThrough(me.pos, you)) && threat.d >= NPC.fear) {
            me.far = distance > NPC.far ? me.far + dt : 0;
            if (me.far > NPC.forget) {
              take(me);
              events.push({ type: 'gone', n: me.n });
            }
            continue;
          }
          if (npc.brain === 'merchant') me.mind.station = npcStation(me.route.host);
          me.route = null;
          me.clock = me.mind.clock = 0;
          me.memory.met += 1;
        }
        // what it knows: sent to you, it knows where you are when it comes;
        // after that, what it perceives (and keeps, and loses)
        if (!me.met && you) {
          me.met = true;
          me.beliefs.you = { id: 'you', at: { ...you }, vel: velocityOf(you), seenAt: me.clock, heardAt: -Infinity, confidence: 1, visible: true, timer: 1, kind: null, hostile: true };
        }
        const s0v = Math.hypot(me.vel.x, me.vel.y, me.vel.z);
        me.dir = s0v > 0.5 ? unit(me.vel) : null;
        sense(me.senses, me, { targets, stims: world.stims }, dt, { seesThrough });
        // (a hunter that's gone from the map, shot down or flown off, is gone from its mind too: everyone saw that)
        for (const id of Object.keys(me.beliefs)) if (id !== 'you' && !targets.some((t) => t.id === id)) delete me.beliefs[id];
        const b = belief(me, 'you');
        me.sees = Boolean(b?.visible);
        // (the truth while it sees you, and for a moment after: intuition; a guess from then on)
        me.you = b ? (b.visible || me.now - b.seenAt <= me.senses.intuition ? you : guessed(b)) : null;
        if (me.you) me.last = me.you;
        me.hunters.length = 0;
        for (const hb of Object.values(me.beliefs)) if (hb.kind === 'hunter') me.hunters.push({ id: Number(hb.id.slice(2)), at: hb.at, faction: hb.faction, seen: hb.visible });
        const view = { ...world, you: me.you, hunters: me.hunters };
        // who it fears, near it: it's off
        if (!me.leaving) {
          const { it: dread } = nearest(me.hunters, me.pos, (h) => npc.relations?.fears?.includes(h.faction));
          if (dread && apart(dread.at, me.pos) < NPC.fear) {
            events.push({ type: 'fled', n: me.n, faction: dread.faction });
            me.memory.last = { how: 'fled', from: sideOf(me, you) };
            leave(events, me);
          }
        }
        if (me.leaving) {
          // away from you (as far as it knows), climbing, a little quicker than it came
          const from = me.last ?? you ?? { x: me.pos.x, y: me.pos.y, z: me.pos.z + 1 };
          const out = unit(add(sub(me.pos, from), { x: 0, y: 0.3, z: 0 }));
          // (one that broke off hurt flies slower than its best, and can be run down: NPC.limp)
          intent = { to: add(me.pos, out, 50), speed: (st.speed ?? 16) * (me.fleeing ? NPC.limp : 1.3) };
          if ((you && apart(me.pos, you) > (me.fleeing ? NPC.fleeFar : NPC.leaveFar)) || me.clock - me.left > (me.fleeing ? NPC.fleeFor : NPC.leaveFor)) {
            take(me);
            events.push({ type: 'gone', n: me.n });
            continue;
          }
        } else if (brains[npc.brain].delegates) {
          // (the wing or the hunt flies this one, relations and all: handed over at once)
          intent = brains[npc.brain](npc, me, view, dt, rand) ?? {};
        } else {
          // one it hunts, near you: after it
          const { it: quarry } = me.you ? nearest(me.hunters, me.you, (h) => npc.relations?.hunts?.includes(h.faction)) : { it: null };
          if (quarry && apart(quarry.at, me.you) < NPC.huntFrom) intent = { to: add(quarry.at, unit(sub(me.pos, quarry.at)), 6), fire: quarry.id };
          else intent = radioIntent(me) ?? brains[npc.brain](npc, me, view, dt, rand) ?? {};
        }
        if (intent.delegate) {
          me.delegated = true;
          events.push({ type: 'delegate', n: me.n, ...intent.delegate });
          continue;
        }
        if (intent.hostile) me.hostile = true;
        // (the greeting first, then the news: a tip or an offer after hello)
        if (intent.say) say(events, me, intent.say);
        if (intent.event) events.push({ ...intent.event, n: me.n });
        if (intent.leave) {
          if (intent.event?.type === 'draw') me.memory.last = { how: 'draw', from: sideOf(me, you) };
          if (intent.event?.type === 'retreat') me.fleeing = true; // (broken off, still on the guns till it gets away)
          leave(events, me);
          intent = { to: null };
        }

        // flying: its nose comes round at its own rate, and it speeds up or
        // slows to what it wants (to stop, at a place; along with you, beside you)
        const match = intent.match ?? { x: 0, y: 0, z: 0 };
        let wx = match.x;
        let wy = match.y;
        let wz = match.z;
        if (intent.to) {
          const d = sub(intent.to, me.pos);
          const l = Math.hypot(d.x, d.y, d.z);
          const go = Math.min(intent.speed ?? st.speed ?? 16, l * 1.5);
          if (l > 1e-4) {
            wx += (d.x / l) * go;
            wy += (d.y / l) * go;
            wz += (d.z / l) * go;
          }
        }
        const want = Math.hypot(wx, wy, wz);
        const s0 = Math.hypot(me.vel.x, me.vel.y, me.vel.z);
        if (s0 > 1e-4) {
          dir[0] = me.vel.x / s0;
          dir[1] = me.vel.y / s0;
          dir[2] = me.vel.z / s0;
        }
        if (want > 1e-4) {
          wantDir[0] = wx / want;
          wantDir[1] = wy / want;
          wantDir[2] = wz / want;
          // (from a standstill it can point any way it likes)
          if (s0 < 0.5) [dir[0], dir[1], dir[2]] = wantDir;
          else turnToward(dir, wantDir, (st.turn ?? 2.4) * dt);
        }
        const s1 = s0 + clamp(want - s0, -(st.accel ?? 14) * dt * 1.5, (st.accel ?? 14) * dt);
        me.vel.x = dir[0] * s1;
        me.vel.y = dir[1] * s1;
        me.vel.z = dir[2] * s1;
        me.pos.x += me.vel.x * dt;
        me.pos.y += me.vel.y * dt;
        me.pos.z += me.vel.z * dt;
        if (solids.length) clearOf(me.pos, solids, 0.5);

        // firing: at you or at a hunter, as it believes them to be, in range
        // (most shots miss: a cloud, not a wall; at a guess, hardly any land)
        me.cool -= dt;
        if (intent.fire != null && !me.leaving && me.cool <= 0) {
          const hb = intent.fire === 'you' ? null : me.hunters.find((h) => h.id === intent.fire);
          const tgt = intent.fire === 'you' ? me.you : hb?.at;
          const guess = intent.fire === 'you' ? Boolean(me.you?.guessed) : Boolean(hb && !hb.seen);
          const d = tgt ? apart(tgt, me.pos) : Infinity;
          if (d < (intent.range ?? NPC.range)) {
            me.cool = between(rand, st.fire ?? [0.8, 1.4]) * (intent.fireRate ?? 1);
            if (intent.fire === 'you') events.push(shoot(me, tgt, d, guess, (st.damage ?? 6) * (world.damage ?? 1)));
            else {
              const chance = clamp(0.5 * (1 - d / NPC.range) + 0.1, 0.05, 0.45) * (guess ? GUESS_CHANCE : 1);
              events.push({ type: 'shot', n: me.n, from: { ...me.pos }, to: { x: tgt.x, y: tgt.y, z: tgt.z }, at: intent.fire, hit: rand() < chance, damage: 1 });
            }
          }
        }

        // seen you (in sight, and near); and let go of, once you're far away for long enough
        if (you) {
          const d = apart(me.pos, you);
          if (d < NPC.seen && me.sees) say(events, me, 'seen');
          me.far = d > NPC.far ? me.far + dt : 0;
        } else me.far += dt;
        if (me.far > NPC.forget) {
          take(me);
          events.push({ type: 'gone', n: me.n });
        }
      }
      return { events };
    },

    // a hit on one by its number: what became of it (only an enemy's on the
    // guns, but anyone can be hit by a stray shot)
    hit(n, damage = 1) {
      const me = live.find((o) => o.n === n);
      if (!me || me.delegated) return null;
      me.hp -= damage;
      me.hurt += damage;
      me.memory.shot += 1;
      const out = { id: me.n, kind: me.npc.ship, at: { ...me.pos }, size: me.npc.size ?? 0.4, down: me.hp <= 0 };
      if (out.down) {
        me.memory.downed += 1;
        me.memory.last = { how: 'downed', from: me.memory.last?.from ?? 'left' };
        take(me);
        later.push({ type: 'downed', n: me.n });
      } else if (!me.said.has('hit')) {
        me.said.add('hit');
        later.push({ type: 'say', n: me.n, id: me.npc.id, key: 'hit' });
      }
      return out;
    },

    // the ones the guns may lock on to: an enemy still in the fight (or a
    // neutral that's turned hostile)
    get targets() {
      targets.length = 0;
      for (const me of live) {
        if ((me.npc.role !== 'enemy' && !me.hostile) || (me.leaving && !me.fleeing) || me.delegated) continue;
        me.target ??= { id: me.n, at: me.pos, vel: me.vel, size: me.npc.size ?? 0.4, kind: me.npc.ship, hp: me.hp, hpMax: me.hpMax, faction: me.npc.id, threat: 1 };
        me.target.hp = me.hp;
        me.target.hpMax = me.hpMax; // (a nemesis comes back tougher)
        targets.push(me.target);
      }
      return targets;
    },
  };
}
