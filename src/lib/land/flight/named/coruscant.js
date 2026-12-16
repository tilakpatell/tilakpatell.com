// Coruscant on Astra's ground, prepared: its row, in namedAstra.js's shape, kept in a file of its own until "add a
// world" is a file (the named worlds lane's recipe, issue #2900). Not in NAMED_ASTRA yet, so nothing reads it but
// its test: the site's Coruscant is the hand-made one, to the byte.
//
// Coruscant (the atlas: Core Worlds, square L-9, the Corusca sector; "Ecumenopolis · City megastructure ·
// Mountainous (Historically) · Temperate (artificial)"): one city over the whole planet, 12,240 km across, a day of
// 24 hours, four moons. Astra makes no rock world that size and no wet world under 55 % sea, and Coruscant has no
// seas: its base is a dry, temperate planet of a G star with two moons, 5,972 km in radius at 305 K and 0.76 bar,
// the bedrock under the city, drawn at Coruscant's own radius in the city's grey from orbit.
//
// What stands on it is the owner's and is carried whole (planetTables.js's row): the Senate, the Jedi Temple, a
// landing platform, the film-made tower as the nearest city (its hero) and the towers, slabs and needles on their
// lot grid out to the haze (its clutter). Its spot is a level upland where all three places stand as they were.

export const CORUSCANT = Object.freeze({
  id: 'coruscant',
  on: false,
  ground: 1,
  base: 'u1:mw:15962:1',
  astra: Object.freeze({ r: 6120, tint: 0x8a8178, cloud: 0.22, spin: 1.0, tilt: 18, temp: 293 }),
  spot: Object.freeze({ lat: 30, lon: -60 }),
  style: null,
  needs: Object.freeze([
    'a city to the horizon as cover: towers on a lot grid from the ground to orbit, where the owner\'s clutter stops (the ground and cover lane)',
    'the city\'s lights on its night side, seen from orbit (the sky lane)',
    'four moons in its sky: the base has two (a named world\'s own moons in its row, the named worlds lane)',
  ]),
});
