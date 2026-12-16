// gazorpazorp: a named world drawn by Astra, one row (../namedAstra.js says what each key means; a new world is a file
// here and a line in ./index.js, made by `node scripts/named-index.mjs`).
// The Rick and Morty lane's pilot world. Its switch stays off until it passes the world generation checklist
// (docs/health/WORLD-GENERATION.md, #3075): its lines answered in #2961 and the lane's #2900 comment; what fails is in
// `needs`, each naming its lane. `?named=1` draws it as it is.
// Atlas entry 20: a level dust plain with tilted shelves and mesas under an amber sky, and a very large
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
  on: false,
  ground: 1,
  base: 'u1:mw:4772:4:0',
  astra: Object.freeze({ r: 5768, tint: 0xdc9030, parentTint: 0xa44211, cover: { stones: 'gazorp-red', keepTint: false } }),
  spot: Object.freeze({ lat: 12, lon: -25 }),
  style: 'rick-and-morty',
  needs: Object.freeze([
    'its ground by cause: a level plain with tilted shelves and mesas, no dunes (a relief style a row sets: the terrain lead)',
    'its own layers: desert pavement, cracked clay, the seep (ground up close)',
    'its cover’s rosettes (biomes: #3130, astra-herbs; its own red stones are on since #3127)',
    'one air for the things standing on it (air and sky)',
    'its forecast drawn on Astra\'s ground (weather)',
    'contact shadows (ground lighting)',
    'its proof: the owner\'s GPU pictures from orbit, in flight and on foot, old and new',
  ]),
});
