// Getting about on foot, and on whatever you ride: the rules, with no
// drawing in them (the scene moves the figures to match), so they're the
// same in a test as on the screen.
//
// On foot (walk): the stick (or WASD) moves you relative to the camera,
// Shift runs, Space jumps; you turn to face the way you're going, climb
// what isn't too steep, step down slopes without leaving the ground, and
// stop against whatever's solid (trees, rocks, walls, walkers' feet). Some
// worlds have floors over the land (Cloud City's walkways, Kamino's
// platforms, a Coruscant rooftop): you stand on whichever is under you.
// Walk off the edge of one with nothing below and you fall.
//
// Riding (ride): a speeder, a speeder bike, a tauntaun: throttle forward,
// steer round, it holds its height over the ground (or runs on it), banks
// into its turns, and bounces off what it hits, slowed.
//
// world: { heightAt(x, z), normalAt(x, z), solids (createSolids), floors
// (a list: { x, z, r } discs or { x, z, hw, hd, yaw } boxes, each at `y`;
// `tag`ged ones can be taken away, `off`: a trapdoor that's opened),
// reach (how far from the middle you can go), water? (a level you wade
// in and can't go under) }

import { springStep } from '../../../lib/spring';

export const WALK = { walk: 3.3, run: 7.4, accel: 26, air: 5, turn: 11, jump: 5.4, gravity: 15.5, step: 0.55, steep: 0.6, radius: 0.38, wade: 0.85 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// turn `from` toward `to` by at most `max` (radians)
export const turnToward = (from, to, max) => from + clamp(wrapAngle(to - from), -max, max);

// ── What's solid ──

// Circles (a trunk, a rock, a leg) and boxes turned about the vertical (a
// wall, a hut), in a grid of cells for finding the ones near you. `top`:
// how high it stands (you can jump onto something low; null for as high as
// you like); `base`: where it starts (something over your head, on the
// floor above: a throne over a rancor's pit). `remove` takes one back (a
// streamed tree's, as its tile goes: living.js).
export function createSolids(cell = 16) {
  const cells = new Map();
  const all = [];
  const key = (i, j) => i * 73856093 + j * 19349663;
  const span = new WeakMap(); // (each solid's cells, for taking it back)
  const put = (s, minX, minZ, maxX, maxZ) => {
    all.push(s);
    const ks = [];
    for (let i = Math.floor(minX / cell); i <= Math.floor(maxX / cell); i++)
      for (let j = Math.floor(minZ / cell); j <= Math.floor(maxZ / cell); j++) {
        const k = key(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(s);
        ks.push(k);
      }
    span.set(s, ks);
    return s;
  };
  const found = [];
  const seen = new Set(); // (one for every call: near() runs many times a frame)
  return {
    all,
    circle(x, z, r, { top = null, base = null, tag = null } = {}) {
      return put({ type: 'circle', x, z, r, top, base, tag }, x - r, z - r, x + r, z + r);
    },
    // a box hw × hd half-size, turned by yaw (as three.js turns a thing
    // about y: its own x along (cos yaw, −sin yaw))
    box(x, z, hw, hd, yaw = 0, { top = null, base = null, tag = null } = {}) {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const ex = Math.abs(hw * c) + Math.abs(hd * s);
      const ez = Math.abs(hw * s) + Math.abs(hd * c);
      return put({ type: 'box', x, z, hw, hd, c, s, top, base, tag }, x - ex, z - ez, x + ex, z + ez);
    },
    remove(s) {
      const i = all.indexOf(s);
      if (i < 0) return;
      all.splice(i, 1);
      for (const k of span.get(s) ?? []) {
        const list = cells.get(k);
        list.splice(list.indexOf(s), 1);
        if (!list.length) cells.delete(k);
      }
      span.delete(s);
    },
    // those whose cells reach within r of (x, z)
    near(x, z, r) {
      found.length = 0;
      seen.clear();
      for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
        for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) {
          const list = cells.get(key(i, j));
          if (!list) continue;
          for (const s of list)
            if (!seen.has(s)) {
              seen.add(s);
              found.push(s);
            }
        }
      return found;
    },
  };
}

// Push a circle at (x, z) of radius r out of a solid; returns the push
// [dx, dz] or null if it wasn't in it (or the solid's gone: `off`, a gate
// that's up)
export function pushOut(s, x, z, r) {
  if (s.off) return null;
  if (s.type === 'circle') {
    const dx = x - s.x;
    const dz = z - s.z;
    const d = Math.hypot(dx, dz);
    const min = s.r + r;
    if (d >= min) return null;
    if (d < 1e-6) return [min, 0];
    return [(dx / d) * (min - d), (dz / d) * (min - d)];
  }
  // into the box's frame (turned by yaw as three.js turns things about y)
  const dx = x - s.x;
  const dz = z - s.z;
  const lx = dx * s.c - dz * s.s;
  const lz = dx * s.s + dz * s.c;
  const qx = clamp(lx, -s.hw, s.hw);
  const qz = clamp(lz, -s.hd, s.hd);
  let ox = lx - qx;
  let oz = lz - qz;
  const d = Math.hypot(ox, oz);
  if (d >= r) return null;
  let px;
  let pz;
  if (d > 1e-6) {
    px = (ox / d) * (r - d);
    pz = (oz / d) * (r - d);
  } else {
    // inside it: out the nearest side
    const toX = s.hw - Math.abs(lx);
    const toZ = s.hd - Math.abs(lz);
    if (toX < toZ) {
      px = Math.sign(lx || 1) * (toX + r);
      pz = 0;
    } else {
      px = 0;
      pz = Math.sign(lz || 1) * (toZ + r);
    }
  }
  // back out of its frame
  return [px * s.c + pz * s.s, -px * s.s + pz * s.c];
}

// Is the straight way from a to b (each { x, z }) clear of what's solid?
// Sampled every `step` metres as a point of radius r, against the solids
// near each sample (createSolids' near). The enemies' line of sight, and a
// search's sweep.
export function lineClear(solids, a, b, { step = 1, r = 0.2 } = {}) {
  if (!solids?.near) return true;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l = Math.hypot(dx, dz);
  const n = Math.max(1, Math.ceil(l / step));
  for (let i = 1; i < n; i++) {
    const x = a.x + (dx * i) / n;
    const z = a.z + (dz * i) / n;
    for (const sol of solids.near(x, z, r + 0.5)) if (pushOut(sol, x, z, r)) return false;
  }
  return true;
}

// Is a step to (x, z) into something solid, for one who isn't you (a person,
// a creature: actors.js's avoider)? A body of radius r against the solids
// there, a wall as much as a tree. `y`: its feet, so what it stands on or
// walks under isn't in its way (as walk() reads `top` and `base`). `from`:
// where it stands now; a solid it's already in (a keeper under a stall's
// roof, a guard in a doorway whose building is one box) lets it out.
export function blocked(solids, x, z, { r = 0.4, y = null, from = null } = {}) {
  if (!solids?.near) return false;
  for (const sol of solids.near(x, z, r + 0.5)) {
    if (y != null && sol.top != null && y >= sol.top - 0.05) continue;
    if (y != null && sol.base != null && y + 1.7 < sol.base) continue;
    if (!pushOut(sol, x, z, r)) continue;
    if (from && pushOut(sol, from.x, from.z, r)) continue;
    return true;
  }
  return false;
}

// ── What's underfoot ──

const onFloor = (f, x, z) => {
  if (f.r != null) return Math.hypot(x - f.x, z - f.z) <= f.r;
  const dx = x - f.x;
  const dz = z - f.z;
  const c = Math.cos(f.yaw ?? 0);
  const s = Math.sin(f.yaw ?? 0);
  return Math.abs(dx * c - dz * s) <= f.hw && Math.abs(dx * s + dz * c) <= f.hd;
};

// Lava is not waded: a world's `crust` is its lava's level, and what stands
// where the land dips under it stands on its skin, CRUST metres in (the
// glow round the ankles). The lake's bed was walked like any ground, under
// the glowing plane with the camera beneath it (Sullust's lake, Mustafar's
// rivers); turning lava into a wall instead would cut Mustafar's fortress
// and its camp off from the landing, which only its channels join.
export const CRUST = 0.12;

// The height of what you'd stand on at (x, z), coming down from `y`: the
// land, or the highest floor there that isn't over your head
export function groundAt(world, x, z, y = Infinity, step = WALK.step) {
  let g = world.heightAt(x, z);
  // (lava has a skin: nobody goes under it, CRUST)
  if (world.crust != null && g < world.crust - CRUST) g = world.crust - CRUST;
  if (world.floors)
    for (const f of world.floors) if (!f.off && f.y <= y + step && f.y > g && onFloor(f, x, z)) g = f.y;
  return g;
}

// Set down somewhere with no walk to it (a quest's move, a way back out of a
// zone, one of a site's people when first seen): with a height to go by (the
// one you left by, a zone's own), the nearest floor at or under it, a step's
// reach `near` over; with none, the highest floor there, which is what a
// site's people on its decks and pads are placed by.
export function setDown(world, x, z, y = null, near = 2) {
  return y == null ? groundAt(world, x, z) : groundAt(world, x, z, y, near);
}

// The height to go by on the way back out of a zone: the one you went in at
// (`outside`: [x, z, yaw, y] as you went in), if you went in by its door,
// within `reach` of where it puts you back. The highest floor at Bespin's
// corridor's door is a roof 19 m up.
export const leftAt = (outside, [bx, bz], reach = 12) => (outside?.[3] != null && Math.hypot(outside[0] - bx, outside[1] - bz) <= reach ? outside[3] : null);

// A zone's own ceiling (its room's height over its origin, 30 m where it
// says none): what one set down in its room stands under. Null outside it.
export function zoneTop(zone, x, z) {
  if (!zone) return null;
  const b = zone.inside.bounds;
  if (b && (Math.abs(x - zone.origin[0]) > b[0] + 2 || Math.abs(z - zone.origin[2]) > b[1] + 2)) return null;
  return zone.origin[1] + (b?.[2] ?? 30);
}

// A floor that has come (a level cell's, streamed in or back: level/
// colliders.js): marked with when, so whoever stood there before it did is
// placed afresh on it (footing).
let comings = 0;
export const floorCame = (f) => {
  f.came = ++comings;
  return f;
};

// You, put somewhere at a stroke (scene.js's putAt and teleport): set down
// (setDown) and still. While you are in a zone the level's cells are away,
// so on the way out the door's floor is often not back yet and you were
// stood at the land under it, on Bespin the fall line, and left there. The
// record this gives back is kept, and resettle sets you down again by the
// same height as floors come there (floorCame), till you have walked off
// (WALKED metres; then it gives null and the record is dropped).
const WALKED = 3;
export function putDown(world, st, x, z, y = null, near = 2) {
  // (no height to go by, on a game level over real ground: from just over it, firstFrom)
  if (y == null && Number.isFinite(firstFrom(world, x, z))) {
    y = firstFrom(world, x, z);
    near = 0;
  }
  st.x = x;
  st.z = z;
  st.y = setDown(world, x, z, y, near);
  st.vx = st.vz = st.vy = 0;
  st.grounded = true;
  return { x, z, y, near, seen: comings };
}
export function resettle(world, st, put) {
  if (!put || Math.hypot(st.x - put.x, st.z - put.z) > WALKED) return null;
  if (comings === put.seen) return put;
  const came = world.floors?.some((f) => f.came > put.seen && !f.off && onFloor(f, st.x, st.z));
  put.seen = comings;
  if (came) {
    st.y = setDown(world, st.x, st.z, put.y, put.near);
    st.vy = 0;
    st.grounded = true;
  }
  return put;
}

// Where one who isn't you stands at (x, z): as you would, by the height it is
// at. Placed by the highest floor every frame, whoever walked under a bridge
// deck was stood on it (Utapau's, 20 m over the sinkhole's floor; Mygeeto's
// chasm), a hostile after you among them. `foot` is the figure's own memory,
// { y, x, z, seen, edge }, empty at first: then it is set down (setDown,
// under its `level` if the site keeps it to one), and from there takes the
// nearest floor at or under it, down off an edge as you fall, and up no more
// than CLIMB: what `drops` lets it step down from (a kerb, a low platform's
// edge) it gets back up, which a walker's own step would not. A level's
// floors stream in after its people are stood: one whose floor has come
// since (floorCame), over it or under, is set down again; so is one moved
// more than LEAP at once (a respawn, a quest's move: no walk).
// A drop of more than CLIMB counts once it is SEAM past where the floor
// ended: a level's deck is plates laid edge to edge, a hair apart, and one
// frame's step into the gap read the land far below, with no climb back.
export const CLIMB = 2;
const LEAP = 12;
const SEAM = 0.6;
// Where one is first set down from, with no `level` of its own: on a game
// level over real ground (`levelGround`: a pack's terrain, no `fall`), just
// FIRST metres over the land, so a porch or a terrace carries it and a roof
// does not (Naboo's palace guards stood 53 to 60 m up on its roof, Theed's
// people on theirs, Geonosis's clones on the canyon's rim); elsewhere (decks
// over the void, a world of the site's own floors) from the sky as before.
export const FIRST = 6;
export const firstFrom = (world, x, z, level = null) => level ?? (world.levelGround && world.fall == null ? world.heightAt(x, z) + FIRST : Infinity);

export function footing(world, x, z, foot, level = Infinity, first = level) {
  const seen = foot.seen ?? 0;
  foot.seen = comings;
  let fresh = foot.y == null || Math.abs(x - foot.x) > LEAP || Math.abs(z - foot.z) > LEAP;
  if (!fresh && comings > seen && world.floors) for (const f of world.floors) if (f.came > seen && !f.off && onFloor(f, x, z)) fresh = true;
  const g = fresh ? groundAt(world, x, z, Math.min(level, first)) : groundAt(world, x, z, Math.min(level + WALK.step, foot.y + CLIMB), 0);
  if (!fresh && g < foot.y - CLIMB) {
    // (the edge: where it last had the floor under it)
    foot.edge ??= [foot.x, foot.z];
    foot.x = x;
    foot.z = z;
    // (unless its floor went from under it where it stands: a trapdoor, a cell gone)
    const gone = world.floors?.some((f) => f.off && Math.abs(f.y - foot.y) < 0.01 && onFloor(f, x, z));
    if (!gone && Math.hypot(x - foot.edge[0], z - foot.edge[1]) < SEAM) return foot.y;
  }
  foot.edge = null;
  foot.x = x;
  foot.z = z;
  foot.y = g;
  return g;
}

// Would a step from `from` to (x, z) take one who isn't you off the edge of
// what it stands on (actors.js's avoider)? On a world of floors (Coruscant's
// platforms, Kamino's decks, a reactor's gantry) the land is far below, and
// a roamer that left its deck was drawn down there, gone from sight. `by`:
// how far down counts (a step or a ramp isn't a fall); `level`: the floor
// it's kept to, as groundAt reads it.
export function drops(world, from, x, z, { level = Infinity, by = CLIMB } = {}) {
  if (!world.floors?.length) return false;
  return groundAt(world, x, z, level) < groundAt(world, from.x, from.z, level) - by;
}

// Is (x, z) over the void, on a world with nothing under its floors (its
// `fall` line: Bespin, Coruscant, Kamino)? A level's floors stream in after
// its people are stood, and until theirs came they walked the bare land far
// below, off the footprint of the pad that then came without them (Boba Fett
// on Kamino, 340 m under his). One there takes no step (actors.js's avoider)
// and is set down on its floor when it comes (footing).
export function overVoid(world, x, z, level = Infinity) {
  // (at the line as under it: a site with no ground at all has its land at its fall line)
  return world.fall != null && groundAt(world, x, z, level) <= world.fall;
}

// The nearest floor to one stood over the void (overVoid), within `reach`:
// the point on it nearest (x, z), `inside` metres in from its edge. A site's spot
// a metre or two off its pad's footprint has no floor that will ever come
// there, and whoever waits on it waits on the sea bed (Boba Fett's, 2 m off
// his pad): actors.js moves it here instead. Null when none is in reach.
export function nearestFloor(world, x, z, { level = Infinity, reach = 6, inside = 0.5 } = {}) {
  let best = null;
  for (const f of world.floors ?? []) {
    if (f.off || f.y > level + WALK.step || (world.fall != null && f.y <= world.fall)) continue;
    let px;
    let pz;
    if (f.r != null) {
      const d = Math.hypot(x - f.x, z - f.z) || 1;
      const k = Math.min(1, Math.max(0, f.r - inside) / d);
      px = f.x + (x - f.x) * k;
      pz = f.z + (z - f.z) * k;
    } else {
      const c = Math.cos(f.yaw ?? 0);
      const s = Math.sin(f.yaw ?? 0);
      const lx = clamp((x - f.x) * c - (z - f.z) * s, -Math.max(0, f.hw - inside), Math.max(0, f.hw - inside));
      const lz = clamp((x - f.x) * s + (z - f.z) * c, -Math.max(0, f.hd - inside), Math.max(0, f.hd - inside));
      px = f.x + lx * c + lz * s;
      pz = f.z - lx * s + lz * c;
    }
    const d = Math.hypot(px - x, pz - z);
    if (d <= reach && (!best || d < best.d || (d === best.d && f.y > best.y))) best = { x: px, z: pz, y: f.y, d };
  }
  return best && { x: best.x, z: best.z, y: best.y };
}

// ── On foot ──

// a jump asked for: `true` (pressed this step, on the ground), or a press
// (lib/press.js's createPress, aged by the scene each step with whether you
// stood): a jump pressed a moment before the feet touch lands, and one a
// moment after running off an edge still goes (the coyote time); a press is
// taken once
function jumpNow(s, jump) {
  if (jump && typeof jump.take === 'function') return jump.take();
  return s.grounded && Boolean(jump);
}

export function walker(x = 0, z = 0, y = 0, yaw = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, grounded: true, speed: 0, air: 0, wading: 0 };
}

