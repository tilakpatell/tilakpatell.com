// The named characters, drawn: each one's ship from the fleet (the same
// built models and loaded ones the traffic and the hunters fly), turned the
// way it's going and banked into its turns, and its shots as short bright
// tracers from it to whatever it fired at. What each does is npcRules.js's
// (plain rules, tested); who they are is npcs/index.js's. The scene voices
// their events and puts their hits where they land. A visitor already at work
// resolves on its course. A ship sent to meet you drops out of
// hyperspace where it comes in, long, behind its place and flashing, and one
// that leaves goes the same way, out ahead along its way in a flash
// (./arrive.js), never there or gone between two frames; one shot down is
// the scene's to blow up.
//
// createNpcs(parent, { fleet, rand, memory, hulls }) → { add(npc, at, { established, route }?) → id | null,
//   update(dt, t, world) → events (npcRules.js's), hit(from, to, damage) →
//   { id, kind, at (a Vector3), size, down, normal? } | null (with `hulls`,
//   hitHulls.js's, a shot lands on the ship's own plating or a hair off it:
//   `at` is there, `normal` the way it faces), targets, live, count,
//   clear(), dispose(), bodies (shipHits.js's) }
// Everything is in `parent`'s space (the map's).

import * as THREE from 'three';
import { fadeIn, hyperIn, hyperOut } from './arrive';
import { createJumpFlashes } from './arriveFx';
import { createFleet } from './glbFleet';
import { createBrains } from './npcRules';
import { sweptHit } from './targeting';
import { grazeRadius } from '../../lib/combat/contact';
import { grazeHit } from '../../lib/combat/hulls';
import { drawnPose } from '../../lib/three/drawnHull';

const TRACER = { speed: 60, length: 0.4 }; // map units a second; how long one's drawn
const FLASH = 2.2; // (a jump's flash, how many of the ship's sizes across at its brightest: ./arriveFx.js)

