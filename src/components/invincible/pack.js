// What Invincible fetches (models, textures, skies, sound): the install's list (scripts/packs.mjs, src/runtime/install.js); scripts/pack-check.mjs fails when its source names an asset this misses.
export const PACK = {
  id: '/invincible',
  pages: ['src/pages/Invincible.jsx'], // page modules: the build adds their JS/CSS chunks
  src: [
    'src/components/invincible',
    'src/pages/Invincible.jsx',
    'src/components/avengers/hq/stage.js',
    'src/components/avengers/hq/tiers.js',
    'src/components/avengers/hq/module.js',
    'src/components/avengers/hq/feel.js',
    'src/components/avengers/hq/vfx.js',
    'src/components/avengers/hq/HQFrame.jsx',
    'src/components/avengers/hq/useStage.js',
    'src/components/avengers/shared/runtime.js',
    'src/components/avengers/hq/kit/shapes.js',
    'src/components/avengers/hq/kit/humanoid.js',
  ], // where its source is (files or folders, repo-relative): pack-check scans these
  urls: ['/textures/earth/day.webp', '/textures/earth/day-sm.webp', '/textures/earth/night.webp', '/textures/earth/night-sm.webp', '/textures/earth/clouds.webp', '/textures/earth/clouds-sm.webp', '/textures/earth/water.webp', '/textures/earth/water-sm.webp', '/models/invincible/card.webp', '/kit/city/index.json', '/kit/city/building-2.glb', '/kit/city/building-3.glb', '/kit/city/prop.glb', '/kit/city/bays.webp', '/kit/city/bays-n.webp', '/kit/naturemega/index.json', '/kit/naturemega/commontree.glb', '/kit/naturemega/bush.glb', '/kit/naturemega/flower.glb', '/kit/naturemega/grass.glb', '/kit/naturemega/rockpath.glb', '/kit/naturemega/rock.glb', '/kit/city/brick.glb', '/kit/city/door.glb', '/kit/city/doorframe.glb', '/kit/city/metal.glb', '/kit/city/trim.glb', '/kit/city/cornice.glb', '/kit/city/entrance.glb', '/kit/city/roof.glb'], // single files (the city kit's: the tenements and the props ./world/streetKit.js draws; the nature kit's trees, bushes, flowers, grass and rocks ./world/parkKit.js draws)
  globs: ['/models/invincible/*.glb', '/models/invincible/cars/*.glb', '/hq/sky/noon/*', '/hq/sky/dusk/*', '/hq/sky/night/*', '/kit/street/*'], // folders: `*` within a folder, `**` any depth
  computed: ['/textures/earth', '/models/invincible/cars'], // folders the source only builds paths in: the files it takes (world/space.js) are listed above, the cars (world/cars.js) by their glob
};
