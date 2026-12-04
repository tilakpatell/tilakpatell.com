// The glen around Hogsmeade station. The near bank follows the retaining
// wall. Beyond it, two ridges shelter a lower pass along the railway.
import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { loadKit } from '../../../../lib/three/kitNodes';
import { fbm, smoothstep } from '../../../../lib/noise';
import { seeded } from './build';

const bank = (z) => 1.65 * smoothstep(5.2, 7, -z);
function height(x, z) {
  const outer = smoothstep(43, 150, Math.hypot(x * 0.52, z));
  const ridge = 0.5 + 0.5 * fbm(x / 65, z / 72, { seed: 91, octaves: 4 });
  const glen = smoothstep(4, 85, Math.abs(z + 11 * Math.sin(x / 45)));
  return -1.1 + bank(z) + outer * (4 + glen * (7 + 53 * ridge ** 1.4))
    + smoothstep(14, 40, Math.abs(z)) * fbm(x / 18, z / 19, { seed: 23, octaves: 3 }) * 3.2;
}

export function createBackdrop({ low }) {
  const group = new THREE.Group();
  group.name = 'station:glen';
  const ground = new THREE.PlaneGeometry(640, 480, low ? 112 : 160, low ? 90 : 132);
  ground.rotateX(-Math.PI / 2);
  const pos = ground.getAttribute('position');
  const uv = ground.getAttribute('uv');
  const rowDepth = 480 / ground.parameters.heightSegments;
  const colours = [];
  const lo = new THREE.Color('#746c53'), hi = new THREE.Color('#b6bd9c');
  const shade = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let z = pos.getZ(i);
    // Put two grid rows at the retaining wall so interpolation leaves the track bed level.
    const row = Math.round(z / rowDepth);
    if (row === -1) z = -5.2;
    else if (row === -2) z = -7;
    pos.setZ(i, z);
    pos.setY(i, height(x, z));
    uv.setXY(i, x / 5.6, z / 5.6);
    const patch = fbm(x / 14, z / 17, { seed: 8, octaves: 3 });
    shade.copy(lo).lerp(hi, 0.5 + patch * 0.5);
    colours.push(shade.r, shade.g, shade.b);
  }
  ground.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  ground.computeVertexNormals();
  let texture = null;
  if (typeof document !== 'undefined') {
    texture = new THREE.TextureLoader().load('/hq/tex/forest-floor/color-512.webp');
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  const soil = new MeshStandardNodeMaterial({ map: texture, vertexColors: true, roughness: 1 });
  const land = new THREE.Mesh(ground, soil);
  land.renderOrder = 1;
  group.add(land);

  const kit = loadKit('hogwarts', {
    puffs: false,
    tint: { Leaves_Pine: { recolour: '#455f55' }, Leaves: { recolour: '#646f4a' } },
  });
  let gone = false;
  const rnd = seeded(93);
  const byModel = new Map();
  function plant(name, x, z, scale) {
    if (!byModel.has(name)) byModel.set(name, []);
    const pose = new THREE.Object3D();
    pose.position.set(x, height(x, z) - 0.06, z);
    pose.rotation.y = rnd() * Math.PI * 2;
    pose.scale.setScalar(scale);
    pose.updateMatrix();
    byModel.get(name).push(pose.matrix);
  }
  // Leave a clearing for the house and canopy. Saplings and low growth
  // fill the edge of the wood, with taller pines in loose stands beyond.
  for (let i = 0; i < (low ? 42 : 86); i++) {
    const x = -80 + rnd() * 205;
    const z = i % 3 ? -13 - rnd() * 53 : 22 + rnd() * 44;
    plant(i % 3 ? 'Pine_2' : 'Pine_5', x, z, 0.68 + rnd() * 0.78);
  }
  for (let i = 0; i < (low ? 80 : 165); i++) {
    const x = -66 + rnd() * 170;
    const z = i % 3 ? -7 - rnd() * 18 : 15 + rnd() * 18;
    plant(i % 5 ? 'Fern_1' : 'Rock_Medium_1', x, z, 0.5 + rnd() * 0.85);
  }
  const draws = [];
  let night = null;
  const ready = Promise.allSettled([...byModel].map(async ([name, poses]) => {
    const parts = await kit.lod1(name);
    if (gone) return;
    for (const { geometry, material, local } of parts) {
      if (night) material.lightsNode = night;
      const mesh = new THREE.InstancedMesh(geometry, material, poses.length);
      mesh.name = 'station:' + name;
      const matrix = new THREE.Matrix4();
      poses.forEach((pose, i) => mesh.setMatrixAt(i, matrix.multiplyMatrices(pose, local)));
      mesh.computeBoundingSphere();
      mesh.renderOrder = 1;
      group.add(mesh);
      draws.push(mesh);
    }
  }));
  return {
    group, ready, height,
    setLights(lights) {
      night = lights;
      for (const material of new Set([soil, ...draws.map((mesh) => mesh.material)])) {
        material.lightsNode = lights;
        material.needsUpdate = true;
      }
    },
    dispose() {
      gone = true;
      for (const mesh of draws) mesh.dispose();
      kit.dispose();
      ground.dispose();
      soil.dispose();
      texture?.dispose();
      group.removeFromParent();
    },
  };
}
