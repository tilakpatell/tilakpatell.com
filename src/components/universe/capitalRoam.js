// The other side's capital ships coming for you while you fly one yourself, out on the universe map and
// outside the director's events (the owner: "make it so capital ships attack vader not small squardans
// too"). Who comes is a side of one of the galaxy's own battles (galaxy/capitalFoes.js's foeSide: its
// flagship and escorts, each at its true length and with its own guns); each is drawn as its own model
// (capitalFoes.js's loadFoe, handed in: a kind whose model does not load does not come, and nothing is
// built in its place). They close to a stand-off on your beam and fire from the gun of theirs nearest
// you (lib/capital/attackFlown.js's standOffAt and capitalAttack), their bolts the galaxy's (handed in);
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
import { capitalAttack, standOffAt } from '../../lib/capital/attackFlown';
import { MAP_METRE } from '../../data/hulls';

export const ROAM = Object.freeze({
  first: 20,
  every: [90, 150],
  most: 2,
  closing: 9,
  hpPer100: 6,
  damage: 9,
  attack: Object.freeze({ range: 6000 * MAP_METRE, reload: 4, spread: 0.6, speed: 120, standOff: 0.5 }),
});

const EMPIRE = new Set(['destroyer', 'executor', 'interdictor', 'lightcruiser', 'gozanti']);
export const sideAgainst = (kind) => (EMPIRE.has(kind) ? 'light' : 'dark');
export const hpOf = (metres) => Math.max(4, Math.round((metres / 100) * ROAM.hpPer100));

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

export function createCapitalRoam({ parent, load, side, bolts, colourOf = () => [1, 0.3, 0.2], rand = Math.random }) {
  const foes = [];
  let flownFor = 0; // seconds of a capital ship's flight
  let nextAt = ROAM.first;
  let coming = false;
  let n = 0;
  const events = [];
  let you = null; // (your ship as the last update had it: where a bolt finds you when it gets there)
  const v = new THREE.Vector3(), w = new THREE.Vector3();

  const bring = async (kind, ship) => {
    const line = side(sideAgainst(kind));
    const pick = line.ships.slice(0, ROAM.most);
    if (!pick.length) return;
    coming = true;
    const made = await Promise.all(pick.map((s) => load(s.kind).catch(() => null)));
    coming = false;
    pick.forEach((s, i) => {
      const model = made[i];
      if (!model) return; // (no model, no ship: nothing built in its place)
      const len = s.metres * MAP_METRE;
      const along = (i - (pick.length - 1) / 2) * len * 1.4;
      const fx = -Math.sin(ship.heading), fz = -Math.cos(ship.heading);
      const sx = -fz, sz = fx; // (your beam, the right)
      const out = (i % 2 ? -1 : 1) * ROAM.attack.range * 0.9;
      const at = { x: ship.x + sx * out + fx * along, y: ship.y, z: ship.z + sz * out + fz * along };
      model.scale.setScalar(len);
      model.position.set(at.x, at.y, at.z);
      model.rotation.set(0, ship.heading, 0);
      parent.add(model);
      const id = `cr:${++n}`;
      foes.push({ id, kind: s.kind, name: s.name, at, len, model, hp: hpOf(s.metres), guns: s.guns ?? [], fire: s.fire, wait: 2 + i * 1.5, slot: along });
      events.push({ type: 'arrive', kind: s.kind });
    });
  };

  const gunsAt = (f) =>
    f.guns.map((g) => {
      v.set(g[0], g[1], g[2]).multiplyScalar(f.len).applyEuler(f.model.rotation).add(f.model.position);
      return [v.x, v.y, v.z];
    });

  const ends = (f, a, b) => {
    w.set(0, 0, -0.5 * f.len).applyEuler(f.model.rotation);
    a.set(f.at.x + w.x, f.at.y + w.y, f.at.z + w.z);
    b.set(f.at.x - w.x, f.at.y - w.y, f.at.z - w.z);
  };

  const remove = (f) => {
    f.model.removeFromParent();
    foes.splice(foes.indexOf(f), 1);
  };

  return {
    get foes() {
      return foes.map(({ id, kind, at, len, hp }) => ({ id, kind, at: { ...at }, len, hp }));
    },
    update(dt, { flying, kind, ship, radius }) {
      you = ship;
      if (!flying || !ship) {
        for (const f of [...foes]) remove(f);
        flownFor = 0;
        nextAt = ROAM.first;
        return events.splice(0);
      }
      flownFor += dt;
      if (!foes.length && !coming && flownFor >= nextAt) {
        nextAt = flownFor + between(ROAM.every, rand);
        bring(kind, ship);
      }
      if (!foes.length) return events.splice(0);
      // close to where each stands off, broadside on, level with you
      const fx = -Math.sin(ship.heading), fz = -Math.cos(ship.heading);
      const flown = { at: [ship.x, ship.y, ship.z], velocity: [fx * (ship.speed ?? 0), 0, fz * (ship.speed ?? 0)], radius, side: [-fz, 0, fx] };
      for (const f of foes) {
        const [tx, ty, tz] = standOffAt({ at: [f.at.x, f.at.y, f.at.z] }, flown, ROAM.attack);
        const gx = tx + fx * f.slot - f.at.x, gy = ty - f.at.y, gz = tz + fz * f.slot - f.at.z;
        const d = Math.hypot(gx, gy, gz);
        const step = Math.min(d, (ROAM.closing + Math.max(0, ship.speed ?? 0)) * dt);
        if (d > 1e-6) (f.at.x += (gx / d) * step), (f.at.y += (gy / d) * step), (f.at.z += (gz / d) * step);
        f.model.position.set(f.at.x, f.at.y, f.at.z);
        f.model.rotation.y += (ship.heading - f.model.rotation.y) * Math.min(1, dt * 0.4);
      }
      const shots = capitalAttack(
        foes.map((f) => ({ id: f.id, at: [f.at.x, f.at.y, f.at.z], guns: gunsAt(f), get wait() { return f.wait; }, set wait(x) { f.wait = x; } })),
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
            if (you && Math.hypot(p.x - you.x, p.y - you.y, p.z - you.z) <= radius) events.push({ type: 'hit', damage: ROAM.damage, from: { x: p.x, y: p.y, z: p.z } });
          },
        });
      }
      return events.splice(0);
    },
    hit(from, to) {
      const a = new THREE.Vector3(), b = new THREE.Vector3();
      let best = null;
      for (const f of foes) {
        ends(f, a, b);
        const k = capsuleHit(from, to, a, b, f.len * 0.12);
        if (k !== null && (!best || k < best.k)) best = { k, f };
      }
      if (!best) return null;
      const { f, k } = best;
      const at = new THREE.Vector3().lerpVectors(from, to, k);
      f.hp -= 1;
      const down = f.hp <= 0;
      if (down) {
        events.push({ type: 'down', kind: f.kind, at: { x: f.at.x, y: f.at.y, z: f.at.z }, size: f.len });
        remove(f);
      }
      return { at, size: f.len * 0.1, down, kind: f.kind };
    },
    // (for checking: the next comes as soon as a capital ship is flown)
    soon() {
      nextAt = flownFor;
    },
    clear() {
      for (const f of [...foes]) remove(f);
    },
    dispose() {
      this.clear();
    },
  };
}
