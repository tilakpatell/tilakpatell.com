// Draw the real cruise dust at home and ten sectors away. An integer number
// of dust boxes must give the same picture, including during a bank.
//   node scripts/flight-dust-check.mjs [--root ../earlier-checkout] [--report-only]
// CHROME or CHROMIUM selects the browser. The check writes no files.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const { values } = parseArgs({ options: { root: { type: 'string', default: '.' }, 'report-only': { type: 'boolean' } } });
const root = resolve(values.root);
const entry = resolve(root, 'flight-dust-fixture.js');
const modules = `
  export { Scene, Group, PerspectiveCamera, Vector3, WebGLRenderer } from 'three';
  export { WebGPURenderer } from 'three/webgpu';
  export { createDust as classicDust } from '/src/components/universe/belt.js';
  export { createDust as nodeDust } from '/src/components/universe/beltNodes.js';
`;
// Bundle the selected checkout's factories and renderer together so the node
// graph is made by the same Three instance that compiles it. No dev server.
const [bundle] = await build({
  root, configFile: false, logLevel: 'error',
  plugins: [{
    name: 'flight-dust-fixture',
    resolveId: (id) => id === entry ? entry : null,
    load: (id) => id === entry ? modules : null,
  }],
  build: { write: false, minify: false, lib: { entry, name: 'dustFixture', formats: ['iife'] } },
});
const script = bundle.output.find((chunk) => chunk.type === 'chunk' && chunk.isEntry).code;
const browser = await chromium.launch({ executablePath: findChromium() || undefined, args: launchArgs({ angle: angleFor() }) });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: script });
  for (const pipeline of ['classic', 'nodes-webgl']) {
    const rows = await page.evaluate(measure, pipeline);
    console.table(rows);
    if (!values['report-only'] && rows.some((row) => row.differentPixels || row.stillHome || row.stillFar)) process.exitCode = 1;
  }
} finally {
  await browser.close();
}

async function measure(pipeline) {
  const { Scene, Group, PerspectiveCamera, Vector3, WebGLRenderer, WebGPURenderer, classicDust, nodeDust } = globalThis.dustFixture;
  const width = 512;
  const height = 384;
  const frames = 8;
  const nodes = pipeline === 'nodes-webgl';
  const options = { antialias: false, preserveDrawingBuffer: true };
  const renderer = nodes ? new WebGPURenderer({ ...options, forceWebGL: true }) : new WebGLRenderer(options);
  if (nodes) {
    await renderer.init();
    if (!renderer.backend.isWebGLBackend) throw Error('Expected node materials over WebGL');
  }
  renderer.setSize(width, height);
  renderer.setClearColor(0, 1);
  const gl = renderer.getContext();
  const scene = new Scene();
  const map = new Group();
  const dust = nodes ? nodeDust() : classicDust();
  scene.add(map);
  map.add(dust.points);
  const camera = new PerspectiveCamera(65, width / height, 0.03, 100);
  const origin = new Vector3(0.203125, -0.09375, 0.15234375);
  const step = new Vector3(0.0234375, 0.0078125, -0.015625);
  const farOffset = new Vector3(14 * 85715, 0, -14 * 85715);
  const localCamera = new Vector3();
  const buffer = () => new Uint8Array(width * height * 4);
  const home = buffer();
  const far = buffer();
  const lastHome = buffer();
  const lastFar = buffer();

  function draw(frame, remote, pixels) {
    camera.position.copy(origin).addScaledVector(step, frame);
    if (remote) camera.position.add(farOffset);
    map.localToWorld(camera.position);
    dust.update(map.worldToLocal(localCamera.copy(camera.position)), 1, 1);
    renderer.render(scene, camera);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  }

  const rows = [];
  for (const pose of ['straight', 'banked', 'turning map']) {
    const banked = pose !== 'straight';
    map.rotation.y = pose === 'turning map' ? 0.73 : 0;
    if (banked) camera.rotation.set(0.21, -0.54, 0.17, 'YXZ');
    else camera.rotation.set(0, 0, 0, 'YXZ');
    let differentPixels = 0;
    let brightUnion = 0;
    let brightMismatch = 0;
    let squaredError = 0;
    let stillHome = 0;
    let stillFar = 0;
    for (let frame = 0; frame < frames; frame++) {
      draw(frame, false, home);
      draw(frame, true, far);
      let homeBright = 0;
      let farBright = 0;
      for (let i = 0; i < home.length; i += 4) {
        const a = home[i + 2] >= 8;
        const b = far[i + 2] >= 8;
        homeBright += Number(a);
        farBright += Number(b);
        brightUnion += Number(a || b);
        brightMismatch += Number(a !== b);
        const red = home[i] - far[i];
        const green = home[i + 1] - far[i + 1];
        const blue = home[i + 2] - far[i + 2];
        if (red || green || blue) differentPixels++;
        squaredError += red * red + green * green + blue * blue;
      }
      if (!homeBright || !farBright) throw Error(`Empty dust image in ${pipeline}, ${pose}, frame ${frame}`);
      if (frame && home.every((byte, i) => byte === lastHome[i])) stillHome++;
      if (frame && far.every((byte, i) => byte === lastFar[i])) stillFar++;
      lastHome.set(home);
      lastFar.set(far);
    }
    const rgbRms = Math.sqrt(squaredError / (frames * width * height * 3));
    const brightMismatchPct = 100 * brightMismatch / brightUnion;
    rows.push({ pipeline, pose, frames, differentPixels, brightMismatchPct: Number(brightMismatchPct.toFixed(2)), rgbRms: Number(rgbRms.toFixed(4)), stillHome, stillFar });
  }
  dust.points.geometry?.dispose();
  dust.points.material.dispose();
  renderer.dispose();
  return rows;
}
