// The universe's walk on the flight's chart: out of the ship and on foot on
// any planet the flight flies, at the universe's pace, with its jump, and its
// feet on the ground that's drawn.
//
// The walk is the universe's own (universe/shared/foot.js's walk, on a
// sphere in the map's units, METRE to the metre). Here it walks the planet's
// own sphere: a round planet's (spec.round: its radius in metres), or, for a
// plane world (the fifty), a sphere so big (PLANE_R) its ground is flat for
// as far as anyone walks. The walker's place on it is read through the
// flight's chart (lib/land/flight/sphere.js chartOf, round the spec's spot,
// as its field is), so a walker is where the flight draws the ground: x and z
// on the chart, its height the ground's under it plus how high it jumped.
//
// `ground.heightAt(x, z)` is the ground drawn (the flight's groundAt: the
// finest leaf in under a point, else the field). Where it has nothing (NaN)
// the walker keeps the last height it stood at, so it's never NaN. A step
// that would take it into the sea or the lava (under the water's level plus
// SHORE) and deeper than it was is refused: it turns, and stands.
//
// Pure: three.js-free, it reads the light face and the flight's sphere.
//
//   PLANE_R → metres: a plane world's sphere
//   SHORE → metres over the water's level: as far down as a walker goes
//   createFooting(spec, ground) → { R, chart, stand(x, z, yaw) → w,
//     step(w, input, dt, obstacles: [{ x, z, r }] in metres) → w, at(w) → [x, y, z] metres,
//     floor(x, z) → metres, yaw(w) → radians, frame(w, tall, p?, yaw?) → { head, n, f } in metres
//     (p and yaw: its at(w) and yaw(w), when the caller has them already) }

import { METRE, person, walk } from '../../universe/shared/foot';
import { chartOf, dirOfLatLon } from '../../../lib/land/flight/sphere';

export const PLANE_R = 1e7;
export const SHORE = 0.3;

// the flight's forward for a yaw, on its chart
const forward = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];

export function createFooting(spec, ground) {
  const radius = spec.round?.radius ?? PLANE_R;
  const R = radius * METRE;
  const chart = chartOf(spec.round?.at ?? dirOfLatLon(0, 0), radius);
  const shore = spec.water ? (spec.water.level ?? 0) + SHORE : -Infinity;
  // the last finite height the walker stood on (0 before it's stood anywhere)
  let last = 0;
  const floor = (x, z) => {
    const h = ground.heightAt(x, z);
    return Number.isFinite(h) ? h : last;
  };
  const heightOf = (n) => {
    const [x, z] = chart.toChart(n);
    return ground.heightAt(x, z);
  };

  // a chart direction at (x, z), carried onto the sphere: the difference
  // across a metre either side
  const along = (x, z, [fx, fz]) => {
    const a = chart.toDir(x + fx, z + fz);
    const b = chart.toDir(x - fx, z - fz);
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  };

  const stand = (x, z, yaw) => person(chart.toDir(x, z), along(x, z, forward(yaw)));

  const step = (w, input, dt, obstacles = []) => {
    const next = walk(w, input, dt, R, obstacles.map((o) => ({ n: chart.toDir(o.x, o.z), r: o.r * METRE })));
    if (shore === -Infinity) return next;
    const h = heightOf(next.n);
    // (into the water, and deeper than it was: it stays, turned as it turned)
    if (!(h < shore) || !(h < heightOf(w.n))) return next;
    return { ...next, n: w.n, f: person(w.n, next.f).f, speed: 0, side: 0 };
  };

  const at = (w) => {
    const [x, z] = chart.toChart(w.n);
    const h = ground.heightAt(x, z);
    if (Number.isFinite(h)) last = h;
    return [x, last + (w.h ?? 0) / METRE, z];
  };

  // the way it faces, as the flight's yaw: from a metre behind it to a metre ahead, on the chart
  const yaw = (w) => {
    const k = 1 / radius;
    const ahead = chart.toChart([w.n[0] + w.f[0] * k, w.n[1] + w.f[1] * k, w.n[2] + w.f[2] * k]);
    const behind = chart.toChart([w.n[0] - w.f[0] * k, w.n[1] - w.f[1] * k, w.n[2] - w.f[2] * k]);
    return Math.atan2(-(ahead[0] - behind[0]), -(ahead[1] - behind[1]));
  };

  // the walker for the camera (universe/shared/foot.js's chaseView, with metre: 1)
  const frame = (w, tall, p = at(w), facing = yaw(w)) => {
    const [fx, fz] = forward(facing);
    return { head: [p[0], p[1] + tall * 0.92, p[2]], n: [0, 1, 0], f: [fx, 0, fz] };
  };

  return { R, chart, stand, step, at, floor, yaw, frame };
}
