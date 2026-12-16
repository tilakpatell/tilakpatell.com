// The gaming world's scene on the classic renderer, behind /dot-matrix?gaming=1
// (the design: docs/superpowers/specs/2026-12-15-dot-matrix-gaming-world-design.md).
// The ground is made off the page (../ground/ground.worker.js), the patch and
// its ring out to the horizon, drawn with the
// four scans (../ground/draw.js) under a clear day's sky (./sky.js), lit by the
// one picture (lib/three/picture.js: the film, the key and its shadow, the sky
// as the light in the shade, the air). The zones near the camera are built
// through the registry (../zones/index.js) and let go when it is far.
//
//   createGamingWorld(canvas, { onLost, tier }) → {
//     ready: Promise<{ ms }>, render(view, ms), resize(w, h), zoneAt(x, z), heightAt(x, z), info(), dispose() }

import * as THREE from 'three';
import { createRenderer, disposeTree } from '../../../lib/three/renderer';
import { joinPicture } from '../../../lib/three/picture';
import { CORE, loadCore } from '../../../lib/three/core';
import { budget } from '../../../lib/device';
import { STEP, gridHeight } from '../ground/patch';
import { makeGround } from '../ground/ground';
import { groundGeometry, groundMaterial, meansOf, sizesOf } from '../ground/draw';
import { ROLES } from '../ground/splat';
import { registry } from '../zones/index';
import { createSky } from './sky';
import { eyeOf } from './view';

// toward the sun: mid-afternoon, from the south-west
const SUN = new THREE.Vector3(-0.45, 0.55, 0.7).normalize();

function groundOffPage() {
  if (typeof Worker === 'undefined') return Promise.resolve(makeGround({ step: STEP, masks: registry.masksOf(), registry }));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../ground/ground.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(e);
    };
    worker.postMessage({ step: STEP });
  });
}

export function createGamingWorld(canvas, { onLost, tier = budget().tier } = {}) {
  const gl = createRenderer(canvas, { alpha: false, ratio: 2, onLost, guard: true });
  const { renderer } = gl;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 14000);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3);
  sun.position.copy(SUN).multiplyScalar(400);
  scene.add(sun, sun.target);
  const sky = createSky(THREE, SUN);
  scene.add(sky.mesh);
  const picture = joinPicture({ renderer, scene, tier, sun, sunDir: SUN, dome: { material: sky.material, drawn: 'picture' }, ground: 0x5a5a3c, visibility: 30000, span: 90 });

  let grid = null;
  let ground = null;
  const heightAt = (x, z) => (grid ? gridHeight(grid, x, z) : 0);
  const built = new Map(); // zone id → { group, update, dispose } or a promise of one
  const focus = new THREE.Vector3();

  const ready = (async () => {
    const t = performance.now();
    const made = await groundOffPage();
    grid = made.grid;
    const small = tier === 'low';
    const scans = await Promise.all(ROLES.map((r) => loadCore(r, { small }).catch(() => null)));
    const material = groundMaterial(THREE, scans, { sizes: sizesOf(CORE), means: meansOf(CORE) });
    ground = new THREE.Group();
    const near = new THREE.Mesh(groundGeometry(THREE, made), material);
    const far = new THREE.Mesh(groundGeometry(THREE, { grid: made.far, splat: made.farSplat }), material);
    ground.add(near, far);
    scene.add(ground);
    picture.adopt(ground);
    picture.receive(ground);
    return { ms: Math.round(performance.now() - t), sampled: made.ms };
  })();

  // the zones within reach of the camera's point built, those past it let go
  function tend(x, z) {
    for (const zone of registry.zones) {
      const near = Math.hypot(x - zone.centre[0], z - zone.centre[1]) < zone.reach;
      const had = built.get(zone.id);
      if (near && !had) {
        const ctx = { THREE, scene, tier, heightAt, material: (o) => picture.material(o) };
        built.set(
          zone.id,
          zone.build(ctx).then((z) => {
            if (built.get(zone.id) === undefined) return z.dispose();
            scene.add(z.group);
            picture.adopt(z.group);
            picture.cast(z.group);
            built.set(zone.id, z);
            return z;
          }),
        );
      } else if (!near && had && !(had instanceof Promise)) {
        scene.remove(had.group);
        had.dispose();
        disposeTree(had.group);
        built.delete(zone.id);
      }
    }
  }

  return {
    ready,
    heightAt,
    zoneAt: (x, z) => registry.zoneAt(x, z),
    render(view, ms) {
      const { eye, target } = eyeOf(view, heightAt);
      camera.position.set(...eye);
      camera.lookAt(...target);
      focus.set(...target);
      if (grid) tend(view.x, view.z);
      for (const z of built.values()) if (!(z instanceof Promise)) z.update(1 / 60, view);
      picture.follow(focus, { now: ms });
      renderer.render(scene, camera);
      gl.watch(ms);
    },
    resize(w, h) {
      gl.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    info: () => ({ ...picture.info(), zones: [...built.keys()], calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    dispose() {
      for (const [id, z] of built) {
        built.delete(id);
        if (!(z instanceof Promise)) z.dispose();
      }
      picture.dispose();
      sky.dispose();
      disposeTree(scene);
      gl.dispose();
    },
  };
}