// input: { x (strafe, -1 left … 1 right), y (-1 back … 1 forward), run,
// jump (pressed this frame, or a press: jumpNow), heading (the camera's yaw: forward is
// (sin, cos) of it) }; returns what happened: { landed (the speed you hit
// the ground at), jumped, bumped }
export function walk(s, input, dt, world, rules = WALK) {
  const out = { landed: 0, jumped: false, bumped: false };
  const mag = Math.min(1, Math.hypot(input.x, input.y));
  const h = input.heading ?? 0;
  // the way the stick points, in the world
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const rx = -Math.cos(h); // (the camera's right, looking along +z, is -x)
  const rz = Math.sin(h);
  let dx = fx * input.y + rx * input.x;
  let dz = fz * input.y + rz * input.x;
  const dl = Math.hypot(dx, dz);
  if (dl > 1e-6) {
    dx /= dl;
    dz /= dl;
  }
  const top = (input.run ? rules.run : rules.walk) * mag * (s.wading > 0.3 ? 0.55 : 1);
  const want = [dx * top, dz * top];
  const a = (s.grounded ? rules.accel : rules.air) * dt;
  const tx = want[0] - s.vx;
  const tz = want[1] - s.vz;
  const tl = Math.hypot(tx, tz);
  const k = tl > a ? a / tl : 1;
  s.vx += tx * k;
  s.vz += tz * k;

  // across the ground
  const was = { x: s.x, z: s.z };
  let nx = s.x + s.vx * dt;
  let nz = s.z + s.vz * dt;
  // what's too steep to walk up stops you (you can still come down it)
  if (s.grounded) {
    const g0 = groundAt(world, s.x, s.z, s.y, rules.step);
    const g1 = groundAt(world, nx, nz, s.y, rules.step);
    const n = world.normalAt ? world.normalAt(nx, nz) : [0, 1, 0];
    if (g1 > g0 + 0.02 && n[1] < rules.steep) {
      // slide along it: keep only the part of the step across the slope
      const sx = n[0];
      const sz = n[2];
      const sl = Math.hypot(sx, sz) || 1;
      const into = (s.vx * sx + s.vz * sz) / sl;
      if (into < 0) {
        s.vx -= (into * sx) / sl;
        s.vz -= (into * sz) / sl;
        nx = s.x + s.vx * dt;
        nz = s.z + s.vz * dt;
        out.bumped = true;
      }
    }
  }
  // out of whatever's solid
  if (world.solids)
    for (let pass = 0; pass < 2; pass++)
      for (const sol of world.solids.near(nx, nz, rules.radius + 1)) {
        if (sol.top != null && s.y >= sol.top - 0.05) continue; // stood on it, or over it
        if (sol.base != null && s.y + 1.7 < sol.base) continue; // under it
        const p = pushOut(sol, nx, nz, rules.radius);
        if (!p) continue;
        nx += p[0];
        nz += p[1];
        out.bumped = true;
      }
  // and not past the edge of the world
  const r = Math.hypot(nx, nz);
  if (world.reach && r > world.reach) {
    nx *= world.reach / r;
    nz *= world.reach / r;
    out.bumped = true;
  }
  // and not out into water too deep to wade (worlds that say so: wadeMax)
  const held = shoreStep(world, s, nx, nz);
  if (held) {
    nx = held[0];
    nz = held[1];
    out.bumped = true;
  }
  s.x = nx;
  s.z = nz;
  // (what it actually moved, for the legs)
  s.speed = Math.hypot(s.x - was.x, s.z - was.z) / Math.max(dt, 1e-6);
  if (out.bumped) {
    s.vx = (s.x - was.x) / Math.max(dt, 1e-6);
    s.vz = (s.z - was.z) / Math.max(dt, 1e-6);
  }

  // up and down
  const g = Math.max(groundAt(world, s.x, s.z, s.y, rules.step), solidTop(world, s.x, s.z, s.y, rules));
  if (jumpNow(s, input.jump)) {
    s.vy = rules.jump;
    s.grounded = false;
    out.jumped = true;
  }
  if (s.grounded) {
    // follow the ground down a slope, or up a step
    if (g <= s.y + rules.step && g >= s.y - rules.step * 1.6) {
      s.y = g;
      s.vy = 0;
    } else s.grounded = false;
  }
  if (!s.grounded) {
    s.vy -= rules.gravity * dt;
    s.y += s.vy * dt;
    s.air += dt;
    if (s.y <= g) {
      out.landed = -s.vy;
      s.y = g;
      s.vy = 0;
      s.grounded = true;
      s.air = 0;
    }
  }
  // wading: how deep in the water you are
  s.wading = world.water != null ? clamp((world.water - s.y) / rules.wade, 0, 1) : 0;
  if (world.water != null && s.y < world.water - rules.wade) {
    s.y = world.water - rules.wade; // (no deeper than the knees… or so)
    if (s.vy < 0) s.vy = 0;
  }

  // face the way you're going
  if (mag > 0.08 && dl > 1e-6) s.yaw = turnToward(s.yaw, Math.atan2(dx, dz), rules.turn * dt);
  return out;
}

