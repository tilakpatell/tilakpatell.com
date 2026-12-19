// The crews' ship powers in a scene that flies the universe's ships (the
// universe map, and the galaxy through shared/flying.js): shipPowers.js says
// what each does and when it's on, powerFx.js draws them, and this plays
// them out in the scene (the scene hands it its pieces and calls it at the
// moments that matter, so the scene itself only grows by the calls). A
// scene with no war hands `war: null`.
//
// - Force Focus: the hunters' clock and the war's battle's at a third, the
//   guns' help onto the lead and the nose's tracking of the lock turned up
//   (onto the game's own ships only), the picture's edges pulled apart a
//   little and the light dimmed.
// - The torpedo salvo: four, launched off alternate wingtips a moment apart,
//   each homing on its own target (the ones coming at you in the cone
//   first), and through the scene's own hit test as they go (strike), with
//   the cut damage on a battle's objectives. Each is the X-wing's own proton
//   torpedo (ordnance.js, shotLooks.js's powerShot).
// - Never tell me the odds: a corkscrew and a sidestep the way the stick
//   rolls, the ship a ghost to the lasers (hunterRules.js's), and everyone on
//   a run or your tail broken off.
// - Chewie on the quad guns: a shot every so often from the dorsal and the
//   ventral turret in turn, at whoever's nearest coming at you, all the way
//   round; seven in ten land, the rest go wide. A pair of bolts, as the
//   Falcon's quad lasers fire (the one beside lands nothing of its own).
// - The portal gun: in at a swirl ahead of the nose (the lasers near it
//   swallowed), and out of another behind the lock, facing the way it's
//   going, or a long hop on. Not through Scarif's shield, nor out of the
//   tractor beam or a set piece's hold.
// - Wubba lubba dub dub: the cruiser's ray from the nose, into whatever's
//   first in its way ten times a second, the stick heavy while it's on.
// - Magnets: everyone near held, dragged into a ball ahead of the RV with
//   their guns jammed, sparks crawling to it.
// - Say my name: a crystal thrown along the nose (onto the lock's lead), going
//   off at its fuse or when it's near anything, the blast hardest in its
//   middle: the RV's own fulminated mercury, big (ordnance.js).
// - The Star Destroyer's two are those plays with a capital ship's numbers
//   (shipPowers.js's `plays`): the tractor beam is the magnet's hold, the
//   turbolaser barrage the quad guns' turret in the Empire's green, a single
//   heavy bolt from the batteries either side of the hull in turn.
// Only the game's own ships are touched (the hunters, and the war's battle:
// its time and its ghost through warfront.js's update, Walt's magnet through
// its pull, and every hit as a shot through its own hit()); never another
// pilot. The big one's charge and the power's cooldown are kept in the
// session (KEPT_KEY) so a landing neither loses the one nor ends the other;
// another crew starts from nothing.
//
// createGalaxyPowers({ parent, reduced, hunters, war, bolts, flashes, crashFx, pops, post, state, emit, strike, scored, teleport, controls, refuse })
//   → { setCrew(kind, { fx, picks }), press(slot) → { ok, id } or { ok: false, why }, gain(what, key), pickup(), mods, aim(own),
//       shipFor(live), warOpts, hold, afterStep(ship, dt) → ship, roll, hidden, frame(dt, live),
//       cancel(), place(el, on), view, info, busy, keep(), fill(), dispose() }
// state: the scene's (its ship, lock, world, space, keys and stick, and the
// shake and flare it plays); strike(from, to, punch, opts) and scored(hit,
// opts): the scene's hit test and what a hit does; teleport(pose): the ship
// put there, the camera with it. refuse(id) → a why or null: a power the
// scene won't have played now (the map's: the Falcon's quad guns with a
// player on them, ride/rideRules.js's heldBySeat).

import * as THREE from 'three';
import { KEPT_KEY, POWERS, aimHelp, beamOf, blastPunch, cancel as cancelAll, clearOfSolids, createPowers, crossesShell, finish, firstAlong, gain as charge, hasten, isObjective, isOn, jinkStep, mods as modsOf, pickTargets, playsOf, portalExit, press as pressSlot, readCooling, readKept, retune, shotAt, step, turretPick, view as viewOf, writeKept } from './shipPowers';
import { createPowerFx } from './powerFx';
import { createOrdnance } from './ordnance';
import { powerShot } from './shotLooks';
import { DENIED_FOR, createPowerTiles } from './powerTiles';
import { steer } from './weapons';
import { PLATING } from './sides';
import { aimAngles, assist, dirTo, intercept, nose } from './targeting';
import { selectDestroyerMuzzles } from './ships/destroyerCombat';

