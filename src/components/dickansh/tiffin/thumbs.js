// Pictures of the dishes for the HUD: a ticket, the menu card, the station's
// head, the day's end. Each is the house's own food (./food.js) on its plate,
// leaf or tumbler, without its sides, drawn once from three-quarters above
// into a small picture and kept, so a ticket shows the dish the way Papa's
// games show an order: as a picture, not a word.
//
// createThumbs(renderer, food, size = 160) → { url(id) → a data URL or '',
//   dispose }. url draws the dish the first time it's asked for (a few ms),
// on the renderer it's given, and puts its target back after.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DRINKS } from './food';

export function createThumbs(renderer, food, size = 160) {
  const cache = new Map();
  if (!renderer || typeof document === 'undefined') return { url: () => '', dispose() {} };
  const scene = new THREE.Scene();
  let env = null; // (a room's light to see the steel by, made with the first picture)
  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a2a1c, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(0.5, 1.2, 0.8);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 20);
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const px = new Uint8Array(size * size * 4);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c2 = canvas.getContext('2d');
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();
  const clear = new THREE.Color();
  // from the diner's side, above: the dish's top and its front
  const from = new THREE.Vector3(0, 0.82, 0.57).normalize();

  const draw = (id) => {
    if (!env) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
      scene.environment = env;
      scene.environmentIntensity = 0.8;
    }
    const group = food.served(DRINKS.includes(id) ? { drink: id } : { items: [{ dish: id, sides: [] }] });
    scene.add(group);
    group.updateMatrixWorld(true);
    box.setFromObject(group).getBoundingSphere(sphere);
    const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.94;
    camera.position.copy(sphere.center).addScaledVector(from, dist);
    camera.lookAt(sphere.center);
    camera.near = dist / 20;
    camera.far = dist * 4;
    camera.updateProjectionMatrix();

    const was = renderer.getRenderTarget();
    renderer.getClearColor(clear);
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, px);
    renderer.setRenderTarget(was);
    renderer.setClearColor(clear, alpha);
    scene.remove(group);
    food.release(group);

    // (the target's rows run bottom up, and its edges are against black:
    // turned the right way up and un-premultiplied)
    const img = c2.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const s = ((size - 1 - y) * size + x) * 4;
        const d = (y * size + x) * 4;
        const a = px[s + 3];
        const k = a ? 255 / a : 0;
        img.data[d] = Math.min(255, px[s] * k);
        img.data[d + 1] = Math.min(255, px[s + 1] * k);
        img.data[d + 2] = Math.min(255, px[s + 2] * k);
        img.data[d + 3] = a;
      }
    }
    c2.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  };

  return {
    url(id) {
      if (!id) return '';
      if (!cache.has(id)) {
        let u = '';
        try {
          u = draw(id);
        } catch {
          u = '';
        }
        cache.set(id, u);
      }
      return cache.get(id);
    },
    dispose() {
      target.dispose();
      env?.dispose();
      cache.clear();
    },
  };
}
