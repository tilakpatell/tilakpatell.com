// The heavy rounds (weapons.js's ordnance line), for any scene that flies
// the universe's ships (the universe map; the galaxy, through
// shared/flying.js): each drawn as what its crew's rack fires (ordnance.js,
// shotLooks.js: a proton torpedo, a concussion missile, a portal grenade, a
// crystal of fulminated mercury), homing on what the guns had locked when it
// went (roundRules.js). The pool is drawn in the scene's world; what a round
// meets is the scene's to say (its targets differ), so `fly` hands each step
// to it.
//
// createRounds(parent, count) → {
//   list,                         the rounds, a group each (its userData: { life, v, punch, damage, heavy, homing, target, age })
//   setColor(hex),                the colour of a round launched with no look (a torpedo)
//   launch(at, dir, speed, { life, punch, damage, homing, targetId, look }) → the round,
//                                 drawn as `look` (shotLooks.js's)
//   fly(dt, hit, expire, find) → bool,  each round on a step, homing on find(its target's id) (homeOn): hit(m, from, to) → true when it's spent (the scene drew
//                                 the bang); expire(m) when its life runs out; true while any's in flight
//   clear(),                      every round put away (hidden, homing on nothing): you're shot down or crashed
//   dispose() }

import * as THREE from 'three';
import { aimAngles } from './targeting';
import { homeOn, nearTarget, steerRound } from './roundRules';
import { createOrdnance } from './ordnance';

export function createRounds(parent, count) {
  const kit = createOrdnance();
  // (one of each, hidden, so the scene's warm-up links their shaders before the first goes)
  const spares = kit.spares();
  parent.add(spares);
  let plain = { form: 'torpedo', colour: '#ffb347', size: 1 };
  const list = Array.from({ length: count }, () => {
    const m = new THREE.Group();
    m.visible = false;
    m.rotation.order = 'YXZ';
    m.userData = { life: 0, v: [0, 0, 0], target: null };
    parent.add(m);
    return m;
  });
  // each round's bodies, by look, and the one it wears
  const worn = new Map(list.map((m) => [m, { bodies: new Map(), body: null }]));
  const dress = (m, look) => {
    const w = worn.get(m);
    const key = `${look.form}|${look.colour}|${look.size ?? 1}`;
    if (!w.bodies.has(key)) {
      const b = kit.body(look);
      m.add(b);
      w.bodies.set(key, b);
    }
    for (const [k, b] of w.bodies) b.visible = k === key;
    w.body = w.bodies.get(key);
  };
  const from = new THREE.Vector3();
  const toNear = new THREE.Vector3();
  const scratch = [0, 0, 0];
  const dir = [0, 0, 0];

  return {
    list,
    setColor(hex) {
      plain = { ...plain, colour: hex };
    },
    launch(at, d, speed, { life, punch, damage, homing, targetId, look }) {
      const m = list.find((x) => !x.visible) ?? list[0];
      dress(m, look ?? plain);
      m.position.copy(at);
      const { heading, pitch } = aimAngles(d);
      m.rotation.set(pitch, heading, 0);
      m.userData = { life, v: [d[0] * speed, d[1] * speed, d[2] * speed], punch, damage, heavy: true, homing, targetId: targetId ?? null, target: null, age: 0 };
      m.visible = true;
      return m;
    },
    fly(dt, hit, expire, find) {
      let any = false;
      kit.step(dt);
      for (const m of list) {
        if (!m.visible) continue;
        const d = m.userData;
        d.life -= dt;
        d.age += dt;
        if (d.life <= 0) {
          expire(m);
          continue;
        }
        any = true;
        if (find) homeOn(d, find);
        steerRound(d, m.position, dt, scratch);
        from.copy(m.position);
        m.position.x += d.v[0] * dt;
        m.position.y += d.v[1] * dt;
        m.position.z += d.v[2] * dt;
        dir[0] = d.v[0];
        dir[1] = d.v[1];
        dir[2] = d.v[2];
        const { heading, pitch } = aimAngles(dir);
        m.rotation.set(pitch, heading, 0);
        kit.animate(worn.get(m).body, dt);
        // (right by its target: straight into its middle; a hunter's `at` is a plain { x, y, z }, copied into a Vector3 for the tests after)
        const to = nearTarget(d, m.position) ? toNear.set(d.target.at.x, d.target.at.y, d.target.at.z) : m.position;
        hit(m, from, to);
      }
      return any;
    },
    clear() {
      for (const m of list) {
        m.visible = false;
        m.userData.target = null;
        m.userData.targetId = null;
      }
    },
    dispose() {
      for (const m of list) parent.remove(m);
      parent.remove(spares);
      kit.dispose();
    },
  };
}
