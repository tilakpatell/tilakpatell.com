// The page crew-figures.mjs drives: one of the galaxy surface's crew, made by
// surface/crew.js (crewFigure) with its skin on the GPU or as before
// (CREW_SKIN.gpu), put through a stage, drawn on the node renderer (WebGL 2
// here) as the surface draws it, and handed back as a PNG. A 2017 kind is
// dressed in the game's surface shader on its first frame (crewSurface.js):
// a frame is drawn, the dress waited for, then the picture taken. Math.random
// is one seeded sequence for each picture, but for three's uuids.
import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { CREW_SKIN, crewFigure } from '../../../../../../src/components/galaxy/surface/crew.js';
import { createGunplay } from '../../../../../../src/components/universe/gunplay.js';
import { bladeInHand } from '../../../../../../src/components/galaxy/surface/heldBlade.js';
import { frameWalk } from '../../../../../../src/lib/three/gpuFigures/figure.js';

const W = 360;
const H = 480;
const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
document.body.append(canvas);
const renderer = new WebGPURenderer({ canvas, antialias: false, forceWebGL: true });
await renderer.init();
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const real = Math.random;
const seed = (n) => {
  let s = n;
  Math.random = () => {
    if (/generateUUID/.test(new Error().stack)) return real();
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fwd = new THREE.Vector3(0, 0, 1);
const up = new THREE.Vector3(0, 1, 0);

const STAGES = {
  stand: (f, step) => step(60, 0),
  walk: (f, step) => step(70, 0.6),
  gun: (f, step) => {
    const gp = createGunplay(f, 'blaster', { unit: 1, who: null });
    for (let i = 0; i < 40; i++) {
      step(1, 0);
      gp?.set(1 / 60, { aim: 1, look: 1, dir: new THREE.Vector3(0.3, 0.1, 1).normalize(), forward: fwd, up, move: 0 });
    }
    return gp ? 'gun' : 'no gun';
  },
  saber: (f, step) => {
    const b = bladeInHand(f, { color: '#4aa8ff' }, { parent: f.model.parent });
    for (let i = 0; i < 40; i++) {
      step(1, 0);
      b?.stand(1 / 60, i / 60, 0);
    }
    return b ? 'saber' : 'no saber';
  },
};

window.shoot = async (gpu, kind, stage) => {
  seed(0x51a7e);
  CREW_SKIN.gpu = gpu;
  const scene = new THREE.Scene();
  frameWalk(scene);
  scene.background = new THREE.Color(0x202630);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 50);
  camera.position.set(1.6, 1.3, 4.2);
  camera.lookAt(0, 1, 0);
  const f = await crewFigure(kind, 0);
  if (!f) return { png: null, note: 'no figure' };
  scene.add(f.model);
  const step = (n, move) => {
    for (let i = 0; i < n; i++) f.update(1 / 60, move);
  };
  const note = STAGES[stage](f, step) ?? '';
  // (the first frame dresses a 2017 kind: drawn, the dress waited for, drawn again)
  scene.updateMatrixWorld();
  renderer.render(scene, camera);
  await wait(4000);
  f.update(0, 0);
  renderer.render(scene, camera);
  await wait(200);
  renderer.render(scene, camera);
  const png = canvas.toDataURL('image/png');
  let batches = 0;
  let dressed = 0;
  f.model.traverse((o) => {
    if (o.isInstancedMesh) batches++;
    if (o.isMesh && o.material?.userData?.game) dressed++;
  });
  f.dispose();
  Math.random = real;
  return { png, note, batches, dressed };
};
window.ready = true;
