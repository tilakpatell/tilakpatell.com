// The business park's sky-cut horizon is shared by the window parallax
// and the single ring around the lot.
import * as THREE from 'three';
import { loadTexture, variant } from '../../../lib/three/textures';

function fallbackRidge() {
  const width = 128;
  const height = 32;
  const data = new Uint8Array(width * height * 4);
  for (let x = 0; x < width; x++) {
    const angle = x / width * Math.PI * 2;
    const ridge = 0.4 + 0.09 * Math.sin(angle * 4) + 0.055 * Math.cos(angle * 7);
    const trees = ridge - 0.14 + 0.04 * Math.sin(angle * 23);
    for (let y = 0; y < height && y / height < ridge; y++) {
      data.set(y / height < trees ? [82, 99, 82, 255] : [118, 135, 139, 255], (y * width + x) * 4);
    }
  }
  const map = new THREE.DataTexture(data, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  return map;
}

export async function loadParkSkyline(tier) {
  const url = variant('/textures/office/business-park.webp', '-sm', tier !== 'high');
  // The loader owns its cached source. The scene disposes its own texture
  // whether it sampled the downloaded panorama or the offline ridge.
  const map = await loadTexture(url, { color: true }).then((t) => t.clone()).catch(fallbackRidge);
  map.wrapS = THREE.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}
