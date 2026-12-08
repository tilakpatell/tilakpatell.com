// What's solid where the Rick and Morty worlds' people walk, and what keeps
// them out of it: nobody passes through a wall, a counter, a tree, a parked
// car or anybody else. The walls and the furniture are the ones the player
// already walks into (./rules.js's collidersIn and wallsIn, the Citadel's
// layout); what's here is the rest: the people who walk about, kept out of
// all of it and out of each other, and the player kept out of them. Pure,
// no three.js; the push itself is the towns' walker's (pushOut).
//
//   PERSON_R                    the room a person takes up (m), as rules.js's colliders give a person
//   STEP                        what's low enough under a person's feet to be walked over, not into
//   solidsOf(list) → colliders  a place's solids ({ x, z, w, d, turn? } boxes and { x, z, r }
//     posts, each with its `id` and any `top` or `ledge`) as the walker's colliders
//   solidGrid(colliders, walls, { cell }) → { colliders, walls, near(x, z, r) → { colliders, walls } }:
//     what's within r of (x, z), by a grid of `cell` metres (a street holds hundreds)
//   ownSolids(colliders, stops, r) → Set of ids: the solids a route's own
//     stops stand in (the cot it lies on, the couch it sits on, the ball pit
//     it plays in, the hole it goes down): it may go into those, and walks
//     round the rest
//   settle(x, z, r, { grid, people, own, feet }) → [x, z]: a body pushed out
//     of the people about it, then out of every solid near it (a wall has
//     the last word over a shove), its own solids and what's under its feet
//     aside
//   pastPeople(push, prev, next, people, r) → { x, z }: the player's step
//     stopped at the people about: pushed out of them, then back out of what
//     its walker keeps it from (`push(x, z)`, the walker's own); where it was,
//     if there's no room for it between them and a wall
//   keepApart(list, { r, push, rounds }) → list: everyone ({ x, z, r?, fixed? })
//     out of everyone else, in place, and whoever moved out of the solids
//     (the Citadel's crowds: ../citadel/ambient.js, townsfolk.js)

import { pushOut } from '../../middleearth/shared/pushOut';

export const PERSON_R = 0.3;
export const STEP = 0.35;

// a solid as the walker takes it: a circle or a turned box
export function solidsOf(list = []) {
  return list.map((o) => {
    const c = o.r != null ? { kind: 'circle', id: o.id, x: o.x, z: o.z, r: o.r } : { kind: 'box', id: o.id, x: o.x, z: o.z, w: o.w, d: o.d, turn: o.turn ?? 0 };
    if (o.top != null) c.top = o.top;
    if (o.ledge) c.ledge = true;
    return c;
  });
}

// how far a collider or a wall reaches from its middle
const reachOf = (c) => (c.kind === 'circle' ? c.r : Math.hypot(c.w, c.d) / 2);

export function solidGrid(colliders = [], walls = [], { cell = 8 } = {}) {
  // (a few are cheaper looked at whole)
  if (colliders.length + walls.length <= 24) {
    const all = { colliders, walls };
    return { colliders, walls, near: () => all };
  }
  const cells = new Map();
  const put = (kind, i, x0, z0, x1, z1) => {
    for (let a = Math.floor(x0 / cell); a <= Math.floor(x1 / cell); a++)
      for (let b = Math.floor(z0 / cell); b <= Math.floor(z1 / cell); b++) {
        const k = `${a},${b}`;
        let e = cells.get(k);
        if (!e) cells.set(k, (e = { c: [], w: [] }));
        e[kind].push(i);
      }
  };
  colliders.forEach((c, i) => {
    const r = reachOf(c);
    put('c', i, c.x - r, c.z - r, c.x + r, c.z + r);
  });
  walls.forEach(([x0, z0, x1, z1, thick = 0.08], i) => put('w', i, Math.min(x0, x1) - thick, Math.min(z0, z1) - thick, Math.max(x0, x1) + thick, Math.max(z0, z1) + thick));
  const near = (x, z, r) => {
    const cs = new Set();
    const ws = new Set();
    for (let a = Math.floor((x - r) / cell); a <= Math.floor((x + r) / cell); a++)
      for (let b = Math.floor((z - r) / cell); b <= Math.floor((z + r) / cell); b++) {
        const e = cells.get(`${a},${b}`);
        if (!e) continue;
        for (const i of e.c) cs.add(i);
        for (const i of e.w) ws.add(i);
      }
    return { colliders: [...cs].map((i) => colliders[i]), walls: [...ws].map((i) => walls[i]) };
  };
  return { colliders, walls, near };
}