// Chewie's bolts off the quad guns: the Rebellion's red, hot enough to bloom (galaxy/fx.js's LASER.rebel; a scene may hand its own as `laser`)
const REBEL_LASER = [5.8, 0.75, 0.55];
const BIG = 3; // kills from one big one that make a big haul (the crew's line for it)
const KEEP_EVERY = 2; // seconds between writes of the charge to the session
const SPARKS = 0.07; // seconds between the magnet's sparks
const FOCUS_EASE = 0.25; // seconds Force Focus's look takes to come and go
const CRYSTAL_OUT = 1.8; // how far ahead of the ship's middle Walt's crystal is thrown from
const CRYSTAL_GROW = 0.1; // seconds it takes to grow to its size
const QUAD_GAP = 0.07; // how far apart the quad guns' pair of bolts fly
// a Destroyer's barrage: the Empire's green (galaxy/fx.js's LASER.empire, the hunters' own in sides.js), from a battery this far out either side of the tower
const EMPIRE_LASER = [0.5, 5.5, 0.9];
const BATTERY_OUT = 0.12;
const NONE = Object.freeze(modsOf(null));

const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const ahead = (s, d) => {
  const [nx, ny, nz] = nose(s);
  return { x: s.x + nx * d, y: s.y + ny * d, z: s.z + nz * d };
};
// (the session can be closed to us: a private window, storage blocked)
const session = {
  get: () => {
    try {
      return window.sessionStorage.getItem(KEPT_KEY);
    } catch {
      return null;
    }
  },
  set: (v) => {
    try {
      if (v) window.sessionStorage.setItem(KEPT_KEY, v);
    } catch {
      // not kept, then: the next take-off starts from nothing
    }
  },
};

