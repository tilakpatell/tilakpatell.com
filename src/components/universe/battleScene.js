// A battle at the front, drawn (battle.js fights it; front.js says when it's
// near). The capital ships and the fighters are galaxy/models.js's slots:
// the Sketchfab models where they've come, their built stand-ins till then,
// and each its LOD past a few dozen of its own lengths (so sixty-odd
// fighters cost about a draw each). The rest is battleFx.js's: the bolts,
// the engine glows, the defender's shield, the markers over the objectives
// and the fires where they've gone. The explosions are the galaxy's
// flashes (galaxy/fx.js).
//
// When the defender's flagship goes, a chain of explosions runs down it,
// and then it breaks in two: two copies of its model, each cut by a
// clipping plane through its middle (the renderer's localClippingEnabled),
// drifting apart and rolling away from each other, burning along the break.
// The renderer reads a plane in the world as it draws, and the universe
// draws round the camera (relative.js: the map moved for the draw alone),
// so each half sets its cut as it's drawn, from where it is then.
//
// A galaxy battle's plan lays more out (battleStages.js): what's out in the
// open is drawn by battleProps.js (satellites, platforms, beacons, relays,
// wells, a ring round each zone to hold), and every objective of the stage
// that's on is marked with the plan's words for it (battleObjectives.js:
// 'Destroy: Shield projector', 'Hold: the comms relay'), the next stage's,
// till its gate, as what's next and when it opens. A fighter put up after
// the battle's drawn (a bomber wave's) gets its slot as it comes.
//
// createBattleScene(parent, { models, small, reduced, metres }) → { show(battle,
//   war), hide(), update(dt, t, camera, camLocal, events, youTeam, extra) → busy,
//   halves, flash(at, opts), burn(at, size), dispose() }
// `extra`: more markers ({ key, pos, title, sub?, hp?, colour }), the set
// pieces' (galaxy/warpieces/); flash and burn are theirs too.
// Everything is in `parent`'s space (the map's).

import * as THREE from 'three';
import { createFlashes } from '../galaxy/fx';
import { GLOW, createBoltDraw, createFires, createGlows, createMarkers, createShield, glowAt } from './battleFx';
import { createProps } from './battleProps';
import { createDebris } from './battleDebris';
import { createDamage } from './battleDamage';
import { titleOf } from './battleObjectives';
import { basisOf, bobOf } from '../../lib/combat/pose';

