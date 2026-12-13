// Your ship flying into another ship: one sweep of your way this frame
// against every small ship the scene has, whichever system flies it (the
// hunters, the wingmen, the traffic, a skirmish, the characters, the pilots
// online). Plain objects only (no three.js), so
// it's tested in Node; the law it applies is lib/combat/contact.js's, and
// the scene plays out what the hit it answers does.
//
// createShipHits({ sources, cool = CONTACT.cool, radius = SHIP.radius }) →
//   { sweep(before, after, dt, now) → hit | null, sources }
// before, after: your ship's states last frame and this (ship.js's).
// sources: functions answering this frame's bodies from one system each
//   (a missing source, or one answering null, is skipped).
// body: { key, id, kind, at: { x, y, z }, prev?, vel?, size, r?, side:
//   'foe' | 'friend' | 'civil' | 'law' | 'pilot', hit(punch, before, after)
//   → { down, at, size, kind, civil? } | null, push?(dv) }
//   `prev` is where it was last frame (`at` when left out); `vel` is read
//   when given, else taken from `prev` and dt; `r` is its body, bodyRadius
//   of its size when left out. `hit` is the system's own way of taking a
//   ram's hits, the path a shot takes; the scene calls it, never the sweep
//   (`before` and `after` for the systems that test a segment). `push`, where
//   a system has it, knocks the ship off its line by `dv` (the law's knock).
//   `shape()`, where a system has it, answers the ship's hull and pose
//   ({ hull, pose }: lib/combat/hulls.js's, pose.js's; null until its hull
//   has loaded): the ball is then only the first look, and you ram it where
//   your ship goes into its plating, off the plating's own face. Between a
//   TIE's panels and over an X-wing's back you fly by.
// hit: { body, k, at, place, touch, normal, into, outcome, push } — `at` where you
//   met on your way, `place` where the other was then, `touch` where your
//   ship goes to be just touching it where it is now, `normal` the unit way
//   from it toward you, `into` the closing speed (from the velocities, your
//   slide's with your nose's, flightPath.js's flightVelocity; never the way over dt), `outcome` the law's contact(into, size), a friend's
//   always a glance; `push` the knock for the other ship, away from you.
//
// Only bodies within reach of where you are now are tested (the longest
// body, your own, and the frame's way, so a long frame still finds what it
// passed), each tested with the law's touchAt (sweptSpheres's test, read
// at the moment the two first touched), the earliest along the way wins, one hit a frame at most, and a
// ship just met is not met again for `cool` seconds.
//
// solidsWith(base, ...lists) → the frame's solids for ship.js's step: the
//   map's own (`base`, the same list when nothing's added) and the big ships'
//   (too big to move: a bump or a crash, as a planet).
// ramNote(name, damage) → the HUD's word on a ram ("Hit a TIE fighter:
//   shields −14").

import { CONTACT, bodyRadius, closingSpeed, contact, shove, touchAt } from '../../lib/combat/contact';
import { hullContact, probeSphere } from '../../lib/combat/hulls';
import { flightVelocity } from './flightPath';
import { SHIP } from './ship';

const KEEP = 64; // ships remembered before the old ones are let go
const GLANCE = { kind: 'glance', damage: 0, punch: 0, keep: CONTACT.glance };

// a shaped body's first look: its ball grown to take any hull's reach (a hull
// reaches no further than its length from its middle)
const WIDE = 1.5;
const I = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