export function createGalaxyPowers({ parent, reduced, hunters, war, bolts, flashes, crashFx, pops, post, state, emit, strike, scored, teleport, controls, laser = REBEL_LASER, refuse = null, extraTargets = null, extraStrike = null }) {
  // (with motion reduced there are no hunters or battles to use them on: no powers)
  const fx = reduced || !hunters ? null : createPowerFx(parent);
  // the salvo's torpedoes and Walt's crystal, as the crews' own rounds: a
  // body each, made the first time it's wanted, hidden while it isn't
  const kit = fx ? createOrdnance() : null;
  const torps = [];
  let gem = null;
  const fly = (body, p, v, dt) => {
    body.visible = true;
    body.position.set(p.x, p.y, p.z);
    const { heading, pitch } = aimAngles(v);
    body.rotation.set(pitch, heading, 0);
    kit.animate(body, dt);
  };
  const made = (look) => {
    const b = kit.body(look);
    b.rotation.order = 'YXZ';
    b.visible = false;
    parent.add(b);
    return b;
  };
  const drawTorps = (list, dt) => {
    for (let i = 0; i < Math.max(list.length, torps.length); i++) {
      if (i >= list.length) {
        torps[i].visible = false;
        continue;
      }
      torps[i] ??= made(powerShot('salvo'));
      fly(torps[i], list[i], list[i].v, dt);
    }
  };
  // (`k`, 0…1, how far it's grown: it comes out of the hatch small rather
  // than a bright ball over the middle of the picture; null: away)
  const drawCrystal = (c, k, dt) => {
    if (!c) {
      if (gem) gem.visible = false;
      return;
    }
    gem ??= made(powerShot('heisenberg'));
    fly(gem, c, [c.vx, c.vy, c.vz], dt);
    gem.scale.setScalar(powerShot('heisenberg').size * Math.max(0.05, Math.min(1, k)));
  };
  let st = null;
  let m = NONE;
  let hold = false; // a set piece holding the ship, as of the war's last frame
  let focusK = 0;
  let keptFor = 0;
  let lastSide = 1;
  let gen = 0; // bumped at a cancel: what was in flight then lands on nothing
  const run = { kills: 0, torps: [], queue: [], salvo: 0, jink: null, hop: null, beam: null, turret: null, magnet: null, crystal: null };
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const v4 = new THREE.Vector3();

  const say = (what, slot, id, more = {}) => emit({ type: 'power', what, id, slot, crew: st?.crew ?? null, ...more });

  // what the powers may go for: the hunters after you (not prey-chasers' quarry)
  // and the war's (its fighters only, for Chewie)
  const huntersNow = () => (hunters?.targets ?? []).filter((t) => !t.prey);
  const warNow = () => war?.targets ?? [];
  const extraNow = () => (typeof extraTargets === 'function' ? extraTargets() : []) ?? [];
  const warFighters = () => warNow().filter((t) => !isObjective(t));
  // a power's hit on one of the war's: a shot through its own hit(), aimed
  // at it from `from` (shipPowers.js's shotAt), so it counts as the guns' do
  const warStrike = (t, from, punch, by) => {
    const s = shotAt(t, from);
    const r = war?.hit(s.from, s.to, punch);
    return r ? scored(kill(r), { src: 'war', by }) : null;
  };
  const hasTarget = (list, t) => Boolean(t) && (list.includes(t) || (t.id !== undefined && list.some((e) => e.id === t.id)));
  const known = (t) => hasTarget(hunters?.targets ?? [], t) || hasTarget(warNow(), t) || hasTarget(extraNow(), t);
  const srcOf = (t) => (hasTarget(hunters?.targets ?? [], t) ? 'hunters' : hasTarget(warNow(), t) ? 'war' : 'extra');
  // a battle's punch for what a shot from `from` to `to` meets first: its
  // fighters the whole of it, its objectives the cut (`sub`)
  const warPunch = (from, to, punch, sub, dt) => {
    const t = firstAlong(from, to, warNow(), dt);
    return t && !isObjective(t) ? punch : sub;
  };
  const kill = (r) => {
    if (r?.down) run.kills += 1;
    return r;
  };

  // ── each power, as it goes on ──
  const start = (id, { exit, target, magnetAt }) => {
    const s = state;
    const ship = s.ship;
    run.kills = POWERS[id].slot === 'ultimate' ? 0 : run.kills;
    if (id === 'salvo') {
      const P = POWERS.salvo;
      const picked = pickTargets(ship, [...huntersNow(), ...warNow(), ...extraNow()], P);
      const lock = known(s.lockTarget) ? s.lockTarget : null;
      run.salvo = 0;
      run.queue = Array.from({ length: P.count }, (_, i) => ({ at: i * P.every, target: picked[i] ?? lock ?? picked[i % Math.max(1, picked.length)] ?? null, side: i % 2 ? 1 : -1 }));
    } else if (id === 'odds') {
      const roll = (s.keys.d ? 1 : 0) - (s.keys.a ? 1 : 0) + (s.stick?.on ? Math.sign(s.stick.dx) : 0);
      lastSide = roll ? Math.sign(roll) : -lastSide;
      run.jink = { t: 0, side: lastSide, roll: 0 };
      hunters.breakOff();
    } else if (playsOf(id) === 'quad') run.turret = { id, next: 0, prev: null, side: 1, shot: 0 }; // (`id`: the card it fires by, the Falcon's or a Destroyer's barrage)
    else if (id === 'portal') {
      // (its mouth where the ship will be as the hop goes: it's flown into)
      const P = POWERS.portal;
      const mouth = ahead(ship, Math.min(P.mouth, Math.max(0.6, ship.speed * P.dur)));
      crashFx.arrive({ point: v1.set(mouth.x, mouth.y, mouth.z), kind: 'cruiser' });
      hunters.swallow(mouth, P.swallow);
      run.hop = { exit, target };
    } else if (id === 'wubba') run.beam = { tick: 0, reach: POWERS.wubba.length };
    else if (playsOf(id) === 'magnets') run.magnet = { id, at: magnetAt, k: 0, sparks: 0 }; // (they're held already: press; `id`: the card that holds them, the RV's or a tractor beam)
    else if (id === 'heisenberg') {
      const P = POWERS.heisenberg;
      const speed = P.speed + Math.max(0, ship.speed);
      let dir = nose(ship);
      const tgt = known(s.lockTarget) ? s.lockTarget : null;
      const lead = tgt && intercept(ship, speed, tgt.at, tgt.vel);
      if (lead) dir = assist(dir, dirTo(ship, lead), Math.max(controls().assist, 1));
      // (thrown from well out ahead of the nose: from the ship's middle it was
      // just in front of the chase camera, a faceted blue ball over the picture)
      const out = CRYSTAL_OUT;
      run.crystal = { x: ship.x + dir[0] * out, y: ship.y + dir[1] * out, z: ship.z + dir[2] * out, vx: dir[0] * speed, vy: dir[1] * speed, vz: dir[2] * speed, age: 0 };
    }
  };

  // one that's gone off (its time up, its work done, or cancelled): what
  // it left in flight put away, and a big haul said
  const ended = (slot, id, { quiet = false } = {}) => {
    if (id === 'salvo') {
      run.torps.length = 0;
      run.queue.length = 0;
    } else if (id === 'odds') run.jink = null;
    else if (playsOf(id) === 'quad') run.turret = null;
    else if (id === 'portal') {
      if (run.hop && !quiet) exitHop();
      run.hop = null;
    }
    else if (id === 'wubba') run.beam = null;
    else if (playsOf(id) === 'magnets') run.magnet = null;
    else if (id === 'heisenberg') run.crystal = null;
    say('end', slot, id);
    if (slot === 'ultimate' && !quiet && run.kills >= BIG) say('big', slot, id, { kills: run.kills });
    if (slot === 'ultimate') run.kills = 0;
  };
  const done = (slot) => {
    for (const e of finish(st, slot)) ended(e.slot, e.id);
  };

  // ── each frame, what's on ──
  const torpedoes = (dt) => {
    const P = POWERS.salvo;
    const s = state.ship;
    run.salvo += dt;
    while (run.queue.length && run.queue[0].at <= run.salvo) {
      const q = run.queue.shift();
      const [nx, ny, nz] = nose(s);
      const rx = Math.cos(s.heading);
      const rz = -Math.sin(s.heading);
      const v = P.speed + Math.max(0, s.speed);
      run.torps.push({ x: s.x + nx * 0.2 + rx * 0.12 * q.side, y: s.y + ny * 0.2, z: s.z + nz * 0.2 + rz * 0.12 * q.side, v: [nx * v, ny * v, nz * v], vx: 0, vy: 0, vz: 0, life: P.life, target: q.target });
      say('launch', 'ultimate', 'salvo');
    }
    const live = new Set([...(hunters?.targets ?? []), ...warNow(), ...extraNow()]);
    for (let i = run.torps.length - 1; i >= 0; i--) {
      const t = run.torps[i];
      t.life -= dt;
      if (t.target && !live.has(t.target)) t.target = null; // (its target gone: on straight)
      const speed = Math.hypot(t.v[0], t.v[1], t.v[2]) || 1;
      if (t.target) steer(t.v, dirTo(t, intercept(t, speed, t.target.at, t.target.vel) ?? t.target.at), P.turn, dt);
      let from = { x: t.x, y: t.y, z: t.z };
      t.x += t.v[0] * dt;
      t.y += t.v[1] * dt;
      t.z += t.v[2] * dt;
      [t.vx, t.vy, t.vz] = t.v;
      let to = { x: t.x, y: t.y, z: t.z };
      // (close enough to its target, it goes off on it: through it, so the hit test meets it)
      if (t.target && apart(t, t.target.at) < P.near) {
        const a = t.target.at;
        from = to;
        to = { x: a.x + (t.v[0] / speed) * 0.5, y: a.y + (t.v[1] / speed) * 0.5, z: a.z + (t.v[2] / speed) * 0.5 };
      }
      const hit = kill(strike(from, to, P.punch * big, { vel: t.v, pilots: false, warPunch: warPunch(from, to, P.punch * big, P.sub * big, dt), by: 'salvo' }));
      if (hit || t.life <= 0) {
        if (!hit) flashes.at(v1.set(t.x, t.y, t.z), { size: 0.35, color: [2.6, 1.1, 0.35], life: 0.4 });
        run.torps.splice(i, 1);
      }
    }
    drawTorps(run.torps, dt);
    if (!run.torps.length && !run.queue.length) done('ultimate');
  };

  const jink = (ship, dt) => {
    const j = run.jink;
    const step1 = jinkStep(j.t, dt, POWERS.odds, j.side);
    j.t += dt;
    j.roll = step1.roll;
    const p = { x: ship.x + Math.cos(ship.heading) * step1.step, y: ship.y, z: ship.z - Math.sin(ship.heading) * step1.step };
    clearOfSolids(p, state.space?.solids ?? [], 0.5); // (down in the Death Star's trench, kept in it)
    return { ...ship, x: p.x, y: p.y, z: p.z };
  };

  const turret = (dt) => {
    const tu = run.turret;
    const P = POWERS[tu.id];
    const own = tu.id === 'quad'; // (the Falcon's pair of red bolts; a Destroyer's is heavy green turbolaser volleys)
    const color = own ? laser : EMPIRE_LASER;
    const width = own ? 0.045 : 0.28;
    const length = own ? 2.2 : 9.0;
    tu.next -= dt;
    while (tu.next <= 0) {
      tu.next += P.every;
      const s = state.ship;
      const pool = own ? [...huntersNow(), ...warFighters()] : [...huntersNow(), ...warFighters(), ...extraNow()];
      const t = turretPick(s, pool, P.range, tu.prev);
      if (!t) continue;
      tu.prev = t.id;
      tu.side = -tu.side;
      // (from the dorsal and the ventral turret in turn; a Destroyer's from its actual dorsal heavy barbettes)
      let from;
      if (own) {
        from = v1.set(s.x, s.y + 0.08 * tu.side, s.z);
      } else {
        const muzzles = selectDestroyerMuzzles(s, t.at, 'primary', tu.shot++);
        const m0 = muzzles[0]?.at;
        from = m0 ? v1.set(m0.x, m0.y, m0.z) : v1.set(s.x + Math.cos(s.heading) * BATTERY_OUT * tu.side, s.y + 0.06, s.z - Math.sin(s.heading) * BATTERY_OUT * tu.side);
        flashes?.at(from, { size: 1.4, color: [0.55, 4.2, 0.9], life: 0.2, bright: 1.3 });
      }
      const lead = intercept(from, P.speed, t.at, t.vel) ?? t.at;
      const lands = Math.random() < P.chance;
      v2.set(lead.x, lead.y, lead.z);
      if (!lands) v2.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(P.miss));
      const src = srcOf(t);
      const was = gen;
      const origin = { x: from.x, y: from.y, z: from.z };
      bolts.fire(from, v2, {
        color,
        speed: P.speed,
        width,
        length,
        onHit: lands
          ? () => {
              if (was !== gen) return;
              if (src === 'hunters') {
                const r = hunters.damage(t.id, P.punch * big * PLATING.per); // (as tuned, against a plated hull)
                if (r) scored(kill(r), { src, by: tu.id });
                return;
              }
              if (src === 'extra') {
                const r = extraStrike?.(t, origin, P.punch * big);
                if (r) scored(kill(r), { src: 'extra', by: tu.id });
                return;
              }
              // (one of the war's, if it's still up: one shot down comes back
              // as the same one, but seconds later, long after a bolt's landed)
              if (warNow().includes(t)) warStrike(t, origin, P.punch * big, tu.id);
            }
          : null,
      });
      // (the pair's other bolt, a little to the side across its way: it lands nothing; fired after the one that does, so a full pool never takes that one's place)
      const gap = Math.hypot(v2.x - from.x, v2.z - from.z) || 1;
      const gx = (-(v2.z - from.z) / gap) * QUAD_GAP;
      const gz = ((v2.x - from.x) / gap) * QUAD_GAP;
      if (own) bolts.fire(v3.set(from.x + gx, from.y, from.z + gz), v4.set(v2.x + gx, v2.y, v2.z + gz), { color: laser, speed: P.speed, width: 0.045, length: 2.2 });
      say('shot', 'ultimate', tu.id);
    }
  };

  // out of the portal, as it closes (the portal's time is the hop's): behind
  // where the target is now, if it's still there and that's not through the
  // shield, else where it was; the other swirl just behind, round the ship
  // as it comes out (any further back and the chase camera is past it before
  // it's open)
  // (where the portal lets the ship out: shipPowers.js's portalExit, inside
  // the system's edge, ceiling and floor, with room ahead of it)
  const exitFor = (target) => portalExit(state.ship, target, POWERS.portal, state.space?.solids ?? [], { edge: state.space?.edge ?? Infinity, ceiling: state.space?.ceilingAt ?? null });
  const exitHop = () => {
    const s = state;
    let exit = run.hop.exit;
    if (known(run.hop.target)) {
      const again = exitFor(run.hop.target);
      if (again && !(s.world?.shield && crossesShell(s.ship, again, s.world.shield.r))) exit = again;
    }
    teleport({ x: exit.x, y: exit.y, z: exit.z, heading: exit.heading, pitch: exit.pitch, bank: 0, speed: exit.speed });
    const [fx, fy, fz] = nose(exit);
    pops.arrive({ point: v1.set(exit.x - fx * 0.3, exit.y - fy * 0.3, exit.z - fz * 0.3), kind: 'cruiser' });
  };

  const ray = (dt) => {
    const P = POWERS.wubba;
    const b = beamOf(state.ship, P.length);
    const r = run.beam;
    r.tick -= dt;
    if (r.tick <= 0) {
      r.tick += P.tick;
      const hit = kill(strike(b.from, b.to, P.punch * big, { pilots: false, warPunch: warPunch(b.from, b.to, P.punch * big, P.sub * big, P.tick), by: 'wubba' }));
      r.reach = hit ? apart(b.from, hit.at) : P.length;
    }
    const n = nose(state.ship);
    fx.beam(b.from, { x: b.from.x + n[0] * r.reach, y: b.from.y + n[1] * r.reach, z: b.from.z + n[2] * r.reach });
    if (!reduced) state.shake = Math.max(state.shake, 0.15);
  };

  const magnet = (dt) => {
    const mg = run.magnet;
    mg.k = Math.min(1, mg.k + dt * 4);
    fx.magnet(mg.at, mg.k * (0.75 + 0.25 * Math.sin(state.clock * 14)));
    // sparks crawling in from the ones it holds
    mg.sparks -= dt;
    if (mg.sparks > 0) return;
    mg.sparks = SPARKS;
    const held = (hunters?.targets ?? []).filter((t) => t.held);
    const t = held[Math.floor(Math.random() * held.length)];
    if (t) bolts.fire(v1.set(t.at.x, t.at.y, t.at.z), v2.set(mg.at.x, mg.at.y, mg.at.z), { color: [0.7, 1.9, 4.2], speed: 40, width: 0.012, length: 0.7 });
  };

  const blast = (at) => {
    const P = POWERS.heisenberg;
    drawCrystal(null);
    // (the shell and the flash drawn well short of the blast's whole reach:
    // with the magnet's ball six units ahead, the bang is close, and its
    // whole size would be all you saw)
    fx.shock(at, P.radius * 0.55);
    flashes.at(v1.set(at.x, at.y, at.z), { size: 2.4, color: [0.7, 1.6, 4.2], life: 0.8, bright: 0.6 });
    if (!reduced) {
      state.shake = Math.max(state.shake, 0.6);
      state.flare = Math.max(state.flare, 1.25);
    }
    say('blast', 'ultimate', 'heisenberg');
    for (const t of huntersNow()) {
      const d = apart(t.at, at);
      if (d > P.radius) continue;
      const r = hunters.damage(t.id, blastPunch(d, P) * big * PLATING.per);
      if (r) scored(kill(r), { src: 'hunters', normal: v2.set(t.at.x - at.x, t.at.y - at.y + 1, t.at.z - at.z).normalize(), by: 'heisenberg' });
    }
    // the war's battle: each of its within reach, a shot at it from the
    // blast through its own hit() (the cut on its objectives)
    for (const t of [...warNow()]) {
      const d = apart(t.at, at);
      if (d <= P.radius) warStrike(t, at, blastPunch(d, P) * big * (isObjective(t) ? P.sub : 1), 'heisenberg');
    }
    run.crystal = null;
    done('ultimate');
  };

  const crystal = (dt) => {
    const P = POWERS.heisenberg;
    const c = run.crystal;
    c.age += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.z += c.vz * dt;
    const near = [...huntersNow(), ...warNow()].some((t) => apart(t.at, c) < P.near);
    if (near || c.age >= P.fuse) blast({ x: c.x, y: c.y, z: c.z });
    else drawCrystal(c, c.age / CRYSTAL_GROW, dt);
  };

  // Force Focus's look: the edges pulled apart a little and the light
  // dimmed, eased in and out (only set while it's on or going: nothing
  // else in the galaxy sets them)
  const focusLook = (dt) => {
    const want = isOn(st, 'focus') ? 1 : 0;
    if (want === focusK) return;
    focusK = want > focusK ? Math.min(1, focusK + dt / FOCUS_EASE) : Math.max(0, focusK - dt / FOCUS_EASE);
    post.aberration(0.007 * focusK);
    post.exposure(1 - 0.12 * focusK);
  };

  const clearRun = () => {
    gen += 1;
    run.torps.length = 0;
    run.queue.length = 0;
    run.jink = run.hop = run.beam = run.turret = run.magnet = run.crystal = null;
    run.kills = 0;
    fx?.clear();
    if (kit) drawTorps([], 0);
    drawCrystal(null);
  };

  const tiles = createPowerTiles(); // (the cluster's tiles: powerTiles.js)
  let denied = null; // { slot, why, until }: the last refusal, while the tile still says why
  let crewSig = null; // (the crew, skills and picks the state was made for)
  let big = 1; // the skill tree's overcharge: the big ones' punch
  return {
    // the crew flying, with the skill tree's effects and the pair it carries
    // (hangar/skills's fx and shipPowers.js's picksFor): a crew change starts
    // from nothing; new skills or picks for the same crew are taken in place
    // (shipPowers.js's retune: what's on runs on, the charge and the cooldown
    // kept; only a power that's on whose slot is given another ends)
    setCrew(kind, { fx: skillFx = null, picks = null } = {}) {
      const sig = JSON.stringify([kind ?? null, skillFx, picks]);
      if (sig === crewSig) return;
      const same = (st?.crew ?? null) === (kind ?? null);
      crewSig = sig;
      big = Number.isFinite(skillFx?.bigPunch) && skillFx.bigPunch > 0 ? skillFx.bigPunch : 1;
      if (same && st) {
        if (retune(st, { fx: skillFx, picks }).cut) clearRun();
        m = modsOf(st);
        this.keep();
        return;
      }
      denied = null;
      clearRun();
      const kept = session.get();
      st = fx && kind ? createPowers(kind, { charge: readKept(kept, kind), cool: readCooling(kept, kind, Date.now()), fx: skillFx, picks }) : null;
      m = modsOf(st);
      this.keep(); // (another crew's charge gone at once: a crew change starts from nothing, and stays so if you change back)
    },

    // G or X: on, if it can be (the scene has checked you're flying); what
    // won't go says why
    press(slot) {
      const id = st?.[slot]?.id;
      if (!id) return { ok: false, why: 'none' };
      const refused = refuse?.(id) ?? null;
      if (refused) return this.deny(slot, id, refused);
      const s = state;
      let exit = null;
      let target = null;
      if (id === 'portal' && st.primary.phase === 'ready') {
        const P = POWERS.portal;
        // (no portal out of the tractor beam's hold, or a set piece's)
        if (s.pull > 0.3 || hold) return this.deny(slot, id, 'held');
        target = known(s.lockTarget) && apart(s.lockTarget.at, s.ship) <= P.range ? s.lockTarget : null;
        exit = exitFor(target);
        // (nowhere to come out with room to turn off what's ahead: no portal, and no cooldown spent)
        if (!exit) return this.deny(slot, id, 'solid');
        if (s.world?.shield && crossesShell(s.ship, exit, s.world.shield.r)) return this.deny(slot, id, 'shield');
      }
      let magnetAt = null;
      if (playsOf(id) === 'magnets' && st.primary.phase === 'ready') {
        // everyone near enough held (the hunters and the war's fighters); with
        // nobody, no magnet, and no cooldown spent on nothing
        const P = POWERS[id];
        magnetAt = ahead(s.ship, P.ahead);
        const held = hunters.pull(magnetAt, P.radius, P.pull, P.dur, P.daze) + (war?.pull(magnetAt, P.radius, P.dur, P.daze) ?? 0);
        if (!held) return this.deny(slot, id, 'empty');
      }
      const r = pressSlot(st, slot);
      if (!r.ok) return this.deny(slot, id, r.why);
      start(id, { exit, target, magnetAt });
      m = modsOf(st);
      say('use', slot, id);
      this.keep();
      return r;
    },
    deny(slot, id, why) {
      say('denied', slot, id, { why });
      denied = { slot, why, until: performance.now() + DENIED_FOR };
      return { ok: false, why };
    },

    // what your guns did, toward the big one ('hit', 'kill', 'ace',
    // 'objective', or nothing: shipPowers.js's chargeFor), `key` what was hit
    // (a hit's share is by what it hit); a kill's charge kept at once, not
    // at the next of the every-two-seconds writes (at a low frame rate those
    // are far apart, and a landing may come first)
    gain(what, key = null) {
      if (!st || !what) return;
      const full = charge(st, what, 1, key);
      if (full) say('ready', 'ultimate', st.ultimate.id);
      if (full || what !== 'hit') this.keep();
    },
    // a power cell picked up (pickups.js): the big one charged a quarter and G's cooldown cut 5 s
    pickup() {
      if (!st) return;
      const full = charge(st, 'pickup', 1);
      if (full) say('ready', 'ultimate', st.ultimate.id);
      if (hasten(st, 5)) say('ready', 'primary', st.primary.id);
      this.keep();
    },
    get mods() {
      return m;
    },
    // the guns' help onto the lead and the nose's tracking of the lock
    // (`own`: the flight settings'), Force Focus's only while the lock is one
    // of the game's own ships: never onto another pilot
    aim(own) {
      return aimHelp(m, own, known(state.lockTarget));
    },
    // the ship as the hunters are handed it: a ghost, or with the magnet ahead
    shipFor(live) {
      if (!live || (!m.ghost && !run.magnet)) return live;
      if (run.magnet) run.magnet.at = ahead(live, POWERS[run.magnet.id].ahead);
      return { ...live, ghost: m.ghost, magnet: run.magnet?.at ?? null };
    },
    // what the war's battle is handed: its time slowed, a ghost its fire
    // flies through, the magnet its held fighters are dragged to (warfront.js,
    // universe/battlePowers.js)
    get warOpts() {
      return { slow: m.slow, ghost: m.ghost, magnet: run.magnet?.at ?? null, pull: POWERS[run.magnet?.id ?? 'magnets'].pull };
    },
    set hold(on) {
      hold = on;
    },
    // the ship just stepped: Han's sidestep on it
    afterStep(ship, dt) {
      return run.jink ? jink(ship, dt) : ship;
    },
    // the corkscrew's roll, for the model
    get roll() {
      return run.jink?.roll ?? 0;
    },
    // gone through a portal: the other pilots see you vanish (the pose's own flag)
    get hidden() {
      return Boolean(run.hop);
    },

    frame(dt, live) {
      if (!st) return;
      for (const e of step(st, dt, { flying: Boolean(live) })) {
        if (e.type === 'end') ended(e.slot, e.id);
        else say('ready', e.slot, e.id);
      }
      m = modsOf(st);
      if (live) {
        if (run.queue.length || run.torps.length) torpedoes(dt);
        if (run.turret) turret(dt);
        if (run.beam) ray(dt);
        else fx.beam(null);
        if (run.magnet) magnet(dt);
        else fx.magnet(null);
        if (run.crystal) crystal(dt);
      }
      focusLook(dt);
      fx.update(dt);
      kit.step(dt);
      keptFor += dt;
      if (keptFor >= KEEP_EVERY) this.keep();
    },

    // shot down, crashed, jumping: whatever's on stops (the charge stays)
    cancel() {
      if (!st) return;
      for (const e of cancelAll(st)) ended(e.slot, e.id, { quiet: true });
      clearRun();
      m = modsOf(st);
    },

    // the HUD (PowerBar.jsx's): each slot's phase, its ring (--k) and its
    // seconds, written only when they change
    place(root, on) {
      tiles.place(root, on, on && st ? viewOf(st) : null, denied);
    },

    get view() {
      return viewOf(st);
    },
    // (for checking from a browser)
    get info() {
      if (!st) return null;
      return { ...viewOf(st), torpedoes: run.torps.length + run.queue.length, jink: Boolean(run.jink), hop: Boolean(run.hop), beam: Boolean(run.beam), turret: Boolean(run.turret), magnet: run.magnet && { ...run.magnet.at }, crystal: Boolean(run.crystal), kills: run.kills, focus: +focusK.toFixed(2) };
    },
    get busy() {
      return Boolean(fx?.busy || focusK > 0 || run.queue.length || run.torps.length || run.jink || run.hop || run.beam || run.turret || run.magnet || run.crystal);
    },
    // the big one's charge and the power's cooldown, into the session
    keep() {
      keptFor = 0;
      if (st) session.set(writeKept(st, Date.now()));
    },
    // (DEV: the big one charged, to try it)
    fill() {
      if (!st) return false;
      this.gain('kill');
      while (st.ultimate.phase === 'charging') this.gain('kill');
      return true;
    },
    dispose() {
      this.keep();
      if (focusK > 0) {
        post.aberration(0);
        post.exposure(1);
      }
      fx?.dispose();
      for (const b of [...torps, gem]) b?.removeFromParent();
      kit?.dispose();
    },
  };
}