// Is the water at (x, z) deeper than a world lets anyone wade (its
// `wadeMax`, from the site's water)? A world with no `wadeMax` has no deep
// water to stop at, so this is never true there and nothing about it
// changes. (Pure.)
export function tooDeep(world, x, z) {
  return world.wadeMax != null && world.water != null && world.water - world.heightAt(x, z) > world.wadeMax;
}

// Where a step ends up when it would take someone from the shallows into
// deep water: null if it's fine as it is, otherwise the nearest step that
// is (along the shore, one axis at a time, so you slide rather than stick),
// or where you stand. Someone already in the deep (dropped there by a
// teleport, say) is left to move freely, so they can never be trapped.
export function shoreStep(world, s, nx, nz) {
  if (world.wadeMax == null || !tooDeep(world, nx, nz) || tooDeep(world, s.x, s.z)) return null;
  if (!tooDeep(world, nx, s.z)) return [nx, s.z];
  if (!tooDeep(world, s.x, nz)) return [s.x, nz];
  return [s.x, s.z];
}

// the top of anything low enough to stand on, under you
function solidTop(world, x, z, y, rules) {
  if (!world.solids) return -Infinity;
  let top = -Infinity;
  for (const s of world.solids.near(x, z, 0.5)) {
    if (s.top == null || s.top > y + rules.step) continue;
    if (pushOut(s, x, z, 0.05)) top = Math.max(top, s.top);
  }
  return top;
}

