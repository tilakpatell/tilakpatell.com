// The world's state and its turn of events, put together from rules.js: the
// area you're in, Optimus, the Decepticons about, the shots in the air, the
// energon lying around, who you're talking to and the missions. GameWorld.jsx
// steps it every frame with the controls' input and scene.js draws it; it
// knows nothing of either.
//
//   createSim({ area, spawn, done, active, step, energon, cast? }) → sim
//     cast: lib/npc/world.js's world cast (recall), the people's memory of earlier visits
//     (remember.js reads it): someone met before greets you first, a boss says how the
//     last fight went as it arrives ({ type: 'boss', id, kind } is told the first time one is up)
//   sim.gauge() → the HUD's numbers  (one object, written into each frame)
//   sim.hud() → the HUD, whole       (a copy, for when gauge().rev moves)
//   sim.list() → every mission as a row of the HUD's list
//   sim.keep() → what a visit keeps  (the same names, for the next createSim)
//   sim.step(input, dt) → events     (move, fight, pick up, count)
//   sim.use() → what happened        (talk, or go through a bridge)
//   sim.enter(areaId, spawnId)       (a bridge's other side)

import { createConversation } from '../../../lib/ai/conversation';
import { AREAS, MISSIONS, areaOf, wayTo } from './areas';
import { createTokens } from '../../../lib/ai/squad';
import { bossLine, greetLine, idOf, talkLine } from './remember';
import { ENEMY_KINDS, MEND, ROBOT, available, buildWorld, damage, feedMission, fire, hurtEnemy, newEnemy, newMissions, newPlayer, startMission, stepEnemies, stepPickups, stepPlayer, stepShots, nearby } from './rules';

const SHOTS_AT_ONCE = 2; // Decepticons firing at Optimus at once, at most (the rest close in and strafe; at three, one who stood to fight a first wave was down in a quarter of a minute)

const ALL = { missions: MISSIONS }; // (feedMission looks a mission up here, wherever it's played)

// which model plays which enemy, by era
const MODEL = {
  foc: { trooper: ['trooper', 'sniper', 'leaper'], vehicon: ['trooper'], megatron: ['megatron-foc'], barricade: ['barricade'], shockwave: ['shockwave-foc'] },
  tfp: { trooper: ['vehicon'], vehicon: ['vehicon'], megatron: ['megatron-tfp'], barricade: ['vehicon'] },
};

const RESPAWN = 3; // seconds down before Optimus is back on his feet
const BOSS_SAYS = 5; // seconds a boss's line stays up as he arrives
const SAFE = 2.5; // …and seconds nothing hurts him once he is: he gets up where he fell, among the same guns

