import { ACESFilmicToneMapping, AmbientLight, Color, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import { attribute, mix, sin, step, vec3 } from 'three/tsl';
import { createFarCastle } from '../../src/components/hogwarts/world/castle/far.js';
import { loadTexture } from '../../src/lib/three/textures.js';

const WIDTH = 800;
const HEIGHT = 500;
const FRAMES = 36;

// Only the castle moves across the pixel grid. The water, weather, exposure
// and animation cannot contribute flashes to this count.
function measure(renderer, scene, camera, capture) {
  let older;
  let previous;
  let reversals = 0;
  let litPixels = 0;
  for (let i = 0; i < FRAMES; i++) {
    camera.position.x = 34 + Math.sin(i / 9) * 0.9;
    camera.position.y = 2 + Math.sin(i / 5) * 0.25;
    camera.rotation.z = 0.002 * Math.sin(i / 7);
    renderer.render(scene, camera);
    capture.drawImage(renderer.domElement, 0, 0);
    const rgba = capture.getImageData(0, 0, WIDTH, HEIGHT).data;
    const luma = new Uint8Array(WIDTH * HEIGHT);
    for (let p = 0; p < luma.length; p++) {
      const r = rgba[4 * p];
      const g = rgba[4 * p + 1];
      const b = rgba[4 * p + 2];
      luma[p] = (r + 2 * g + b) / 4;
      if (r > 100 && r > g + 5 && g > b + 5) litPixels++;
      if (older && Math.abs(previous[p] - older[p]) > 30 && Math.abs(luma[p] - older[p]) < 10) reversals++;
    }
    older = previous;
    previous = luma;
  }
  return { reversals, meanLitPixels: Math.round(litPixels / FRAMES) };
}

export async function windowShimmer() {
  const renderer = new WebGPURenderer({ forceWebGL: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  await renderer.init();
  const castle = createFarCastle();
  try {
    renderer.setSize(WIDTH, HEIGHT);
    const scene = new Scene();
    scene.background = new Color(0x192239);
    scene.add(new AmbientLight(0x667ba4, 0.55), castle.mesh);
    castle.set(1);
    await loadTexture('/cc0/castle/masonry.png', { color: false, wrap: true });
    const camera = new PerspectiveCamera(55, WIDTH / HEIGHT, 0.1, 5000);
    camera.position.set(34, 2, 404);
    camera.lookAt(0, 78, -30);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const capture = canvas.getContext('2d', { willReadFrequently: true });
    const filtered = measure(renderer, scene, camera, capture);

    // Same night, window hues, geometry and depth ordering, with each pane
    // at the former constant intensity regardless of its coverage.
    const lit = attribute('aLit', 'float');
    const hue = mix(vec3(1, 0.42, 0.12), vec3(1, 0.62, 0.3), sin(lit.mul(97.3)).mul(0.5).add(0.5));
    castle.material.emissiveNode = hue.mul(step(lit, 1.5)).mul(3.2);
    castle.material.needsUpdate = true;
    const unfiltered = measure(renderer, scene, camera, capture);
    return { filtered, unfiltered };
  } finally {
    castle.dispose();
    renderer.dispose();
  }
}