const NAMES = { shieldgen: 'Shield generator', bridge: 'Bridge', reactor: 'Reactor' };
// a runner, as its marker names it (and its number in the battle)
const RUNNERS = { transport: 'transport', corvette: 'corvette', gozanti: 'Gozanti', nubian: 'Nubian', shuttle: 'shuttle' };
const METRES = 40; // a map unit, in metres (an X-wing's about a third of a unit; the galaxy's is 53)
const far = (a, b, metres = METRES) => {
  const m = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * metres;
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`;
};
const ATTACK = '#ffb347';
const DEFEND = '#7cc8ff';
const clockOf = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createBattleScene(parent, { models, small = false, reduced = false, metres = METRES } = {}) {
  const flashes = createFlashes(parent, { count: small ? 40 : 96 });
  const bolts = createBoltDraw(parent, { count: 320 });
  const glows = createGlows(parent, { count: 160 });
  const shield = createShield(parent);
  const markers = createMarkers(parent);
  const fires = createFires(parent);
  const props = createProps(parent);
  const debris = createDebris(parent, { count: small ? 80 : 160 });
  const damage = createDamage(parent, { fires, flashes, debris, models });
  const slots = new Map(); // a ship (battle.js's fighter or capital) → its slot
  const halves = []; // the broken flagship's two halves
  let battle = null;
  let war = null;
  let chain = 0; // seconds to the next explosion down a dying ship
  let seenRunners = 0; // the battle's runners given slots, so far
  let seenFighters = 0; // and its fighters (a bomber wave's come later)
  const basis = new THREE.Matrix4();
  const vx = new THREE.Vector3();
  const vy = new THREE.Vector3();
  const vz = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const cutN = new THREE.Vector3(); // (the draw's own, for a half's cut)
  const cutP = new THREE.Vector3();

  // a slot turned to fly along `fwd`, its top toward `up`, banked by `bank`
  // (combat/pose.js's axes: the hull tests turn a ship the same way)
  const orient = (holder, fwd, up, bank = 0) => {
    const b = basisOf(fwd, up, bank);
    vx.set(b[0], b[1], b[2]);
    vy.set(b[3], b[4], b[5]);
    vz.set(b[6], b[7], b[8]);
    basis.makeBasis(vx, vy, vz);
    holder.quaternion.setFromRotationMatrix(basis);
  };

  const slotFor = (ship, kind, size, opts) => {
    let s = slots.get(ship);
    if (!s) {
      s = models.slot(kind, size, opts);
      parent.add(s.holder);
      slots.set(ship, s);
    }
    return s;
  };

  // a side's shots and engines at the battle's brightness (battleFx's GLOW,
  // the same on every side), worked out once a side
  const hot = new WeakMap();
  const hotOf = (side) => {
    let h = hot.get(side);
    if (!h) {
      const [r, g, b] = side.laser;
      h = {
        laser: glowAt(side.laser, GLOW.laser),
        turbo: glowAt(side.turbo, GLOW.turbo),
        flak: glowAt([r * 0.8 + 1.2, g * 0.6 + 0.8, b * 0.4 + 0.2], GLOW.flak),
        engine: glowAt([r * 0.35 + 0.5, g * 0.35 + 0.35, b * 0.35 + 0.25], GLOW.engine),
      };
      hot.set(side, h);
    }
    return h;
  };
  const colourOf = (b) => {
    const h = hotOf(war.sides[b.team]);
    return b.kind === 'turbo' ? h.turbo : b.kind === 'flak' ? h.flak : h.laser;
  };

  // a random point on a capital's hull (one of its spheres' surfaces)
  const onHull = (cap, out) => {
    const sp = cap.spheres[Math.floor(Math.random() * cap.spheres.length)];
    tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    return out.set(sp.c.x + tmp.x * sp.r, sp.c.y + tmp.y * sp.r * 0.6, sp.c.z + tmp.z * sp.r);
  };

  // the flagship broken in two: its model copied twice, each cut by a plane
  // through the middle and drifting off its own way
  const breakUp = (cap, slot) => {
    const fwd = new THREE.Vector3(cap.fwd.x, cap.fwd.y, cap.fwd.z);
    for (const sign of [1, -1]) {
      const g = slot.holder.clone(true);
      const plane = new THREE.Plane();
      const owned = [];
      g.traverse((o) => {
        if (!o.isMesh) return;
        const swap = (m) => {
          const n = m.clone();
          n.clippingPlanes = [plane];
          n.side = THREE.DoubleSide; // (the inside shows through the cut)
          owned.push(n);
          return n;
        };
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
      });
      parent.add(g);
      const axis = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const h = { g, plane, sign, owned, vel: fwd.clone().multiplyScalar(0.5 * sign).add(new THREE.Vector3(0, -0.12 * sign, 0)), axis, spin: 0.035 * sign, cut: new THREE.Vector3(cap.pos.x, cap.pos.y, cap.pos.z), size: cap.size };
      // the plane in the world as it's drawn, through the half's own cut
      // (kept in the map), keeping its own side
      const placed = () => {
        cutN.set(0, 0, 1).transformDirection(g.matrixWorld).multiplyScalar(sign);
        plane.setFromNormalAndCoplanarPoint(cutN, parent.localToWorld(cutP.copy(h.cut)));
      };
      g.traverse((o) => {
        if (o.isMesh) o.onBeforeRender = placed;
      });
      halves.push(h);
    }
    slot.holder.visible = false;
    // fire along the break
    for (let i = 0; i < 5; i++) fires.add({ x: cap.pos.x + (Math.random() - 0.5) * cap.size * 0.2, y: cap.pos.y + (Math.random() - 0.5) * cap.size * 0.05, z: cap.pos.z + (Math.random() - 0.5) * cap.size * 0.2 }, cap.size * 0.05);
    flashes.at(pt.set(cap.pos.x, cap.pos.y, cap.pos.z), { size: Math.min(cap.size * 0.4, 20), life: 2.6, color: [2.8, 1.4, 0.5] });
  };
  const moveHalves = (dt) => {
    for (const h of halves) {
      h.g.position.addScaledVector(h.vel, dt);
      h.g.rotateOnWorldAxis(h.axis, h.spin * dt);
      h.cut.addScaledVector(h.vel, dt); // (its plane's set as it's drawn)
    }
  };

  // an objective down that's a piece of a ship: torn off it (battleDamage.js)
  const shotOff = (e) => {
    for (const cap of battle.capitals) {
      const slot = slots.get(cap);
      if (!slot) continue;
      const sub = cap.subs.find((x) => x.key === e.sub || x.id === e.sub);
      if (sub) {
        damage.sub(cap, slot, sub.id, sub.pos, sub.r);
        return true;
      }
      const i = cap.turrets.findIndex((t) => t.key === e.sub);
      if (i >= 0) {
        damage.battery(cap, slot, i, cap.turrets[i].at);
        return true;
      }
    }
    return false;
  };
  const onEvent = (e) => {
    if (e.type === 'down') {
      flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: 1.5, life: 0.9 });
      damage.burst(e.at, 0.45, 7);
    } else if (e.type === 'turret') {
      flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: 2.2, life: 1, color: [2.8, 1.5, 0.5] });
      const cap = battle.capitals.find((c) => c.id === e.cap);
      const slot = cap && slots.get(cap);
      const i = cap ? cap.turrets.findIndex((t) => t.num === e.id) : -1;
      if (slot && i >= 0) damage.battery(cap, slot, i, e.at);
      else fires.add(e.at, 0.4);
    } else if (e.type === 'disabled') {
      // an ion cannon's hit: a blue crackle over the ship
      for (let i = 0; i < 4; i++) flashes.at(pt.set(e.at.x + (Math.random() - 0.5) * e.size * 0.6, e.at.y + (Math.random() - 0.2) * e.size * 0.15, e.at.z + (Math.random() - 0.5) * e.size * 0.6), { size: e.size * 0.18, life: 1.2, color: [0.6, 1.4, 3.4] });
    } else if (e.type === 'escaped') flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: 6, life: 0.7, color: [1.2, 1.8, 3.2] });
    else if (e.type === 'runner') {
      flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: 5, life: 1.4, bright: 1.2 });
      const r = battle.runners.find((o) => o.id === e.id);
      const slot = r && slots.get(r);
      if (slot) slot.holder.visible = false;
    }
    // (a wave out of a carrier's hangar comes out of the ship: no flash; one
    // put up in the open, a respawn or a stage's wave, a small white-blue pop)
    else if (e.type === 'arrive') {
      if (!e.hangar) flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: 0.35, life: 0.25, color: [1.4, 1.6, 2.0] });
    } else if (e.type === 'impact') {
      flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: e.size * (e.shield ? 0.8 : 1.2), life: e.shield ? 0.5 : 0.8, color: e.shield ? [0.5, 1.2, 2.6] : [2.6, 1.3, 0.4] });
      if (e.shield) shield.hit(e.at);
      else if (e.size >= 1) {
        // (a heavy hit on a capital's hull: scorched, burning a while)
        const cap = battle.capitals.find((c) => c.alive && e.size < c.size * 0.2 && (c.pos.x - e.at.x) ** 2 + (c.pos.y - e.at.y) ** 2 + (c.pos.z - e.at.z) ** 2 < (c.size * 0.6) ** 2);
        const slot = cap && slots.get(cap);
        if (slot?.holder.visible) damage.hit(cap, slot, e.at, e.size);
      }
    } else if (e.type === 'shield') shield.drop();
    else if (e.type === 'sub') {
      flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: 6, life: 1.6, bright: 1.3 });
      // (the piece of the ship it was, torn off it: a subsystem, or a battery
      // the plan made an objective; else, out in the open, a fire where it was)
      if (!shotOff(e)) fires.add(e.at, 1.2);
    } else if (e.type === 'jumped') {
      // gone to hyperspace: a white-blue streak of light where it was (none for one gone before you came)
      const cap = battle.capitals.find((c) => c.id === e.id);
      const slot = cap && slots.get(cap);
      if (slot) slot.holder.visible = false;
      if (!e.late) {
        flashes.at(pt.set(e.at.x, e.at.y, e.at.z), { size: Math.min(e.size * 0.5, 20), life: 0.6, color: [1.6, 2.2, 3.6] });
        if (cap) flashes.at(pt.set(e.at.x + cap.fwd.x * e.size * 0.6, e.at.y + cap.fwd.y * e.size * 0.6, e.at.z + cap.fwd.z * e.size * 0.6), { size: e.size * 0.25, life: 0.8, color: [1.2, 1.8, 3.4] });
      }
    } else if (e.type === 'capital') {
      const cap = battle.capitals.find((c) => c.id === e.id);
      const slot = cap && slots.get(cap);
      if (!cap || !slot) return;
      if (damage.breakUp(cap, slot)) return;
      if (cap.role === 'flagship' && cap.team === battle.defender) breakUp(cap, slot);
      else {
        flashes.at(pt.set(cap.pos.x, cap.pos.y, cap.pos.z), { size: Math.min(cap.size * 0.45, 24), life: 2 });
        slot.holder.visible = false;
      }
    }
  };

  return {
    show(b, w) {
      this.hide();
      battle = b;
      war = w;
      models.want([...new Set([...b.capitals.map((c) => c.kind), ...b.fighters.map((f) => f.kind)])]);
      for (const cap of b.capitals) {
        // (the ship the objectives are on drawn as its cut: its parts to shoot off, capitalParts.js)
        const s = slotFor(cap, cap.kind, cap.size, cap.objective ? { parts: true } : undefined);
        s.holder.position.set(cap.pos.x, cap.pos.y, cap.pos.z);
        orient(s.holder, cap.fwd, cap.up);
      }
      for (const f of b.fighters) slotFor(f, f.kind, f.size);
      seenFighters = b.fighters.length;
      seenRunners = 0;
      // (the ship the objectives are on: the defender's flagship, or an
      // interdiction's Interdictor; shielded while its shield's up, which
      // with a plan is while a stage that shields it stands)
      const obj = b.capitals.find((c) => c.objective);
      if (obj && (b.shieldUp ?? b.phase === 1)) shield.show(obj, null);
      props.show(b.objectives ?? []);
    },

    hide() {
      for (const s of slots.values()) models.drop(s);
      slots.clear();
      for (const h of halves) {
        h.g.removeFromParent();
        for (const m of h.owned) m.dispose();
      }
      halves.length = 0;
      shield.hide();
      markers.hide();
      props.hide();
      fires.clear();
      debris.clear();
      damage.clear();
      bolts.sync([], colourOf);
      glows.begin();
      glows.end();
      battle = null;
    },

    get halves() {
      return halves.length;
    },
    // a ship hidden or shown (the set pieces': the Executor gone into the Death Star)
    setVisible(ship, on) {
      const s = slots.get(ship);
      if (s) s.holder.visible = on;
    },
    // the set pieces' own (galaxy/warpieces/): a burst of light, and something left burning
    flash(at, opts) {
      flashes.at(pt.set(at.x, at.y, at.z), opts);
    },
    burn(at, size) {
      fires.add(at, size);
    },

    // events: what battle.update said this frame; youTeam: the side you fly
    // for (null: not joined yet)
    update(dt, t, camera, camLocal, events = [], youTeam = null, extra = null) {
      // (the capitals' bob is drawn by t: the hull tests read the same, battle.js's capitalPose)
      if (battle?.drawn) {
        battle.drawn.t = t;
        battle.drawn.reduced = reduced;
      }
      if (!battle) return false;
      // runners and fighters added since (the set pieces add runners as the battle goes, a plan its bomber waves)
      while (seenRunners < battle.runners.length) {
        const r = battle.runners[seenRunners++];
        slotFor(r, r.kind, r.size);
      }
      while (seenFighters < battle.fighters.length) {
        const f = battle.fighters[seenFighters++];
        slotFor(f, f.kind, f.size);
      }
      for (const e of events) onEvent(e);
      // the capital ships (riding a little at anchor), and a dying one's explosions
      chain -= dt;
      for (const cap of battle.capitals) {
        const s = slots.get(cap);
        if (!s || !s.holder.visible || cap.gone || cap.jumped) continue;
        const bob = bobOf(cap, t, reduced);
        s.holder.position.set(cap.pos.x, cap.pos.y + bob, cap.pos.z);
        if (cap.moved) orient(s.holder, cap.fwd, cap.up); // (turned by a set piece, the Scarif ram, the Executor's dive, the fleet's push, or listing with its bridge gone)
        if (cap.dying > 0 && chain <= 0) flashes.at(onHull(cap, pt), { size: 1.5 + Math.random() * cap.size * 0.08, life: 0.9 + Math.random() * 0.6 });
        if (cap.tracked) damage.worn(cap, s);
      }
      if (chain <= 0) chain = 0.12;
      // the fighters, and their engines (where the battle draws them: between
      // its last two 1/30 s steps, `seen`, turned as far, `look`)
      glows.begin();
      for (const f of battle.fighters) {
        const s = slots.get(f);
        if (!s) continue;
        s.holder.visible = f.alive;
        if (!f.alive) continue;
        const p = f.seen ?? f.pos;
        const nose = f.look ?? f.fwd;
        s.holder.position.set(p.x, p.y, p.z);
        orient(s.holder, nose, { x: 0, y: 1, z: 0 }, f.lookBank ?? f.bank);
        glows.add({ x: p.x - nose.x * f.size * 0.55, y: p.y - nose.y * f.size * 0.55, z: p.z - nose.z * f.size * 0.55 }, hotOf(war.sides[f.team]).engine, f.size * 0.4);
      }
      for (const r of battle.runners) {
        const s = slots.get(r);
        if (!s) continue;
        s.holder.visible = r.alive;
        if (!r.alive) continue;
        const p = r.seen ?? r.pos;
        const nose = r.look ?? r.fwd;
        s.holder.position.set(p.x, p.y, p.z);
        orient(s.holder, nose, { x: 0, y: 1, z: 0 });
        glows.add({ x: p.x - nose.x * r.size * 0.5, y: p.y - nose.y * r.size * 0.5, z: p.z - nose.z * r.size * 0.5 }, [1.6, 2.2, 3.4], r.size * 0.35);
      }
      // the shrapnel's hot sparks, and the pieces flung off
      debris.update(dt);
      damage.update(dt);
      debris.sparks((p, c, size) => glows.add(p, c, size));
      // (a glow's size in map units: the canvas's height over the view's height a unit off)
      const high = typeof window !== 'undefined' ? window.innerHeight : 800;
      glows.end(camera?.isPerspectiveCamera ? high / (2 * Math.tan((camera.fov * Math.PI) / 360)) : 600);
      bolts.sync(battle.bolts, colourOf, camLocal, battle.behind !== undefined ? -battle.behind : (battle.ahead ?? 0));
      flashes.update(dt, camera);
      shield.update(dt, t);
      fires.update(dt, t);
      props.update(dt, t, battle, youTeam);
      moveHalves(dt);
      // the objectives of the phase, marked (to destroy, if you attack; to
      // hold, if you defend), the attacker's flagship for a defender, and the runners
      const list = [];
      if (youTeam !== null && !battle.over) {
        const obj = battle.capitals.find((c) => c.objective);
        const attack = youTeam === battle.attacker;
        let n = 0;
        if (battle.objectives) {
          // a plan's: the stage that's on, in the plan's words (or, behind its gate, what's next and when)
          for (const o of battle.objectives) {
            if (!o.alive || o.hidden || o.phase !== battle.phase) continue;
            const open = battle.stageOpen !== false;
            if (open && o.after && battle.isOpen && !battle.isOpen(o)) continue; // (the dock, till the engines it waits on are down)
            const title = open ? titleOf(o, attack) : `Next: ${o.name}`;
            const sub = open ? far(o.pos, camLocal, metres) : `opens in ${clockOf(battle.opensIn ?? 0)} · ${far(o.pos, camLocal, metres)}`;
            list.push({ key: o.key, pos: o.pos, title, sub, hp: o.hp / o.hpMax, colour: attack ? ATTACK : DEFEND, under: n++ % 2 === 1 });
          }
        } else
          for (const sub of obj?.subs ?? []) {
            if (!sub.alive || sub.phase !== battle.phase) continue;
            // (the two generators sit close: the second's card hangs under its point, not over it)
            list.push({ key: sub.id, pos: sub.pos, title: `${attack ? 'Destroy' : 'Defend'}: ${NAMES[sub.kind]}`, sub: far(sub.pos, camLocal, metres), hp: sub.hp / sub.hpMax, colour: attack ? ATTACK : DEFEND, under: n++ % 2 === 1 });
          }
        if (!attack) {
          const theirs = battle.capitals.find((c) => c.team === battle.attacker && c.role === 'flagship' && c.alive);
          if (theirs) list.push({ key: 'their-flag', pos: { x: theirs.pos.x, y: theirs.pos.y + theirs.size * 0.15, z: theirs.pos.z }, title: 'Destroy: their flagship', sub: far(theirs.pos, camLocal, metres), hp: theirs.hull / theirs.hullMax, colour: ATTACK });
        }
        // the runners for the jump, every battle's (an evacuation's, a
        // blockade's, the set pieces'), where they're drawn: yours to cover,
        // theirs to stop
        battle.runners.forEach((r, i) => {
          if (!r.alive) return;
          const ours = r.team === youTeam;
          const p = r.seen ?? r.pos;
          list.push({ key: `runner-${r.id}`, pos: p, title: `${ours ? 'Protect' : 'Stop'}: ${RUNNERS[r.kind] ?? r.kind} ${(r.slot ?? i) + 1}`, sub: far(p, camLocal, metres), hp: r.hp / r.hpMax, colour: ours ? DEFEND : ATTACK });
        });
      }
      if (extra) for (const m of extra) list.push({ ...m, sub: m.sub ?? far(m.pos, camLocal, metres) });
      markers.sync(list, t);
      models.update?.(t);
      return true;
    },

    // the group a capital ship is drawn in (to put a hit's mark on: lib/three/fx/hullScars.js), by its id
    holderOf(id) {
      const cap = battle?.capitals.find((c) => c.id === id);
      const s = cap && slots.get(cap);
      return s?.holder.visible ? s.holder : null;
    },
    dispose() {
      this.hide();
      flashes.dispose();
      bolts.dispose();
      glows.dispose();
      shield.dispose();
      markers.dispose();
      fires.dispose();
      props.dispose();
      debris.dispose();
    },
  };
}
