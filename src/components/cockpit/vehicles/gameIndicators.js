// The published cockpit atlases carry these lenses in base colour only.
// Their UV centres and half-extents were checked against the meshes from
// the seat. RGB is the lens's linear colour sampled at its centre.
import * as THREE from 'three';

const INDICATORS = {
  falcon: {
    material: 'M_Main',
    lenses: [
      [0.408, 0.570, 0.023, 0.023, [8, 15, 60]],
      [0.438, 0.505, 0.021, 0.020, [69, 8, 8]],
      [0.480, 0.548, 0.020, 0.020, [80, 27, 3]],
      [0.418, 0.698, 0.010, 0.010, [13, 50, 188]],
      [0.418, 0.657, 0.010, 0.010, [14, 53, 194]],
    ],
  },
  xwing: {
    material: 'Cockpit_Shader',
    lenses: [
      [0.899, 0.447, 0.010, 0.009, [46, 9, 9]],
      [0.899, 0.410, 0.010, 0.009, [49, 24, 5]],
      [0.898, 0.372, 0.010, 0.009, [43, 7, 7]],
    ],
  },
};

const SIZE = 256;

export function lightIndicators(material, kind) {
  const atlas = INDICATORS[kind];
  const map = material.map;
  if (!atlas || material.name !== atlas.material || !map || material.emissiveMap) return;

  const pixels = new Uint8Array(SIZE * SIZE * 4);
  for (const [u, v, width, height, colour] of atlas.lenses) {
    for (let y = Math.floor((v - height) * SIZE); y < (v + height) * SIZE; y++) {
      for (let x = Math.floor((u - width) * SIZE); x < (u + width) * SIZE; x++) {
        const radius = Math.hypot(((x + 0.5) / SIZE - u) / width, ((y + 0.5) / SIZE - v) / height);
        const light = 1 - THREE.MathUtils.smoothstep(radius, 0.6, 1);
        pixels.set([colour[0] * light, colour[1] * light, colour[2] * light, 255], (y * SIZE + x) * 4);
      }
    }
  }
  const emission = new THREE.DataTexture(pixels, SIZE, SIZE);
  emission.name = `${kind}-instrument-lenses`;
  emission.colorSpace = THREE.LinearSRGBColorSpace;
  emission.magFilter = THREE.LinearFilter;
  emission.minFilter = THREE.LinearMipmapLinearFilter;
  emission.generateMipmaps = true;
  // Model UVs repeat across several tiles. Use the albedo's UV set and
  // transform, including its KHR_texture_transform when present.
  emission.wrapS = map.wrapS;
  emission.wrapT = map.wrapT;
  emission.channel = map.channel;
  if (map.matrixAutoUpdate) map.updateMatrix();
  emission.matrixAutoUpdate = false;
  emission.matrix.copy(map.matrix);
  emission.anisotropy = map.anisotropy;
  emission.needsUpdate = true;
  material.emissiveMap = emission;
  material.emissive.set(0xffffff);
  material.emissiveIntensity = 3.5;
  material.needsUpdate = true;
}