export function createShipHits({ sources = [], cool = CONTACT.cool, radius = SHIP.radius } = {}) {
  const met = new Map(); // key → when it was last met
  const all = [];
  const vYou = [0, 0, 0];
  const probe = probeSphere(radius); // (your ship against a hull: a ball of its body)
  const you = { at0: [0, 0, 0], at1: [0, 0, 0], basis: I, scale: 1 };

  function sweep(before, after, dt, now) {
    all.length = 0;
    let most = 0;
    for (const source of sources) {
      const got = source?.();
      if (!got) continue;
      for (const b of got) {
        all.push(b);
        const r = (b.r ?? bodyRadius(b.size)) * (b.shape ? WIDE : 1);
        if (r > most) most = r;
      }
    }
    if (!all.length) return null;
    const wx = after.x - before.x;
    const wy = after.y - before.y;
    const wz = after.z - before.z;
    const reach = most + radius + Math.sqrt(wx * wx + wy * wy + wz * wz);
    const reach2 = reach * reach;
    let best = null;
    let bestK = Infinity;
    let bestOn = null; // (where its hull was met, for a shaped one)
    for (const b of all) {
      const dx = b.at.x - after.x;
      const dy = b.at.y - after.y;
      const dz = b.at.z - after.z;
      if (dx * dx + dy * dy + dz * dz > reach2) continue;
      if (now - (met.get(b.key) ?? -Infinity) < cool) continue;
      const k = touchAt(before, after, b.prev ?? b.at, b.at, (b.r ?? bodyRadius(b.size)) * (b.shape ? WIDE : 1) + radius);
      if (k === null || k >= bestK) continue;
      let on = null;
      const shape = b.shape?.() ?? null;
      if (shape) {
        you.at0[0] = before.x;
        you.at0[1] = before.y;
        you.at0[2] = before.z;
        you.at1[0] = after.x;
        you.at1[1] = after.y;
        you.at1[2] = after.z;
        on = hullContact(probe, you, shape.hull, shape.pose);
        if (!on) continue; // (inside its ball, clear of its plating)
      } else if (b.shape && touchAt(before, after, b.prev ?? b.at, b.at, (b.r ?? bodyRadius(b.size)) + radius) === null) continue; // (no hull yet: its own ball, not the wide one)
      bestK = k;
      best = b;
      bestOn = on;
    }
    if (!best) return null;

    const k = bestK;
    const from = best.prev ?? best.at;
    const at = { x: before.x + wx * k, y: before.y + wy * k, z: before.z + wz * k };
    const place = { x: from.x + (best.at.x - from.x) * k, y: from.y + (best.at.y - from.y) * k, z: from.z + (best.at.z - from.z) * k };
    let nx = at.x - place.x;
    let ny = at.y - place.y;
    let nz = at.z - place.z;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (bestOn) {
      // (off the plating you went into, not out from its middle)
      nx = bestOn.normal[0];
      ny = bestOn.normal[1];
      nz = bestOn.normal[2];
    } else if (l > 1e-9) {
      nx /= l;
      ny /= l;
      nz /= l;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }
    const normal = { x: nx, y: ny, z: nz };
    flightVelocity(after, vYou); // (the slide with the nose's way: a slide into a ship closes on it as on a planet, handling.js's glanceShip)
    const vThem = best.vel ?? (best.prev && dt > 0
      ? { x: (best.at.x - best.prev.x) / dt, y: (best.at.y - best.prev.y) / dt, z: (best.at.z - best.prev.z) / dt }
      : { x: 0, y: 0, z: 0 });
    const gap = (best.r ?? bodyRadius(best.size)) + radius;
    // (a shaped one: back out of its plating by how far in you went)
    const touch = bestOn ? { x: after.x + nx * bestOn.depth, y: after.y + ny * bestOn.depth, z: after.z + nz * bestOn.depth } : { x: best.at.x + nx * gap, y: best.at.y + ny * gap, z: best.at.z + nz * gap };
    const into = closingSpeed({ x: vYou[0], y: vYou[1], z: vYou[2] }, vThem, normal);
    const outcome = best.side === 'friend' ? { ...GLANCE, push: shove(into, best.size) } : contact(into, best.size);
    const push = { x: -nx * outcome.push, y: -ny * outcome.push, z: -nz * outcome.push };

    if (met.size >= KEEP) for (const [old, when] of met) if (now - when >= cool) met.delete(old);
    met.set(best.key, now);
    return { body: best, k, at, place, touch, normal, into, outcome, push };
  }

  return { sweep, sources };
}

export function solidsWith(base, ...lists) {
  let out = base;
  for (const l of lists) if (l?.length) out = out === base ? [...base, ...l] : out.concat(l);
  return out;
}

// "an" before a vowel's sound: a vowel (but a U-wing's "you"), or a capital
// said as a letter that starts with one (an X-wing, an F-class)
const an = (name) => !/^U-/.test(name) && (/^[aeiou]/i.test(name) || /^[FHLMNRSX](?=[-\s\d]|[A-Z])/.test(name));
export function ramNote(name, damage) {
  return `Hit ${an(name) ? 'an' : 'a'} ${name}: shields −${Math.round(damage)}`;
}
