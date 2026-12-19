// What the inside of the Death Star fetches (models, textures, skies, sound): the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
export const PACK = {
  id: '/deathstar/inside',
  pages: ['src/pages/DeathStarInside.jsx'], // page modules: the build adds their JS/CSS chunks
  src: ['src/runtime/imperial', 'src/components/deathstar/inside', 'src/pages/DeathStarInside.jsx'], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: [
    '/models/imperial/star-destroyer.glb',
    '/models/imperial/star-destroyer.lo.glb',
    '/textures/universe/sky-glow-sm.webp',
    '/models/imperial/orbit.png',
    '/models/galaxy/kits/venator-corridor.glb',
    '/models/galaxy/kits/venator-corridor.lo.glb',
    '/models/universe/arrivals/falcon.glb',
    '/models/universe/arrivals/falcon-sm.glb',
    '/models/galaxy/surface/lambda.glb',
    '/models/galaxy/shuttle.glb', // Lambda shuttle sortie craft (runtime/imperial/capital/sortieView.js)
    '/models/galaxy/crew/luke.glb',
    '/models/galaxy/crew/han.glb',
    '/models/galaxy/crew/leia.glb',
    '/models/deathstar/obiwan.glb', // old Ben: Meshy's model, rigged from jedi3 (scripts/rig-transfer.mjs)
    '/models/galaxy/troops/stormtrooper.glb',
    '/models/galaxy/crew/officer.glb',
    '/models/galaxy/crew/palpatine.glb',
    '/models/galaxy/crew/senateguard.glb',
    '/models/galaxy/crew/tiepilot.glb',
    '/models/galaxy/crew/vader.glb',
    '/models/seven-forms/vader.glb', // the Star Destroyer tour's Vader, the owner's own figure, and his clips (runtime/imperial/deckPerson.js)
    '/models/seven-forms/vader.anim',
    '/models/imperial/interior/holocomm-chamber.glb', // the Emperor's holocomm chamber off the command passage (runtime/imperial/holocomm.js)
    '/models/imperial/interior/palpatine-holocomm.glb', // the Emperor in light, his three clips (runtime/imperial/palpatineHolo.js)
    '/models/imperial/interior/vader-holocomm-anims.glb', // Vader's kneel, on the tour's own Vader's rig (runtime/imperial/palpatineHolo.js)
    '/models/imperial/interior/bridge-hero-kit.glb', // the bridge's pit stairs, wall lamps and viewport struts, the owner's Blender kit (runtime/imperial/bridgeHero.js)
    '/models/imperial/interior/imperial-crest.glb', // the Empire's crest on the bridge's side bulkheads (runtime/imperial/bridgeHero.js)
    '/models/cockpit/chewie.glb', // Chewbacca: the cockpit's Meshy model, rigged as the crew are
    '/models/deathstar/c3po.glb', // C-3PO, rigged again on the crew's skeleton
    '/models/galaxy/surface/gonk.glb',
    '/models/galaxy/surface/mousedroid.glb',
    '/models/galaxy/surface/r2d2.glb',
    '/models/galaxy/surface/r5.glb',
    // what the windows show (scene/views.js) and bridge hologram real-ship silhouettes (runtime/imperial/capital/holoShips.js)
    '/models/galaxy/lod/moncal.glb',
    '/models/galaxy/lod/nebulon.glb',
    '/models/galaxy/lod/corvette.glb',
    '/models/galaxy/lod/hammerhead.glb',
    '/models/galaxy/lod/venator.glb',
    '/models/galaxy/lod/lucrehulk.glb',
    '/models/galaxy/lod/providence.glb',
    '/models/galaxy/lod/munificent.glb',
    '/models/galaxy/lod/acclamator.glb',
    '/models/galaxy/lod/interdictor.glb',
    '/models/galaxy/lod/lightcruiser.glb',
    '/models/galaxy/lod/gozanti.glb',
    '/models/imperial/star-destroyer.far.glb',
    '/models/galaxy/lod/executor.glb',
    '/models/galaxy/lod/xwing.glb',
    '/models/galaxy/lod/xwing65.glb',
    '/models/galaxy/lod/ywing.glb',
    '/models/galaxy/lod/awing.glb',
    '/models/galaxy/lod/bwing.glb',
    '/models/galaxy/lod/uwing.glb',
    '/models/galaxy/lod/falcon.glb',
    '/models/galaxy/lod/shuttle.glb',
    '/models/imperial/tie-fighter.far.glb',
    '/models/imperial/tie-fighter.glb', // full-size fighters on the launch racks
    '/models/imperial/tie-advanced.glb',
    '/models/imperial/tie-advanced.far.glb', // Low and Mid draw the single mesh (lib/three/imperial.js)
    '/models/imperial/tie-interceptor.far.glb',
    '/models/imperial/tie-bomber.far.glb',
    '/models/imperial/tie-defender.far.glb',
    '/models/imperial/tie-striker.far.glb',
    '/models/universe/death-star.glb',
    '/models/universe/death-star.hq.glb',
    '/models/galaxy/deathstar2.glb',
    '/models/galaxy/deathstar2.hq.glb',
    '/models/galaxy/deathstar2.lo.glb', // (Mid and Low's view of the second, scene/views.js's EXTERIOR)
    '/models/galaxy/bf2017/crew/officer.glb', // the decks' crew (runtime/imperial/deckCrew.js)
    '/models/galaxy/bf2017/crew/stormtrooper.glb',
  ], // single files
  globs: ['/models/imperial/interior/*.webp', '/textures/imperial/bay/*.webp', '/games/meshy/clips-*.glb', '/models/galaxy/troops/clip-*.glb', '/models/gen3d/deck-imperial-*.glb', '/models/gen3d/crew-admiral-piett*.glb'], // folders: `*` within a folder, `**` any depth
  computed: ['/models/gen3d', '/models/galaxy/lod'], // folders the source only builds paths in: deckFittings.js's `deck-imperial-` + name, holoShips.js's LOD hulls listed above
};