export function createSim({ area: areaId = 'iacon', spawn = 'start', done = [], active = null, step: at = 0, energon = 0, rand = Math.random, cast = null } = {}) {
  const respond = createConversation();
  const missions = newMissions();
  missions.done.push(...done);
  // (a mission that was on when the last visit ended: back at the start of
  // its step; one that is gone, done or past its end is taken as none)
  const was = MISSIONS.find((m) => m.id === active && !done.includes(m.id));
  if (was && Number.isInteger(at) && at >= 0 && at < was.steps.length) {
    missions.active = was.id;
    missions.step = at;
    missions.timer = was.steps[at].within ?? 0;
  }
  const sim = {
    area: null,
    world: null,
    player: null,
    enemies: [],
    tokens: createTokens({ pools: { shot: SHOTS_AT_ONCE }, timeout: 1 }), // (so many Decepticons fire at once: lib/ai/squad)
    shots: [],
    pickups: [],
    missions,
    talk: null, // { id, name, line } while someone is speaking
    near: null, // what E would do here
    exit: null, // a bridge stepped into: { to, at } until the page takes you through
    down: 0, // seconds left lying there after being shot down
    safe: 0, // seconds left of that
    rally: null, // where he gets back up: where the step being played here began
    clock: 0,
    kills: 0,
    lines: {}, // which of each person's lines is next
    cast, // the living cast's memory of earlier visits, or none
    said: {}, // what the cast's lines have said this visit (a `once` line once)
    bosses: new Set(), // the bosses told as up, by id
  };
  const recall = (who) => cast?.recall(idOf(who)) ?? {};

  const missionOf = (id) => {
    if (id) for (const m of MISSIONS) if (m.id === id) return m;
    return null;
  };
  const currentStep = () => {
    const m = missionOf(missions.active);
    return m ? m.steps[missions.step] ?? null : null;
  };

  const here = (step) => {
    const m = missionOf(missions.active);
    return Boolean(step && m && (step.area ?? m.area) === sim.area.id);
  };
  // what a step collects, put back (as it starts, and when its time runs out)
  const putBack = (step) => {
    if (here(step) && step.reset) for (const k of sim.pickups) if (k.kind === step.reset) k.taken = false;
  };
  // A step's Decepticons, and its energon put back, as it starts (if it's
  // played here). `from`: how many of them are down already (a step come
  // back to through a bridge brings back only the ones still to fight)
  const begin = (step, from = 0) => {
    if (!here(step)) return;
    putBack(step);
    const p = sim.player;
    sim.rally = { x: p.x, z: p.z, yaw: p.yaw };
    for (const [i, e] of (step.spawn ?? []).entries()) {
      if (i < from) continue;
      const models = sim.area.foes?.[e.kind] ?? MODEL[sim.area.era]?.[e.kind] ?? [e.kind];
      const enemy = newEnemy(e.kind, e.x, e.z, { id: e.id ?? `${missions.active}-${missions.step}-${i}`, model: models[i % models.length] });
      enemy.y = sim.world.floorAt(e.x, e.z, ROBOT.step, ROBOT.step);
      sim.enemies.push(enemy);
    }
  };
  // a fight being had here: its bridge is not driven into by the way
  const fighting = () => {
    const step = currentStep();
    return here(step) && (step.type === 'clear' || step.type === 'defeat') && sim.enemies.some((e) => !e.dead);
  };

  // (a mission's own pickup lies there for the taking only in its step)
  let liveStep = null;
  const isLive = (k) => !k.mission || (k.mission === missions.active && liveStep?.type === 'collect' && (!liveStep.kind || liveStep.kind === k.kind));

  const feed = (event, out) => {
    event.area = sim.area.id; // (where it happened: a step is fed only what happens where it is played)
    const r = feedMission(missions, ALL, event);
    if (r.gate !== undefined) out.push({ type: 'gate', i: r.gate });
    if (r.failed) {
      out.push({ type: 'failed' });
      putBack(currentStep());
    }
    if (r.completed) {
      const m = missionOf(r.completed);
      out.push({ type: 'complete', id: r.completed, title: m?.title, achievement: m?.achievement });
    } else if (r.advanced) {
      out.push({ type: 'step', step: r.step });
      begin(r.step);
    }
    return r;
  };

  sim.enter = (id, spawnId = 'start') => {
    const area = areaOf(id);
    sim.area = area;
    sim.world = buildWorld(area);
    const at = area.spawns?.[spawnId] ?? area.spawn;
    const keep = sim.player;
    sim.player = newPlayer(area, at);
    // (his health and energon come with him; down, he comes through mended,
    // as he would have got up, and the getting up that was coming is off)
    if (keep) Object.assign(sim.player, { hp: keep.dead ? sim.player.maxHp : keep.hp, energon: keep.energon, boost: keep.boost });
    sim.down = 0;
    sim.player.y = sim.world.floorAt(at.x, at.z, 50, 60);
    sim.enemies = [];
    sim.shots = [];
    sim.pickups = area.pickups.map((k) => ({ ...k, taken: false }));
    sim.talk = null;
    sim.exit = null;
    sim.rally = null;
    // a step that was to come here is done by being here, however he came
    // (the bridge says so as it is stepped into; a visit that starts here,
    // or a side picked on the card, has no bridge to say it)
    const due = currentStep();
    if (due?.type === 'exit' && due.to === id) {
      const r = feedMission(missions, ALL, { type: 'exit', to: id });
      if (r.advanced && !r.completed) return begin(r.step);
    }
    // a step already under way here: its Decepticons come back, the ones
    // not yet down
    const step = currentStep();
    begin(step, step?.type === 'clear' ? missions.count : 0);
  };

  sim.enter(areaId, spawn);
  if (Number.isInteger(energon) && energon > 0) sim.player.energon = energon;

  // (kept from frame to frame and written into: a frame makes no list of
  // who is alive, no copy of the shots, no new record of him to shoot at)
  const me = { id: 'player', x: 0, y: 0, z: 0, r: 1.4, h: 9.5, dead: false };
  const atMe = [me];
  const mine = [];
  const theirs = [];
  const MOVE = { type: 'move', x: 0, z: 0 };
  const TICK = { type: 'tick', dt: 0 };
  const AIM = { yaw: 0, pitch: 0, at: null, from: null };

  sim.step = (input, dt) => {
    const out = [];
    const p = sim.player;
    sim.clock += dt;
    if (p.dead) {
      sim.down -= dt;
      if (sim.down <= 0) {
        // back up, mended: where the step he was on began if it is played
        // here (the fight is not walked back to), else where the area starts
        const at = (here(currentStep()) && sim.rally) || sim.area.spawn;
        Object.assign(p, newPlayer(sim.area, at), { energon: p.energon });
        p.y = sim.world.floorAt(at.x, at.z, 50, 60);
        sim.safe = SAFE;
        out.push({ type: 'respawn' });
      }
    }
    for (const e of stepPlayer(p, input, dt, sim.world)) {
      out.push(e);
      if (e.type === 'transformed') feed(e, out);
    }
    // the guns
    if (input.fire && !p.dead) {
      AIM.yaw = input.aimYaw;
      AIM.pitch = input.aimPitch;
      AIM.at = input.aimAt;
      AIM.from = input.muzzle;
      const shots = fire(p, sim.enemies, AIM); // (the dead are passed over there)
      if (shots.length) {
        sim.shots.push(...shots);
        out.push({ type: 'fire', mode: p.mode, shots });
      }
    }
    // the Decepticons
    const foe = stepEnemies(sim.enemies, p, dt, sim.world, rand, sim.tokens);
    sim.shots.push(...foe.shots);
    out.push(...foe.events);
    // shots: Optimus's at them, theirs at him
    mine.length = 0;
    theirs.length = 0;
    for (const s of sim.shots) (s.from === 'player' ? mine : theirs).push(s);
    for (const h of stepShots(mine, dt, sim.world, sim.enemies)) {
      out.push({ type: 'hit', x: h.shot.x, y: h.shot.y, z: h.shot.z, id: h.target.id });
      for (const e of hurtEnemy(h.target, h.shot.damage)) {
        out.push({ ...e, x: h.target.x, y: h.target.y, z: h.target.z, boss: h.target.boss });
        if (e.type === 'kill') {
          sim.kills += 1;
          feed(e, out);
        }
      }
    }
    me.x = p.x;
    me.y = p.y;
    me.z = p.z;
    me.r = p.mode === 'vehicle' ? 2.6 : 1.4;
    me.h = p.mode === 'vehicle' ? 4 : 9.5;
    me.dead = p.dead;
    sim.safe = Math.max(0, sim.safe - dt);
    for (const h of stepShots(theirs, dt, sim.world, atMe)) {
      if (sim.safe > 0) continue;
      out.push({ type: 'hitMe', x: h.shot.x, y: h.shot.y, z: h.shot.z, by: h.shot.by });
      for (const e of damage(p, h.shot.damage)) {
        // (who shot him down, for the cast's ledger: remember.js)
        out.push(e.type === 'dead' ? { ...e, by: h.shot.by } : e);
        if (e.type === 'dead') sim.down = RESPAWN;
      }
    }
    sim.shots.length = 0;
    for (const s of mine) sim.shots.push(s);
    for (const s of theirs) sim.shots.push(s);
    // the dead fall and go after a while
    for (let i = sim.enemies.length - 1; i >= 0; i--) {
      const e = sim.enemies[i];
      if (!e.dead) continue;
      e.gone = (e.gone ?? 0) + dt;
      if (e.gone >= 6) sim.enemies.splice(i, 1);
    }
    // energon (and a mission's own thing, the Matrix or a relic, once it is
    // the step to take it: walked over in the fight before, it stays put)
    const now = currentStep();
    liveStep = now;
    for (const id of stepPickups(sim.pickups, p, isLive)) {
      const k = sim.pickups.find((x) => x.id === id);
      if (k.kind === 'energon' || k.kind === 'crystal') {
        p.energon += 1;
        p.hp = Math.min(p.maxHp, p.hp + MEND.energon);
      }
      out.push({ type: 'pickup', id, kind: k.kind, x: k.x, y: k.y ?? 0, z: k.z });
      feed({ type: 'pickup', kind: k.kind, id }, out);
    }
    // where he is, for the steps that are about getting somewhere
    // (fed only to a step that is about either: most frames, neither)
    const going = currentStep();
    if (going?.type === 'reach' || going?.type === 'drive') {
      MOVE.x = p.x;
      MOVE.z = p.z;
      feed(MOVE, out);
    }
    if (currentStep()?.within) {
      TICK.dt = dt;
      feed(TICK, out);
    }
    // what E does here; a bridge driven into goes at once
    sim.near = nearby(p, sim.area);
    if (sim.near?.type === 'exit' && p.mode === 'vehicle' && !sim.exit && !fighting()) {
      const x = sim.area.exits.find((e) => e.id === sim.near.id);
      sim.exit = { to: x.to, at: x.at };
      out.push({ type: 'exit', to: x.to });
      feed({ type: 'exit', to: x.to }, out);
    }
    // a boss up for the first time this visit is told, and says how the last fight went
    // if you have met before (the living cast, remember.js), for a few seconds
    for (const e of sim.enemies) {
      if (!e.boss || e.dead || sim.bosses.has(e.id)) continue;
      sim.bosses.add(e.id);
      out.push({ type: 'boss', id: e.id, kind: e.kind });
      const line = bossLine(e.kind, recall(e.kind), sim.said);
      if (line) sim.talk = { id: e.kind, name: ENEMY_KINDS[e.kind].name, line, until: sim.clock + BOSS_SAYS };
    }
    // a speaker stops talking once you walk away (a boss once he has said it)
    if (sim.talk?.until != null) {
      if (sim.clock > sim.talk.until) sim.talk = null;
    } else if (sim.talk) {
      const who = sim.area.people.find((q) => q.id === sim.talk.id);
      if (!who || Math.hypot(who.x - p.x, who.z - p.z) > 26) sim.talk = null;
    }
    return out;
  };

  sim.use = (action = 'talk', target = null) => {
    const out = [];
    const n = nearby(sim.player, sim.area);
    if (!n || n.type === 'shift' || (target != null && (n.type !== 'talk' || n.id !== target))) return out;
    if (n.type === 'exit') {
      const x = sim.area.exits.find((e) => e.id === n.id);
      sim.exit = { to: x.to, at: x.at };
      out.push({ type: 'exit', to: x.to });
      feed({ type: 'exit', to: x.to }, out);
      return out;
    }
    const person = sim.area.people.find((q) => q.id === n.id);
    const reply = respond(person.id, action, sim.clock);
    if (reply) {
      sim.talk = { id: person.id, name: person.name, line: reply };
      return [{ type: 'talk', id: person.id, advanced: false }];
    }
    // a mission this person has for you, if you're free to take it
    let said = null;
    if (!missions.active) {
      const offer = available({ missions: MISSIONS.filter((m) => m.giver === person.id && m.from === sim.area.id) }, missions)[0];
      if (offer) {
        startMission(missions, offer);
        out.push({ type: 'start', id: offer.id, title: offer.title });
        said = offer.say ?? person.lines[0];
        begin(offer.steps[0]);
      }
    }
    const r = feed({ type: 'talk', id: person.id }, out);
    // someone met on an earlier visit greets you first, a beat of its own: the round stays where it was
    if (!said) said = greetLine(person, sim.area.id, recall(person), sim.said);
    if (!said) {
      const k = sim.lines[person.id] ?? 0;
      // (the person's round through the cast's matcher: remember.js's peopleRules)
      said = talkLine(person, k);
      sim.lines[person.id] = k + 1;
    }
    sim.talk = { id: person.id, name: person.name, line: said };
    out.push({ type: 'talk', id: person.id, advanced: r.advanced });
    return out;
  };

  // ── What the HUD shows ──
  //
  // sim.gauge() is the frame's: the numbers and where the pointer points,
  // written into one object that is handed back every time (nothing is made:
  // no array, no string unless a word on it changed), with `rev` going up
  // whenever something the HUD words or lays out differently has changed
  // (the mission, its step, who is near, who is speaking, the form he is in,
  // a boss come or gone). sim.hud() is the whole of it as a plain copy, for
  // when `rev` moves, and for the tests.
  const T = { on: false, x: 0, z: 0, r: 0, label: '', foe: false, offer: false };
  const G = { rev: 0, hp: 1, boost: 1, energon: 0, count: 0, of: 0, timer: -1, boss: -1, dist: 0, target: T, offer: null, giver: null, place: null };
  const seen = { area: null, mode: null, dead: null, shifting: null, active: undefined, step: -1, nearType: null, nearId: null, talk: undefined, boss: undefined, label: null, on: null, offer: undefined, of: -1, done: -1 };
  const foeName = () => (sim.area.side === 'decepticon' ? 'Autobot' : 'Decepticon');
  const personOf = (id) => {
    for (const q of sim.area.people) if (q.id === id) return q;
    return null;
  };
  const open = (m) => {
    if (missions.active === m.id || missions.done.includes(m.id)) return false;
    for (const r of m.requires ?? []) if (!missions.done.includes(r)) return false;
    return true;
  };
  const point = (x, z, label, foe = false, offer = false, r = 0) => {
    T.on = true;
    T.x = x;
    T.z = z;
    T.r = r;
    T.label = label;
    T.foe = foe;
    T.offer = offer;
  };
  // (a beacon's words, made when the count moves, not every frame)
  const gate = { step: null, n: -1, label: '' };
  const gateLabel = (step, n) => {
    if (gate.step !== step || gate.n !== n) Object.assign(gate, { step, n, label: `${step.gate ?? 'Beacon'} ${n + 1} of ${step.gates.length}` });
    return gate.label;
  };
  // (the bridge toward the nearest place with a mission to give, looked for
  // again only when what is done, or where he is, has changed)
  const away = { area: null, done: -1, exit: null };
  const elsewhere = () => {
    if (away.area !== sim.area.id || away.done !== missions.done.length) {
      Object.assign(away, { area: sim.area.id, done: missions.done.length, exit: null });
      for (const m of MISSIONS) {
        const x = open(m) ? wayTo(sim.area.id, m.from) : null;
        if (x) {
          away.exit = x;
          break;
        }
      }
    }
    return away.exit;
  };
  const aim = () => {
    const m = missionOf(missions.active);
    const step = m ? m.steps[missions.step] : null;
    const p = sim.player;
    T.on = false;
    G.offer = null;
    G.giver = null;
    G.place = step && !here(step) ? AREAS[step.area ?? m.area].name : null;
    if (!step) {
      // nothing on: whoever is nearest with a mission to give; none here,
      // the bridge toward the nearest place that has one
      let best = Infinity;
      for (const o of MISSIONS) {
        if (o.from !== sim.area.id || !open(o)) continue;
        const who = personOf(o.giver);
        const d = who ? Math.hypot(who.x - p.x, who.z - p.z) : Infinity;
        if (d < best) {
          best = d;
          G.offer = o;
          G.giver = who;
        }
      }
      if (G.giver) point(G.giver.x, G.giver.z, G.giver.name, false, true);
      else {
        const x = elsewhere();
        if (x) point(x.x, x.z, x.label);
      }
    } else if (G.place) {
      // the way back to where it's played: the bridge to take, however
      // many there are between (none goes to the other side's capital)
      const x = wayTo(sim.area.id, step.area ?? m.area);
      if (x) point(x.x, x.z, x.label);
    } else if (step.type === 'talk') {
      const who = personOf(step.target);
      if (who) point(who.x, who.z, who.name);
    } else if (step.type === 'reach') point(step.at.x, step.at.z, step.at.label ?? step.text, false, false, step.at.r);
    else if (step.type === 'drive') {
      const g = step.gates[missions.count];
      if (g) point(g.x, g.z, gateLabel(step, missions.count), false, false, g.r);
    } else if (step.type === 'exit') {
      for (const x of sim.area.exits)
        if (x.to === step.to) {
          point(x.x, x.z, x.label);
          break;
        }
    } else if (step.type === 'collect') {
      let best = Infinity;
      for (const k of sim.pickups) {
        if (k.taken || (step.kind && k.kind !== step.kind) || (k.mission && k.mission !== m.id)) continue;
        const d = Math.hypot(k.x - p.x, k.z - p.z);
        if (d < best) {
          best = d;
          point(k.x, k.z, k.kind === 'matrix' ? 'The Matrix' : k.kind === 'relic' ? 'The relic' : 'Energon');
        }
      }
    } else if (step.type === 'clear' || step.type === 'defeat') {
      let best = Infinity;
      for (const e of sim.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        if (d < best) {
          best = d;
          // (by name if it has one; else by its side: Megatron's foes are Autobots)
          point(e.x, e.z, ENEMY_KINDS[e.kind]?.name ?? foeName(), true);
        }
      }
    }
    return step;
  };
  const bossNow = () => {
    for (const e of sim.enemies) if (e.boss && !e.dead) return e;
    return null;
  };

  sim.gauge = () => {
    const p = sim.player;
    const step = aim();
    const boss = bossNow();
    G.hp = p.hp / p.maxHp;
    G.boost = p.boost;
    G.energon = p.energon;
    G.count = missions.count;
    G.of = step ? (step.type === 'collect' || step.type === 'clear' ? step.count : step.type === 'drive' ? step.gates.length : 0) : 0;
    G.timer = step?.within ? Math.max(0, missions.timer) : -1;
    G.boss = boss ? boss.hp / ENEMY_KINDS[boss.kind].hp : -1;
    G.dist = T.on ? Math.hypot(T.x - p.x, T.z - p.z) : 0;
    // what would word the HUD differently
    const shifting = p.shifting > 0;
    const nearType = sim.near?.type ?? null;
    const nearId = sim.near?.id ?? null;
    const bossKey = boss ? boss.form : null;
    if (
      seen.area !== sim.area.id ||
      seen.mode !== p.mode ||
      seen.dead !== p.dead ||
      seen.shifting !== shifting ||
      seen.active !== missions.active ||
      seen.step !== missions.step ||
      seen.nearType !== nearType ||
      seen.nearId !== nearId ||
      seen.talk !== sim.talk ||
      seen.boss !== bossKey ||
      seen.label !== T.label ||
      seen.on !== T.on ||
      seen.offer !== G.offer ||
      seen.of !== G.of ||
      seen.done !== missions.done.length
    ) {
      Object.assign(seen, { area: sim.area.id, mode: p.mode, dead: p.dead, shifting, active: missions.active, step: missions.step, nearType, nearId, talk: sim.talk, boss: bossKey, label: T.label, on: T.on, offer: G.offer, of: G.of, done: missions.done.length });
      G.rev += 1;
    }
    return G;
  };

  // The step being played, with its mission (for the page: the beacons to draw)
  sim.now = () => currentStep();

  sim.hud = () => {
    const g = sim.gauge();
    const m = missionOf(missions.active);
    const step = m ? m.steps[missions.step] : null;
    const p = sim.player;
    const far = (a) => Math.hypot(a.x - p.x, a.z - p.z);
    const offers = missions.active
      ? []
      : available({ missions: MISSIONS.filter((x) => x.from === sim.area.id) }, missions)
          .map((o) => ({ o, who: personOf(o.giver) }))
          .filter((x) => x.who)
          .sort((a, b) => far(a.who) - far(b.who));
    const target = T.on ? { x: T.x, z: T.z, label: T.label } : null;
    if (target && T.r) target.r = T.r;
    if (target && T.foe) target.foe = true;
    if (target && T.offer) target.offer = true;
    const boss = bossNow();
    return {
      area: sim.area.name,
      side: sim.area.side === 'decepticon' ? 'decepticon' : 'autobot',
      mode: p.mode,
      shifting: p.shifting > 0,
      hp: g.hp,
      boost: g.boost,
      energon: g.energon,
      down: p.dead,
      mission: m ? { title: m.title, text: step?.text, count: g.of ? `${g.count}/${g.of}` : null, timer: g.timer < 0 ? null : g.timer, place: g.place } : null,
      target,
      near: sim.near,
      talk: sim.talk,
      offers: offers.map(({ o, who }) => ({ title: o.title, giver: who.name })),
      done: missions.done.length,
      total: MISSIONS.length,
      boss: boss ? { name: ENEMY_KINDS[boss.kind].name, hp: g.boss, form: boss.form } : null,
    };
  };

  // Every mission as a row of the list (runtime/hud's QuestList): the side
  // being played first, each with where it is given and by whom, the step it
  // is on if it is the one being played, or what it waits for
  sim.list = () => {
    const mine = sim.area.side === 'decepticon' ? 'decepticon' : 'autobot';
    const sideOf = (m) => (AREAS[m.from].side === 'decepticon' ? 'decepticon' : 'autobot');
    const rows = MISSIONS.map((m) => {
      const done = missions.done.includes(m.id);
      const on = missions.active === m.id;
      const giver = AREAS[m.from].people.find((q) => q.id === m.giver);
      const needs = (m.requires ?? []).filter((r) => !missions.done.includes(r)).map((r) => missionOf(r)?.title);
      const step = on ? m.steps[missions.step] : null;
      return {
        id: m.id,
        name: m.title,
        done,
        on,
        open: done || on || !needs.length,
        side: sideOf(m),
        where: `${AREAS[m.from].name}, from ${giver?.name ?? 'someone'}`,
        blurb: done ? 'Done' : on ? `Step ${missions.step + 1} of ${m.steps.length}: ${step.text}` : `${m.steps.length} steps`,
        locked: `After ${needs.join(', ')}`,
      };
    });
    return rows.filter((r) => r.side === mine).concat(rows.filter((r) => r.side !== mine));
  };

  // What a visit keeps, as createSim takes it back: what is done, where he
  // is, the mission that is on and its step (not how far into the step: it
  // starts over), and his energon
  sim.keep = () => ({ done: [...missions.done], area: sim.area.id, active: missions.active, step: missions.active ? missions.step : 0, energon: sim.player.energon });

  return sim;
}

export { AREAS };
