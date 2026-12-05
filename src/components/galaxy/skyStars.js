// The stars of a system's sky: every one a system that is there. The
// galaxy's atlas has some 6,900 systems (the films' and the charted, and
// the uncharted of wilds.js); from the one you are in, each of the others
// is a star where it lies (systems.js's courseTo), as bright as its own
// star's light makes it from this far (lib/space/starSky.js: its class's
// light falling with the distance), in its own colour. So a jump moves the
// sky as a real one moves: the near stars swing a long way, the far ones a
// little, and the bright star you flew at is the sun you arrive under. The
// nose put on one is a course to it (pickSeen), as on a named system's
// beacon (skyBeacons.js): the beacons are the stars a pilot knows by name
// and the nearest uncharted; these are all the rest.
//
// They were points thrown at random from the system's seed: a picture of a
// sky, the same thrown again at every visit, none of it anywhere.
//
// The atlas is handed in (`others`, with wilds.js's allWilds), not looked up
// here: the sky is borrowed where there is no jumping, and wilds.js carries
// the atlas. Pure, tested.
//
// SKY_STARS → { light: the sky's exposure, in grid squares; fall: how distance counts; aim: the least brightness
//   the nose can be put on }
// starLum(system) → its light: its stars' classes' together (a named system's, by its suns' sizes)
// skyStarsOf(sys, others, { most, skip }) → { count, ids: [id …], dir: Float32Array (unit xyz), stops: Float32Array,
//   tint: Float32Array (linear rgb), seed: Float32Array (0 … 1, its own), seen: Float32Array (its brightness) }:
//   the `most` brightest of `others` from `sys`, brightest first; `skip`, a Set of ids not among them (the ones
//   the sky draws as beacons)
// aimStars(stars) → [{ id, dir: [x, y, z], seen }]: the ones bright enough to put the nose on

import { lumOf, starSeen, starStops, starTint } from '../../lib/space/starSky';
import { courseTo, distance, liftOf } from './systems';

export const SKY_STARS = Object.freeze({
  light: 40,
  // (the atlas is a flat chart, so its stars thin out with distance as a disc's do, not as a sky's: counted as
  // the square, the far ones would all be lost and the near ones all alike. Distance counts by this power
  // instead, twice it the fall of the light, which gives a disc of stars the mix a sky full has: many faint, few bright)
  fall: 2 / 3,
  aim: 0.37,
});

export function starLum(o) {
  if (o.stars?.length) return o.stars.reduce((sum, cls) => sum + lumOf(cls), 0);
  // (a named system says only how big its suns are in its sky: a sun like Tatooine's first is a sun like ours)
  return (o.suns ?? []).reduce((sum, s) => sum + lumOf('G', s.size ?? 1), 0) || lumOf('G');
}

const seedOf = (id) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100003) / 100003;
};

export function skyStarsOf(sys, others, { most = Infinity, skip = null } = {}) {
  const rows = [];
  for (const o of others) {
    if (o.id === sys.id || skip?.has(o.id)) continue;
    const d = Math.hypot(distance(sys, o), liftOf(o) - liftOf(sys));
    rows.push({ o, stops: starStops(starLum(o), Math.max(d, 0.05) ** SKY_STARS.fall, SKY_STARS.light) });
  }
  rows.sort((a, b) => b.stops - a.stops || (a.o.id < b.o.id ? -1 : 1));
  // (and none that would not show at all)
  let count = Math.min(rows.length, Math.max(0, Math.floor(most)));
  while (count > 0 && starSeen(rows[count - 1].stops).bright <= 0) count--;
  const out = { count, ids: new Array(count), dir: new Float32Array(count * 3), stops: new Float32Array(count), tint: new Float32Array(count * 3), seed: new Float32Array(count), seen: new Float32Array(count) };
  for (let i = 0; i < count; i++) {
    const { o, stops } = rows[i];
    out.ids[i] = o.id;
    out.dir.set(courseTo(sys, o), i * 3);
    out.stops[i] = stops;
    out.tint.set(starTint(o.suns?.[0]?.color ?? '#ffffff'), i * 3);
    out.seed[i] = seedOf(o.id);
    out.seen[i] = starSeen(stops).bright;
  }
  return out;
}

export function aimStars(stars) {
  const out = [];
  for (let i = 0; i < stars.count && stars.seen[i] >= SKY_STARS.aim; i++) out.push({ id: stars.ids[i], dir: [stars.dir[i * 3], stars.dir[i * 3 + 1], stars.dir[i * 3 + 2]], seen: stars.seen[i] });
  return out;
}
