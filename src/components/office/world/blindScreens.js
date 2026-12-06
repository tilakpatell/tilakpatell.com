// A low-resolution framebuffer cannot sample individual one-inch slats across
// the room. Each column of this atlas stores one slat at a different tilt. The
// mip chain converges to its covered fraction as the rows fall below a pixel.
import * as THREE from 'three';

function slatAtlas() {
  const width = 256;
  const height = 32;
  // Three's alphaMap samples the green channel.
  const pixels = new Uint8Array(width * height * 4);
  for (let x = 0; x < width; x++) {
    const covered = (x + 0.5) / width;
    for (let y = 0; y < height; y++) {
      const distance = Math.abs((y + 0.5) / height - 0.5);
      const i = (y * width + x) * 4;
      pixels[i + 1] = Math.round(255 * THREE.MathUtils.clamp((covered / 2 - distance) * height + 0.5, 0, 1));
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, width, height);
  map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function blindScreens(runs, material) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (const { p: [cx, firstY, cz], count, len, rotY, tilt, spacing } of runs) {
    const sn = Math.sin(rotY);
    const cs = Math.cos(rotY);
    const y0 = firstY + spacing / 2;
    const first = positions.length / 3;
    // The rolled lip catches light even on the most open blade. Closely
    // stacked blades beneath a raised blind read as a solid bundle.
    const coverage = spacing < 0.01 ? 0.85 : Math.min(0.99, (0.025 * Math.sin(tilt) + 0.0025) / spacing);
    for (const [side, phase] of [[-1, 0], [1, 0], [-1, count], [1, count]]) {
      positions.push(cx + side * cs * len / 2, y0 - phase * spacing, cz - side * sn * len / 2);
      normals.push(sn * Math.sin(tilt), Math.cos(tilt), cs * Math.sin(tilt));
      uvs.push(coverage, phase);
    }
    indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  material.alphaMap = slatAtlas();
  material.transparent = true;
  material.depthWrite = false;
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 3; // the glass draws first
  return mesh;
}
