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
