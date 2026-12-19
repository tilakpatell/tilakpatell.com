// Wingmen, drawn: the friends who come to help in a long fight (wingRules.js
// flies them, tested). Each is the traffic's own model of its kind (the
// X-wing, Birdperson, Saul's Cadillac: the side's allies, sides.js;
// glbFleet.js, the same fleet the traffic and the hunters draw from),
// banked into its turns, and its shots are bolts in its own colour (a
// Rebel's red, Birdperson's green, Saul's gold).
//
// createWingmen(parent, { fleet, solids, wells }) → { join(kind, ship, n), update(dt, t,
//   ship, targets, opts, draw) → { hits, events }, active, clear(), dispose(), bodies
//   (shipHits.js's: friends, to bounce off, never hurt) }
// Everything is in `parent`'s space (the map's).

import * as THREE from 'three';
import { boltGeometry, boltMaterials } from '../../lib/three/bolts';
import { knock } from '../../lib/combat/contact';
import { hyperIn, hyperOut } from './arrive';
import { createJumpFlashes } from './arriveFx';
import { createFleet } from './glbFleet';
import { createWing, WING_KINDS } from './wingRules';
import { fallShape } from './wellFall';

const BOLT = { length: 0.34, radius: 0.01 };
const COLOUR = Object.fromEntries(Object.entries(WING_KINDS).map(([k, a]) => [k, a.colour ?? [5.5, 0.6, 0.5]]));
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

