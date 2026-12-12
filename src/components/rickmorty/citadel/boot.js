// The Citadel's load, in order (./scene.js runs it with the real builders).
//
// The rooms, the crowd's copies and the saucer are fetched at once, beside
// the wait for the Orbitron face; only the concourse, whose Central Finite
// Curve is painted in it (./curve.js), waits for the font; the people, who
// stand in the rooms, wait for the rooms (and stand on the concourse once
// it's built: scene.js adds their group to it). All of it or none, as
// before: lib/settle's allOrUndo, with what was made noted in `made`.
//
// POOL is how many lamps a tier lends round Rick (scene.js's pool of point
// lights): every point light is drawn in every lit material's shader, so
// mid keeps two. nearestLamps picks the n of a list of lamps ([x, y, z,
// colour]) nearest a point on the floor, nearest first, for that pool.

import { allOrUndo } from '../../../lib/settle';

export const POOL = { low: 3, mid: 2, high: 6 };

export const nearestLamps = (lamps, x, z, n) =>
  lamps
    .map((p) => [p, Math.hypot(p[0] - x, p[2] - z)])
    .sort((a, b) => a[1] - b[1])
    .slice(0, n)
    .map((p) => p[0]);

export async function loadCitadel({ font, concourse, rooms, crowd, people, saucer }, made) {
  const fontP = font();
  const roomsP = rooms();
  const crowdP = crowd();
  const saucerP = saucer();
  const concourseP = Promise.resolve(fontP).then(() => concourse());
  const peopleP = roomsP.then((r) => people(r));
  const [c, r, p, cr, s] = await allOrUndo([concourseP, roomsP, peopleP, crowdP, saucerP], made);
  return { concourse: c, rooms: r, people: p, crowd: cr, saucer: s };
}
