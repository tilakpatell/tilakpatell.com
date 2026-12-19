// A skirmish, drawn: someone else's fight out ahead of you (skirmish.js
// fights it, tested). The freighter, the hunters on it and its escort are
// the traffic's and the hunters' own models (glbFleet.js, the fleet they all
// draw from); the hunters' lasers are in their faction's colour, the
// escort's bolts in a Rebel's red or Birdperson's green.
//
// createSkirmishes(parent, { fleet, solids, rand, firstId, hulls, graze, zones, spark, wells }) → { start(opts) → bool,
//   update(dt, t, viewer, draw) → events, hit(from, to, damage), targets, active, over,
//   info, clear(), dispose(), bodies (shipHits.js's: its hunters, foes, a
//   ram on one a shot's hit; its escort, friends; its freighter, civil, and
//   no shot of yours hurts it, so neither does a ram) }
// `spark(at, normal, size)`: the scene's flash for a hit one of them took
// from another and lived (skirmish.js's `sparks`: on the hull it landed on).
// Everything is in `parent`'s space (the map's).

import * as THREE from 'three';
import { boltGeometry, boltMaterials } from '../../lib/three/bolts';
import { knock } from '../../lib/combat/contact';
import { hyperIn, hyperOut } from './arrive';
import { createJumpFlashes } from './arriveFx';
import { createFleet } from './glbFleet';
import { FACTIONS, HUNTER_KINDS, LASER, hasTrait } from './hunterRules';
import { CIVIL_SIZE, createSkirmish } from './skirmish';
import { fallShape } from './wellFall';

const BOLT = { xwing: [5.5, 0.6, 0.5], birdperson: [0.7, 5.5, 1.2] };
const modelPending = (m) => Boolean(m?.waiting || m?.group?.children?.[0]?.userData?.preparing);

const fDir = new THREE.Vector3();
const rDir = new THREE.Vector3();
const uDir = new THREE.Vector3();
const bMat = new THREE.Matrix4();
const turnQ = new THREE.Quaternion();
const rollQ = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
function orientAlong(obj, vel, bank, state) {
  const spSq = vel.x * vel.x + vel.y * vel.y + vel.z * vel.z;
  if (spSq <= 1e-6) return;
  fDir.set(vel.x, vel.y, vel.z).multiplyScalar(1 / Math.sqrt(spSq));
  if (!state.up) {
    state.up = new THREE.Vector3(0, 1, 0);
    if (Math.abs(fDir.y) > 0.99) state.up.set(0, 0, 1);
  }
  if (state.prevFwd) {
    const d = Math.max(-1, Math.min(1, state.prevFwd.dot(fDir)));
    if (d < 0.999999 && d > -0.999999) state.up.applyQuaternion(turnQ.setFromUnitVectors(state.prevFwd, fDir));
    else if (d <= -0.999999) state.up.negate();
  }
  state.up.addScaledVector(fDir, -state.up.dot(fDir));
  if (state.up.lengthSq() < 1e-6) {
    state.up.set(Math.abs(fDir.y) < 0.9 ? 0 : 1, Math.abs(fDir.y) < 0.9 ? 1 : 0, 0);
    state.up.addScaledVector(fDir, -state.up.dot(fDir));
  }
  state.up.normalize();
  (state.prevFwd ??= new THREE.Vector3()).copy(fDir);
  rDir.crossVectors(state.up, fDir).normalize();
  uDir.crossVectors(fDir, rDir).normalize();
  obj.quaternion.setFromRotationMatrix(bMat.makeBasis(rDir, uDir, fDir));
  if (bank) obj.quaternion.multiply(rollQ.setFromAxisAngle(Z_AXIS, -bank));
}

