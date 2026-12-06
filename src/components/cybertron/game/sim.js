// The world's state and its turn of events, put together from rules.js: the
// area you're in, Optimus, the Decepticons about, the shots in the air, the
// energon lying around, who you're talking to and the missions. GameWorld.jsx
// steps it every frame with the controls' input and scene.js draws it; it
// knows nothing of either.
//
//   createSim({ area, spawn, done, active, step, energon }) → sim
//   sim.keep() → what a visit keeps  (the same names, for the next createSim)
//   sim.step(input, dt) → events     (move, fight, pick up, count)
//   sim.use() → what happened        (talk, or go through a bridge)
//   sim.enter(areaId, spawnId)       (a bridge's other side)

import { AREAS, MISSIONS, areaOf, wayTo } from './areas';
import { createTokens } from '../../../lib/ai/squad';
import { ENEMY_KINDS, MEND, ROBOT, available, buildWorld, damage, feedMission, fire, hurtEnemy, newEnemy, newMissions, newPlayer, startMission, stepEnemies, stepPickups, stepPlayer, stepShots, nearby } from './rules';

const SHOTS_AT_ONCE = 2; // Decepticons firing at Optimus at once, at most (the rest close in and strafe; at three, one who stood to fight a first wave was down in a quarter of a minute)

const ALL = { missions: MISSIONS }; // (feedMission looks a mission up here, wherever it's played)

// which model plays which enemy, by era
const MODEL = {
  foc: { trooper: ['trooper', 'sniper', 'leaper'], vehicon: ['trooper'], megatron: ['megatron-foc'], barricade: ['barricade'], shockwave: ['shockwave-foc'] },
  tfp: { trooper: ['vehicon'], vehicon: ['vehicon'], megatron: ['megatron-tfp'], barricade: ['vehicon'] },
};

const RESPAWN = 3; // seconds down before Optimus is back on his feet
const SAFE = 2.5; // …and seconds nothing hurts him once he is: he gets up where he fell, among the same guns

