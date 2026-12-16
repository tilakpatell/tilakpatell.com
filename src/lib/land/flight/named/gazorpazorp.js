// gazorpazorp: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// The Rick and Morty lane's pilot world, on since 2026-12-16 (its picture on Astra's ground is better than the
// hand-made one). Atlas entry 20: a level dust plain with tilted shelves and mesas under an amber sky, and a very large
// dark red-brown banded giant filling a corner of the sky. Its base is a desert moon of that giant in Astra's catalogue
// (the Astra coordinator's ruling R21: the giant drawn by physics, by orbit and phase): u1:mw:4772:4:0, 301 K, 0.49 bar,
// no sea, tidally locked to a ringed gas giant of 75,087 km that spans 20.7° of its sky, round an F star. The row keeps
// the world at 5,768 km, its figure everywhere (the flight, gravity, the horizon and the universe map's MOON_KM), over
// the base's 2,749. `parentTint` is the giant's base colour as seen from this world's sky alone (the show's dark
// red-brown, under Astra's own banding, phase and air; src/astra/companions.js's bodyTint): the catalogue's giant
// is unchanged everywhere else. Its spot is 51° from the point under the giant (lat 0, lon 25: the moon is locked, so the
// giant never rises over the far side), so the giant stands about 39° up, in a corner of the sky as the show's does.
// What it still lacks: docs/superpowers/left/c137/gazorpazorp-on-astra.md.
export default Object.freeze({
  id: 'gazorpazorp',
  on: true,
  ground: 1,
  base: 'u1:mw:4772:4:0',
  astra: Object.freeze({ r: 5768, tint: 0xdc9030, parentTint: 0xa44211 }),
  spot: Object.freeze({ lat: 12, lon: -25 }),
  style: 'rick-and-morty',
  needs: Object.freeze([]),
});
