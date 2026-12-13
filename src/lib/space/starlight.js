// How much of its star's light a world takes, by how far out it is: the
// square of the distance, as light falls off, held between a most and a
// least so a picture with one exposure can show both ends. A world close in
// is bright, one far out dim, and a world with no star takes none: it shows
// by the light of space alone. Pure (no three.js), so it runs in Node; the
// universe map's lights (universe/lighting.js) and the generated systems'
// (expanse/scene/near.js, rogues.js) both read it.
//
// STARLIGHT = { most, least }: the share at the nearest and at the farthest
// lightShare(dist, full, { most, least } = STARLIGHT) → the share of the star's light at
//   `dist` from it, 1 at `full` (the distance its light is at full strength)
// FULL_RADII: { class: radii }: how many of its own radii out a generated star of a class
//   lights at full strength (a hot star lights further); fullOf(star) → that distance, for
//   { size, class } (a star with its own `full` keeps it)
// SPACE_LIGHT = { colour, key, back }: the light of space on a world with no star, as two
//   faint lights from opposite ways (no day side: neither is a sun), linear [r, g, b] each
//   spaceSuns(space = null) → { key: [r, g, b], back: [r, g, b] }, leaned toward the colour
//   of the space the world is in ({ colour, k }: sky/place.js's spaceLightAt), never dimmer

// (the least is a twenty-fifth: on a screen that is still a third of the way up from black, a
// world dim against its star's inner ones and never lost; a tenth read as nearly lit)
export const STARLIGHT = Object.freeze({ most: 1.3, least: 0.04 });

export function lightShare(dist, full, { most = STARLIGHT.most, least = STARLIGHT.least } = STARLIGHT) {
  if (!(dist > 0) || !(full > 0)) return most;
  const k = full / dist;
  return Math.min(most, Math.max(least, k * k));
}

// (a generated system's full is where it lights a world as the Sun lights the Earth: its habitable belt, which
// the generator forms its worlds round, systems.js's planetsOf and tables.js's ZONES. Counted in its own radii it is
// further out round a hotter star, as the true one is (with the square of the star's heat), pressed far harder, as
// the generator presses every distance: a sun's is eight radii out, a red dwarf's under six, a blue giant's
// fourteen, a white dwarf's and a pulsar's dim for their size. Its scorched worlds are at the most, the belt's near
// full, and each one past the frost line plainly dimmer, down to the least)
export const FULL_RADII = Object.freeze({ O: 14, B: 11.5, A: 9.5, F: 8.4, G: 7.8, K: 6.6, M: 5.6, 'white dwarf': 4.6, neutron: 3.5 });
export const fullOf = (star) => star.full ?? star.size * (FULL_RADII[star.class] ?? 5);

// (the night sky's own blue-white, a ninth of a sun at its brightest side
// and half that from behind: enough to tell a dark world from the sky it's
// against and see its ground, never a day; a seventh lit a pale ocean world
// nearly as a sun's)
export const SPACE_LIGHT = Object.freeze({ colour: Object.freeze([0.62, 0.7, 1]), key: 0.11, back: 0.055 });

export function spaceSuns(space = null) {
  const k = space && space.k > 0 ? Math.min(1, space.k) : 0;
  const c = SPACE_LIGHT.colour.map((v, i) => (k > 0 ? v + (space.colour[i] - v) * 0.6 * k : v));
  // (in a region's glow there is more of it)
  const lift = 1 + 0.5 * k;
  return { key: c.map((v) => v * SPACE_LIGHT.key * lift), back: c.map((v) => v * SPACE_LIGHT.back * lift) };
}
