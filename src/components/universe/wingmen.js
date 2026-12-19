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
import { createFleet } from './glbFleet';
import { createWing } from './wingRules';
import { fallShape } from './wellFall';
import { alliesOf } from './sides';

const BOLT = { length: 0.34, radius: 0.01 };
const COLOUR = Object.fromEntries(Object.entries(alliesOf(null)).map(([k, a]) => [k, a.colour ?? [5.5, 0.6, 0.5]]));

export function createWingmen(parent, { fleet = createFleet(), solids = [], wells = null } = {}) {
  const wing = createWing({ solids, wells });
  const pool = {}; // kind → models not in use
  const shown = new Map(); // a wingman → its model
  const boltGeo = boltGeometry(BOLT.radius, BOLT.length); // (lib/three/bolts: a hot core in its own glow)
  const boltMats = Object.fromEntries(Object.entries(COLOUR).map(([k, c]) => [k, boltMaterials(new THREE.Color(...c))]));
  const beams = wing.bolts.map(() => {
    const m = new THREE.Mesh(boltGeo, boltMats.xwing);
    m.visible = false;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  });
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
    parent.add(model.group);
    return model;
  };
  const give = (w) => {
    const model = shown.get(w);
    if (!model) return;
    model.group.removeFromParent();
    (pool[w.kind] ??= []).push(model);
    shown.delete(w);
  };

  return {
    // a wing of `n` of `kind` (one of the side's allies) up from behind `ship`
    join(kind, ship, n = 2) {
      fleet.want?.([kind]);
      kindNow = kind;
      wing.join(kind, ship, n);
    },

    // (`draw` false: the rules stepped, the models left, as hunters.js's)
    update(dt, t, ship, targets, opts, draw = true) {
      const r = wing.update(dt, ship, targets, opts);
      if (!draw) return r;
      parent.updateWorldMatrix(true, false); // (lookAt is in the world, and the map turns: the map's points are carried into it)
      for (const w of shown.keys()) if (!wing.live.includes(w)) give(w); // (a Map can lose the entry it's on)
      for (const w of wing.live) {
        let model = shown.get(w);
        // one flying its built stand-in takes the model the moment it's here
        // (an escort's stay is short: it would otherwise be built all through)
        if (model && !model.model && fleet.loaded(w.kind)) {
          model.group.removeFromParent();
          model.dispose();
          model = null;
        }
        if (!model) {
          model = take(w.kind);
          shown.set(w, model);
        }
        const g = model.group;
        g.position.set(w.pos.x, w.pos.y, w.pos.z);
        const { x, y, z } = w.vel;
        if (x * x + y * y + z * z > 1e-6) g.lookAt(parent.localToWorld(look.set(w.pos.x + x, w.pos.y + y, w.pos.z + z)));
        g.rotateZ(-w.bank);
        g.scale.setScalar(w.type.size * model.fit);
        // (falling into a black hole: drawn out along its nose, and smaller as it fades at the horizon, wellFall.js)
        const fall = fallShape(w.falling);
        if (fall) g.scale.multiplyScalar(fall.shrink).multiply(look.set(1, 1, fall.stretch));
        model.update(t);
      }
      for (let i = 0; i < wing.bolts.length; i++) {
        const b = wing.bolts[i];
        const m = beams[i];
        if (b.on && !m.visible) shooter.set(b, kindNow);
        m.visible = b.on;
        if (!b.on) continue;
        m.material = boltMats[shooter.get(b)] ?? boltMats.xwing;
        m.position.set(b.x, b.y, b.z);
        m.lookAt(parent.localToWorld(look.set(b.x + b.vx, b.y + b.vy, b.z + b.vz)));
      }
      return r;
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
      wing.clear();
      for (const m of beams) m.visible = false;
    },

    dispose() {
      this.clear();
      for (const list of Object.values(pool)) for (const m of list) m.dispose();
      boltGeo.dispose();
      for (const m of Object.values(boltMats).flat()) m.dispose();
      for (const m of beams) m.removeFromParent();
    },
  };
}
