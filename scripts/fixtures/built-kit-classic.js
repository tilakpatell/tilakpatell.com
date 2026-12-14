// The test bay on the classic renderer: the kit’s classic half
// (src/lib/three/built/: library.js, room.js, mirror.js, probe.js) under the
// site’s own post pieces: its occlusion (lib/three/stageOcclusion.js), its
// bloom (lib/three/bloomPass.js) and the map’s film (lib/three/filmTone.js)
// at one exposure.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { HouseBloomPass } from '../../src/lib/three/bloomPass.js';
import { FILM_GLSL } from '../../src/lib/three/filmTone.js';
import { createOcclusion } from '../../src/lib/three/stageOcclusion.js';
import { createLibrary } from '../../src/lib/three/built/library.js';
import { createMaps } from '../../src/lib/three/built/maps.js';
import { createMirror } from '../../src/lib/three/built/mirror.js';
import { bakeRooms } from '../../src/lib/three/built/probe.js';
import { createRoom, grainUniform, mirrorUniforms } from '../../src/lib/three/built/room.js';
import { levelOf } from '../../src/lib/three/built/roomRules.js';
import { buildBay } from './built-kit-bay.js';
import { BLOOM, EXPOSURE, OCCLUSION, POOL, aim, roomAt } from './built-kit-shared.js';

const Film = {
  uniforms: { tDiffuse: { value: null }, uExposure: { value: EXPOSURE } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uExposure; varying vec2 vUv;
    ${FILM_GLSL}
    #include <colorspace_pars_fragment>
    void main() {
      vec3 c = film( texture2D( tDiffuse, vUv ).rgb * uExposure );
      gl_FragColor = sRGBTransferOETF( vec4( c, 1.0 ) );
    }`,
};

export async function start({ canvas, width, height, tier, view, off, now }) {
  const row = levelOf(tier);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 400);
  camera.position.fromArray(view.eye);
  camera.lookAt(...view.look);
  camera.updateMatrixWorld();

  const ms = {};
  let t = now();
  const maps = createMaps({ level: tier, renderer });
  const lib = createLibrary(maps, { coat: tier !== 'low' });
  const bay = buildBay({ lib, bevel: row.bevel ? undefined : 0 });
  ms.build = Math.round(now() - t);
  const mirrorU = mirrorUniforms();
  t = now();
  const grainU = grainUniform(off.has('grain') ? null : maps.grain());
  const rooms = bay.rooms.map((def) => {
    const room = createRoom({ min: def.min, max: def.max, probe: def.probe, mirror: mirrorU, grain: grainU });
    if (off.has('grain')) for (const o of def.group.children) if (o.material?.userData) o.material.userData.grain = null;
    room.adopt(def.group);
    scene.add(def.group);
    room.def = def;
    return room;
  });
  ms.paint = Math.round(now() - t); // (the maps are painted as the materials that wear them are first made)

  // the pool: a fixed set of real lights, handed to the room the eye is in
  const spots = Array.from({ length: POOL.spots }, () => {
    const l = new THREE.SpotLight(0xffffff, 0, 30, 0.8, 0.6, 2);
    l.castShadow = true;
    l.shadow.mapSize.set(row.shadow, row.shadow);
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.03;
    l.shadow.camera.near = 0.6;
    scene.add(l, l.target);
    return l;
  });
  const points = Array.from({ length: POOL.points }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 12, 2);
    scene.add(l);
    return l;
  });
  const light = (room) => aim(spots, points, room.def.lamps);

  const mirror = createMirror(mirrorU, { scale: row.mirror, every: row.mirrorEvery });
  mirror.hide = bay.rooms.flatMap((r) => r.floors);
  mirror.setSize(width, height);

  t = now();
  if (!off.has('cube')) await bakeRooms(renderer, scene, rooms, { size: row.cube, mirror: mirrorU, light, hide: bay.hide, far: 200 });
  ms.cubes = Math.round(now() - t);

  const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: tier === 'low' ? 0 : tier === 'mid' ? 2 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  if (!off.has('shade')) {
    const shade = createOcclusion(scene, camera, { ...OCCLUSION, samples: row.occlusion.samples });
    composer.addPass(shade);
  }
  if (!off.has('bloom')) composer.addPass(new HouseBloomPass(new THREE.Vector2(width, height), BLOOM.strength, BLOOM.radius, BLOOM.threshold));
  composer.addPass(new ShaderPass(Film));

  const here = roomAt(rooms, camera.position) ?? rooms[0];
  light(here);
  const frame = () => {
    renderer.shadowMap.needsUpdate = true;
    if (!off.has('mirror')) mirror.render(renderer, scene, camera);
    composer.render();
  };
  renderer.info.autoReset = false;
  for (let i = 0; i < 3; i++) {
    renderer.info.reset();
    frame();
  }
  const { calls, triangles } = renderer.info.render;
  return { renderer: 'classic', calls, triangles, textures: renderer.info.memory.textures, painted: maps.painted(), ms };
}
