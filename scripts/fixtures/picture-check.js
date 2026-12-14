/* global window, document, location */
// The one picture's test scene (scripts/picture-check.mjs shoots it): a grey
// card, white paper, chrome and red paint on dull ground under a painted
// dome, a wall 400 m off and one 4 km off for the air. The same scene on
// either renderer (?renderer=classic|nodes), lit by joinPicture alone.
//   ?side=lit|unlit|far  &tier=…  &el=<the sun's elevation, degrees>  &vis=<metres>  &cover=0…1
//   ?side=space-lit|space-unlit: no ground and no air, the same things under a near-black sky,
//     lit from below the camera's level (`space: true`)
//   ?look=house (classic only): the same scene the old way, for a before picture: the house look as it
//     comes, a hemisphere light of 1, the sun at 2.6, Neutral × 1.4 (the Shire's numbers)
//   ?w=&h=: the canvas, 1280 × 720 unless said
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const nodes = q.get('renderer') === 'nodes';
const canvas = document.getElementById('c');
const W = Number(q.get('w') ?? 1280);
const H = Number(q.get('h') ?? 720);
const side = q.get('side') ?? 'lit';
const space = side.startsWith('space');
const old = q.get('look') === 'house';
const el = (Number(q.get('el') ?? (space ? -25 : 38)) * Math.PI) / 180;
const sunDir = new THREE.Vector3(Math.cos(el) * 0.7, Math.sin(el), Math.cos(el) * 0.71).normalize();
// the dome as a picture: a photographed clear sky, warmer low toward the sun
const DAY = { low: [0.42, 0.52, 0.68], high: [0.045, 0.12, 0.38], warm: [0.25, 0.16, 0.06] };
// (space: the faint light of the stars, all round)
const SKY = space ? { low: [0.004, 0.004, 0.006], high: [0.004, 0.004, 0.006], warm: [0, 0, 0] } : DAY;
const GROUND = 0x6b6a58;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 20000);
camera.aspect = (Number(q.get('w') ?? 1280) || 1280) / (Number(q.get('h') ?? 720) || 720);
camera.updateProjectionMatrix();
const sun = new THREE.DirectionalLight(0xfff1dc, 1);
scene.add(sun, sun.target);
const things = new THREE.Group();
scene.add(things);
const add = (geo, opts, x, y, z) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial(opts));
  m.position.set(x, y, z);
  things.add(m);
};
add(new THREE.BoxGeometry(2, 2, 2), { color: new THREE.Color(0.18, 0.18, 0.18), roughness: 1 }, -5, 1, 0);
add(new THREE.BoxGeometry(2, 4, 2), { color: new THREE.Color(0.9, 0.9, 0.9), roughness: 0.9 }, -1.5, 2, 0);
add(new THREE.SphereGeometry(1.2, 48, 32), { color: 0xffffff, roughness: 0.08, metalness: 1 }, 2, 1.2, 0);
add(new THREE.SphereGeometry(1.2, 48, 32), { color: 0xb0261c, roughness: 0.45 }, 5, 1.2, 0);
add(new THREE.BoxGeometry(30, 12, 3), { color: 0xa89878, roughness: 0.9 }, 0, 6, -400);
add(new THREE.BoxGeometry(300, 120, 30), { color: 0xa89878, roughness: 0.9 }, 600, 60, -4000);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshStandardMaterial({ color: GROUND, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
if (!space) scene.add(ground);

const flat = new THREE.Vector3(sunDir.x, 0, sunDir.z).normalize();
const away = side.endsWith('unlit');
camera.position.copy(flat).multiplyScalar(away ? -16 : 16).add(new THREE.Vector3(away ? 4 : -4, 3.2, 0));
camera.lookAt(0, 1.6, 0);
if (side === 'far') {
  camera.position.set(0, 3, 30);
  camera.lookAt(200, 20, -2000);
}
const join = { scene, tier: q.get('tier') ?? 'high', sun, sunDir, ground: GROUND, visibility: Number(q.get('vis') ?? 20000), cover: Number(q.get('cover') ?? 0), space };
const dome = new THREE.SphereGeometry(9000, 32, 16);
let picture;
let draw;

if (nodes) {
  const { WebGPURenderer, MeshBasicNodeMaterial } = await import('three/webgpu');
  const { Fn, dot, max, mix, normalize, positionLocal, pow, uniform, vec3 } = await import('three/tsl');
  const { joinPicture, pictureLight } = await import('/src/lib/three/pictureNodes.js');
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  renderer.setSize(W, H, false);
  const uSun = uniform(sunDir);
  // (the node renderer maps tone over the whole frame, so the dome is drawn as the light that photographs as its picture)
  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal);
    const h = pow(max(d.y, 0), 0.45);
    const toward = pow(max(dot(normalize(d.xz.add(1e-5)), normalize(uSun.xz)), 0), 6);
    return pictureLight(mix(vec3(...SKY.low), vec3(...SKY.high), h).add(vec3(...SKY.warm).mul(toward).mul(h.oneMinus())));
  })();
  scene.add(new THREE.Mesh(dome, material));
  picture = joinPicture({ ...join, renderer, dome: { material, drawn: 'light' } });
  draw = () => new Promise((done) => {
    let frames = 0;
    renderer.setAnimationLoop(() => {
      renderer.render(scene, camera);
      frames += 1;
      if (frames > 12 && (picture.info().measure || frames > 240)) {
        renderer.setAnimationLoop(null);
        done();
      }
    });
  });
} else {
  const { joinPicture } = await import('/src/lib/three/picture.js');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(W, H, false);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms: { uSun: { value: sunDir }, uLow: { value: new THREE.Vector3(...SKY.low) }, uHigh: { value: new THREE.Vector3(...SKY.high) }, uWarm: { value: new THREE.Vector3(...SKY.warm) } },
    vertexShader: 'varying vec3 vD;\nvoid main() { vD = position; gl_Position = (projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0)).xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform vec3 uLow; uniform vec3 uHigh; uniform vec3 uWarm;
      void main() {
        vec3 d = normalize(vD);
        float h = pow(max(d.y, 0.0), 0.45);
        float toward = pow(max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 0.0), 6.0);
        gl_FragColor = vec4(mix(uLow, uHigh, h) + uWarm * toward * (1.0 - h), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new THREE.Mesh(dome, material));
  if (old) {
    const { houseOn } = await import('/src/lib/three/house.js');
    const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x6a7a3a, 1.0);
    scene.add(hemi);
    sun.color.set(0xffe2b0);
    sun.intensity = 2.6;
    sun.position.copy(sunDir).multiplyScalar(300);
    renderer.toneMappingExposure = 1;
    houseOn({ renderer, scene, sun, hemi, look: { fog: false } });
    picture = { cast() {}, receive() {}, follow() {}, info: () => ({ look: 'house' }) };
  } else {
    picture = joinPicture({ ...join, renderer, dome: { material, drawn: 'picture' } });
  }
  draw = async () => {
    renderer.render(scene, camera);
    renderer.render(scene, camera);
  };
}
picture.cast(things);
picture.receive(ground);
picture.follow(new THREE.Vector3(0, 0, 0), { force: true });
await draw();
window.__PICTURE__ = picture.info();