// whether a circle at (x, z) is inside a collider
const inside = (c, x, z, r) => {
  const [px, pz] = pushOut(x, z, r, [c], []);
  return Math.hypot(px - x, pz - z) > 1e-6;
};

export function ownSolids(colliders = [], stops = [], r = PERSON_R) {
  const own = new Set();
  for (const c of colliders) if (c.id != null && stops.some(([x, z]) => inside(c, x, z, r))) own.add(c.id);
  return own;
}

const asCircle = (p) => (p.kind === 'circle' ? p : { kind: 'circle', x: p.x, z: p.z, r: p.r ?? PERSON_R });

export function settle(x, z, r = PERSON_R, { grid = null, people = [], own = null, feet = 0 } = {}) {
  if (people.length) [x, z] = pushOut(x, z, r, people.map(asCircle), []);
  if (!grid) return [x, z];
  const near = grid.near(x, z, r + 1);
  const solid = near.colliders.filter((c) => !(own && c.id != null && own.has(c.id)) && !(c.top != null && c.top <= feet + STEP));
  // twice, so a push out of one thing into the next is caught (the walker's way)
  [x, z] = pushOut(x, z, r, solid, near.walls);
  return pushOut(x, z, r, solid, near.walls);
}

// how far a circle at (x, z) still overlaps any of `people`
const overlap = (x, z, r, people) => people.reduce((m, p) => Math.max(m, (p.r ?? PERSON_R) + r - Math.hypot(p.x - x, p.z - z)), 0);

export function pastPeople(push, prev, next, people = [], r = PERSON_R) {
  if (!people?.length) return { x: next.x, z: next.z };
  let [x, z] = pushOut(next.x, next.z, r, people.map(asCircle), []);
  [x, z] = push(x, z);
  // (pinned between a person and a wall: no further in than it was)
  if (overlap(x, z, r, people) > Math.max(0.02, overlap(prev.x, prev.z, r, people))) return { x: prev.x, z: prev.z };
  return { x, z };
}

// Everyone out of everyone else, in place: each two nearer than their radii
// (`r`, or the one given) go apart along the line between them, half each, or
// all of it the other's when one's `fixed` (someone sat, someone standing at
// their post, the visitor). Whoever moved is then let out of the solids
// (`push(x, z)` → [x, z]); a second round catches a push into someone else.
export function keepApart(list, { r = PERSON_R, push = null, rounds = 2 } = {}) {
  for (let k = 0; k < rounds; k++) {
    const moved = new Set();
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (a.fixed && b.fixed) continue;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        const need = (a.r ?? r) + (b.r ?? r) - d;
        if (need <= 1e-6) continue;
        // (on the very spot: a way out that's the same every time)
        if (d < 1e-6) [dx, dz, d] = [Math.cos(i * 2.4 + j), Math.sin(i * 2.4 + j), 1];
        const ux = dx / d;
        const uz = dz / d;
        const sa = a.fixed ? 0 : b.fixed ? 1 : 0.5;
        a.x -= ux * need * sa;
        a.z -= uz * need * sa;
        b.x += ux * need * (1 - sa);
        b.z += uz * need * (1 - sa);
        if (sa > 0) moved.add(a);
        if (sa < 1) moved.add(b);
      }
    }
    if (push) for (const p of moved) [p.x, p.z] = push(p.x, p.z);
    if (!moved.size) break;
  }
  return list;
}