// ── Riding ──

// spec: { top (m/s), boost?, accel, brake, turn (rad/s at speed), hover
// (m over the ground; 0 runs on it), fly? ({ alt, climb, floor }: it flies,
// jump climbing it at climb m/s to alt over the ground, never under floor;
// `water`: over the water, not the bed under it),
// bank, radius, grip (0…1: how much it keeps going the way it's pointed) }
// the rides' bank spring: about the old ease's pace (it settled in a fifth
// of a second), damped to ring once (ζ ≈ 0.7, a few per cent over)
export const BANK = { k: 60, c: 11 };

export function rider(x, z, y, yaw = 0) {
  return { x, y, z, yaw, speed: 0, vx: 0, vz: 0, vy: 0, bank: 0, bankV: 0, pitch: 0, grounded: true };
}

export function ride(s, input, dt, world, spec) {
  const out = { hit: 0 };
  const boost = input.run && spec.boost ? spec.boost : spec.top;
  const want = input.y >= 0 ? input.y * boost : input.y * spec.top * 0.35;
  const rate = want > s.speed ? spec.accel : spec.brake;
  s.speed += clamp(want - s.speed, -rate * dt, rate * dt);
  // turning: sharper slow, steadier fast
  const turn = spec.turn * (0.35 + 0.65 * Math.min(1, Math.abs(s.speed) / 6)) * (s.speed < 0 ? -1 : 1);
  s.yaw -= input.x * turn * dt;
  // the bank into the turn, on a spring: it leans a touch past and rings
  // back, which reads as weight (a first-order ease only ever follows)
  [s.bank, s.bankV] = springStep(s.bank, s.bankV ?? 0, input.x * Math.min(1, Math.abs(s.speed) / spec.top) * spec.bank, BANK.k, BANK.c, dt);
  // its velocity swings round to where it's pointed (a hover vehicle drifts)
  const fx = Math.sin(s.yaw) * s.speed;
  const fz = Math.cos(s.yaw) * s.speed;
  const grip = 1 - Math.pow(1 - (spec.grip ?? 0.9), dt * 10);
  s.vx += (fx - s.vx) * grip;
  s.vz += (fz - s.vz) * grip;
  let nx = s.x + s.vx * dt;
  let nz = s.z + s.vz * dt;
  if (world.solids)
    for (const sol of world.solids.near(nx, nz, spec.radius + 1)) {
      if (sol.top != null && s.y >= sol.top) continue;
      const p = pushOut(sol, nx, nz, spec.radius);
      if (!p) continue;
      nx += p[0];
      nz += p[1];
      // hit it: lose most of the speed into it
      const pl = Math.hypot(p[0], p[1]) || 1;
      const into = -(s.vx * p[0] + s.vz * p[1]) / pl;
      if (into > 0) {
        out.hit = Math.max(out.hit, into);
        s.vx += ((p[0] / pl) * into * 1.4);
        s.vz += ((p[1] / pl) * into * 1.4);
        s.speed *= 0.35;
      }
    }
  const r = Math.hypot(nx, nz);
  if (world.reach && r > world.reach) {
    nx *= world.reach / r;
    nz *= world.reach / r;
    s.speed *= 0.6;
  }
  s.x = nx;
  s.z = nz;
  // its height: held over the ground (or the water), eased
  let g = groundAt(world, s.x, s.z, s.y + 2, 2);
  // (a flyer only where its spec says `fly.water`: held over the water, not sunk to the bed)
  if (world.water != null && (spec.hover > 0 || spec.fly?.water)) g = Math.max(g, world.water);
  const ahead = groundAt(world, s.x + Math.sin(s.yaw) * 3, s.z + Math.cos(s.yaw) * 3, s.y + 2, 2);
  s.pitch += (Math.atan2(ahead - g, 3) * 0.6 - s.pitch) * Math.min(1, dt * 6);
  const target = g + (spec.hover ?? 0);
  if (spec.hover > 0) {
    // a hover: springs to its height, can be thrown off a crest
    s.vy += ((target - s.y) * 30 - s.vy * 7) * dt;
    s.vy -= 2 * dt;
    s.y += s.vy * dt;
    if (s.y < g + 0.15) {
      s.y = g + 0.15;
      s.vy = Math.max(0, s.vy);
    }
  } else if (spec.fly) {
    // a flyer (an airspeeder): climbs while jump is held, up to fly.alt
    // over the ground, sinks at half that otherwise, and never goes under
    // fly.floor (a city with nothing under its platforms)
    const top = Math.max(g + spec.fly.alt, (spec.fly.floor ?? -Infinity) + spec.fly.alt);
    const low = Math.max(g, spec.fly.floor ?? -Infinity);
    if (input.jump) s.y = Math.min(top, s.y + spec.fly.climb * dt);
    else s.y = Math.max(low, s.y - spec.fly.climb * 0.5 * dt);
    s.vy = 0;
    s.grounded = s.y <= low + 0.01;
  } else {
    // on its feet: on the ground, jumping when asked
    if (jumpNow(s, input.jump)) {
      s.vy = 5.2;
      s.grounded = false;
    }
    if (!s.grounded) {
      s.vy -= 15 * dt;
      s.y += s.vy * dt;
      if (s.y <= target) {
        s.y = target;
        s.vy = 0;
        s.grounded = true;
      }
    } else s.y = target;
  }
  return out;
}
