// The pair: two characters of a world out on foot at once, one played and
// one who carries on by himself, the rules. Whoever you are not playing
// follows and keeps up, takes cover when hurt or shot at, fights with his
// own weapon, goes back aboard when you do, and never stands in a doorway;
// one key swaps which you play, and the one left carries on from where he
// stood. Any two characters of any world (a ship's crew of two, a world's
// pair): who they are is the caller's, these are only how the one not
// played decides. The craft of switching between two protagonists, as a
// mechanic; nothing of any game's content.
//
// PAIR: start, stop (metres from his spot behind you: off once past start,
//   on till under stop), far (running past it), ease (metres he slows in
//   over), fight (metres: a threat this near is his to fight), cover
//   { hurt (a share of his health under which he looks for cover), shot
//   (seconds a hit keeps him wary), seek (metres he will go for it), gap
//   (metres kept off the thing he hides behind) }, door (metres he keeps
//   clear of a doorway's middle), behind, beside (metres: his spot from
//   you), swap (seconds the camera takes across)
// pairMode({ lead, gap, health, hitAgo, threat, cover, armed }) → 'board' |
//   'cover' | 'fight' | 'follow' | 'hold': what he does this step. lead: the
//   played one's phase ('walk', 'board' or 'in'); gap: metres from his spot;
//   health 0…1; hitAgo: seconds since he was last hit; threat: metres to
//   the nearest foe (null: none); cover: metres to the nearest cover (null:
//   none); armed: whether he carries a weapon
// followPace(gap, st) → { move 0…1, run, st }: his pace toward his spot
//   (set off past start, arrive under stop, no shuffling at the edge)
// coverSpot(things, from, threat) → { x, z } | null: behind the nearest of
//   `things` ({ x, z, r }, on the ground's plane round him) on its far side
//   from `threat` ({ x, z }), no further than cover.seek from `from`
// clearOfDoors(spots, doors) → the first of `spots` ({ x, z }) clear of
//   every door ({ x, z, r? }) by PAIR.door, or the last where none is
// behindOf(at, yaw, side) → { x, z }: his spot, PAIR.behind metres back and
//   PAIR.beside to the `side` (−1 left, +1 right) of one at `at` ({ x, z })
//   facing `yaw` (the flight's chart: forward is (−sin yaw, −cos yaw))
// steerTurn(yaw, dx, dz, k?) → −1…1: the turn input that brings one facing
//   `yaw` round toward (dx, dz) (+ to the right, as foot.js's walk turns)
// swapBlend(t) → 0…1: the camera's way across at a swap, t seconds in
//   (eased both ends, over PAIR.swap)
//
// Pure: no three.js, no DOM.

export const PAIR = Object.freeze({
  start: 2.2,
  stop: 0.5,
  far: 6,
  ease: 2,
  fight: 30,
  cover: Object.freeze({ hurt: 0.5, shot: 2.5, seek: 12, gap: 0.7 }),
  door: 1.6,
  behind: 0.8,
  beside: 1.4,
  swap: 0.45,
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function pairMode({ lead = 'walk', gap = 0, health = 1, hitAgo = Infinity, threat = null, cover = null, armed = true } = {}) {
  if (lead === 'board' || lead === 'in') return 'board';
  const near = threat != null && threat < PAIR.fight;
  const wary = health < PAIR.cover.hurt || hitAgo < PAIR.cover.shot || !armed;
  // (hiding is for when a foe is near and he is hurt, shot at or has nothing to fight with; never so far
  // from you that he is lost: you come first)
  if (near && wary && cover != null && cover < PAIR.cover.seek && gap < PAIR.far * 2) return 'cover';
  if (near && armed && gap < PAIR.far) return 'fight';
  if (gap > PAIR.start) return 'follow';
  return 'hold';
}

export function followPace(gap, st = {}) {
  let going = Boolean(st.going);
  if (!going && gap > PAIR.start) going = true;
  else if (going && gap < PAIR.stop) going = false;
  const move = going ? clamp((gap - PAIR.stop) / PAIR.ease, 0.3, 1) : 0;
  return { move, run: going && gap > PAIR.far, st: { going } };
}

export function coverSpot(things = [], from = { x: 0, z: 0 }, threat = { x: 0, z: 0 }) {
  let best = null;
  let bestD = PAIR.cover.seek;
  for (const o of things) {
    const dx = o.x - threat.x;
    const dz = o.z - threat.z;
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    const k = ((o.r ?? 0) + PAIR.cover.gap) / l;
    const spot = { x: o.x + dx * k, z: o.z + dz * k };
    const d = Math.hypot(spot.x - from.x, spot.z - from.z);
    if (d < bestD) {
      bestD = d;
      best = spot;
    }
  }
  return best;
}

export function clearOfDoors(spots = [], doors = []) {
  for (const s of spots) {
    if (doors.every((d) => Math.hypot(s.x - d.x, s.z - d.z) >= (d.r ?? 0) + PAIR.door)) return s;
  }
  return spots.at(-1) ?? null;
}

export function swapBlend(t) {
  const k = clamp(t / PAIR.swap, 0, 1);
  return k * k * (3 - 2 * k);
}

export function behindOf(at, yaw, side = -1) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  // (right of forward on the ground, y up: north's right is east)
  const rx = -fz;
  const rz = fx;
  return { x: at.x - fx * PAIR.behind + rx * PAIR.beside * side, z: at.z - fz * PAIR.behind + rz * PAIR.beside * side };
}

export function steerTurn(yaw, dx, dz, k = 3) {
  if (!dx && !dz) return 0;
  let d = Math.atan2(-dx, -dz) - yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  // (a larger yaw is round to the left: the turn to the right brings it down)
  return clamp(-d * k, -1, 1);
}
