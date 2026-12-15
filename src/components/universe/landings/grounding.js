// A person on a landing stands on its ground: the rules. The map's one
// shadow box is the ship's while you fly (../spaceLight.js fits it round
// its hero); on foot the hero is the ground round whoever walks, so the
// key's shadow falls from the crew, the ship parked by them and the rocks
// onto the ground they stand on. And under each figure a soft dark spot,
// which is all the contact a level without a shadow map has, and under a
// shadow map only the last of it: the dark where a foot meets the ground,
// which a map of a few centimetres a texel cannot hold.
//
// SHADE: reach (metres), the round the walker the box takes in, by detail
//   level: wider where the map has the texels for it; lift (metres), how
//   far over the ground its middle is held, a head's height: the space
//   light asks of its hero's middle whether a world stands between it and
//   the sun, and a point on the planet's own surface is in its shadow
// shadeReach(level) → metres
// texel(level, size) → metres a texel of a `size` px map covers at that reach
// snapTo(q, x, y, t, out = q) → out: q moved to the nearest point whose
//   measures along x and y (unit, at right angles) are whole numbers of t,
//   its measure along their normal kept. The box round the walker moves
//   with them; framed anywhere, a shadow's edge would crawl over the
//   ground as its texels slid under it. Held to whole texels of the map (t
//   a texel's width, x and y the shadow camera's own axes), a step moves
//   the box by texels whole or not at all, and the ground under it reads
//   the same texel as before. A t that is not above nothing leaves q be.
// SPOT: the spot under a figure, without a shadow map and with one:
//   wide (its width over the figure's height) and dark (its middle's alpha)
// spotOf(mapped, tall, high = 0) → { size (metres), dark (0…1) }: under a
//   figure `tall` metres high standing `high` metres off the ground: it
//   shrinks and pales as they leave the ground, gone a metre and a half up
//
// Pure: no three.js.

export const SHADE = Object.freeze({ reach: Object.freeze({ low: 8, mid: 10, high: 12, ultra: 16 }), lift: 2 });
export const shadeReach = (level) => SHADE.reach[level] ?? SHADE.reach.high;
export const texel = (level, size) => (2 * shadeReach(level)) / size;

export const SPOT = Object.freeze({
  bare: Object.freeze({ wide: 0.62, dark: 0.62 }),
  mapped: Object.freeze({ wide: 0.34, dark: 0.5 }),
  gone: 1.5,
});

export function spotOf(mapped, tall, high = 0) {
  const row = mapped ? SPOT.mapped : SPOT.bare;
  const k = Math.min(1, Math.max(0, high) / SPOT.gone);
  return { size: row.wide * tall * (1 - 0.6 * k), dark: row.dark * (1 - k) };
}

export function snapTo(q, x, y, t, out = q) {
  if (!(t > 0)) {
    out[0] = q[0];
    out[1] = q[1];
    out[2] = q[2];
    return out;
  }
  const qx = q[0] * x[0] + q[1] * x[1] + q[2] * x[2];
  const qy = q[0] * y[0] + q[1] * y[1] + q[2] * y[2];
  const dx = Math.round(qx / t) * t - qx;
  const dy = Math.round(qy / t) * t - qy;
  const a = q[0] + x[0] * dx + y[0] * dy;
  const b = q[1] + x[1] * dx + y[1] * dy;
  const c = q[2] + x[2] * dx + y[2] * dy;
  out[0] = a;
  out[1] = b;
  out[2] = c;
  return out;
}
