// The light bench's page (scripts/preview/light-bench.html) builds each path from the site's own code where it
// can be reached; where a path's numbers live inside a scene, the page copies them. This holds each copy to
// its source: a path that changes its light changes the bench with it, or this fails.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const SOURCES = {
  'src/components/universe/scene.js': ["new THREE.DirectionalLight('#fff8f0', 2.35)", 'ambient.intensity = inSpace ? 0 : 1;', 'const fillTo = inSpace && l.fill.id === null ? 0', 'joinPicture({ renderer, scene, tier: device().detail, space: true, toneMap: false, shadows: false })'],
  'src/components/universe/shipModelsCore.js': [
    'const PAINT = { metalness: SHIP_PROFILE.metalness.paint, roughness: SHIP_PROFILE.roughness[1] };',
    'export const FINISH = { xwing: PAINT, falcon: PAINT };',
    "const OWN_MAPS = new Set(['xwing']);",
    'if (PAINTABLE[kind]?.test(m.name) && !m.userData.finished && !(OWN_MAPS.has(kind) && (m.roughnessMap || m.metalnessMap))) Object.assign(m, FINISH[kind], { needsUpdate: true }).userData.finished = true;',
    "const AS_MADE = new Set(['xwing', 'destroyer']);",
    "if (!m.userData.finished && kind !== 'destroyer') settle(m, { paint: AS_MADE.has(kind) ? undefined : SHIP_PROFILE.roughness });",
    'xwing: { mid: 0.36, marks: [0.5, 0.62], red: [0.18, 0.26], keep: 0.04 },',
    'falcon: { mid: 0.12, marks: [0.6, 0.7], dark: [0.03, 0.05, 0.35], keep: 0.015 },',
  ],
  'src/components/universe/glbFleet.js': ["if ('roughness' in m) m.roughness = Math.min(m.roughness ?? 1, 0.7);"],
  'src/components/universe/spaceEnvironment.js': ['fill.visible = !joined;'],
  'src/components/universe/liveryCore.js': ['export const BACK = 0.55;'],
  'src/components/galaxy/scene.js': [
    'const GALAXY_KEY_BASE = 2.2;',
    "new THREE.DirectionalLight('#ffffff', GALAXY_KEY_BASE)",
    "new THREE.AmbientLight('#c7dcff', GALAXY_KEY_BASE * SPACE_LIGHTING.starlightFillRatio)",
    'ambient.intensity = GALAXY_KEY_BASE * SPACE_LIGHTING.starlightFillRatio * (0.4 + 0.6 * light);',
    'createIblRig(renderer, { size: liveSky.size, maxEntries: 3, minUpdateIntervalMs: 0 })',
    'computeDiskPlanetShine({',
    'houseOn({ renderer, scene, sun: keys[0], hemi: planetShine, ambient, toneMap: false, look: { fog: false, physical: true, mix: 0 } })',
  ],
  'src/components/universe/shipyard/shipStage.js': ['new THREE.DirectionalLight(0xfff1dc, 1)', "dome: { material: sky.material, drawn: 'picture' }"],
  'src/runtime/imperial/exterior.js': ['new T.DirectionalLight(0xfff5e8)'],
  'scripts/preview/ships.html': ['scene.environmentIntensity = 0.45;', "new THREE.DirectionalLight('#fff4e6', 2.6)", "new THREE.HemisphereLight('#bbccdd', '#332211', 0.3)"],
};

describe('the light bench’s paths', () => {
  for (const [file, lines] of Object.entries(SOURCES)) {
    it(`copies ${file} as it stands`, () => {
      const text = read(file);
      for (const line of lines) expect(text.includes(line), line).toBe(true);
    });
  }
  it('has the universe map’s other ships cast no shadow, as glbFleet.js leaves them', () => {
    // the page's `fleet` path casts and takes none because glbFleet.js sets neither. When the fleet's ships
    // are given their shadows, give the page's fleet path the same (and this test its new line).
    expect(read('src/components/universe/glbFleet.js')).not.toMatch(/castShadow|receiveShadow/);
  });
  it('makes the universe path’s sky and shadow from the map’s own code', () => {
    const page = read('scripts/preview/light-bench.html');
    for (const call of ['renderer.shadowMap.type = SHADOW_TYPE;', 'pcssOn(m, tier)', 'pcssPatch(sh, detail)', 'shadow.star(SPACE.sunRadius);', 'createSkyReflect({ renderer, sky: skyGroup, root: scene, ...reflectTier({ level: tier }) })', 'createSpaceEnvironment(renderer, null, { joined: true, size: reflectTier({ level: tier }).pmrem })', 'maker.setSky(reflect.texture, SKY_REFLECT.gain)', 'createHeroShadow(light, { size: 2048 })']) expect(page.includes(call), call).toBe(true);
    const scene = read('src/components/universe/scene.js');
    for (const line of ["createSpaceEnvironment(renderer, T['sky-glow'], { joined: true, size: reflectTier({ small, level: device().detail }).pmrem })", 'envMaker.setSky(skyReflect.texture, SKY_REFLECT.gain);']) expect(scene.includes(line), line).toBe(true);
    for (const line of ['renderer.shadowMap.type = SHADOW_TYPE;', 'createHeroShadow(key, { size: plan.shadow })', 'teachPcss(m, detail)']) expect(read('src/components/universe/spaceLight.js').includes(line), line).toBe(true);
  });
  it('draws the galaxy path’s shadow by the galaxy’s own code', () => {
    const page = read('scripts/preview/light-bench.html');
    expect(page).toContain('createHullShadow(renderer, key, tier).frame(camera, holder, [], Math.tan(SPACE.sunRadius) / SUN_DISC)');
    expect(read('src/components/galaxy/scene.js')).toContain('hullShadow.frame(camera, state.model?.group, models.slots, world.sunLights?.[0]?.size)');
  });
  it('builds every path it names', () => {
    const page = read('scripts/preview/light-bench.html');
    for (const p of ['universe', 'fleet', 'galaxy', 'stage', 'capital', 'viewer']) expect(page).toMatch(new RegExp(`async ${p}\\(\\)`));
  });
});
