// What Dimension C-137 fetches (models, textures, skies, sound): the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
export const PACK = {
  id: '/c-137',
  // The files below take 296.1 MiB across all levels (the space kit's skins,
  // scripts/model-skins.mjs, added 3.3; the eighteen kinds rigged from the
  // owner's files, scripts/meshy-rm-rig.mjs, and four far cuts, 8.0 more, on
  // every level). An install takes its own cut (167.0 at low and mid, 203.0
  // at high and ultra, src/lib/packLevels.js).
  // WORLD_MB estimates the first visit. scripts/pack-size.test.mjs checks the full list.
  mb: 297,
  pages: ['src/pages/RickMorty.jsx', 'src/pages/RmPlanet.jsx', 'src/pages/Citadel.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/components/rickmorty', 'src/pages/RickMorty.jsx', 'src/pages/Citadel.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: [
    '/games/meshy/cruiser-plasma.bin',
    '/games/meshy/cruiser-hq.webp',
    '/models/albuquerque/walt.glb',
    '/models/albuquerque/jesse.glb',
    '/models/albuquerque/jesse-lab.glb',
    '/models/wardrobe/portalgun.glb',
    // (the town round the street's street lights, signs, flowers, bushes and rocks: world/town/scene.js)
    '/models/quaternius/props/street.glb',
    '/models/quaternius/nature/flowers.glb',
    '/models/quaternius/nature/trees.glb',
    '/models/quaternius/nature/rocks.glb',
    '/models/sketchfab/watertower.glb',
    '/models/galaxy/surface/tipocadome.lod1.glb',
    '/models/galaxy/surface/mygeetoblock.lod1.glb',
    '/models/galaxy/surface/nevarrodomehouse.lod1.glb',
    '/models/galaxy/surface/catopalace.lod1.glb',
    '/models/galaxy/surface/foundry.lod1.glb',
    '/models/galaxy/surface/sullustfactory.lod1.glb',
    '/models/galaxy/surface/plazirdome.lod1.glb',
    '/models/galaxy/surface/palm.glb',
    '/models/galaxy/surface/palm.lod1.glb',
    // (and the dimensions' worlds' grass, mushrooms, city and space props: world/dimensions/surround.js's QUATERNIUS)
    // Gazorpazorp's free-roam districts use these families from the Space Kit.
    '/kit/space/index.json',
    '/kit/space/building.glb',
    '/kit/space/geodesicdome.glb',
    '/kit/space/house.glb',
    '/kit/space/roof.glb',
    '/kit/space/solarpanel.glb',
    '/kit/space/pickup.glb',
    '/kit/space/spaceship.glb',
    '/kit/space/metalsupport.glb',
    '/games/models/boulder.glb',
    '/games/models/boulders.glb',
    '/kit/naturemega/tallthick.glb',
    '/kit/naturemega/deadtree.glb',
    '/models/quaternius/nature/grass.glb',
    '/models/quaternius/nature/mushrooms.glb',
    '/models/quaternius/props/city.glb',
    '/models/quaternius/props/space.glb',
    '/audio/clips/what-is-my-purpose.mp3',
    '/audio/clips/im-mr-meeseeks.mp3',
    '/audio/clips/wubba-lubba-dub-dub.mp3',
    '/audio/clips/can-do.mp3',
    '/audio/clips/portal-gun.mp3',
    '/audio/clips/im-in.mp3',
    '/audio/clips/riggity-wrecked-son.mp3',
    '/audio/clips/snap.mp3',
    '/audio/clips/disqualified.mp3',
    '/audio/clips/show-me-what-you-got.mp3',
    '/audio/clips/i-like-what-you-got.mp3',
    '/audio/clips/pickle-rick.mp3',
    '/audio/clips/here-i-go-killing-again.mp3',
    '/audio/clips/get-schwifty.mp3',
    '/audio/clips/my-man.mp3',
    '/audio/clips/ooo-wee.mp3',
    '/audio/clips/bird-culture.mp3',
    '/audio/clips/scary-terry.mp3',
    '/audio/clips/cool.mp3',
    '/audio/clips/cant-take-it-anymore.mp3',
  ], // single files
  globs: ['/art/curve/*.webp', '/games/meshy/*.glb', '/games/meshy/crowd/**', '/models/c137/**', '/games/kenney**', '/models/gen3d/courier-wheel*.glb', '/models/gen3d/courier-crate*.glb'], // folders: `*` within a folder, `**` any depth (the couriers' gen3d cuts: world/town/errands.js)
  computed: ['/games/meshy', '/models/gen3d'], // folders the source only builds paths in: what it takes (not rollout/, Cybertron's) is the globs above
};
