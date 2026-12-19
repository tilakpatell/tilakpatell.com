// The other side's capital ships coming for you while you fly one yourself, out on the universe map and
// outside the director's events (the owner: "make it so capital ships attack vader not small squardans
// too"). Who comes is a side of one of the galaxy's own battles (galaxy/capitalFoes.js's foeSide: its
// flagship and escorts, each at its true length and with its own guns); each is drawn as its own model
// (capitalFoes.js's loadFoe, handed in: a kind whose model does not load does not come, and nothing is
// built in its place). They come as a line laid by its ships' true lengths and widths (./roamLine.js,
// lib/capital/line.js's layLine: a kind with no parts row does not come), its guide closing to a
// stand-off on your beam and the rest keeping their places in the line as it comes round with you, and
// fire from the gun of theirs nearest you (lib/capital/attackFlown.js's standOffAt and capitalAttack),
// their bolts the galaxy's (handed in);
// a bolt that reaches where it was led and finds your hull there (your body's radius: scene.js's flownR)
// hurts you. Your shots bring them down: a hull is a capsule along its length, a hit takes one of its
// hit points, and the last one goes up as a fireball.
//
//   ROAM: when they come (`first` seconds into a capital ship's flight, then `every` after the last is
//     gone), how many (`most`), how fast they close (`closing`, map units a second), their hit points
//     a hundred metres (`hpPer100`), a bolt's damage to you (`damage`), and the rules' numbers in map
//     units (`attack`: lib/capital/attackFlown.js's ATTACK)
//   sideAgainst(kind) → 'light' | 'dark': the side that comes for a flown ship (the Empire's comes for a
//     rebel's, the rebels' for anyone else's)
//   hpOf(metres) → hit points; capsuleHit(from, to, a, b, r) → 0 to 1 along from→to, or null (pure)
//   createCapitalRoam({ parent, load, side, bolts, colourOf }) → {
//     update(dt, { flying, kind, ship, radius }) → what happened since the last update: { type: 'arrive', kind } | { type: 'hit',
//       damage, from } (a bolt met you) | { type: 'down', kind, at, size }
//     hit(from, to, punch) → { at, size, down, kind } | null (a shot of yours met one)
//     foes (for checking: [{ id, kind, at, len, hp }]), soon() (for checking: the next comes now), clear(), dispose() }

import * as THREE from 'three';
import { createJumpFlashes } from './arriveFx';
import { JUMP, jumpSmear, hullContains } from './capitalRules';
import { segmentSphere } from './siege';
import { capitalAttack, standOffAt } from '../../lib/capital/attackFlown';
import { MAP_METRE, hullOf, mapLength } from '../../data/hulls';
import { frameToward, lineAgainst, placeIn } from './roamLine';

export const ROAM = Object.freeze({
  first: 20,
  every: [90, 150],
  most: 2,
  closing: 9,
  hpPer100: 6,
  damage: 9,
  shieldDeflect: 0.85,
  shieldRegen: 0.04, // fraction of max shield per second per surviving dome share
  weakMult: 2.5,
  attack: Object.freeze({ range: 6000 * MAP_METRE, reload: 4, spread: 0.6, speed: 120, standOff: 0.5 }),
});

const EMPIRE = new Set(['destroyer', 'executor', 'interdictor', 'lightcruiser', 'gozanti']);
export const sideAgainst = (kind) => (EMPIRE.has(kind) ? 'light' : 'dark');
export const hpOf = (metres) => Math.max(4, Math.round((metres / 100) * ROAM.hpPer100));