export function createWingmen(parent, { fleet = createFleet(), solids = [], wells = null } = {}) {
  const wing = createWing({ solids, wells });
  const pool = {}; // kind → models not in use
  const shown = new Map(); // a wingman → its model
  const jumping = new Map(); // a wingman → seconds since hyperspace arrival started
  const leaving = new Map(); // a wingman → { age, model, kind, pos, way, speed, size }
  const flashes = createJumpFlashes(parent, { most: 6 });
  const pose = { k: 1, width: 1, length: 1, back: 0, ahead: 0, flash: 0, gone: false };
  const way = new THREE.Vector3();
  let undrawn = 0;
  const boltGeo = boltGeometry(BOLT.radius, BOLT.length); // (lib/three/bolts: a hot core in its own glow)
  const boltMats = Object.fromEntries(Object.entries(COLOUR).map(([k, c]) => [k, boltMaterials(new THREE.Color(...c))]));
  const beams = wing.bolts.map(() => {
    const m = new THREE.Mesh(boltGeo, boltMats.xwing);
    m.visible = false;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  });
  const boltLightEntries = wing.bolts.map(() => ({ at: { x: 0, y: 0, z: 0 }, colour: [1, 1, 1] }));
  const shooter = new Map(); // a bolt → the kind that fired it (its colour)
  let kindNow = 'xwing';
  const look = new THREE.Vector3();
  const bodyPool = [];
  const bodiesOut = [];
  const noHit = () => null;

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
  const give = (w) => {
    const model = shown.get(w);
    if (!model) return;
    releaseModel(w.kind, model);
    shown.delete(w);
    jumping.delete(w);
  };
  const startLeave = (w) => {
    const model = shown.get(w);
    if (!model) return;
    shown.delete(w);
    jumping.delete(w);
    if (w.falling) {
      releaseModel(w.kind, model);
      return;
    }
    const sp = Math.hypot(w.vel.x, w.vel.y, w.vel.z);
    const dir = sp > 1e-6 ? new THREE.Vector3(w.vel.x / sp, w.vel.y / sp, w.vel.z / sp) : new THREE.Vector3(0, 0, 1).applyQuaternion(model.group.quaternion);
    leaving.set(w, { age: 0, model, kind: w.kind, pos: { x: w.pos.x, y: w.pos.y, z: w.pos.z }, way: dir, speed: sp, size: w.type.size });
  };

  return {
    // a wing of `n` of `kind` (one of the side's allies) up from behind `ship` (or out of the bay with `opts.fromBay`)
    join(kind, ship, n = 2, opts = undefined) {
      fleet.want?.([kind]);
      kindNow = kind;
      wing.join(kind, ship, n, opts);
    },

    // (`draw` false: the rules stepped, the models left, as hunters.js's)
    update(dt, t, ship, targets, opts, draw = true) {
      const r = wing.update(dt, ship, targets, opts);
      if (!draw) return (undrawn += dt), r;
      const drawnDt = dt + undrawn;
      undrawn = 0;
      parent.updateWorldMatrix(true, false); // (lookAt is in the world, and the map turns: the map's points are carried into it)
      for (const w of [...shown.keys()]) if (!wing.live.includes(w)) startLeave(w);
      for (const [w, lv] of [...leaving]) {
        lv.age += drawnDt;
        hyperOut(lv.age, pose);
        if (pose.gone) {
          releaseModel(lv.kind, lv.model);
          leaving.delete(w);
          continue;
        }
        lv.pos.x += lv.way.x * lv.speed * drawnDt;
        lv.pos.y += lv.way.y * lv.speed * drawnDt;
        lv.pos.z += lv.way.z * lv.speed * drawnDt;
        const g = lv.model.group;
        const base = lv.size * lv.model.fit;
        g.position.set(lv.pos.x, lv.pos.y, lv.pos.z).addScaledVector(way.copy(lv.way), pose.ahead * lv.size);
        g.scale.set(base * pose.width, base * pose.width, base * pose.length);
        g.visible = !modelPending(lv.model);
        if (g.visible && pose.flash > 0.01) flashes.show(lv, g.position, lv.size * 2.2, pose.flash);
        lv.model.update(t);
      }
      for (const w of wing.live) {
        let model = shown.get(w);
        let prevUp = null;
        let prevFwd = null;
        // one flying its built stand-in takes the model the moment it's here
        // (an escort's stay is short: it would otherwise be built all through)
        if (model && !model.model && fleet.loaded(w.kind)) {
          prevUp = model.up;
          prevFwd = model.prevFwd;
          model.group.removeFromParent();
          model.dispose();
          model = null;
          if (!w.fromBay) jumping.set(w, 0);
        }
        if (!model) {
          model = take(w.kind);
          model.up = prevUp;
          model.prevFwd = prevFwd;
          shown.set(w, model);
          if (!w.fromBay) jumping.set(w, 0);
        }
        const g = model.group;
        const pending = modelPending(model);
        g.position.set(w.pos.x, w.pos.y, w.pos.z);
        orientAlong(g, w.vel, w.bank, model);
        const base = w.type.size * model.fit;
        g.scale.setScalar(base);
        // (falling into a black hole: drawn out along its nose, and smaller as it fades at the horizon, wellFall.js)
        const fall = fallShape(w.falling);
        if (fall) g.scale.multiplyScalar(fall.shrink).multiply(look.set(1, 1, fall.stretch));
        if (pending) {
          g.scale.setScalar(0);
          g.visible = false;
        } else if (jumping.has(w)) {
          const age = jumping.get(w) + drawnDt;
          hyperIn(age, pose);
          g.scale.multiply(look.set(pose.width, pose.width, pose.length));
          const { x, y, z } = w.vel;
          const sp = Math.sqrt(x * x + y * y + z * z);
          if (sp > 1e-6) g.position.addScaledVector(way.set(x / sp, y / sp, z / sp), -pose.back * w.type.size);
          g.visible = true;
          flashes.show(w, g.position, w.type.size * 2.2, pose.flash);
          if (pose.k >= 1) jumping.delete(w);
          else jumping.set(w, age);
        } else {
          g.visible = true;
        }
        model.update(t);
      }
      flashes.sweep();
      for (let i = 0; i < wing.bolts.length; i++) {
        const b = wing.bolts[i];
        const m = beams[i];
        const bKind = b.kind ?? kindNow;
        if (b.on && !m.visible) shooter.set(b, bKind);
        m.visible = b.on;
        if (!b.on) continue;
        m.material = boltMats[b.kind ?? shooter.get(b)] ?? boltMats.xwing;
        m.position.set(b.x, b.y, b.z);
        m.lookAt(parent.localToWorld(look.set(b.x + b.vx, b.y + b.vy, b.z + b.vz)));
      }
      return r;
    },

    *bolts() {
      for (let i = 0; i < wing.bolts.length; i++) {
        const b = wing.bolts[i];
        if (!b.on) continue;
        const e = boltLightEntries[i];
        e.at.x = b.x;
        e.at.y = b.y;
        e.at.z = b.z;
        e.colour = COLOUR[b.kind ?? shooter.get(b)] ?? COLOUR.xwing;
        yield e;
      }
    },

    get active() {
      return wing.active;
    },
    get leaving() {
      return wing.leaving;
    },
    // the live wingmen as the rules hold them (to read each frame without a copy: don't keep or change them)
    get ships() {
      return wing.live;
    },
    get bodies() {
      bodiesOut.length = 0;
      for (let i = 0; i < wing.live.length; i++) {
        const w = wing.live[i];
        if (!w.alive) continue;
        let rec = bodyPool[bodiesOut.length];
        if (!rec) {
          rec = { key: '', id: 0, kind: '', at: null, prev: null, vel: null, size: 0, side: 'friend', hit: noHit, push: null, _w: null };
          const slot = rec;
          slot.push = (dv) => knock(slot._w, dv);
          bodyPool.push(rec);
        }
        rec.key = `w:${w.id}`;
        rec.id = w.id;
        rec.kind = w.kind;
        rec.at = w.pos;
        rec.prev = w.prev;
        rec.vel = w.vel;
        rec.size = w.type.size;
        rec._w = w;
        bodiesOut.push(rec);
      }
      return bodiesOut;
    },
    order: (kind, targetId) => wing.order(kind, targetId),
    get tactic() {
      return wing.tactic;
    },
    // for checking from a browser
    get live() {
      return wing.live.map((w) => ({ id: w.id, kind: w.kind, target: w.target, at: [w.pos.x, w.pos.y, w.pos.z].map((v) => +v.toFixed(2)) }));
    },
    get fired() {
      return wing.fired;
    },

    clear() {
      for (const w of [...shown.keys()]) give(w);
      for (const [w, lv] of [...leaving]) {
        releaseModel(lv.kind, lv.model);
        leaving.delete(w);
      }
      flashes.sweep();
      wing.clear();
      for (const m of beams) m.visible = false;
    },

    dispose() {
      this.clear();
      for (const list of Object.values(pool)) for (const m of list) m.dispose();
      boltGeo.dispose();
      for (const m of Object.values(boltMats).flat()) m.dispose();
      for (const m of beams) m.removeFromParent();
      flashes.dispose();
    },
  };
}
