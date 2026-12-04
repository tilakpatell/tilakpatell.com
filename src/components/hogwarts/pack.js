// What Hogwarts fetches (models, textures, skies, sound): the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
export const PACK = {
  id: '/hogwarts',
  pages: ['src/pages/Hogwarts.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/components/hogwarts', 'src/pages/Hogwarts.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  // the MegaKit as the grounds use it is its own folder, cut by scripts/hogwarts-kit.mjs (the globs' first); the village's
  // pines still read the kit's own (world/hogsmeade.js)
  // the MegaKit's files the shore plants (rules/shore.js's rows): its rocks, pebbles, grass, ferns and pines
  // and the night’s creatures (world/grounds/dementorFigure.js, play/presence.js)
  urls: ['/kit/naturemega/index.json', '/kit/naturemega/pine.glb', '/models/hogwarts/creatures/dementor.glb', '/models/hogwarts/creatures/norris.glb'],
  // the castle's people stood in by Middle-earth's cast until Lane B's are in (cast/figures.js's STAND_IN): each figure and its idle, walk and run;
  // the weather's particle sheets (world/weather.js, the Road's, the site's own); and the photo scans the grounds and the castle
  // wear (world/ground.js, world/castle/materials.js: by role, so named by the index)
  // (first, the grounds’ models as a visit on high fetches them, world/placed.js: the middle and the light cut of each
  // that stands once, the light cut of each that stands as a set; the `hq` cuts are ultra’s alone and no part of the
  // install; then the Great Hall’s)
  globs: ['/kit/hogwarts/*', '/models/hogwarts/castle/boathouse.glb', '/models/hogwarts/castle/boathouse.lo.glb', '/models/hogwarts/props/hagrid-hut.glb', '/models/hogwarts/props/hagrid-hut.lo.glb', '/models/hogwarts/props/station.glb', '/models/hogwarts/props/station.lo.glb', '/models/hogwarts/props/express-engine.glb', '/models/hogwarts/props/express-engine.lo.glb', '/models/hogwarts/props/willow.glb', '/models/hogwarts/props/willow.lo.glb', '/models/hogwarts/props/greenhouse.lo.glb', '/models/hogwarts/props/express-coach.lo.glb', '/models/hogwarts/props/stand.lo.glb', '/models/hogwarts/props/standing-stone.lo.glb', '/models/hogwarts/props/boat.lo.glb', '/models/hogwarts/hall/*.glb', '/models/hogwarts/cast/*.glb', '/models/hogwarts/cast/cast.json', '/models/middleearth/cast/frodo*.glb', '/models/middleearth/cast/pippin*.glb', '/models/middleearth/cast/rosie*.glb', '/models/middleearth/cast/sam*.glb', '/models/middleearth/cast/merry*.glb', '/models/middleearth/cast/hobbit*.glb', '/models/middleearth/cast/gandalfwhite*.glb', '/models/middleearth/cast/galadriel*.glb', '/models/middleearth/cast/aragorn*.glb', '/models/middleearth/cast/gimli*.glb', '/models/middleearth/cast/bilbo*.glb', '/models/middleearth/cast/eowyn*.glb', '/models/middleearth/cast/arwen*.glb', '/models/middleearth/cast/butterbur*.glb', '/models/middleearth/cast/theoden*.glb', '/models/middleearth/cast/boromir*.glb', '/models/middleearth/cast/goblin*.glb', '/models/middleearth/fx/*', '/cc0/galaxy/grass/*', '/cc0/galaxy/needles/*', '/cc0/galaxy/gravel/*', '/cc0/galaxy/rock/*', '/cc0/castle/ashlar/*', '/cc0/castle/rubble/*', '/cc0/castle/slate/*', '/cc0/hogsmeade/*.webp'],
  // (the kit's files are named by its manifest, not the source; the stand-ins above by cast/figures.js from a name;
  // Lane B's own cast by its cast.json, its cuts and clips; the castle's scans by their role;
  // the grounds’ models by world/heroes.js’s table and the tier: a set’s middle cut and every `hq` are named there and fetched by no visit on high)
  computed: ['/kit', '/models/middleearth/cast', '/models/hogwarts/cast', '/cc0/castle', '/cc0/hogsmeade', '/models/hogwarts/props', '/models/hogwarts/castle'],
};