export function createSkirmishes(parent, { fleet = createFleet(), solids = [], rand = Math.random, firstId, hulls = null, graze = false, zones = false, spark = null, wells = null } = {}) {
  const sk = createSkirmish({ solids, rand, firstId, hulls, graze, zones, wells }); // (rand: a test's seeded one; firstId: a battle's second fight numbers its own apart)
  const pool = {}; // kind → models not in use
  const shown = new Map(); // a thing (a hunter, a wingman, the freighter) → its model
  const jumping = new Map(); // a thing → seconds since hyperspace arrival started
  const leaving = new Map(); // a thing → { age, model, kind, pos, way, speed, size }
  const lastState = new Map(); // a thing → { pos, vel, size, hp? }
  const flashes = createJumpFlashes(parent, { most: 8 });
  const pose = { k: 1, width: 1, length: 1, back: 0, ahead: 0, flash: 0, gone: false };
  const way = new THREE.Vector3();
  const look = new THREE.Vector3();
  let undrawn = 0;
  const geo = boltGeometry(0.009, LASER.length); // (lib/three/bolts: a hot core in its own glow)
  const additive = (c) => boltMaterials(new THREE.Color(...c));
  const factionMats = Object.fromEntries(Object.entries(FACTIONS).map(([id, f]) => [id, additive(f.laser)]));
  const boltMats = Object.fromEntries(Object.entries(BOLT).map(([k, c]) => [k, additive(c)]));
  const beamsFor = (list) =>
    list.map(() => {
      const m = new THREE.Mesh(geo, factionMats.empire);
      m.visible = false;
      m.frustumCulled = false;
      parent.add(m);
      return m;
    });
  const laserBeams = beamsFor(sk.hunt.lasers);
  const shotBeams = beamsFor(sk.shots);
  const boltBeams = beamsFor(sk.wing.bolts);
  let escortKind = 'xwing';
  let drawn = false; // (something of it was drawn last frame)
  const NONE = [];

  const take = (kind) => {
    if (fleet.loaded(kind) && pool[kind]?.length && !pool[kind][pool[kind].length - 1].model) for (const m of pool[kind].splice(0)) m.dispose();
    const model = pool[kind]?.pop() ?? fleet.make(kind);
    model.fit ??= 1 / Math.max(model.size?.x ?? 1, model.size?.y ?? 1, model.size?.z ?? 1);
    model.up = null;
    model.prevFwd = null;
    model.group.visible = false;
    parent.add(model.group);
    return model;
  };
  const releaseModel = (kind, model) => {
    model.up = null;
    model.prevFwd = null;
    model.group.visible = true;
    model.group.removeFromParent();
    (pool[kind] ??= []).push(model);
  };
  const give = (thing, kind) => {
    const model = shown.get(thing);
    if (!model) return;
    releaseModel(kind, model);
    shown.delete(thing);
    jumping.delete(thing);
    lastState.delete(thing);
  };
  const startLeave = (thing, kind) => {
    const model = shown.get(thing);
    const st = lastState.get(thing);
    shown.delete(thing);
    jumping.delete(thing);
    lastState.delete(thing);
    if (!model || !st) {
      if (model) releaseModel(kind, model);
      return;
    }
    const sp = Math.hypot(st.vel.x, st.vel.y, st.vel.z);
    const dir = sp > 1e-6 ? new THREE.Vector3(st.vel.x / sp, st.vel.y / sp, st.vel.z / sp) : new THREE.Vector3(0, 0, 1).applyQuaternion(model.group.quaternion);
    leaving.set(thing, { age: 0, model, kind, pos: { ...st.pos }, way: dir, speed: sp, size: st.size });
  };
  // a thing's model, where it is, nose along `vel`, banked, at `size`
  const drawThing = (thing, kind, pos, vel, bank, size, t, drawDt) => {
    let model = shown.get(thing);
    let prevUp = null;
    let prevFwd = null;
    if (model && !model.model && fleet.loaded(kind)) {
      prevUp = model.up;
      prevFwd = model.prevFwd;
      model.group.removeFromParent();
      model.dispose();
      model = null;
      jumping.set(thing, 0);
    }
    if (!model) {
      model = take(kind);
      model.up = prevUp;
      model.prevFwd = prevFwd;
      shown.set(thing, model);
      jumping.set(thing, 0);
    }
    const g = model.group;
    const pending = modelPending(model);
    g.position.set(pos.x, pos.y, pos.z);
    orientAlong(g, vel, bank, model);
    g.scale.setScalar(size * model.fit);
    // (falling into a black hole: drawn out along its nose, and smaller as it fades, wellFall.js)
    const fall = fallShape(thing.falling);
    if (fall) g.scale.multiplyScalar(fall.shrink).multiply(look.set(1, 1, fall.stretch));
    if (pending) {
      g.scale.setScalar(0);
      g.visible = false;
    } else if (jumping.has(thing)) {
      const age = jumping.get(thing) + drawDt;
      hyperIn(age, pose);
      g.scale.multiply(look.set(pose.width, pose.width, pose.length));
      const sp = Math.hypot(vel.x, vel.y, vel.z);
      if (sp > 1e-6) g.position.addScaledVector(way.set(vel.x / sp, vel.y / sp, vel.z / sp), -pose.back * size);
      g.visible = true;
      flashes.show(thing, g.position, size * 2.2, pose.flash);
      if (pose.k >= 1) jumping.delete(thing);
      else jumping.set(thing, age);
    } else {
      g.visible = true;
    }
    lastState.set(thing, { pos: { x: pos.x, y: pos.y, z: pos.z }, vel: { x: vel.x, y: vel.y, z: vel.z }, size });
    model.update(t);
  };
  const beam = (m, b, mat) => {
    m.visible = b.on;
    if (!b.on) return;
    m.material = mat;
    m.position.set(b.x, b.y, b.z);
    m.lookAt(parent.localToWorld(look.set(b.x + b.vx, b.y + b.vy, b.z + b.vz)));
  };
  const freighterVel = { x: 0, y: 0, z: 0 };
  const kinds = new Map(); // a thing → the kind its model is (for giving it back)
  const seen = new Set(); // (the things drawn this frame: reused)
  const wasDown = (thing, events) => {
    if (thing.falling) return true;
    if (thing === sk.freighter) return sk.freighter.hp <= 0;
    if (thing.pack) return thing.hp <= 0;
    const st = lastState.get(thing);
    if (!st || !events?.length) return false;
    return events.some((e) => e.type === 'down' && e.side === 'escort' && Math.hypot(e.at.x - st.pos.x, e.at.y - st.pos.y, e.at.z - st.pos.z) < 3);
  };

  const stepLeaving = (t, drawDt) => {
    for (const [thing, lv] of [...leaving]) {
      lv.age += drawDt;
      hyperOut(lv.age, pose);
      if (pose.gone) {
        releaseModel(lv.kind, lv.model);
        leaving.delete(thing);
        continue;
      }
      lv.pos.x += lv.way.x * lv.speed * drawDt;
      lv.pos.y += lv.way.y * lv.speed * drawDt;
      lv.pos.z += lv.way.z * lv.speed * drawDt;
      const g = lv.model.group;
      const base = lv.size * lv.model.fit;
      g.position.set(lv.pos.x, lv.pos.y, lv.pos.z).addScaledVector(way.copy(lv.way), pose.ahead * lv.size);
      g.scale.set(base * pose.width, base * pose.width, base * pose.length);
      g.visible = !modelPending(lv.model);
      if (g.visible && pose.flash > 0.01) flashes.show(lv, g.position, lv.size * 2.2, pose.flash);
      lv.model.update(t);
    }
  };

  const sync = (t, drawDt = 0, events = null, clearing = false) => {
    parent.updateWorldMatrix(true, false); // (lookAt is in the world, and the map turns: the map's points are carried into it)
    const f = sk.freighter;
    seen.clear();
    if (f.on && f.alive) {
      freighterVel.x = -Math.sin(f.heading) * f.speed;
      freighterVel.z = -Math.cos(f.heading) * f.speed;
      drawThing(f, f.kind, f, freighterVel, 0, CIVIL_SIZE[f.kind] ?? 1, t, drawDt);
      kinds.set(f, f.kind);
      seen.add(f);
    }
    for (const h of sk.hunt.live) {
      drawThing(h, h.kind, h.pos, h.vel, h.bank, h.type.size * Math.max(0.001, h.grow), t, drawDt);
      kinds.set(h, h.kind);
      seen.add(h);
    }
    for (const w of sk.wing.live) {
      drawThing(w, w.kind, w.pos, w.vel, w.bank, w.type.size, t, drawDt);
      kinds.set(w, w.kind);
      seen.add(w);
    }
    for (const thing of [...shown.keys()]) {
      if (seen.has(thing)) continue;
      const kind = kinds.get(thing);
      if (clearing || wasDown(thing, events)) give(thing, kind);
      else startLeave(thing, kind);
      kinds.delete(thing);
    }
    if (!clearing) stepLeaving(t, drawDt);
    flashes.sweep();
    const fm = factionMats[f.faction] ?? factionMats.empire;
    for (let i = 0; i < laserBeams.length; i++) beam(laserBeams[i], sk.hunt.lasers[i], factionMats[sk.hunt.lasers[i].faction] ?? fm);
    for (let i = 0; i < shotBeams.length; i++) beam(shotBeams[i], sk.shots[i], factionMats[sk.shots[i].faction] ?? fm);
    for (let i = 0; i < boltBeams.length; i++) beam(boltBeams[i], sk.wing.bolts[i], boltMats[escortKind] ?? boltMats.xwing);
  };

  return {
    // one out ahead (skirmish.js's start: { at, heading, faction, escort, civil })
    start(opts) {
      fleet.want?.([opts.civil, opts.escort, ...(FACTIONS[opts.faction]?.kinds ?? []).map(([k]) => k)].filter(Boolean));
      // (the hunters' hit shapes, as each is drawn: its own kind's, or the kind it flies as)
      // (and the escort's and the freighter's, for where the hunters' shots land on them)
      hulls?.want([...new Set([...(FACTIONS[opts.faction]?.kinds ?? []).flatMap(([k]) => [k, HUNTER_KINDS[k]?.model ?? k]), opts.escort, opts.civil].filter(Boolean))]);
      escortKind = opts.escort ?? 'xwing';
      return sk.start(opts);
    },

    // `viewer`: where you are (the ship), or null
    // (`draw` false: the rules stepped and its hits flashed, the models left, as hunters.js's)
    update(dt, t, viewer = null, draw = true) {
      if (!sk.active) {
        if (shown.size || leaving.size || drawn) {
          if (!draw) return (undrawn += dt), NONE;
          const drawDt = dt + undrawn;
          undrawn = 0;
          sync(t, drawDt);
          for (const m of [...laserBeams, ...shotBeams, ...boltBeams]) m.visible = false;
          drawn = leaving.size > 0;
        }
        return NONE;
      }
      const events = sk.update(dt, viewer);
      if (spark) for (const s of sk.sparks) spark(s.at, s.normal, s.size);
      if (!draw) return (undrawn += dt), events;
      const drawDt = dt + undrawn;
      undrawn = 0;
      sync(t, drawDt, events);
      drawn = true;
      return events;
    },

    hit: (from, to, damage = 1) => sk.hit(from, to, damage),

    get targets() {
      return sk.targets;
    },
    get active() {
      return sk.active;
    },
    get bodies() {
      if (!sk.active) return NONE;
      const out = [];
      for (const h of sk.hunt.live) {
        if (!h.alive || h.pack.gone || h.hidden > 0 || hasTrait(h.type, 'rammer')) continue;
        out.push({ key: `sk:h:${h.id}`, id: h.id, kind: h.kind, at: h.pos, prev: h.prev, vel: h.vel, size: h.type.size, side: 'foe', hit: (punch) => sk.hunt.damage(h.id, punch), push: (dv) => knock(h, dv), shape: () => sk.hunt.shape(h) });
      }
      for (const w of sk.wing.live) if (w.alive) out.push({ key: `sk:w:${w.id}`, id: w.id, kind: w.kind, at: w.pos, prev: w.prev, vel: w.vel, size: w.type.size, side: 'friend', hit: () => null, push: (dv) => knock(w, dv) });
      const f = sk.freighter;
      if (f.on && f.alive) {
        const v = { x: -Math.sin(f.heading) * Math.cos(f.pitch) * f.speed, y: f.vy, z: -Math.cos(f.heading) * Math.cos(f.pitch) * f.speed };
        out.push({ key: 'sk:f', id: 'freighter', kind: f.kind, at: { x: f.x, y: f.y, z: f.z }, vel: v, size: CIVIL_SIZE[f.kind] ?? 0.7, side: 'civil', hit: () => null });
      }
      return out;
    },
    get over() {
      return sk.over;
    },
    // where it is, for the crew and the scene (null when there's none)
    get at() {
      return sk.active ? { x: sk.freighter.x, y: sk.freighter.y, z: sk.freighter.z } : null;
    },
    // for checking from a browser
    get info() {
      const f = sk.freighter;
      return sk.active ? { freighter: f.alive ? { kind: f.kind, hp: f.hp, at: [f.x, f.y, f.z].map((v) => +v.toFixed(1)) } : null, hunters: sk.hunt.live.map((h) => h.kind), escort: sk.wing.live.map((w) => w.kind), over: sk.over } : null;
    },

    clear() {
      sk.clear();
      for (const [thing, lv] of [...leaving]) {
        releaseModel(lv.kind, lv.model);
        leaving.delete(thing);
      }
      sync(0, 0, null, true);
      drawn = false;
    },

    dispose() {
      this.clear();
      for (const list of Object.values(pool)) for (const m of list) m.dispose();
      geo.dispose();
      for (const m of [...Object.values(factionMats), ...Object.values(boltMats)].flat()) m.dispose();
      for (const m of [...laserBeams, ...shotBeams, ...boltBeams]) m.removeFromParent();
      flashes.dispose();
    },
  };
}
