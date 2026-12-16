// CPU construction and per-frame update cost of the home belt on a flyby.
// Run `node scripts/close-belt-perf.mjs [checkout]` with dependencies installed.
import { resolve } from 'node:path';
import * as THREE from 'three';
import { createServer } from 'vite';

const root = resolve(process.argv[2] ?? '.');
const server = await createServer({ root, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
function times(samples) {
  samples.sort((a, b) => a - b);
  return { medianMs: samples[Math.floor(samples.length / 2)], p95Ms: samples[Math.floor(samples.length * 0.95)] };
}

try {
  const { createBelt } = await server.ssrLoadModule('/src/components/universe/belt.js');
  const { HOME_SPREAD } = await server.ssrLoadModule('/src/components/universe/scale.js');
  const { HOME_BAND } = await server.ssrLoadModule('/src/components/universe/layout.js');
  const { disposeTree } = await server.ssrLoadModule('/src/lib/three/renderer.js');
  const options = { tier: 'low', count: Math.round(3200 * HOME_SPREAD) };
  // Earlier checkouts release their belt with the rest of the scene.
  const release = (belt) => belt.dispose ? belt.dispose() : disposeTree(belt.group);
  const setup = [];
  for (let i = 0; i < 12; i++) {
    const start = performance.now();
    const trial = createBelt(options);
    if (i >= 2) setup.push(performance.now() - start);
    release(trial);
  }
  console.log(JSON.stringify({ sample: 'construction', ...times(setup) }));

  const belt = createBelt(options);
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.08, 45000);
  const focal = 360 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const view = new THREE.Matrix4();
  for (const [pose, radius] of [['distant', HOME_BAND.outer * 8], ['through belt', (HOME_BAND.outer + HOME_BAND.inner) / 2]]) {
    const samples = [];
    for (let frame = 0; frame < 1440; frame++) {
      const angle = frame / 360;
      camera.position.set(radius * Math.cos(angle), 2 * Math.sin(3 * angle), radius * Math.sin(angle));
      camera.lookAt(radius * Math.cos(angle + 0.15), 0, radius * Math.sin(angle + 0.15));
      if (pose === 'distant') camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const start = performance.now();
      belt.update(frame / 60, view, focal);
      if (frame >= 240) samples.push(performance.now() - start);
    }
    console.log(JSON.stringify({ sample: pose, ...times(samples) }));
  }
  release(belt);
} finally {
  await server.close();
}
