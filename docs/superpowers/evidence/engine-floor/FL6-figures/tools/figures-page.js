// The page ds-figures.mjs drives: one of the Death Star's people built by
// scene/figures.js (loadPerson), with its skin on the GPU or as before
// (FIGURE_SKIN.gpu), put through a stage, drawn once on the classic
// renderer and handed back as a PNG. Math.random is one seeded sequence for
// each picture, but for three's uuids, which the GPU skin's extra materials
// would otherwise shift.
import * as THREE from 'three';
import { FIGURE_SKIN, loadPerson } from '../../../../../../src/components/deathstar/inside/scene/figures.js';

const W = 360;
const H = 480;
const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
document.body.append(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;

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

// a helmet on the head bone, placed as people.js's helmetOn places the troopers'
const helmet = (f) => {
  const head = f.bones?.Head;
  if (!head) return;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.3 }));
  f.object.updateMatrixWorld(true);
  const a = head.getWorldPosition(new THREE.Vector3());
  const world = new THREE.Matrix4().makeTranslation(a.x, a.y + 0.1, a.z);
  new THREE.Matrix4().copy(head.matrixWorld).invert().multiply(world).decompose(mesh.position, mesh.quaternion, mesh.scale);
  if (f.attach) f.attach(head, mesh);
  else head.add(mesh);
};

const STAGES = {
  stand: (f, step) => step(60),
  walk: (f, step) => step(70, 1.4),
  aim: (f, step) => {
    f.hold('e11');
    f.setAim(0.4, 0.25, true);
    step(60);
  },
  helmet: (f, step) => {
    helmet(f);
    step(45, 0.8);
  },
  fade: (f, step) => {
    step(30);
    f.fade(0.4);
    step(2);
  },
  fall: (f, step) => {
    step(30);
    f.fall({ push: { x: 0.6, y: 0, z: -0.4 }, speed: 2 });
    step(14); // (mid-fall: with nothing to land on here, it would drop out of the picture)
  },
};

window.shoot = async (gpu, kind, stage) => {
  seed(0x51a7e);
  FIGURE_SKIN.gpu = gpu;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x202630);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(2, 4, 3);
  sun.castShadow = true;
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3f46 }));
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 50);
  camera.position.set(1.6, 1.3, 3.4);
  camera.lookAt(0, 0.9, 0);
  const f = await loadPerson(kind, { renderer });
  scene.add(f.object);
  const step = (n, speed = 0) => {
    for (let i = 0; i < n; i++) f.update(1 / 60, speed);
  };
  STAGES[stage](f, step);
  scene.updateMatrixWorld();
  renderer.render(scene, camera);
  const png = canvas.toDataURL('image/png');
  let gpuMeshes = 0;
  f.object.traverse((o) => o.isInstancedMesh && gpuMeshes++);
  f.dispose();
  Math.random = real;
  return { png, gpuMeshes };
};
window.ready = true;
