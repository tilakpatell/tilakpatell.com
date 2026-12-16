// How big a nebula is on the map. A nebula's extent is a distance, not a body: it is drawn on the law that compresses
// the distances between systems, never on the ships' metre and never on the galaxy's own parsec (U: a 10 ly cloud
// would be 61 million units, 500 sectors), so a cloud holds systems as a real one does and a flight through it is
// long. The law, agreed with the real-galaxy lane (#2934, its size audit): a light-year is a fifth of the map's mean
// distance between neighbouring systems, since the true mean between neighbouring stars near the Sun is about 5 ly.
//
// NEIGHBOUR_SPACING: that mean on the map, measured by the real-galaxy lane on main on 2026-12-16 (five generated
//   sectors, 240 to 302 systems each, nearest neighbours in 3D: mean 10,900, median 10,500). When #2934's
//   src/components/universe/sizes.js lands, its neighbourSpacing() replaces this number (betweenSystems(5) is it).
// LIGHT_YEAR: a light-year of a nebula, in map units
// nebulaRadius(ly) → a radius of `ly` light-years, in map units
// SPACINGS: each kind's true radius in neighbour spacings, [least, most]: a remnant 1 to 15 (5 to 75 ly: the Crab's
//   is 5, the Cygnus Loop's about 65), a star-birth cloud 5 to 20 (25 to 100 ly: Orion's is 12 to 15, Carina's
//   about 100, the Lagoon's 25 to 50), a planetary nebula 0.02 to 0.2 (0.1 to 1 ly: the Ring's 0.6, the Helix's 1.4
//   across)
// spacingsOf(r) → a radius in map units as neighbour spacings

export const NEIGHBOUR_SPACING = 10900;
export const LIGHT_YEAR = NEIGHBOUR_SPACING / 5;
export const nebulaRadius = (ly) => ly * LIGHT_YEAR;
export const SPACINGS = Object.freeze({ remnant: Object.freeze([1, 15]), birth: Object.freeze([5, 20]), planetary: Object.freeze([0.02, 0.2]) });
export const spacingsOf = (r) => r / NEIGHBOUR_SPACING;
