// The one-picture lane's hyperspace pictures, a ship's copy on a stage: the
// copy the ride takes (hyperspace3d/shipCopy.js's copyShip, as rideShip.js
// takes it through the tunnel) of a ship built as the universe map builds
// its stand-ins (universe/shipModels.js's buildShip), on black, lit from the
// camera's side (`lit`) or from ahead of it (`unlit`). In the tunnel the
// camera rides behind the ship and the light it flies into is ahead, so a
// ride's frame shows only the side away from it; this shows the other, and
// a toon part's drawn terminator. Lit:
//   - where hyperspace3d/ridePicture.js is (the branch): in the one picture,
//     the tunnel its dome and one key (ridePicture's join, the film on);
//   - else (main): the tunnel's lights as rideShip.js had them, its sky
//     (1.6), its key from behind the camera (1.2) and its rim from ahead
//     (2.5), no film; the side they light is the key's.
//
//   stage.html?kind=cruiser|falcon|xwing&side=lit|unlit   window.ready once a frame is drawn
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const kind = q.get('kind') ?? 'cruiser';
const side = q.get('side') ?? 'lit';
const { buildShip } = await import('/src/components/universe/shipModels.js');
const { copyShip } = await import('/src/components/hyperspace3d/shipCopy.js');
const { TUNNEL_LOOK } = await import('/src/components/hyperspace3d/tunnel.js');
const { createRenderer } = await import('/src/lib/three/renderer.js');
// (by a name the dev server doesn't look up ahead: on main there is no such file)
const RIDE_PICTURE = '/src/components/hyperspace3d/ridePicture.js';
const ridePicture = await import(/* @vite-ignore */ RIDE_PICTURE).then((m) => m.ridePicture).catch(() => null);

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const gl = createRenderer(canvas, { alpha: false, ratio: 1 });
const renderer = gl.renderer ?? gl;
renderer.setSize(1280, 720, false);
renderer.setClearColor(0x000000, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1280 / 720, 0.01, 100);
camera.position.set(0.9, 0.55, 2.4);
camera.lookAt(0, 0, 0);

const model = buildShip(kind, {});
model.group.updateMatrixWorld(true);
const copy = copyShip(model.pivot);
const { root, length, centre } = copy;
const k = 1 / length;
root.scale.setScalar(k);
root.position.copy(centre).multiplyScalar(-k);
const holder = new THREE.Group();
holder.add(root);
holder.rotation.y = -0.5; // (three-quarters on)
scene.add(holder);

// the light's place: the camera's side, up and to the left; or ahead of the ship, as the tunnel's heart
const from = side === 'lit' ? new THREE.Vector3(-1.2, 1.4, 2.2) : new THREE.Vector3(0.3, 0.7, -3);
const rgb = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
let picture = null;
if (ridePicture) {
  const key = new THREE.DirectionalLight(rgb(TUNNEL_LOOK.core), 1);
  key.position.copy(from);
  scene.add(key, key.target);
  picture = ridePicture({ renderer, scene, sun: key, span: 2 });
  picture.cast(scene);
  picture.follow(new THREE.Vector3(), { value: 0, now: 0, force: true });
} else {
  const sky = new THREE.HemisphereLight(rgb(TUNNEL_LOOK.pale), rgb(TUNNEL_LOOK.deep), 1.6);
  const key = new THREE.DirectionalLight(rgb([0.86, 0.92, 1]), 1.2);
  key.position.copy(from);
  const rim = new THREE.DirectionalLight(rgb(TUNNEL_LOOK.pale), 2.5);
  rim.position.copy(from).multiplyScalar(-1);
  scene.add(sky, key, rim);
}
let frames = 0;
const draw = () => {
  if (picture) picture.follow(new THREE.Vector3(), { value: 0, now: frames * 16 });
  renderer.render(scene, camera);
  frames += 1;
  if (frames < 4) requestAnimationFrame(draw);
  else window.ready = true;
};
requestAnimationFrame(draw);