// local subsystem layout as fractions of ship length (nose -z, +y up)
const makeParts = (hp) => {
  const domeHp = Math.max(3, Math.round(hp * 0.25));
  return [
    { id: 'port-dome', kind: 'shield', local: [-0.06, 0.14, 0.28], r: 0.055, hp: domeHp, hpMax: domeHp, alive: true },
    { id: 'starboard-dome', kind: 'shield', local: [0.06, 0.14, 0.28], r: 0.055, hp: domeHp, hpMax: domeHp, alive: true },
    { id: 'bridge', kind: 'bridge', weak: true, local: [0, 0.12, 0.22], r: 0.06, hp: domeHp, hpMax: domeHp, alive: true },
    { id: 'reactor', kind: 'reactor', weak: true, local: [0, -0.1, 0.08], r: 0.065, hp: domeHp, hpMax: domeHp, alive: true },
  ];
};

// outboard hemisphere test: port guns never shoot starboard through hull, dorsal never shoot down through keel
export const roamGunInArc = (gunLocal, yaw, gunWorld, target) => {
  const dx = target.x - gunWorld[0], dy = target.y - gunWorld[1], dz = target.z - gunWorld[2];
  const d = Math.hypot(dx, dy, dz) || 1;
  const nx = dx / d, ny = dy / d, nz = dz / d;
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  // local right (+X) rotated by yaw about Y
  const sideDot = nx * cs - nz * sn;
  if (gunLocal[0] < -0.02 && sideDot > 0.25) return false;
  if (gunLocal[0] > 0.02 && sideDot < -0.25) return false;
  if (gunLocal[1] > 0.02 && ny < -0.25) return false;
  if (gunLocal[1] < -0.02 && ny > 0.25) return false;
  return true;
};

// how far along from→to (0 to 1) the segment first comes within r of the segment a→b, or null
export function capsuleHit(from, to, a, b, r) {
  const steps = 24;
  let best = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = from.x + (to.x - from.x) * t, py = from.y + (to.y - from.y) * t, pz = from.z + (to.z - from.z) * t;
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    const ll = abx * abx + aby * aby + abz * abz || 1;
    const k = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby + (pz - a.z) * abz) / ll));
    const dx = px - (a.x + abx * k), dy = py - (a.y + aby * k), dz = pz - (a.z + abz * k);
    if (dx * dx + dy * dy + dz * dz <= r * r) {
      best = t;
      break;
    }
  }
  return best;
}

const between = ([lo, hi], rand) => lo + (hi - lo) * rand();
const flashStrength = (age) => (age < 0.15 ? age / 0.15 : Math.exp(-(age - 0.15) * 4));