export function createNpcs(parent, { fleet = createFleet(), rand = Math.random, memory = {}, hulls = null } = {}) {
  const brains = createBrains({ rand, memory }); // (memory: what each character remembers of you, kept by the scene for the visit)
  const views = new Map(); // id → { model, prev, bank }
  const look = new THREE.Vector3();
  const POSE = drawnPose(parent, 1); // (scratch: a ship's pose as it is drawn, for its hull)
  const tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, TRACER.length, 5).rotateX(Math.PI / 2);
  const flashes = createJumpFlashes(parent, { most: 4 });
  const pose = { k: 1, width: 1, length: 1, back: 0, ahead: 0, flash: 0, gone: false }; // (hyperIn's and hyperOut's, filled in place)
  const way = new THREE.Vector3();
  const mats = new Map(); // colour → material
  const matFor = (rgb) => {
    const key = rgb.join(',');
    if (!mats.has(key)) mats.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    return mats.get(key);
  };
  const tracers = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(tracerGeo, matFor([5, 5, 5]));
    m.visible = false;
    m.frustumCulled = false;
    m.userData = { from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, len: 1 };
    parent.add(m);
    return m;
  });
  // one hit by its number, worth `damage`: brains.hit's answer, `at` a Vector3
  // (one shot down is blown up where it is, never jumped out)
  const hitOne = (n, damage) => {
    const r = brains.hit(n, damage);
    if (r?.down) {
      const v = views.get(n);
      if (v) v.downed = true;
    }
    return r && { ...r, at: new THREE.Vector3(r.at.x, r.at.y, r.at.z) };
  };
  const drop = (id) => {
    const v = views.get(id);
    if (!v) return;
    v.model.group.removeFromParent();
    v.model.dispose();
    views.delete(id);
  };
  // a ship as its jump has it now: drawn `width` across and `length` along its
  // way, `shift` of its lengths along it (back in, ahead out), and its flash
  const drawJump = (v, at, size, shift, flash) => {
    const g = v.model.group;
    const base = size * v.model.fit;
    g.position.set(at.x, at.y, at.z);
    if (shift && v.way) g.position.addScaledVector(way.copy(v.way), shift * size);
    g.scale.set(base * pose.width, base * pose.width, base * pose.length);
    flashes.show(v, g.position, size * FLASH, flash);
  };

  const modelPending = (m) => Boolean(m?.waiting || m?.group?.children?.[0]?.userData?.preparing);
  return {
    // a character comes in at `at` ({ x, y, z }); its number, or null
    add(npc, at, options = {}) {
      const id = brains.add(npc, at, options);
      if (id === null) return null;
      fleet.want([npc.ship]);
      hulls?.want([npc.ship]);
      // (a delegated one, a wingman or a bounty hunter, is the wing's or the hunt's to draw)
      if (npc.brain !== 'wingman' && npc.brain !== 'bounty') {
        const model = fleet.make(npc.ship);
        model.fit ??= 1 / Math.max(model.size?.x ?? 1, model.size?.y ?? 1, model.size?.z ?? 1);
        model.group.position.set(at.x, at.y, at.z);
        model.group.visible = false;
        parent.add(model.group);
        // (age: seconds since it dropped out of hyperspace; way: the way it's going, once it is)
        views.set(id, { model, prev: { ...at }, bank: 0, npc, established: options.established, hasRoute: Boolean(options.route), checkedView: false, age: 0, way: null, speed: 0, leave: -1, downed: false, last: { ...at } });
      }
      return id;
    },

    update(dt, t, world) {
      for (const me of brains.live) {
        const v = views.get(me.n);
        if (v) {
          v.prev.x = me.pos.x;
          v.prev.y = me.pos.y;
          v.prev.z = me.pos.z;
        }
      }
      const { events } = brains.update(dt, world);
      parent.updateWorldMatrix(true, false);
      const alive = new Set(brains.live.map((m) => m.n));
      // one that's gone: shot down, gone at once (the scene's blast is there); else it jumps out
      for (const [id, v] of [...views]) {
        if (alive.has(id)) continue;
        if (v.downed) {
          drop(id);
          continue;
        }
        // (one that never moved jumps out the way it faces)
        if (!v.way) v.way = new THREE.Vector3(0, 0, 1).applyQuaternion(v.model.group.quaternion);
        if (v.leave < 0) v.leave = 0;
        v.leave += dt;
        hyperOut(v.leave, pose);
        if (pose.gone) {
          drop(id);
          continue;
        }
        // (on along its way at the pace it had, as it goes)
        v.last.x += v.way.x * v.speed * dt;
        v.last.y += v.way.y * v.speed * dt;
        v.last.z += v.way.z * v.speed * dt;
        drawJump(v, v.last, v.npc.size ?? 0.4, pose.ahead, pose.flash);
        v.model.update(t);
      }
      for (const me of brains.live) {
        const v = views.get(me.n);
        if (!v) continue;
        if (!v.model.model && fleet.loaded(v.npc.ship)) {
          v.model.group.removeFromParent();
          v.model.dispose();
          const model = fleet.make(v.npc.ship);
          model.fit ??= 1 / Math.max(model.size?.x ?? 1, model.size?.y ?? 1, model.size?.z ?? 1);
          model.group.position.set(me.pos.x, me.pos.y, me.pos.z);
          model.group.visible = false;
          parent.add(model.group);
          v.model = model;
          v.age = 0;
          v.checkedView = false;
        }
        const g = v.model.group;
        const pending = modelPending(v.model);
        g.position.set(me.pos.x, me.pos.y, me.pos.z);
        v.last.x = me.pos.x;
        v.last.y = me.pos.y;
        v.last.z = me.pos.z;
        const { x, y, z } = me.vel;
        if (x * x + y * y + z * z > 0.04) {
          const sp = Math.sqrt(x * x + y * y + z * z);
          v.way = (v.way ?? new THREE.Vector3()).set(x / sp, y / sp, z / sp);
          v.speed = sp;
          // (banked into the turn: how fast the way it's going swings round)
          const yaw = Math.atan2(x, z);
          const turn = v.yaw === undefined ? 0 : Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw)) / Math.max(dt, 1e-3);
          v.yaw = yaw;
          v.bank += (Math.max(-1, Math.min(1, turn * 0.4)) - v.bank) * Math.min(1, dt * 3);
          g.lookAt(parent.localToWorld(look.set(me.pos.x + x, me.pos.y + y, me.pos.z + z)));
          g.rotateZ(-v.bank);
        }
        if (pending) {
          g.scale.setScalar(0);
          g.visible = false;
          v.model.update(t);
          continue;
        }
        if (!v.checkedView) {
          v.checkedView = true;
          if (v.established && v.hasRoute && world?.you) {
            const dist = Math.hypot(me.pos.x - world.you.x, me.pos.y - world.you.y, me.pos.z - world.you.z);
            if (dist <= 120) {
              v.established = false;
              v.age = 0;
            }
          }
        }
        // (out of hyperspace: long and behind its place, flashing, then as it is)
        g.visible = true;
        v.age += dt;
        if (v.established) {
          g.scale.setScalar((v.npc.size ?? 0.4) * v.model.fit * fadeIn(v.age, 2.5));
        } else {
          hyperIn(v.age, pose);
          drawJump(v, me.pos, v.npc.size ?? 0.4, -pose.back, pose.flash);
        }
        v.model.update(t);
      }
      flashes.sweep();
      // the shots, as tracers flying from the shooter to what it fired at
      for (const e of events) {
        if (e.type !== 'shot') continue;
        const m = tracers.find((o) => !o.visible) ?? tracers[0];
        const npc = views.get(e.n)?.npc;
        m.material = matFor(npc?.bolt ?? [5, 5, 5]);
        m.userData.from.set(e.from.x, e.from.y, e.from.z);
        m.userData.to.set(e.to.x, e.to.y, e.to.z);
        // (one that misses goes on past, a little wide)
        // (one at you is aimed where its bolt goes already: npcRules.js)
        if (!e.hit && e.at !== 'you') m.userData.to.add(look.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(2.5));
        m.userData.len = Math.max(0.5, m.userData.from.distanceTo(m.userData.to));
        m.userData.t = 0;
        m.visible = true;
      }
      for (const m of tracers) {
        if (!m.visible) continue;
        const d = m.userData;
        d.t += (dt * TRACER.speed) / d.len;
        if (d.t >= 1) {
          m.visible = false;
          continue;
        }
        m.position.lerpVectors(d.from, d.to, d.t);
        m.lookAt(parent.localToWorld(look.copy(d.to)));
      }
      return events;
    },

    // a shot of yours from `from` to `to` this frame: the one it hit, if any
    // (anyone drawn: the guns lock on to enemies alone, but a stray shot
    // hits a friend too, and they remember it)
    hit(from, to, damage = 1) {
      let best = null;
      let on = null; // (where its hull was met, where it has one)
      let first = Infinity;
      for (const me of brains.live) {
        const v = views.get(me.n);
        if (!v || me.delegated) continue;
        const size = me.npc.size ?? 0.4;
        const hull = hulls?.get(me.npc.ship) ?? null;
        let k = sweptHit(from, to, v.prev, me.pos, hull ? Math.max(size * 0.9 + 0.12, hull.radius * size + grazeRadius(size)) : size * 0.9 + 0.12);
        if (k === null) continue;
        let r = null;
        if (hull) {
          // (its hull where it is drawn: on its plating, or a hair off it)
          r = grazeHit(hull, drawnPose(v.model.group, size, POSE, v.prev), from, to, grazeRadius(size));
          if (!r) continue;
          k = r.t;
        }
        if (k < first) {
          first = k;
          best = me;
          on = r;
        }
      }
      if (!best) return null;
      const got = hitOne(best.n, damage);
      return got && on ? { ...got, at: new THREE.Vector3(on.point[0], on.point[1], on.point[2]), normal: new THREE.Vector3(on.normal[0], on.normal[1], on.normal[2]) } : got;
    },
    // the ones drawn here as shipHits.js's bodies: an enemy (or one turned
    // hostile) a foe, a ram on it a shot's hit; anyone else a friend
    get bodies() {
      const out = [];
      for (const me of brains.live) {
        const v = views.get(me.n);
        if (!v || me.delegated) continue;
        const foe = me.npc.role === 'enemy' || me.hostile;
        out.push({ key: `n:${me.n}`, id: me.n, kind: me.npc.ship, at: me.pos, prev: v.prev, vel: me.vel, size: me.npc.size ?? 0.4, side: foe ? 'foe' : 'friend', hit: foe ? (punch) => hitOne(me.n, punch) : () => null });
      }
      return out;
    },
    remove: (id) => {
      brains.remove(id);
      drop(id);
    },

    get targets() {
      return brains.targets;
    },
    get live() {
      return brains.live;
    },
    get count() {
      return brains.live.length;
    },
    clear() {
      for (const me of [...brains.live]) brains.remove(me.n);
      for (const id of [...views.keys()]) drop(id);
      for (const m of tracers) m.visible = false;
    },
    dispose() {
      this.clear();
      for (const m of tracers) m.removeFromParent();
      tracerGeo.dispose();
      flashes.dispose();
      for (const m of mats.values()) m.dispose();
    },
  };
}