export function createSim({ area: areaId = 'iacon', spawn = 'start', done = [], active = null, step: at = 0, energon = 0, rand = Math.random } = {}) {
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
  };

  const missionOf = (id) => MISSIONS.find((m) => m.id === id) ?? null;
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

  const feed = (event, out) => {
    const r = feedMission(missions, ALL, { ...event, area: sim.area.id });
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

  const targets = () => sim.enemies.filter((e) => !e.dead);
  const playerTarget = () => ({ id: 'player', x: sim.player.x, y: sim.player.y, z: sim.player.z, r: sim.player.mode === 'vehicle' ? 2.6 : 1.4, h: sim.player.mode === 'vehicle' ? 4 : 9.5, dead: sim.player.dead });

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
      const shots = fire(p, targets(), { yaw: input.aimYaw, pitch: input.aimPitch, at: input.aimAt, from: input.muzzle });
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
    const mine = sim.shots.filter((s) => s.from === 'player');
    const theirs = sim.shots.filter((s) => s.from !== 'player');
    for (const h of stepShots(mine, dt, sim.world, targets())) {
      out.push({ type: 'hit', x: h.shot.x, y: h.shot.y, z: h.shot.z, id: h.target.id });
      for (const e of hurtEnemy(h.target, h.shot.damage)) {
        out.push({ ...e, x: h.target.x, y: h.target.y, z: h.target.z, boss: h.target.boss });
        if (e.type === 'kill') {
          sim.kills += 1;
          feed(e, out);
        }
      }
    }
    const me = playerTarget();
    sim.safe = Math.max(0, sim.safe - dt);
    for (const h of stepShots(theirs, dt, sim.world, [me])) {
      if (sim.safe > 0) continue;
      out.push({ type: 'hitMe', x: h.shot.x, y: h.shot.y, z: h.shot.z });
      for (const e of damage(p, h.shot.damage)) {
        out.push(e);
        if (e.type === 'dead') sim.down = RESPAWN;
      }
    }
    sim.shots = [...mine, ...theirs];
    // the dead fall and go after a while
    for (const e of sim.enemies) if (e.dead) e.gone = (e.gone ?? 0) + dt;
    sim.enemies = sim.enemies.filter((e) => !e.dead || e.gone < 6);
    // energon (and a mission's own thing, the Matrix or a relic, once it is
    // the step to take it: walked over in the fight before, it stays put)
    const now = currentStep();
    const live = sim.pickups.filter((k) => !k.mission || (k.mission === missions.active && now?.type === 'collect' && (!now.kind || now.kind === k.kind)));
    for (const id of stepPickups(live, p)) {
      const k = sim.pickups.find((x) => x.id === id);
      if (k.kind === 'energon' || k.kind === 'crystal') {
        p.energon += 1;
        p.hp = Math.min(p.maxHp, p.hp + MEND.energon);
      }
      out.push({ type: 'pickup', id, kind: k.kind, x: k.x, y: k.y ?? 0, z: k.z });
      feed({ type: 'pickup', kind: k.kind, id }, out);
    }
    // where he is, for the steps that are about getting somewhere
    feed({ type: 'move', x: p.x, z: p.z }, out);
    feed({ type: 'tick', dt }, out);
    // what E does here; a bridge driven into goes at once
    sim.near = nearby(p, sim.area);
    if (sim.near?.type === 'exit' && p.mode === 'vehicle' && !sim.exit && !fighting()) {
      const x = sim.area.exits.find((e) => e.id === sim.near.id);
      sim.exit = { to: x.to, at: x.at };
      out.push({ type: 'exit', to: x.to });
      feed({ type: 'exit', to: x.to }, out);
    }
    // a speaker stops talking once you walk away
    if (sim.talk) {
      const who = sim.area.people.find((q) => q.id === sim.talk.id);
      if (!who || Math.hypot(who.x - p.x, who.z - p.z) > 26) sim.talk = null;
    }
    return out;
  };

  sim.use = () => {
    const out = [];
    const n = nearby(sim.player, sim.area);
    if (!n || n.type === 'shift') return out;
    if (n.type === 'exit') {
      const x = sim.area.exits.find((e) => e.id === n.id);
      sim.exit = { to: x.to, at: x.at };
      out.push({ type: 'exit', to: x.to });
      feed({ type: 'exit', to: x.to }, out);
      return out;
    }
    const person = sim.area.people.find((q) => q.id === n.id);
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
    if (!said) {
      const k = sim.lines[person.id] ?? 0;
      said = person.lines[k % person.lines.length];
      sim.lines[person.id] = k + 1;
    }
    sim.talk = { id: person.id, name: person.name, line: said };
    out.push({ type: 'talk', id: person.id, advanced: r.advanced });
    return out;
  };

  // What the HUD shows
  sim.hud = () => {
    const m = missionOf(missions.active);
    const step = m ? m.steps[missions.step] : null;
    let target = null;
    const p = sim.player;
    const far = (a) => Math.hypot(a.x - p.x, a.z - p.z);
    const offers = missions.active
      ? []
      : available({ missions: MISSIONS.filter((x) => x.from === sim.area.id) }, missions)
          .map((o) => ({ o, who: sim.area.people.find((q) => q.id === o.giver) }))
          .filter((x) => x.who)
          .sort((a, b) => far(a.who) - far(b.who));
    const place = step && !here(step) ? AREAS[step.area ?? m.area].name : null;
    if (!step) {
      // nothing on: whoever is nearest with a mission to give; none here,
      // the bridge toward the nearest place that has one
      if (offers.length) target = { x: offers[0].who.x, z: offers[0].who.z, label: offers[0].who.name, offer: true };
      else {
        const open = available({ missions: MISSIONS }, missions);
        const x = open.map((o) => wayTo(sim.area.id, o.from)).find(Boolean);
        target = x ? { x: x.x, z: x.z, label: x.label } : null;
      }
    } else {
      if (place) {
        // the way back to where it's played: the bridge to take, however
        // many there are between (none goes to the other side's capital)
        const x = wayTo(sim.area.id, step.area ?? m.area);
        target = x ? { x: x.x, z: x.z, label: x.label } : null;
      } else if (step.type === 'talk') {
        const who = sim.area.people.find((q) => q.id === step.target);
        target = who ? { x: who.x, z: who.z, label: who.name } : null;
      } else if (step.type === 'reach') target = { ...step.at, label: step.at.label ?? step.text };
      else if (step.type === 'drive') target = step.gates[missions.count] ? { ...step.gates[missions.count], label: `${step.gate ?? 'Beacon'} ${missions.count + 1} of ${step.gates.length}` } : null;
      else if (step.type === 'exit') {
        const x = sim.area.exits.find((e) => e.to === step.to);
        target = x ? { x: x.x, z: x.z, label: x.label } : null;
      } else if (step.type === 'collect') {
        const left = sim.pickups.filter((k) => !k.taken && (!step.kind || k.kind === step.kind) && (!k.mission || k.mission === m.id));
        const best = left.sort((a, b) => far(a) - far(b))[0];
        target = best ? { x: best.x, z: best.z, label: best.kind === 'matrix' ? 'The Matrix' : best.kind === 'relic' ? 'The relic' : 'Energon' } : null;
      } else if (step.type === 'clear' || step.type === 'defeat') {
        const best = sim.enemies.filter((e) => !e.dead).sort((a, b) => far(a) - far(b))[0];
        // (by name if it has one; else by its side: Megatron's foes are Autobots)
        target = best ? { x: best.x, z: best.z, label: ENEMY_KINDS[best.kind]?.name ?? (sim.area.side === 'decepticon' ? 'Autobot' : 'Decepticon'), foe: true } : null;
      }
    }
    const count = step && (step.type === 'collect' || step.type === 'clear') ? `${missions.count}/${step.count}` : step?.type === 'drive' ? `${missions.count}/${step.gates.length}` : null;
    const boss = sim.enemies.find((e) => e.boss && !e.dead);
    return {
      area: sim.area.name,
      mode: sim.player.mode,
      shifting: sim.player.shifting > 0,
      hp: sim.player.hp / sim.player.maxHp,
      boost: sim.player.boost,
      energon: sim.player.energon,
      down: sim.player.dead,
      mission: m ? { title: m.title, text: step?.text, count, timer: step?.within ? Math.max(0, missions.timer) : null, place } : null,
      target,
      near: sim.near,
      talk: sim.talk,
      offers: offers.map(({ o, who }) => ({ title: o.title, giver: who.name })),
      done: missions.done.length,
      total: MISSIONS.length,
      boss: boss ? { name: ENEMY_KINDS[boss.kind].name, hp: boss.hp / ENEMY_KINDS[boss.kind].hp, form: boss.form } : null,
    };
  };

  // What a visit keeps, as createSim takes it back: what is done, where he
  // is, the mission that is on and its step (not how far into the step: it
  // starts over), and his energon
  sim.keep = () => ({ done: [...missions.done], area: sim.area.id, active: missions.active, step: missions.active ? missions.step : 0, energon: sim.player.energon });

  return sim;
}

export { AREAS };