export function createCapitalRoam({ parent, load, side, bolts, colourOf = () => [1, 0.3, 0.2], rand = Math.random, prepare = null }) {
  const foes = [];
  const leaving = [];
  const flashes = createJumpFlashes(parent, { most: 4 });
  let flownFor = 0; // seconds of a capital ship's flight
  let nextAt = ROAM.first;
  let coming = false;
  let disposed = false;
  let lastFlying = false;
  let gen = 0;
  let n = 0;
  const events = [];
  let you = null; // (your ship as the last update had it: where a bolt finds you when it gets there)
  let youKind = null;
  let youLen = 0;
  const v = new THREE.Vector3(), w = new THREE.Vector3();

  const bring = async (kind) => {
    const line = side(sideAgainst(kind));
    // (the side's largest first, so the most that come are its heaviest it can lay: a flagship with no parts row yet stays away, the next comes in her place)
    const laid = lineAgainst([...line.ships].sort((a, b) => (b.metres ?? 0) - (a.metres ?? 0)), { seed: `${kind}:${n}`, range: ROAM.attack.range / MAP_METRE }).slice(0, ROAM.most);
    if (!laid.length) return;
    const myGen = gen;
    coming = true;
    const made = await Promise.all(laid.map((s) => load(s.kind).catch(() => null)));
    if (disposed || myGen !== gen || !lastFlying || !you) {
      coming = false;
      return;
    }
    if (prepare) {
      await Promise.all(made.filter(Boolean).map((m) => Promise.resolve(prepare(m)).catch(() => {})));
      if (disposed || myGen !== gen || !lastFlying || !you) {
        coming = false;
        return;
      }
    }
    coming = false;
    // (the line's guide out on your current beam at the fighting range, the line facing you)
    const current = you;
    const fx = -Math.sin(current.heading), fz = -Math.cos(current.heading);
    const guideAt = [current.x - fz * ROAM.attack.range * 0.9, current.y, current.z + fx * ROAM.attack.range * 0.9];
    const frame = frameToward(guideAt, [current.x, current.y, current.z]);
    laid.forEach((s, i) => {
      const model = made[i];
      if (!model) return; // (no model, no ship: nothing built in its place)
      const len = s.metres * MAP_METRE;
      const p = placeIn(s, frame, guideAt);
      const at = { x: p.at[0], y: p.at[1], z: p.at[2] };
      model.position.set(at.x, at.y, at.z);
      model.rotation.set(0, p.yaw, 0);
      const { stretch, shift } = jumpSmear('in', 0, len);
      model.scale.set(len, len, len * stretch);
      model.translateZ(shift);
      parent.add(model);
      const id = `cr:${++n}`;
      const hpMax = hpOf(s.metres);
      const shieldMax = Math.max(2, Math.round(hpMax * 0.45));
      const f = { id, kind: s.kind, name: s.name, at, len, model, hp: hpMax, hpMax, shield: shieldMax, shieldMax, shieldBase: shieldMax, parts: makeParts(hpMax), guns: s.guns ?? [], fire: s.fire, wait: 2 + i * 1.5, laid: s, inAge: 0 };
      foes.push(f);
      flashes.show(f, at, len * 1.4, flashStrength(0));
      events.push({ type: 'arrive', kind: s.kind });
    });
  };

  const partPos = (f, local) => {
    v.set(local[0], local[1], local[2]).multiplyScalar(f.len).applyEuler(f.model.rotation).add(f.at);
    return [v.x, v.y, v.z];
  };

  const gunsAt = (f, ship) => {
    const out = [];
    for (const g of f.guns) {
      v.set(g[0], g[1], g[2]).multiplyScalar(f.len).applyEuler(f.model.rotation).add(f.at);
      const pt = [v.x, v.y, v.z];
      if (!ship || roamGunInArc(g, f.model.rotation.y, pt, ship)) out.push(pt);
    }
    return out;
  };

  const ends = (f, a, b) => {
    w.set(0, 0, -0.5 * f.len).applyEuler(f.model.rotation);
    a.set(f.at.x + w.x, f.at.y + w.y, f.at.z + w.z);
    b.set(f.at.x - w.x, f.at.y - w.y, f.at.z - w.z);
  };

  const remove = (f) => {
    f.model.removeFromParent();
    const idx = foes.indexOf(f);
    if (idx >= 0) foes.splice(idx, 1);
  };
  const jumpOut = (f) => {
    const idx = foes.indexOf(f);
    if (idx >= 0) foes.splice(idx, 1);
    leaving.push({ model: f.model, at: { ...f.at }, len: f.len, outAge: 0 });
  };
  const stepLeaving = (dt) => {
    for (let i = leaving.length - 1; i >= 0; i--) {
      const lv = leaving[i];
      lv.outAge += dt;
      if (lv.outAge >= JUMP) {
        lv.model.removeFromParent();
        leaving.splice(i, 1);
        continue;
      }
      const { stretch, shift } = jumpSmear('out', lv.outAge / JUMP, lv.len);
      lv.model.position.set(lv.at.x, lv.at.y, lv.at.z);
      lv.model.scale.set(lv.len, lv.len, lv.len * stretch);
      lv.model.translateZ(shift);
      flashes.show(lv, lv.at, lv.len * 1.4, flashStrength(lv.outAge));
    }
  };

  const domesAlive = (f) => f.parts.filter((p) => p.kind === 'shield' && p.alive).length;

  return {
    get count() {
      return foes.length;
    },
    get foes() {
      return foes.map((f) => ({ id: f.id, kind: f.kind, at: { ...f.at }, len: f.len, hp: f.hp, hpMax: f.hpMax, shield: f.shield, shieldMax: f.shieldMax, parts: f.parts.map((p) => ({ id: p.id, kind: p.kind, at: partPos(f, p.local), hp: p.hp, alive: p.alive })) }));
    },
    update(dt, { flying, kind, ship, radius }) {
      you = ship;
      youKind = kind;
      youLen = kind && hullOf(kind) ? mapLength(kind) : radius > 0 ? radius * 2 : 0;
      lastFlying = Boolean(flying && ship);
      if (!flying || !ship) {
        gen += 1;
        for (const f of [...foes]) jumpOut(f);
        stepLeaving(dt);
        flashes.sweep();
        flownFor = 0;
        nextAt = ROAM.first;
        return events.splice(0);
      }
      stepLeaving(dt);
      flownFor += dt;
      if (!foes.length && !coming && flownFor >= nextAt) {
        nextAt = flownFor + between(ROAM.every, rand);
        bring(kind);
      }
      if (!foes.length) {
        flashes.sweep();
        return events.splice(0);
      }
      // close to where each stands off, broadside on, level with you
      const fx = -Math.sin(ship.heading), fz = -Math.cos(ship.heading);
      const flown = { at: [ship.x, ship.y, ship.z], velocity: [fx * (ship.speed ?? 0), 0, fz * (ship.speed ?? 0)], radius, side: [-fz, 0, fx] };
      // (the line's guide to its stand-off on your beam, the line's frame facing you; each ship to its place in it)
      const guide = foes.find((f) => f.laid.guide) ?? foes[0];
      const [gx0, gy0, gz0] = standOffAt({ at: [guide.at.x, guide.at.y, guide.at.z] }, flown, ROAM.attack);
      const frame = frameToward([gx0, gy0, gz0], [ship.x, ship.y, ship.z]);
      // (the line's own origin: where the one standing off on your beam is, less its place in the line)
      const o = guide.laid.offset;
      const origin = [gx0, gy0, gz0].map((val, k) => val - (frame.across[k] * o[0] + frame.toward[k] * o[1] + frame.up[k] * o[2]));
      const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
      const yawEase = 1 - Math.exp(-0.4 * dt);
      for (const f of foes) {
        const p = placeIn(f.laid, frame, origin);
        const gx = p.at[0] - f.at.x, gy = p.at[1] - f.at.y, gz = p.at[2] - f.at.z;
        const d = Math.hypot(gx, gy, gz);
        const step = Math.min(d, (ROAM.closing + Math.max(0, ship.speed ?? 0)) * dt);
        if (d > 1e-6) (f.at.x += (gx / d) * step), (f.at.y += (gy / d) * step), (f.at.z += (gz / d) * step);
        f.model.position.set(f.at.x, f.at.y, f.at.z);
        f.model.rotation.y = turn(f.model.rotation.y, p.yaw, yawEase);
        if (f.inAge < JUMP) {
          f.inAge += dt;
          const { stretch, shift } = jumpSmear('in', Math.min(1, f.inAge / JUMP), f.len);
          f.model.scale.set(f.len, f.len, f.len * stretch);
          f.model.translateZ(shift);
          flashes.show(f, f.at, f.len * 1.4, flashStrength(f.inAge));
        } else {
          f.model.scale.setScalar(f.len);
        }
        const share = domesAlive(f) / 2;
        if (share > 0 && f.shield < f.shieldMax) f.shield = Math.min(f.shieldMax, f.shield + f.shieldBase * ROAM.shieldRegen * share * dt);
      }
      flashes.sweep();
      const shots = capitalAttack(
        foes.map((f) => ({ id: f.id, at: [f.at.x, f.at.y, f.at.z], guns: gunsAt(f, ship), get wait() { return f.wait; }, set wait(x) { f.wait = x; } })),
        flown,
        dt,
        { rand, attack: ROAM.attack },
      );
      for (const s of shots) {
        const f = foes.find((o) => o.id === s.by);
        const dist = Math.hypot(ship.x - s.from[0], ship.y - s.from[1], ship.z - s.from[2]);
        const from = new THREE.Vector3(...s.from);
        const to = from.clone().addScaledVector(new THREE.Vector3(...s.dir), dist);
        bolts.fire(from, to, {
          color: colourOf(f?.fire),
          speed: s.speed,
          width: 0.25,
          length: 9,
          onHit: (p) => {
            if (!you) return;
            const struck = youKind ? hullContains(youKind, youLen, you, p, 0.25) : Math.hypot(p.x - you.x, p.y - you.y, p.z - you.z) <= radius;
            if (struck) events.push({ type: 'hit', damage: ROAM.damage, from: { x: p.x, y: p.y, z: p.z } });
          },
        });
      }
      return events.splice(0);
    },
    hit(from, to, punch = 1) {
      const a = new THREE.Vector3(), b = new THREE.Vector3();
      const sFrom = [from.x, from.y, from.z];
      const sTo = [to.x, to.y, to.z];
      let best = null;
      for (const f of foes) {
        const shielded = domesAlive(f) > 0 && f.shield > 0;
        for (const p of f.parts) {
          if (!p.alive || (p.kind !== 'shield' && shielded)) continue;
          const k = segmentSphere(sFrom, sTo, partPos(f, p.local), p.r * f.len);
          if (k !== null && (!best || k < best.k)) best = { k, f, part: p };
        }
        ends(f, a, b);
        const kh = capsuleHit(from, to, a, b, f.len * 0.12);
        if (kh !== null && (!best || kh < best.k)) best = { k: kh, f, part: null };
      }
      if (!best) return null;
      const { f, k, part } = best;
      const at = new THREE.Vector3().lerpVectors(from, to, k);
      const shielded = domesAlive(f) > 0 && f.shield > 0;
      if (part) {
        const mult = part.weak && !shielded ? ROAM.weakMult : 1;
        const dmg = punch * mult;
        part.hp -= dmg;
        if (part.hp <= 0) {
          part.alive = false;
          part.hp = 0;
          if (part.kind === 'shield') {
            f.shieldMax = f.shieldBase * (domesAlive(f) / 2);
            f.shield = Math.min(f.shield, f.shieldMax);
          }
        }
        f.hp = Math.max(0, f.hp - (part.kind === 'shield' ? 0 : dmg));
        const down = f.hp <= 0;
        if (down) {
          events.push({ type: 'down', kind: f.kind, at: { x: f.at.x, y: f.at.y, z: f.at.z }, size: f.len });
          remove(f);
        }
        return { at, size: f.len * 0.1, down, kind: f.kind, part: part.id, crit: mult > 1, mult };
      }
      if (shielded) {
        const bleed = punch * (1 - ROAM.shieldDeflect);
        f.shield = Math.max(0, f.shield - punch * 0.5);
        f.hp = Math.max(0, f.hp - bleed);
        const down = f.hp <= 0;
        if (down) {
          events.push({ type: 'down', kind: f.kind, at: { x: f.at.x, y: f.at.y, z: f.at.z }, size: f.len });
          remove(f);
        }
        return { at, size: f.len * 0.1, down, kind: f.kind, shielded: true, deflected: ROAM.shieldDeflect };
      }
      f.hp = Math.max(0, f.hp - punch);
      const down = f.hp <= 0;
      if (down) {
        events.push({ type: 'down', kind: f.kind, at: { x: f.at.x, y: f.at.y, z: f.at.z }, size: f.len });
        remove(f);
      }
      return { at, size: f.len * 0.1, down, kind: f.kind, shielded: false };
    },
    // (for checking: the next comes as soon as a capital ship is flown)
    soon() {
      nextAt = flownFor;
    },
    clear() {
      gen += 1;
      for (const f of [...foes]) remove(f);
      for (const lv of leaving.splice(0)) lv.model.removeFromParent();
      flashes.sweep();
    },
    dispose() {
      disposed = true;
      this.clear();
      flashes.dispose();
    },
  };
}
