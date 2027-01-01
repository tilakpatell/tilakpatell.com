// The minefield's mines, drawn (minefield.js has the rules): armoured balls
// horned with contact fuses, built from the hull's kit (mineHull.js), one
// instanced draw a material, each with a red light on top that blinks,
// quicker the nearer you are (a second instanced draw, bright enough to
// bloom). Each is a target the guns can lock on to and a bolt can set off;
// a ship that comes close sets one off; one going off sets off its
// neighbours. The scene plays each blast (and takes what reaches the ship
// off its shields).
//
// createMines(parent, { small, tier }) → { lay(ship, rand, solids) → boolean,
//   update(dt, ship) → events, hit(from, to) → { at, size } | null, targets,
//   count, clear(), dispose() }
// Events: { type: 'mine', at, size, damage } (damage: what reached the ship).
// Points are in `parent`'s space. `solids` are what the field keeps clear
// of: the map's, unless it's handed the frame's (a generated planet among them).

import * as THREE from 'three';
import { MINE, chainFrom, layMines, mineBlast, mineHit, minefieldLane } from './minefield';
import { SOLIDS } from './ship';
import { GRIME, hullGeometry, hullMaterialsNow } from '../../lib/three/hull/materials';
import { buildMine } from './mineHull';
import { detailLevel } from '../../lib/detail';
import { fadeIn, fadeOut } from './arrive';
import { afterForeground } from './startAhead';

const LIFE = 75; // seconds a field stays, unless you're long past it
const GONE = 260; // or once you're this far from it
const MINE_FADE = 0.8; // seconds mines ease in and out
const BOLT_R = 0.12;
const BLINK = { far: 1.1, near: 6, close: 14 }; // blinks a second, out of range and right by it; and from how far it quickens

// what a mine is built to on each level: the same mine, lighter lower down
const DETAIL = { low: 0.3, mid: 0.6, high: 1, ultra: 1 };

