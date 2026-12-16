// Bespin on Astra, prepared: its row, in namedAstra.js's shape, kept in a file of its own until "add a world" is a
// file (the named worlds lane's recipe, issue #2900). Not in NAMED_ASTRA yet, so nothing reads it but its test.
//
// Bespin (the atlas: Outer Rim, square K-18, the Anoat sector; "Gaseous"): a gas giant 118,000 km across, a day of
// 12 hours, two moons, Cloud City floating in its life zone. Its base is a gas giant of a G star with two moons,
// 59,002 km in radius, drawn in Bespin's own peach and cream. A giant has no ground: namedSpec.js gives no Astra spec
// for it, so the site's cloud deck and everything on it (Cloud City, the gas platform, the owner's models) stays as
// it is until a deck can wear Astra's giant round it and in its sky.

export const BESPIN = Object.freeze({
  id: 'bespin',
  on: false,
  ground: 1,
  base: 'u1:mw:6027:2',
  astra: Object.freeze({ r: 59000, tint: 0xe8b48a, spin: 0.5 }),
  spot: Object.freeze({ lat: 0, lon: 0 }),
  style: null,
  needs: Object.freeze([
    'a cloud deck that wears Astra\'s giant: its bands from orbit, its sky round Cloud City, the deck the owner\'s as it is (the named worlds lane; the clouds lane)',
  ]),
});
