// A flown capital ship's guns on the map, crewed (src/lib/capital/: the
// batteries' mounts, arcs, reloads and heat, batteries.js; the lead a bolt
// needs to meet a moving target, bolts.js). Each battery lays its fire on the
// nearest foe in its own arc and in its reach, fires when it may, and sheds its
// heat; point-defence only at fighters. A few batteries are crewed a frame,
// in turn (time-sliced), and every one cools every frame. Pure, no three.js:
// the scene draws the shots, lands their hits and lights them. The ship's
// frame is the flight's (lib/flight/orient.js: the nose down −z, +x
// starboard, +y up), the batteries' own; positions and speeds here are in map
// units (MAP_METRE a metre), the batteries' in metres.
//
//   GUNS: { reach (s of a bolt's flight), share (batteries crewed a frame, of all), small (a
//     fighter's most map units long), damage (a hit's punch on the map a capital damage) }
//   createCapitalGuns({ length, metre }) → {
//     batteries,
//     step(now, dt, { at, q, vel, targets }) → shots: [{ kind, from, aim, at, speed, punch, id, t }]
//       at [x, y, z] and vel [x, y, z] the hull's, q its turn (orient.js's quaternion); targets
//       the hunters' ({ id, at: { x, y, z }, vel, size, side }); a shot's `at` is where the lead
//       met the target, `t` the seconds to it, `id` the target's
//     glows(now, into) → into, the bolts still flying added: { at: { x, y, z }, kind, size, colour, strength }
//       each, as lib/three/explosions' glows are, for a light of their own from the map's pool
//   }

import { KINDS, canFire, cool, fire, inArc, layoutFor } from '../../lib/capital/batteries';
import { lead } from '../../lib/capital/bolts';
import { conj, rotate } from '../../lib/flight/orient';

export const GUNS = Object.freeze({ reach: 3, share: 0.25, small: 1.6, damage: 0.05 });
// (a bolt's light: the Empire's green, galaxy/fx.js's LASER.empire, as a colour of one)
export const GLOW = Object.freeze([0.09, 1, 0.16]);

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const arr = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);

export function createCapitalGuns({ length, metre }) {
  let batteries = layoutFor(length);
  let turn = 0;
  const flying = [];
  return {
    get batteries() {
      return batteries;
    },
    step(now, dt, { at, q, vel = [0, 0, 0], targets = [] }) {
      batteries = batteries.map((b) => cool(b, dt));
      const shots = [];
      const foes = targets.filter((t) => t && t.side !== 'neutral');
      const back = conj(q);
      const n = batteries.length;
      const crewed = Math.max(1, Math.ceil(n * GUNS.share));
      for (let c = 0; c < crewed && foes.length; c++) {
        const i = (turn + c) % n;
        const b = batteries[i];
        const k = KINDS[b.kind];
        // (ion guns strip shields and systems, not hull: the map's hunters have none to strip)
        if (k.against !== 'hull') continue;
        const speed = k.speed * metre;
        const reach = speed * GUNS.reach;
        const from = add(at, rotate(q, b.at.map((v) => v * metre)));
        let best = null;
        let bestD = Infinity;
        for (const t of foes) {
          const small = (t.size ?? 0) <= GUNS.small;
          if (k.small && !small) continue;
          const to = sub(arr(t.at), from);
          const d = len(to);
          if (d > reach || d >= bestD || d < 1e-6) continue;
          const dir = rotate(back, [to[0] / d, to[1] / d, to[2] / d]);
          if (!inArc(b, dir)) continue;
          if (!canFire(b, now, { target: { dir, small } }).ok) continue;
          best = t;
          bestD = d;
        }
        if (!best) continue;
        const aimed = lead(from, { at: arr(best.at), velocity: arr(best.vel ?? [0, 0, 0]) }, speed, { shooterVelocity: vel });
        if (!aimed || aimed.t * speed > reach) continue;
        batteries[i] = fire(b, now);
        const shot = { kind: b.kind, from, aim: aimed.aim, at: aimed.at, speed, punch: k.damage * GUNS.damage, id: best.id, t: aimed.t };
        shots.push(shot);
        flying.push({ from, aim: aimed.aim, speed, born: now, t: aimed.t, kind: b.kind });
      }
      turn = (turn + crewed) % Math.max(1, n);
      for (let j = flying.length - 1; j >= 0; j--) if (now - flying[j].born >= flying[j].t) flying.splice(j, 1);
      return shots;
    },
    glows(now, into = []) {
      for (const f of flying) {
        const s = Math.min(f.t, Math.max(0, now - f.born)) * f.speed;
        into.push({ at: { x: f.from[0] + f.aim[0] * s, y: f.from[1] + f.aim[1] * s, z: f.from[2] + f.aim[2] * s }, kind: f.kind, size: f.kind === 'defence' ? 0.4 : 1, colour: GLOW, strength: 1 });
      }
      return into;
    },
  };
}