export function createMines(parent, { small = false, tier = 'mid' } = {}) {
  const MAX = MINE.n;
  // the mine, built from the kit: a mesh a material, each instanced, the materials the hull's (laid on as they come)
  // (the device's detail level, so Ultra draws Ultra's maps; a device's tier is never 'ultra'. The tier's,
  // where there is no device to ask)
  let level;
  try {
    level = detailLevel();
  } catch {
    level = tier === 'low' ? 'low' : tier === 'high' ? 'high' : 'mid';
  }
  const mats = hullMaterialsNow({ level, live: true, grime: GRIME.thing, defer: afterForeground });
  const built = buildMine({ detail: DETAIL[level] }).slots;
  const parts = Object.entries(built)
    .filter(([slot, b]) => mats[slot] && b.position.length)
    .map(([slot, b]) => {
      const m = new THREE.InstancedMesh(hullGeometry(b), mats[slot], MAX);
      m.name = `mines:${slot}`;
      return m;
    });
  const lampGeo = new THREE.SphereGeometry(1, small ? 6 : 10, small ? 4 : 8);
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.35, 0.2), toneMapped: false });
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, MAX);
  for (const m of [...parts, lamps]) {
    m.count = 0;
    m.frustumCulled = false;
    parent.add(m);
  }
  lamps.name = 'mine lamps';
  for (let i = 0; i < MAX; i++) lamps.setColorAt(i, new THREE.Color(1, 1, 1));

  const live = []; // { id, at: Vector3, vel: Vector3, size, spin, phase, hp, hpMax, kind, faction, threat, gone }
  const blasts = []; // set off this frame, for update to play and weigh against the ship
  let made = 0;
  let age = 0;
  let clock = 0;
  const middle = new THREE.Vector3();
  const targets = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const top = new THREE.Vector3();
  const lit = new THREE.Color();
  let shipAt = null;

  let fadingOut = false;
  let outAge = 0;

  const draw = () => {
    const outK = fadingOut ? fadeOut(outAge, MINE_FADE) : 1;
    for (const m of parts) m.count = live.length;
    lamps.count = live.length;
    live.forEach((r, i) => {
      const k = fadeIn(r.age, MINE_FADE) * outK;
      const ks = Math.max(0.001, k);
      q.setFromEuler(e.set(r.spin[0] * clock, r.spin[1] * clock + r.phase, r.spin[2] * clock));
      sc.setScalar(r.size * 2 * ks);
      m4.compose(r.at, q, sc);
      for (const m of parts) m.setMatrixAt(i, m4);
      // (its lamp in the housing on its top, blinking: quicker the nearer you are)
      top.set(0, r.size * 1.12 * ks, 0).applyQuaternion(q).add(r.at);
      const d = shipAt ? shipAt.distanceTo(r.at) : Infinity;
      const rate = d >= BLINK.close ? BLINK.far : BLINK.near - ((BLINK.near - BLINK.far) * d) / BLINK.close;
      const on = (Math.sin((clock * rate + r.phase) * Math.PI * 2) > 0.2 ? 1 : 0.12) * k;
      sc.setScalar(r.size * 0.14 * ks); // (a lamp that fits its housing: it reads far off by its light, not its size)
      lamps.setMatrixAt(i, m4.compose(top, q, sc));
      lamps.setColorAt(i, lit.setScalar(on));
    });
    for (const m of parts) m.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
  };
  // mine i goes off, and every one it sets off
  const setOff = (i) => {
    const list = live.map((r) => ({ at: [r.at.x, r.at.y, r.at.z], r: r.size, gone: r.gone }));
    for (const j of chainFrom(list, i)) {
      live[j].gone = true;
      blasts.push({ at: live[j].at.clone(), size: live[j].size });
    }
    for (let k = live.length - 1; k >= 0; k--) if (live[k].gone) live.splice(k, 1);
  };

  // the mines laid, live, and drawn
  let gone = GONE; // how far from the field it's let go
  const place = (list, rand, far = GONE) => {
    gone = far;
    fadingOut = false;
    outAge = 0;
    live.length = 0;
    middle.set(0, 0, 0);
    for (const m of list) {
      made += 1;
      live.push({ id: `mine-${made}`, side: 'neutral', at: new THREE.Vector3(...m.at), vel: new THREE.Vector3(), size: m.r, spin: [rand() * 0.6 - 0.3, rand() * 0.8 - 0.4, rand() * 0.6 - 0.3], phase: rand(), age: 0, hp: 1, hpMax: 1, kind: 'mine', faction: 'mines', threat: 0, gone: false });
      middle.add(live[live.length - 1].at);
    }
    if (live.length) middle.divideScalar(live.length);
    age = 0;
    draw();
    return live.length > 0;
  };

  return {
    // a field across the ship's way ahead, if there's room for one
    lay(ship, rand = Math.random, solids = SOLIDS) {
      const lane = minefieldLane(ship, rand, solids);
      if (!lane) return false;
      return place(layMines({ lane, seed: Math.floor(rand() * 1e9), solids }), rand);
    },

    update(dt, ship) {
      const events = [];
      shipAt = ship ? (shipAt ?? new THREE.Vector3()).set(ship.x, ship.y, ship.z) : null;
      if (!live.length && !blasts.length) return events;
      clock += dt;
      age += dt;
      for (const r of live) r.age += dt;
      if (!fadingOut && ship && live.length) {
        const hits = mineHit(
          ship,
          live.map((r) => ({ at: [r.at.x, r.at.y, r.at.z], r: r.size })),
          dt,
        );
        if (hits.length) setOff(hits[0]);
      }
      for (const b of blasts.splice(0)) events.push({ type: 'mine', at: b.at, size: b.size, damage: shipAt ? mineBlast(Math.max(0, shipAt.distanceTo(b.at) - b.size)) : 0 });
      // (faded out in time, or once you're long past it)
      if (!fadingOut && (age > LIFE || (shipAt && shipAt.distanceTo(middle) > gone + Math.abs(ship.speed || 0) * MINE.lead))) {
        fadingOut = true;
        outAge = 0;
      } else if (fadingOut) {
        outAge += dt;
        if (outAge >= MINE_FADE) {
          live.length = 0;
          fadingOut = false;
          outAge = 0;
        }
      }
      draw();
      return events;
    },

    // a bolt from `from` to `to` (Vector3s) into a mine: sets it off (and
    // its neighbours; update plays the blasts)
    hit(from, to) {
      if (fadingOut) return null;
      const seg = new THREE.Line3(from, to);
      const near = new THREE.Vector3();
      for (let i = 0; i < live.length; i++) {
        const r = live[i];
        seg.closestPointToPoint(r.at, true, near);
        if (near.distanceTo(r.at) < BOLT_R + r.size) {
          const at = r.at.clone();
          const size = r.size;
          setOff(i);
          draw();
          return { at, size };
        }
      }
      return null;
    },

    // the mines still there, for the guns (targeting.js)
    get targets() {
      targets.length = 0;
      if (!fadingOut) for (const r of live) targets.push(r);
      return targets;
    },
    get count() {
      return fadingOut ? 0 : live.length;
    },
    // where the field is (for checking)
    get middle() {
      return live.length ? middle.clone() : null;
    },

    clear() {
      live.length = 0;
      blasts.length = 0;
      fadingOut = false;
      outAge = 0;
      draw();
    },

    dispose() {
      mats.cancel?.();
      for (const m of [...parts, lamps]) {
        m.removeFromParent();
        m.dispose();
      }
      for (const m of parts) m.geometry.dispose();
      for (const m of Object.values(mats)) if (m?.isMaterial) m.dispose();
      lampGeo.dispose();
      lampMat.dispose();
    },
  };
}
