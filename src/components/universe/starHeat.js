// A star flown too near: its pull and its heat on the ship, as plain numbers
// (tested in Node). pullScene.js draws the ship in by it; the scene takes its
// heat off the shields and lights the glare. The owner's ask (2026-12-05):
// "stars affect your ship if you get extremely close".
//
// Every star has a hot zone: from its surface out to STAR_HEAT.edge of its
// radii from its middle. That is the ring the autopilot keeps a solid's
// middle clear of (ship.js: r + 0.3 r), so a trip that steers round a star
// or parks off one, and every world round one, is outside it: only a pilot
// who flies in feels it. Inside it, by how deep in (0 at its edge, 1 at the
// surface):
// - its pull, a drift toward its middle, as the square of that: nothing at
//   the edge and STAR_HEAT.pull map units a second at the surface. Past the
//   cruise and short of the boost: cruise and it has you, boost and you're
//   out, as no black hole short of its point of no return outpulls the
//   boost (maw.js).
// - its heat, `k`, that eased. The shields burn at STAR_HEAT.burn a second
//   times k², none come back while it lasts, and at the surface it takes
//   full shields in two seconds.
// A star solid out past its body (the pulsar, to the edge of its glare: deep.js's
// PULSAR_GLARE) says so (`glare`, its radius), and its zone is counted from
// there, so the heat is felt outside what stops the ship.
// A glow with no star (lighting.js's GLOWS) has no surface and no heat; a
// solid is a star only when it says so (`hot`: a generated system's
// companions, expanse/scene/near.js), as its lights are the primaries alone.
//
// STAR_HEAT = { edge, pull, burn, deep }
// HEAT_WORDS = { near, deep }: the HUD's note, on coming in and past `deep`
// isStar(o) → whether a light or a solid is a star that burns
// hotEdge(r) → how far from a star of radius r its zone starts
// surfaceOf(star) → where its heat counts from: its `glare` if it has one, else its radius
// heatAt(x, y, z, star) → { k, v: [vx, vy, vz], d, star } | null outside its zone
// hottest(x, y, z, ...lists) → the heatAt of the star in any list that has the
//   ship hardest, or null
// driftOf(heat, dt, keep = STAR_HEAT.keep) → [dx, dy, dz]: its pull over dt, no
//   further in than `keep` off its surface (the step holds a ship off it, and
//   a pull after the step must not undo that)
// burnOf(k, dt) → the shields its heat takes in dt
//
// It imports nothing, so ship.js and the place cards can read a star's zone
// without a cycle.

export const STAR_HEAT = Object.freeze({
  edge: 1.3, // its radii from its middle
  pull: 7, // map units a second toward it at its surface (the cruise is 3.3, the boost 12)
  burn: 50, // the shields a second at its surface
  deep: 0.6, // the heat past which the HUD says the hull's going
  keep: 0.15, // how far off its surface the pull leaves a ship: ship.js's SHIP.radius (the test holds them equal)
});

export const HEAT_WORDS = Object.freeze({
  near: 'Too close to the star: its heat is burning through the shields',
  deep: 'The hull’s burning: boost away from the star',
});

export const isStar = (o) => Boolean(o && !o.glow && o.r > 0 && (o.hot || o.strength > 0));
export const hotEdge = (r) => r * STAR_HEAT.edge;
export const surfaceOf = (star) => star.glare ?? star.r;

export function heatAt(x, y, z, star) {
  const dx = x - star.at[0];
  const dy = y - star.at[1];
  const dz = z - star.at[2];
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz); // (not Math.hypot: every frame)
  const surface = surfaceOf(star);
  const edge = hotEdge(surface);
  if (d >= edge || d < 1e-6) return null;
  const deep = Math.min(1, (edge - d) / (edge - surface));
  const s = (STAR_HEAT.pull * deep * deep) / d;
  return { k: deep * deep * (3 - 2 * deep), v: [-dx * s, -dy * s, -dz * s], d, star };
}

export function hottest(x, y, z, ...lists) {
  let best = null;
  for (const list of lists)
    for (const o of list) {
      if (!isStar(o)) continue;
      const h = heatAt(x, y, z, o);
      if (h && (!best || h.k > best.k)) best = h;
    }
  return best;
}

export function driftOf(h, dt, keep = STAR_HEAT.keep) {
  const [vx, vy, vz] = h.v;
  const go = Math.sqrt(vx * vx + vy * vy + vz * vz) * dt;
  const room = Math.max(0, h.d - surfaceOf(h.star) - keep);
  const k = go > room ? room / go : 1;
  return [vx * dt * k, vy * dt * k, vz * dt * k];
}

export const burnOf = (k, dt) => STAR_HEAT.burn * k * k * dt;
